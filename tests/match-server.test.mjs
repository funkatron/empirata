import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rmdir, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { listen } from '../scripts/multiplayer-match-server.mjs';
import { createHmac } from 'node:crypto';
import { createBindingSender, createMailLimiter, createSender, validAddress } from '../scripts/match-mail.mjs';

function campaign(overrides = {}) {
  return {
    layout: 'islands',
    algorithm: 'organic-v1',
    density: 'sparse',
    seed: 11,
    opponent: 'human',
    grade: 1,
    email: null,
    ...overrides,
  };
}

async function start(t, options = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-match-'));
  const server = await listen({ directory, port: 0, dev: false, ...options });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  return { directory, base: `http://127.0.0.1:${address.port}` };
}

async function readJson(response) {
  const text = await response.text();
  if (!text) return null;
  return JSON.parse(text);
}

async function postMatch(base, body) {
  const response = await fetch(`${base}/match`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await readJson(response) };
}

function bearer(token) {
  return { authorization: `Bearer ${token}` };
}

async function getView(base, token) {
  const response = await fetch(`${base}/match/view`, { headers: bearer(token) });
  return { status: response.status, body: await readJson(response) };
}

async function postCommand(base, token, envelope) {
  const response = await fetch(`${base}/match/commands`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...bearer(token) },
    body: JSON.stringify(envelope),
  });
  return { status: response.status, body: await readJson(response) };
}

function keysOf(value, keys = new Set(), seen = new Set()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return keys;
  seen.add(value);
  for (const [key, child] of Object.entries(value)) {
    keys.add(key);
    keysOf(child, keys, seen);
  }
  return keys;
}

async function readEvents(response, count) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const events = [];
  while (events.length < count) {
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    let split = buffer.indexOf('\n\n');
    while (split !== -1) {
      const frame = buffer.slice(0, split);
      buffer = buffer.slice(split + 2);
      const data = frame.split('\n').filter(line => line.startsWith('data: ')).map(line => line.slice(6)).join('\n');
      if (data) events.push(JSON.parse(data));
      split = buffer.indexOf('\n\n');
    }
  }
  await reader.cancel();
  return events;
}

test('a bad token gets no view', async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign());
  assert.equal(created.status, 201);
  const missing = await getView(base, 'not-a-seat');
  assert.equal(missing.status, 401);
  const fromQuery = await fetch(`${base}/match/view?token=${created.body.token}`);
  assert.equal(fromQuery.status, 401);
  const real = await getView(base, created.body.token);
  assert.equal(real.status, 200);
  assert.equal(real.body.you, 'blue');
});

test('a stale revision is rejected and the reloaded snapshot has the old revision', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-match-'));
  const first = await listen({ directory, port: 0, dev: false });
  const address = first.address();
  const base = `http://127.0.0.1:${address.port}`;
  const created = await postMatch(base, campaign());
  const stale = await postCommand(base, created.body.token, {
    commandId: 'stale-1',
    revision: 9,
    command: { op: 'endTurn' },
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.reason, 'stale');
  await new Promise((resolve, reject) => first.close((error) => (error ? reject(error) : resolve())));
  const second = await listen({ directory, port: 0, dev: false });
  t.after(() => new Promise((resolve, reject) => second.close((error) => (error ? reject(error) : resolve()))));
  const reloaded = second.address();
  const view = await getView(`http://127.0.0.1:${reloaded.port}`, created.body.token);
  assert.equal(view.status, 200);
  assert.equal(view.body.revision, 0);
});

test('a view hides an enemy unit that seat has not sighted', async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign());
  const redToken = created.body.joinPath.slice('/play/#seat='.length);
  const view = await getView(base, redToken);
  assert.equal(view.status, 200);
  const keys = keysOf(view.body);
  assert.equal(keys.has('tiles'), false);
  assert.equal(keys.has('rng'), false);
  assert.equal(view.body.view.enemies.every(enemy => enemy.spent === undefined), true);
  assert.equal(view.body.view.ownUnits.every(unit => unit.owner === 'red'), true);
});

