/**
 * The Cloudflare Worker in workers/match/, run in Wrangler's local runtime. The cases follow
 * tests/match-server.test.mjs, which is the contract for the match routes: same routes, same status codes.
 *
 * Do not compare a whole seat view with `deepEqual`: on a failure, the diff of a 271 KB view can use
 * enough memory to get the test process killed. Compare fields.
 */
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stageWorker } from '../scripts/stage-worker.mjs';

process.env.WRANGLER_SEND_METRICS = 'false';
const { unstable_startWorker: startWorker } = await import('wrangler');

const CONFIG = fileURLToPath(new URL('../workers/match/wrangler.jsonc', import.meta.url));
const SEAT_PREFIX = '/play/#seat=';

before(async () => {
  await stageWorker(
    fileURLToPath(new URL('../dist', import.meta.url)),
    fileURLToPath(new URL('../workers/match/site', import.meta.url)),
  );
});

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

/** Starts the Worker. `vars` replace or add to the variables in wrangler.jsonc; `persist` is where its storage lives. */
async function launch({ vars = {}, persist } = {}) {
  const directory = persist ?? await mkdtemp(join(tmpdir(), 'empirata-worker-'));
  const bindings = Object.fromEntries(Object.entries(vars).map(([name, value]) => [name, { type: 'plain_text', value }]));
  const worker = await startWorker({
    config: CONFIG,
    bindings,
    dev: { server: { port: 0 }, inspector: false, persist: directory, watch: false, liveReload: false, logLevel: 'none' },
  });
  await worker.ready;
  const base = String(await worker.url).replace(/\/$/, '');
  return { base, directory, stop: () => worker.dispose() };
}

async function start(t, options) {
  const worker = await launch(options);
  t.after(worker.stop);
  return worker;
}

/** Stands in for the mail service: the Worker posts each notice here (MATCH_MAIL_URL). */
async function startRelay(t) {
  const sent = [];
  let waiting = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      sent.push(JSON.parse(body));
      res.end('{}');
      waiting = waiting.filter((entry) => {
        if (sent.length < entry.count) return true;
        entry.resolve();
        return false;
      });
    });
  });
  await once(server.listen(0, '127.0.0.1'), 'listening');
  t.after(() => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }));
  return {
    sent,
    url: `http://127.0.0.1:${server.address().port}/`,
    /** Resolves when `count` notices have arrived. */
    received: (count) => new Promise((resolve) => {
      if (sent.length >= count) resolve();
      else waiting.push({ count, resolve });
    }),
  };
}

async function readJson(response) {
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function bearer(token) {
  return { authorization: `Bearer ${token}` };
}

async function postMatch(base, body) {
  const response = await fetch(`${base}/match`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: response.status, body: await readJson(response) };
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

async function saveEmail(base, token, email) {
  const response = await fetch(`${base}/match/join`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...bearer(token) },
    body: JSON.stringify({ email }),
  });
  return { status: response.status, body: await readJson(response) };
}

async function diagnostics(base, token) {
  const response = await fetch(`${base}/match/diagnostics`, { headers: bearer(token) });
  return { status: response.status, body: await readJson(response) };
}

/** Asks again until a diagnostics line matches. The test's own time limit is the bound. */
async function diagnosticLine(base, token, pattern) {
  for (;;) {
    const { body } = await diagnostics(base, token);
    const line = body.entries.find((entry) => pattern.test(entry));
    if (line) return line;
  }
}

const endTurn = (commandId, revision) => ({ commandId, revision, command: { op: 'endTurn' } });
const redTokenOf = (created) => created.body.joinPath.slice(SEAT_PREFIX.length);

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
      const data = frame.split('\n').filter((line) => line.startsWith('data: ')).map((line) => line.slice(6)).join('\n');
      if (data) events.push(JSON.parse(data));
      split = buffer.indexOf('\n\n');
    }
  }
  await reader.cancel();
  return events;
}

test('the health check answers without a seat', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const response = await fetch(`${base}/match/health`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
});