test('a failed snapshot write leaves the turn unchanged and permits an identical retry', async (t) => {
  const { directory, base } = await start(t);
  const { body: { matchId, token, joinPath } } = await postMatch(base, campaign());
  const redToken = joinPath.slice('/play/#seat='.length);
  const snapshot = join(directory, `${matchId}.json`);
  const blockedWrite = `${snapshot}.tmp`;
  const command = { commandId: 'end-blue-turn', revision: 0, command: { op: 'endTurn' } };
  await mkdir(blockedWrite);

  const before = await getView(base, token);
  assert.equal((await postCommand(base, token, command)).status, 500);
  assert.deepEqual(await getView(base, token), before);
  assert.equal((await getView(base, redToken)).body.yourTurn, false);
  assert.equal(JSON.parse(await readFile(snapshot, 'utf8')).revision, 0);

  await rmdir(blockedWrite);
  const retried = await postCommand(base, token, command);
  assert.equal(retried.status, 200);
  assert.equal(retried.body.revision, 1);
  assert.equal((await getView(base, redToken)).body.yourTurn, true);
  assert.equal(JSON.parse(await readFile(snapshot, 'utf8')).revision, 1);
});

test("a computer opponent plays the turn and the next view is blue's again", { timeout: 120000 }, async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign({ opponent: 'computer', seed: 12 }));
  assert.equal(created.body.joinPath, null);
  const stream = await fetch(`${base}/match/events`, { headers: bearer(created.body.token) });
  assert.equal(stream.status, 200);
  const ended = await postCommand(base, created.body.token, {
    commandId: 'end-1',
    revision: 0,
    command: { op: 'endTurn' },
  });
  assert.equal(ended.status, 200);
  assert.equal(ended.body.yourTurn, true);
  assert.equal(ended.body.you, 'blue');
  assert.equal(ended.body.revision, 1);
  const events = await readEvents(stream, 3);
  assert.equal(events[0].type, 'view');
  assert.equal(events[0].seat.revision, 0);
  assert.deepEqual(events[1], { type: 'activity', who: 'computer' });
  assert.equal(events[2].type, 'view');
  assert.equal(events[2].seat.yourTurn, true);
  const again = await getView(base, created.body.token);
  assert.equal(again.body.yourTurn, true);
  assert.equal(again.body.revision, 1);
});

test('an undo command is rejected', async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign());
  const undone = await postCommand(base, created.body.token, {
    commandId: 'undo-1',
    revision: 0,
    command: { op: 'undo' },
  });
  assert.equal(undone.status, 422);
  assert.equal(undone.body.reason, 'rejected');
  const view = await getView(base, created.body.token);
  assert.equal(view.body.revision, 0);
});

test('a snapshot reloads to the same revision', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-match-'));
  const first = await listen({ directory, port: 0, dev: false });
  const address = first.address();
  const base = `http://127.0.0.1:${address.port}`;
  const created = await postMatch(base, campaign());
  const ended = await postCommand(base, created.body.token, {
    commandId: 'end-1',
    revision: 0,
    command: { op: 'endTurn' },
  });
  assert.equal(ended.status, 200);
  assert.equal(ended.body.revision, 1);
  await new Promise((resolve, reject) => first.close((error) => (error ? reject(error) : resolve())));
  const second = await listen({ directory, port: 0, dev: false });
  t.after(() => new Promise((resolve, reject) => second.close((error) => (error ? reject(error) : resolve()))));
  const reloaded = second.address();
  const view = await getView(`http://127.0.0.1:${reloaded.port}`, created.body.token);
  assert.equal(view.status, 200);
  assert.equal(view.body.revision, 1);
  assert.equal(view.body.yourTurn, false);
});

test('a snapshot dated more than 30 days ago is still loaded', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-match-'));
  const first = await listen({ directory, port: 0, dev: false });
  const address = first.address();
  const created = await postMatch(`http://127.0.0.1:${address.port}`, campaign());
  await new Promise((resolve, reject) => first.close((error) => (error ? reject(error) : resolve())));
  const file = join(directory, `${created.body.matchId}.json`);
  const old = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
  await utimes(file, old, old);
  const second = await listen({ directory, port: 0, dev: false });
  t.after(() => new Promise((resolve, reject) => second.close((error) => (error ? reject(error) : resolve()))));
  const reloaded = second.address();
  const view = await getView(`http://127.0.0.1:${reloaded.port}`, created.body.token);
  assert.equal(view.status, 200);
  assert.equal(view.body.revision, 0);
  assert.equal(view.body.you, 'blue');
});

test('a second match cannot read the first match with its own token', async (t) => {
  const { base } = await start(t);
  const first = await postMatch(base, campaign({ seed: 11 }));
  const second = await postMatch(base, campaign({ seed: 29 }));
  const firstView = await getView(base, first.body.token);
  const secondView = await getView(base, second.body.token);
  assert.equal(firstView.status, 200);
  assert.equal(secondView.status, 200);
  assert.notDeepEqual(firstView.body.view.ownCities, secondView.body.view.ownCities);
});

test("one human turn with mail configured sends one notice, and the link hash holds that seat's token", async (t) => {
  const sent = [];
  const { base } = await start(t, { mail: (notice) => { if (notice.kind === 'turn') sent.push(notice); } });
  const created = await postMatch(base, campaign());
  const redToken = created.body.joinPath.slice('/play/#seat='.length);
  const joined = await fetch(`${base}/match/join`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...bearer(redToken) },
    body: JSON.stringify({ email: 'red@example.com' }),
  });
  assert.equal(joined.status, 200);
  const ended = await postCommand(base, created.body.token, {
    commandId: 'end-mail',
    revision: 0,
    command: { op: 'endTurn' },
  });
  assert.equal(ended.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'red@example.com');
  assert.equal(sent[0].round, ended.body.view.round);
  assert.equal(sent[0].link.endsWith(`/play/#seat=${redToken}`), true);
  const replay = await postCommand(base, created.body.token, {
    commandId: 'end-mail',
    revision: 0,
    command: { op: 'endTurn' },
  });
  assert.equal(replay.status, 200);
  assert.equal(sent.length, 1);
});

test('no notice is sent when the mail address is unset', async (t) => {
  const sent = [];
  const { base } = await start(t, { mail: (notice) => { if (notice.kind === 'turn') sent.push(notice); } });
  const created = await postMatch(base, campaign());
  const ended = await postCommand(base, created.body.token, {
    commandId: 'end-blank',
    revision: 0,
    command: { op: 'endTurn' },
  });
  assert.equal(ended.status, 200);
  assert.equal(sent.length, 0);
});

test('no notice is sent for a computer seat', { timeout: 120000 }, async (t) => {
  const sent = [];
  const { base } = await start(t, { mail: (notice) => { if (notice.kind === 'turn') sent.push(notice); } });
  const created = await postMatch(base, campaign({ opponent: 'computer', email: 'blue@example.com', seed: 13 }));
  const ended = await postCommand(base, created.body.token, {
    commandId: 'end-computer',
    revision: 0,
    command: { op: 'endTurn' },
  });
  assert.equal(ended.status, 200);
  assert.equal(ended.body.yourTurn, true);
  assert.equal(sent.length, 0);
});

test('the create after the snapshot cap is rejected and the directory count stays', async (t) => {
  const { base, directory } = await start(t, { snapshotCap: 1 });
  const first = await postMatch(base, campaign({ seed: 11 }));
  assert.equal(first.status, 201);
  const second = await postMatch(base, campaign({ seed: 12 }));
  assert.equal(second.status, 503);
  assert.equal(second.body.reason, 'full');
  const files = (await readdir(directory)).filter(name => name.endsWith('.json'));
  assert.equal(files.length, 1);
});