test('a bad token gets no view', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign());
  assert.equal(created.status, 201);
  assert.equal((await getView(base, 'not-a-seat')).status, 401);
  assert.equal((await fetch(`${base}/match/view?token=${created.body.token}`)).status, 401);
  assert.equal((await fetch(`${base}/match/view`)).status, 401);
  const real = await getView(base, created.body.token);
  assert.equal(real.status, 200);
  assert.equal(real.body.you, 'blue');
});

test('a create that is not a valid match request is refused', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  for (const body of ['not json', '[]', 'null', campaign({ layout: 'moon' }), campaign({ seed: 0 })]) {
    const refused = await postMatch(base, body);
    assert.equal(refused.status, 400);
    assert.equal(refused.body.reason, 'bad-request');
  }
});

test('an unknown match route, or a known one with the wrong method, is not found', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign());
  for (const [path, method] of [['/match/nothing', 'GET'], ['/match', 'GET'], ['/match/commands', 'GET'], ['/match/view', 'POST']]) {
    const response = await fetch(`${base}${path}`, { method, headers: bearer(created.body.token) });
    assert.equal(response.status, 404, `${method} ${path}`);
    assert.equal((await response.json()).reason, 'not-found');
  }
});

test('a stale revision is rejected and the match restarts at the old revision', { timeout: 60000 }, async (t) => {
  const first = await launch();
  const created = await postMatch(first.base, campaign());
  const stale = await postCommand(first.base, created.body.token, endTurn('stale-1', 9));
  assert.equal(stale.status, 409);
  assert.equal(stale.body.reason, 'stale');
  await first.stop();
  const second = await start(t, { persist: first.directory });
  const view = await getView(second.base, created.body.token);
  assert.equal(view.status, 200);
  assert.equal(view.body.revision, 0);
});

test('a saved turn and both seats survive a restart', { timeout: 60000 }, async (t) => {
  const first = await launch();
  const created = await postMatch(first.base, campaign());
  const ended = await postCommand(first.base, created.body.token, endTurn('end-1', 0));
  assert.equal(ended.status, 200);
  assert.equal(ended.body.revision, 1);
  await first.stop();
  const second = await start(t, { persist: first.directory });
  const blue = await getView(second.base, created.body.token);
  assert.equal(blue.status, 200);
  assert.equal(blue.body.revision, 1);
  assert.equal(blue.body.yourTurn, false);
  const red = await getView(second.base, redTokenOf(created));
  assert.equal(red.body.you, 'red');
  assert.equal(red.body.yourTurn, true);
  const replay = await postCommand(second.base, created.body.token, endTurn('end-1', 0));
  assert.equal(replay.status, 200, 'the accepted command is remembered across the restart');
  assert.equal(replay.body.revision, 1);
});

test('a repeated command gets its first answer, and the same id with another command is a conflict', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign());
  assert.equal((await postCommand(base, created.body.token, endTurn('end-1', 0))).status, 200);
  const replay = await postCommand(base, created.body.token, endTurn('end-1', 0));
  assert.equal(replay.status, 200);
  assert.equal(replay.body.revision, 1);
  assert.equal((await getView(base, created.body.token)).body.revision, 1);
  const conflict = await postCommand(base, created.body.token, { commandId: 'end-1', revision: 1, command: { op: 'undo' } });
  assert.equal(conflict.status, 422, 'an unknown command is refused before its id is looked up');
  const other = await postCommand(base, created.body.token, { commandId: 'end-1', revision: 1, command: { op: 'stayUnit', unitId: 'none' } });
  assert.equal(other.status, 409);
  assert.equal(other.body.reason, 'conflict');
});

test('a command without an id, a revision or a command is a bad request', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign());
  for (const envelope of [{}, { commandId: 'a', revision: 0 }, { commandId: 1, revision: 0, command: { op: 'endTurn' } }]) {
    const refused = await postCommand(base, created.body.token, envelope);
    assert.equal(refused.status, 400);
    assert.equal(refused.body.reason, 'bad-request');
  }
});