test('developer mode prints both seat links, and the normal mode does not print the red token', async (t) => {
  const devLines = [];
  const dev = await start(t, { dev: true, log: (line) => { devLines.push(line); } });
  assert.equal(devLines[0], `Empirata match server ready at ${dev.base}/`);
  const created = await postMatch(dev.base, campaign());
  const redToken = created.body.joinPath.slice('/play/#seat='.length);
  assert.equal(devLines.some(line => line.includes(created.body.token)), true);
  assert.equal(devLines.some(line => line.includes(redToken)), true);

  const quietLines = [];
  const quiet = await start(t, { dev: false, log: (line) => { quietLines.push(line); } });
  const hidden = await postMatch(quiet.base, campaign({ email: 'blue@example.com' }));
  const hiddenRed = hidden.body.joinPath.slice('/play/#seat='.length);
  const quietText = quietLines.join('\n');
  assert.equal(quietText.includes(hiddenRed), false);
  assert.equal(quietText.includes(hidden.body.token), false);
  assert.equal(quietText.includes('blue@example.com'), false);
});

test('listen reports a port already in use as a startup error', async (t) => {
  const { directory, base } = await start(t, { dev: true });
  const port = Number(new URL(base).port);
  const logs = [];
  await assert.rejects(listen({ directory, port, dev: true, log: line => logs.push(line) }), { code: 'EADDRINUSE' });
  assert.deepEqual(logs, []);
});

for (const dev of [false, true]) {
  test(`diagnostics ${dev ? 'show' : 'redact'} the seat link and email ${dev ? 'in' : 'outside'} dev mode`, async (t) => {
    const lines = [];
    const { base } = await start(t, { dev, log: (line) => { lines.push(line); } });
    const created = await postMatch(base, {
      layout: 'islands', algorithm: 'organic-v1', density: 'sparse', seed: 11,
      opponent: 'human', grade: 1, email: 'blue@example.test',
    });
    const token = created.body.token;
    const redToken = created.body.joinPath.slice('/play/#seat='.length);
    const controller = new AbortController();
    await fetch(`${base}/match/events`, { headers: { ...bearer(token), 'x-empirata-connection': 'abc123' }, signal: controller.signal });
    await postCommand(base, token, { commandId: 'diag-end', revision: 0, command: { op: 'endTurn' } });
    const response = await fetch(`${base}/match/diagnostics`, { headers: bearer(token) });
    assert.equal(response.status, 200);
    const report = await response.json();
    controller.abort();
    const text = JSON.stringify(report);
    const journal = lines.join('\n');
    assert.match(text, /stream open number=1 client=abc123/);
    assert.match(text, /command endTurn accepted revision=1/);
    assert.equal(text.includes(redToken), false);
    for (const secret of [token, 'blue@example.test']) {
      assert.equal(text.includes(secret), dev);
      assert.equal(journal.includes(secret), dev);
    }
    const key = `key=${token.slice(0, 3)}...${token.slice(-3)}`;
    const seatLines = lines.filter((line) => line.startsWith('diag ') && line.includes(' seat=blue '));
    assert.ok(seatLines.length >= 3);
    assert.equal(seatLines.every((line) => line.endsWith(key)), true);
    if (!dev) {
      assert.equal(report.link, `#seat=${token.slice(0, 3)}...${token.slice(-3)}`);
      assert.equal(report.email, 'blu...est');
    }
    assert.equal((await fetch(`${base}/match/diagnostics`)).status, 401);
  });
}