test('a view hides an enemy unit that seat has not sighted', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign());
  const view = await getView(base, redTokenOf(created));
  assert.equal(view.status, 200);
  const keys = keysOf(view.body);
  assert.equal(keys.has('tiles'), false);
  assert.equal(keys.has('rng'), false);
  assert.equal(view.body.view.enemies.every((enemy) => enemy.spent === undefined), true);
  assert.equal(view.body.view.ownUnits.every((unit) => unit.owner === 'red'), true);
});

test("a computer opponent plays the turn and the next view is blue's again", { timeout: 120000 }, async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign({ opponent: 'computer', seed: 12 }));
  assert.equal(created.body.joinPath, null);
  const stream = await fetch(`${base}/match/events`, { headers: bearer(created.body.token) });
  assert.equal(stream.status, 200);
  assert.match(stream.headers.get('content-type'), /^text\/event-stream/);
  const ended = await postCommand(base, created.body.token, endTurn('end-1', 0));
  assert.equal(ended.status, 200);
  assert.equal(ended.body.yourTurn, true);
  assert.equal(ended.body.you, 'blue');
  assert.equal(ended.body.revision, 1);
  const events = await readEvents(stream, 3);
  assert.equal(events[0].type, 'view');
  assert.equal(events[0].seat.revision, 0);
  assert.equal(events[1].type, 'activity');
  assert.equal(events[1].who, 'computer');
  assert.equal(events[2].type, 'view');
  assert.equal(events[2].seat.yourTurn, true);
  const again = await getView(base, created.body.token);
  assert.equal(again.body.yourTurn, true);
  assert.equal(again.body.revision, 1);
});

test("the other seat's open stream gets the new view when a turn ends", { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign());
  const stream = await fetch(`${base}/match/events`, { headers: bearer(redTokenOf(created)) });
  assert.equal((await postCommand(base, created.body.token, endTurn('end-1', 0))).status, 200);
  const events = await readEvents(stream, 2);
  assert.equal(events[0].type, 'view');
  assert.equal(events[0].seat.yourTurn, false);
  assert.equal(events[1].type, 'view');
  assert.equal(events[1].seat.you, 'red');
  assert.equal(events[1].seat.yourTurn, true);
  assert.equal(events[1].seat.revision, 1);
});

test('a stream without a seat is refused', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const response = await fetch(`${base}/match/events`, { headers: bearer('not-a-seat') });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).reason, 'unauthorized');
});

test('an undo command is rejected', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign());
  const undone = await postCommand(base, created.body.token, { commandId: 'undo-1', revision: 0, command: { op: 'undo' } });
  assert.equal(undone.status, 422);
  assert.equal(undone.body.reason, 'rejected');
  assert.equal((await getView(base, created.body.token)).body.revision, 0);
});

test('a second match cannot read the first match with its own token', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const first = await postMatch(base, campaign({ seed: 11 }));
  const second = await postMatch(base, campaign({ seed: 29 }));
  assert.notEqual(first.body.matchId, second.body.matchId);
  const firstView = await getView(base, first.body.token);
  const secondView = await getView(base, second.body.token);
  assert.equal(firstView.status, 200);
  assert.equal(secondView.status, 200);
  assert.notEqual(JSON.stringify(firstView.body.view.ownCities), JSON.stringify(secondView.body.view.ownCities));
  assert.equal((await postCommand(base, first.body.token, endTurn('end-1', 0))).status, 200);
  assert.equal((await getView(base, second.body.token)).body.revision, 0);
});

test('the create after the match cap is refused, and a refused create does not use up the cap', { timeout: 60000 }, async (t) => {
  const { base } = await start(t, { vars: { MATCH_CAP: '1' } });
  assert.equal((await postMatch(base, campaign({ layout: 'moon' }))).status, 400);
  const first = await postMatch(base, campaign({ seed: 11 }));
  assert.equal(first.status, 201);
  const second = await postMatch(base, campaign({ seed: 12 }));
  assert.equal(second.status, 503);
  assert.equal(second.body.reason, 'full');
  assert.equal((await getView(base, first.body.token)).status, 200);
});