test('a seat link is mailed on create and on a newly saved address, with the public address', async (t) => {
  const sent = [];
  const { base } = await start(t, { mail: (notice) => { sent.push(notice); }, publicUrl: 'https://play.example/' });
  const created = await postMatch(base, campaign({ email: 'blue@example.com' }));
  const redToken = created.body.joinPath.slice('/play/#seat='.length);
  const save = () => fetch(`${base}/match/join`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...bearer(redToken) },
    body: JSON.stringify({ email: 'red@example.com' }),
  });
  await save();
  await save();
  assert.deepEqual(sent.map((notice) => [notice.kind, notice.to, notice.link]), [
    ['seat', 'blue@example.com', `https://play.example/play/#seat=${created.body.token}`],
    ['seat', 'red@example.com', `https://play.example/play/#seat=${redToken}`],
  ]);
});

test('mail limits hold per address and in total, and clear after a day', () => {
  let time = 0;
  const allow = createMailLimiter({ total: 4, perAddress: 3, seatPerAddress: 1 }, () => time);
  assert.equal(allow('a@x.com', 'seat'), true);
  assert.equal(allow('A@x.com', 'seat'), false);
  assert.equal(allow('a@x.com', 'turn'), true);
  assert.equal(allow('a@x.com', 'turn'), true);
  assert.equal(allow('a@x.com', 'turn'), false);
  assert.equal(allow('b@x.com', 'turn'), true);
  assert.equal(allow('c@x.com', 'turn'), false);
  time = 24 * 60 * 60 * 1000;
  assert.equal(allow('c@x.com', 'turn'), true);
});

test('Resend is used only with a key, a sender, and a public address', async () => {
  const calls = [];
  const fetcher = async (url, init) => { calls.push({ url, init }); return { ok: true }; };
  assert.equal(createSender({ resendKey: 're_test', from: 'E <e@x.com>', publicUrl: '', fetcher }), null);
  const send = createSender({ resendKey: 're_test', from: 'E <e@x.com>', publicUrl: 'https://x.com', fetcher });
  await send({ kind: 'turn', to: 'a@x.com', round: 3, link: 'https://x.com/#seat=t' });
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.equal(calls[0].init.headers.authorization, 'Bearer re_test');
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.to, 'a@x.com');
  assert.match(body.subject, /round 3/);
  assert.match(body.text, /https:\/\/x\.com\/#seat=t/);
  assert.equal(validAddress('a@x.com,b@x.com'), false);
});

test('the Cloudflare binding gets the sender as a name and an address, and its failure reaches the caller', async () => {
  const sent = [];
  const send = createBindingSender({ send: async (message) => { sent.push(message); } }, 'Empirata <turns@x.com>');
  await send({ kind: 'turn', to: 'a@x.com', round: 3, link: 'https://x.com/#seat=t' });
  assert.deepEqual(sent[0].from, { email: 'turns@x.com', name: 'Empirata' });
  assert.equal(sent[0].to, 'a@x.com');
  assert.match(sent[0].subject, /round 3/);
  assert.match(sent[0].text, /https:\/\/x\.com\/#seat=t/);
  const failing = createBindingSender({ send: async () => { throw new Error('daily limit'); } }, 'Empirata <turns@x.com>');
  await assert.rejects(failing({ kind: 'seat', to: 'a@x.com', round: 1, link: 'x' }), /daily limit/);
  assert.equal(createBindingSender(undefined, 'Empirata <turns@x.com>'), null);
  assert.equal(createBindingSender({ send: async () => undefined }, ''), null);
});

const SECRET_BYTES = Buffer.from('empirata-inbound-test-secret');
const inboundSettings = (forward) => ({
  apiKey: 're_test', secret: `whsec_${SECRET_BYTES.toString('base64')}`,
  to: 'owner@example.com', from: 'Empirata <forward@example.com>', forward,
});

async function postInbound(base, event, { id = 'msg_1', secret = SECRET_BYTES, timestamp = Math.floor(Date.now() / 1000) } = {}) {
  const body = JSON.stringify(event);
  const signature = createHmac('sha256', secret).update(`${id}.${timestamp}.${body}`).digest('base64');
  const response = await fetch(`${base}/mail/inbound`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'svix-id': id, 'svix-timestamp': String(timestamp), 'svix-signature': `v1,${signature}` },
    body,
  });
  return response.status;
}

const received = (emailId) => ({ type: 'email.received', data: { email_id: emailId } });

test('inbound mail is forwarded once, even when Resend retries', async (t) => {
  const forwarded = [];
  const { base } = await start(t, { inbound: inboundSettings(async (id) => { forwarded.push(id); }) });
  assert.equal(await postInbound(base, received('e1')), 200);
  assert.equal(await postInbound(base, received('e1'), { id: 'msg_2' }), 200);
  assert.equal(await postInbound(base, { type: 'email.sent', data: { email_id: 'e2' } }, { id: 'msg_3' }), 200);
  assert.deepEqual(forwarded, ['e1']);
});

test('inbound mail with a wrong or stale signature is refused and not forwarded', async (t) => {
  const forwarded = [];
  const { base } = await start(t, { inbound: inboundSettings(async (id) => { forwarded.push(id); }) });
  assert.equal(await postInbound(base, received('e1'), { secret: Buffer.from('other') }), 401);
  assert.equal(await postInbound(base, received('e1'), { timestamp: 1000 }), 401);
  const response = await fetch(`${base}/mail/inbound`, { method: 'POST', body: JSON.stringify(received('e1')) });
  assert.equal(response.status, 401);
  assert.deepEqual(forwarded, []);
});

test('a failed forward answers 502 so Resend retries, and the retry forwards', async (t) => {
  let fail = true;
  const forwarded = [];
  const { base } = await start(t, { inbound: inboundSettings(async (id) => {
    if (fail) throw new Error('down');
    forwarded.push(id);
  }) });
  assert.equal(await postInbound(base, received('e1')), 502);
  fail = false;
  assert.equal(await postInbound(base, received('e1')), 200);
  assert.deepEqual(forwarded, ['e1']);
});

test('failed forwards do not use up the daily cap', async (t) => {
  let fail = true;
  const forwarded = [];
  const { base } = await start(t, {
    inbound: inboundSettings(async (id) => {
      if (fail) throw new Error('down');
      forwarded.push(id);
    }),
    forwardLimits: { total: 1 },
  });
  assert.equal(await postInbound(base, received('e1')), 502);
  assert.equal(await postInbound(base, received('e1')), 502);
  fail = false;
  assert.equal(await postInbound(base, received('e1')), 200);
  assert.deepEqual(forwarded, ['e1']);
});

test('inbound mail stops at the daily forward cap, and the route is closed when unset', async (t) => {
  const forwarded = [];
  const capped = await start(t, {
    inbound: inboundSettings(async (id) => { forwarded.push(id); }),
    forwardLimits: { total: 1 },
  });
  assert.equal(await postInbound(capped.base, received('e1')), 200);
  assert.equal(await postInbound(capped.base, received('e2')), 200);
  assert.deepEqual(forwarded, ['e1']);
  const closed = await start(t, {});
  assert.equal(await postInbound(closed.base, received('e1')), 404);
});

test('the server marks the game page it serves, and only that page', async (t) => {
  const { base } = await start(t);
  const page = await (await fetch(`${base}/play/`)).text();
  assert.match(page, /<head><meta name="empirata-match-server" content="1"\/>/);
  assert.equal(page.match(/empirata-match-server/g).length, 1);
  const webpage = await (await fetch(`${base}/`)).text();
  assert.match(webpage, /href="\.\/play\/"/, 'the site root is the webpage');
  assert.doesNotMatch(webpage, /empirata-match-server/);
  const bare = await fetch(`${base}/play`, { redirect: 'manual' });
  assert.equal(bare.status, 301, 'the game folder without its slash is sent to it with one');
  assert.equal(bare.headers.get('location'), '/play/');
  const css = await (await fetch(`${base}/styles.css`)).text();
  assert.doesNotMatch(css, /empirata-match-server/);
  const source = readFileSync(new URL('../public/play/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /empirata-match-server/);
});