test("one human turn sends one notice, and its link holds that seat's token", { timeout: 60000 }, async (t) => {
  const relay = await startRelay(t);
  const { base } = await start(t, { vars: { MATCH_MAIL_URL: relay.url, MATCH_PUBLIC_URL: 'https://play.example/' } });
  const created = await postMatch(base, campaign());
  const redToken = redTokenOf(created);
  assert.equal((await saveEmail(base, redToken, 'red@example.com')).status, 200);
  const ended = await postCommand(base, created.body.token, endTurn('end-mail', 0));
  assert.equal(ended.status, 200);
  assert.equal((await postCommand(base, created.body.token, endTurn('end-mail', 0))).status, 200);
  // Blue's seat link is sent last, so every notice the turn caused has been asked for before it.
  assert.equal((await saveEmail(base, created.body.token, 'blue@example.com')).status, 200);
  await relay.received(3);
  await diagnosticLine(base, created.body.token, /seat mail handed to relay/);
  const turns = relay.sent.filter((notice) => notice.kind === 'turn');
  assert.equal(turns.length, 1, 'the repeated command sends no second notice');
  assert.equal(turns[0].to, 'red@example.com');
  assert.equal(turns[0].round, ended.body.view.round);
  assert.equal(turns[0].link, `https://play.example/play/#seat=${redToken}`);
  assert.equal(relay.sent.length, 3);
});

test('no turn notice is sent to a seat without an address, or for a computer seat', { timeout: 120000 }, async (t) => {
  const relay = await startRelay(t);
  const { base } = await start(t, { vars: { MATCH_MAIL_URL: relay.url } });
  const human = await postMatch(base, campaign());
  assert.equal((await postCommand(base, human.body.token, endTurn('end-blank', 0))).status, 200);
  const computer = await postMatch(base, campaign({ opponent: 'computer', email: 'blue@example.com', seed: 13 }));
  const ended = await postCommand(base, computer.body.token, endTurn('end-computer', 0));
  assert.equal(ended.status, 200);
  assert.equal(ended.body.yourTurn, true);
  // A later seat link marks the point by which any turn notice would have been asked for.
  assert.equal((await saveEmail(base, human.body.token, 'late@example.com')).status, 200);
  await relay.received(2);
  await diagnosticLine(base, human.body.token, /seat mail handed to relay/);
  assert.equal(relay.sent.filter((notice) => notice.kind === 'turn').length, 0);
  assert.equal(relay.sent.length, 2);
});

test('a seat link is mailed on create and on a newly saved address, with the public address', { timeout: 60000 }, async (t) => {
  const relay = await startRelay(t);
  const { base } = await start(t, { vars: { MATCH_MAIL_URL: relay.url, MATCH_PUBLIC_URL: 'https://play.example/' } });
  const created = await postMatch(base, campaign({ email: 'blue@example.com' }));
  const redToken = redTokenOf(created);
  await relay.received(1);
  await saveEmail(base, redToken, 'red@example.com');
  await relay.received(2);
  await saveEmail(base, redToken, 'red@example.com');
  await saveEmail(base, created.body.token, 'second@example.com');
  await relay.received(3);
  assert.equal(relay.sent.map((notice) => `${notice.kind} ${notice.to} ${notice.link}`).join('\n'), [
    `seat blue@example.com https://play.example/play/#seat=${created.body.token}`,
    `seat red@example.com https://play.example/play/#seat=${redToken}`,
    `seat second@example.com https://play.example/play/#seat=${created.body.token}`,
  ].join('\n'));
});

test('the sixth seat link to one address in a day is not sent', { timeout: 120000 }, async (t) => {
  const relay = await startRelay(t);
  const { base } = await start(t, { vars: { MATCH_MAIL_URL: relay.url } });
  let last;
  for (let seed = 21; seed <= 26; seed += 1) {
    last = await postMatch(base, campaign({ seed, email: 'Blue@example.com' }));
    assert.equal(last.status, 201);
    if (seed < 26) await relay.received(seed - 20);
  }
  const line = await diagnosticLine(base, last.body.token, /seat mail/);
  assert.match(line, /seat mail skipped, daily limit/);
  assert.equal(relay.sent.length, 5);
});

test('without a test relay, the seat link goes to the Cloudflare email binding', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign({ email: 'blue@example.com' }));
  assert.equal(created.status, 201);
  assert.match(await diagnosticLine(base, created.body.token, /seat mail/), /seat mail handed to relay/);
});

test('with no usable sender address, the match goes on and the seat link is recorded as skipped', { timeout: 60000 }, async (t) => {
  const { base } = await start(t, { vars: { MAIL_FROM: '' } });
  const created = await postMatch(base, campaign({ email: 'blue@example.com' }));
  assert.equal(created.status, 201);
  assert.match(await diagnosticLine(base, created.body.token, /seat mail/), /seat mail skipped, no mail relay/);
});

test('diagnostics show the seat its own lines, with the seat link and email shortened', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign({ email: 'blue@example.test' }));
  const token = created.body.token;
  const redToken = redTokenOf(created);
  const controller = new AbortController();
  await fetch(`${base}/match/events`, { headers: { ...bearer(token), 'x-empirata-connection': 'abc123' }, signal: controller.signal });
  await postCommand(base, token, endTurn('diag-end', 0));
  const report = await diagnostics(base, token);
  controller.abort();
  assert.equal(report.status, 200);
  const text = JSON.stringify(report.body);
  assert.match(text, /stream open number=1 client=abc123/);
  assert.match(text, /command endTurn accepted revision=1/);
  for (const secret of [token, redToken, 'blue@example.test']) assert.equal(text.includes(secret), false);
  assert.equal(report.body.dev, false);
  assert.equal(report.body.seat, 'blue');
  assert.equal(report.body.match, created.body.matchId);
  assert.equal(report.body.link, `#seat=${token.slice(0, 3)}...${token.slice(-3)}`);
  assert.equal(report.body.email, 'blu...est');
  assert.match(report.body.version, /^\d+\.\d+\.\d+$/);
  const red = await diagnostics(base, redToken);
  assert.equal(red.body.seat, 'red');
  assert.equal(JSON.stringify(red.body.entries).includes('command endTurn accepted'), false, "red does not see blue's lines");
  assert.equal((await fetch(`${base}/match/diagnostics`)).status, 401);
});

test('a closed stream is forgotten by the next event, and the command that found it still succeeds', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const created = await postMatch(base, campaign());
  const controller = new AbortController();
  const stream = await fetch(`${base}/match/events`, { headers: bearer(created.body.token), signal: controller.signal });
  await stream.body.getReader().read();
  controller.abort();
  assert.equal((await postCommand(base, created.body.token, endTurn('end-1', 0))).status, 200);
  assert.equal((await postCommand(base, redTokenOf(created), endTurn('end-2', 1))).status, 200);
  assert.match(await diagnosticLine(base, created.body.token, /stream close/), /stream close number=1 .* streams=0/);
});

test('a body over the size limit is refused', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const padded = await postMatch(base, campaign({ padding: 'x'.repeat(1_000_000) }));
  assert.equal(padded.status, 400);
  assert.equal(padded.body.reason, 'bad-request');
  assert.equal((await postMatch(base, campaign({ padding: 'x'.repeat(900_000) }))).status, 201);
});

test('the root opens the marked game page, whose website link goes to the public site', { timeout: 60000 }, async (t) => {
  const { base } = await start(t);
  const page = await (await fetch(`${base}/play/`)).text();
  assert.match(page, /<head><meta name="empirata-match-server" content="1"\/>/);
  assert.equal(page.match(/empirata-match-server/g).length, 1);
  assert.match(page, /<a [^>]*id="siteLink" href="https:\/\/empirata\.com\/"/);
  const root = await fetch(`${base}/`, { redirect: 'manual' });
  assert.equal(root.status, 302);
  assert.equal(root.headers.get('location'), '/play/');
  const bare = await fetch(`${base}/play`, { redirect: 'manual' });
  assert.equal(bare.status >= 300 && bare.status < 400, true, 'the game folder without its slash is sent to it with one');
  assert.equal(bare.headers.get('location'), '/play/');
  const css = await fetch(`${base}/styles.css`);
  assert.equal(css.status, 200);
  assert.doesNotMatch(await css.text(), /empirata-match-server/);
  assert.equal((await fetch(`${base}/no-such-file.txt`)).status, 404);
});
