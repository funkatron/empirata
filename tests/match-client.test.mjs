import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { listen } from '../scripts/multiplayer-match-server.mjs';
import {
  clearSeatToken,
  createMatch,
  openEvents,
  postCommand,
  readInviteLink,
  readSeatToken,
  storeInviteLink,
} from '../dist/multiplayer/multiplayer-match-client.js';
import { attachLiveMatch } from '../dist/multiplayer/multiplayer-match-page.js';
import { REMEMBERED_MATCHES_CAP } from '../dist/multiplayer/remembered-matches.js';

let chain = Promise.resolve();

function serial(name, options, fn) {
  let testOptions = {};
  let body = options;
  if (typeof options !== 'function') {
    testOptions = options;
    body = fn;
  }
  test(name, testOptions, async (t) => {
    const previous = chain;
    let release;
    chain = new Promise((resolve) => { release = resolve; });
    await previous;
    try {
      await body(t);
    } finally {
      release();
    }
  });
}

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
}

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

function seat(revision, yourTurn, active) {
  return {
    revision,
    you: 'blue',
    yourTurn,
    opponent: 'human',
    resignOffer: false,
    view: {
      round: 1,
      active,
      width: 1,
      height: 1,
      ownCities: [],
      ownUnits: [],
      enemies: [],
      cells: [],
      events: [],
    },
    orderPaths: [],
  };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function idleEvents() {
  const stream = new ReadableStream();
  return new Response(stream, {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
  });
}

async function start(t) {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-match-client-'));
  const server = await listen({ directory, port: 0, dev: false });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  return `http://127.0.0.1:${address.port}`;
}

async function waitFor(check) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('timed out');
}

serial('a hash token is stored and the hash is removed', () => {
  const location = { hash: '#seat=red-seat', pathname: '/empirata/', search: '', origin: 'http://127.0.0.1' };
  globalThis.location = location;
  globalThis.sessionStorage = memoryStorage();
  globalThis.history = {
    replaceState(_state, _title, path) {
      location.hash = '';
      location.pathname = String(path);
    },
  };
  assert.equal(readSeatToken(), 'red-seat');
  assert.equal(globalThis.sessionStorage.getItem('empirata.seat'), 'red-seat');
  assert.equal(location.hash, '');
  assert.equal(readSeatToken(), 'red-seat');
  clearSeatToken();
  assert.equal(readSeatToken(), null);
});

serial('a command request carries the bearer token and not the token in the URL', async (t) => {
  const base = await start(t);
  const real = globalThis.fetch;
  const seen = [];
  globalThis.location = { origin: base, hash: '', pathname: '/', search: '' };
  globalThis.sessionStorage = memoryStorage();
  globalThis.fetch = async (input, init) => {
    seen.push({ url: String(input), init });
    return real(input, init);
  };
  try {
    const created = await createMatch(campaign());
    const seatView = await postCommand(created.token, {
      commandId: 'end-1',
      revision: 0,
      command: { op: 'endTurn' },
    });
    const posted = seen.find((entry) => entry.url.includes('/match/commands'));
    assert.ok(posted);
    assert.equal(posted.url.includes(created.token), false);
    assert.equal(new Headers(posted.init.headers).get('authorization'), `Bearer ${created.token}`);
    assert.equal(seatView.revision, 1);
  } finally {
    globalThis.fetch = real;
  }
});

serial("the event stream reports the computer moving and then blue's view", { timeout: 60_000 }, async (t) => {
  const base = await start(t);
  const real = globalThis.fetch;
  globalThis.location = { origin: base, hash: '', pathname: '/', search: '' };
  globalThis.sessionStorage = memoryStorage();
  let opened = false;
  globalThis.fetch = async (input, init) => {
    const response = await real(input, init);
    if (String(input).includes('/match/events')) opened = true;
    return response;
  };
  const events = [];
  let stop = () => undefined;
  try {
    const created = await createMatch(campaign({ opponent: 'computer', seed: 12 }));
    stop = openEvents(created.token, (event) => { events.push(event); });
    await waitFor(() => opened && events.length === 1);
    await postCommand(created.token, {
      commandId: 'end-computer',
      revision: 0,
      command: { op: 'endTurn' },
    });
    await waitFor(() => events.length >= 3);
    assert.equal(events[0].seat.revision, 0);
    assert.deepEqual(events[1], { type: 'activity', who: 'computer' });
    assert.equal(events[2].type, 'view');
    assert.equal(events[2].seat.you, 'blue');
    assert.equal(events[2].seat.yourTurn, true);
  } finally {
    stop();
    globalThis.fetch = real;
  }
});

serial('on HTTP a stale command loads the current seat once and is not sent again', async (t) => {
  t.mock.method(globalThis.crypto, 'randomUUID', () => {
    throw new Error('randomUUID requires a secure context');
  });
  const real = globalThis.fetch;
  const posts = [];
  let views = 0;
  globalThis.location = { origin: 'http://match.test', hash: '', pathname: '/', search: '' };
  globalThis.sessionStorage = memoryStorage({ 'empirata.seat': 'blue-seat' });
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (!url.startsWith('http://match.test')) return real(input, init);
    if (url.endsWith('/match/health')) return jsonResponse({ ok: true });
    if (url.endsWith('/match/view')) {
      views += 1;
      if (views === 1) return jsonResponse(seat(0, true, 'blue'));
      return jsonResponse(seat(2, false, 'red'));
    }
    if (url.endsWith('/match/events')) return idleEvents();
    if (url.endsWith('/match/commands')) {
      posts.push(JSON.parse(init.body));
      assert.equal(new Headers(init.headers).get('authorization'), 'Bearer blue-seat');
      assert.equal(url.includes('blue-seat'), false);
      return jsonResponse({ reason: 'stale' }, 409);
    }
    throw new Error(url);
  };
  try {
    const notes = [];
    let handle;
    handle = await attachLiveMatch(() => {
      if (!handle) return;
      const note = handle.takeNote();
      if (note) notes.push(note);
    });
    assert.ok(handle);
    assert.equal(handle.status().yourTurn, true);
    await handle.command({ op: 'endTurn' });
    assert.equal(posts.length, 1);
    assert.match(posts[0].commandId, /^[a-f0-9]{32}$/);
    assert.equal(posts[0].revision, 0);
    assert.equal(posts[0].command.op, 'endTurn');
    assert.equal(handle.status().yourTurn, false);
    assert.equal(handle.status().statusText, 'Waiting for Red');
    assert.deepEqual(notes, ['That command was out of date. The map has been refreshed.']);
  } finally {
    globalThis.fetch = real;
  }
});

serial('a waiting player catches up on foreground and reconnects after a server restart', { timeout: 15_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-reconnect-'));
  let server = await listen({ directory, port: 0, dev: true, log: () => {} });
  const port = server.address().port;
  const page = Object.assign(new EventTarget(), { hidden: false });
  const close = () => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });
  globalThis.location = { origin: `http://127.0.0.1:${port}`, hash: '', pathname: '/', search: '' };
  globalThis.sessionStorage = memoryStorage();
  const created = await createMatch(campaign());
  const redToken = created.joinPath.slice('/#seat='.length);
  const snapshots = [];
  globalThis.document = page;
  const stop = openEvents(redToken, event => {
    if (event.type === 'view') snapshots.push(event.seat);
  });
  try {
    await waitFor(() => snapshots.length === 1);
    assert.equal(snapshots[0].yourTurn, false);

    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    await postCommand(created.token, { commandId: 'handoff', revision: 0, command: { op: 'endTurn' } });
    assert.equal(snapshots.length, 1);

    page.hidden = false;
    page.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => snapshots.length === 2);
    assert.equal(snapshots[1].yourTurn, true);
    assert.equal(snapshots[1].revision, 1);

    await close();
    server = await listen({ directory, port, dev: true, log: () => {} });
    await waitFor(() => snapshots.length === 3);
    assert.deepEqual(snapshots[2], snapshots[1]);
  } finally {
    stop();
    delete globalThis.document;
    if (server.listening) await close();
  }
});

serial('a second command while one is open is ignored', async () => {
  const real = globalThis.fetch;
  let posts = 0;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  globalThis.location = { origin: 'http://match.test', hash: '', pathname: '/', search: '' };
  globalThis.sessionStorage = memoryStorage({ 'empirata.seat': 'blue-seat' });
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (!url.startsWith('http://match.test')) return real(input, init);
    if (url.endsWith('/match/health')) return jsonResponse({ ok: true });
    if (url.endsWith('/match/view')) return jsonResponse(seat(0, true, 'blue'));
    if (url.endsWith('/match/events')) return idleEvents();
    if (url.endsWith('/match/commands')) {
      posts += 1;
      await gate;
      return jsonResponse(seat(1, false, 'red'));
    }
    throw new Error(url);
  };
  try {
    const handle = await attachLiveMatch(() => undefined);
    assert.ok(handle);
    const first = handle.command({ op: 'endTurn' });
    const second = handle.command({ op: 'endTurn' });
    await second;
    release();
    await first;
    assert.equal(posts, 1);
  } finally {
    globalThis.fetch = real;
  }
});

serial('a silent event stream is dropped and opened again', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const real = globalThis.fetch;
  globalThis.location = { origin: 'http://match.test', hash: '', pathname: '/', search: '' };
  let opens = 0;
  globalThis.fetch = async (_input, init) => {
    opens += 1;
    return new Response(new ReadableStream({
      start(controller) {
        init.signal.addEventListener('abort', () => controller.error(new Error('aborted')));
      },
    }));
  };
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  let stop = () => undefined;
  try {
    stop = openEvents('silent-seat', () => undefined);
    await settle();
    t.mock.timers.tick(39_999);
    await settle();
    assert.equal(opens, 1);
    t.mock.timers.tick(1);
    await settle();
    t.mock.timers.tick(500);
    await settle();
    assert.equal(opens, 2);
  } finally {
    stop();
    globalThis.fetch = real;
  }
});

serial('without a seat link or the server mark, the page makes no health probe', async () => {
  const real = globalThis.fetch;
  const urls = [];
  globalThis.location = { origin: 'http://static.test', hash: '', pathname: '/', search: '' };
  globalThis.sessionStorage = memoryStorage();
  globalThis.document = { querySelector: () => null };
  globalThis.fetch = async (input) => { urls.push(String(input)); return jsonResponse({ ok: true }); };
  try {
    assert.equal(await attachLiveMatch(() => undefined), null);
    assert.deepEqual(urls, []);
  } finally {
    globalThis.fetch = real;
    delete globalThis.document;
  }
});

serial('with the server mark and no seat link, the page probes health and joins the lobby', async () => {
  const real = globalThis.fetch;
  const urls = [];
  globalThis.location = { origin: 'http://match.test', hash: '', pathname: '/', search: '' };
  globalThis.sessionStorage = memoryStorage();
  globalThis.document = { querySelector: (selector) => (selector.includes('empirata-match-server') ? {} : null) };
  globalThis.fetch = async (input) => {
    const url = String(input);
    urls.push(url);
    if (url.endsWith('/match/health')) return jsonResponse({ ok: true });
    throw new Error(url);
  };
  try {
    assert.ok(await attachLiveMatch(() => undefined));
    assert.ok(urls.some((url) => url.endsWith('/match/health')));
  } finally {
    globalThis.fetch = real;
    delete globalThis.document;
  }
});

test('the link for Red is kept with the seat it belongs to, and a refusing device keeps nothing', () => {
  const storage = memoryStorage();
  assert.equal(storeInviteLink('blue-1', 'http://match.test/#seat=red-1', storage), true);
  assert.equal(readInviteLink('blue-1', storage), 'http://match.test/#seat=red-1');
  assert.equal(readInviteLink('blue-2', storage), null, 'another seat does not see it');
  assert.equal(readInviteLink('blue-1', memoryStorage({ 'empirata.inviteLink': '{not json' })), null);
  assert.equal(readInviteLink('blue-1', memoryStorage({ 'empirata.inviteLink': '{"seat":"blue-1","link":7}' })), null);
  const refusing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(storeInviteLink('blue-1', 'x', refusing), false);
  assert.equal(readInviteLink('blue-1', refusing), null);
  assert.equal(storeInviteLink('blue-1', 'x', null), false);
});

test('each match made on this device keeps its own link for Red', () => {
  const storage = memoryStorage();
  storeInviteLink('blue-1', 'link-1', storage);
  storeInviteLink('blue-2', 'link-2', storage);
  assert.equal(readInviteLink('blue-1', storage), 'link-1');
  assert.equal(readInviteLink('blue-2', storage), 'link-2');
});

test('a link for Red stored before 0.13.60 is still read, and stays when another is added', () => {
  const storage = memoryStorage({ 'empirata.inviteLink': JSON.stringify({ seat: 'old', link: 'old-link' }) });
  assert.equal(readInviteLink('old', storage), 'old-link');
  storeInviteLink('new', 'new-link', storage);
  assert.equal(readInviteLink('old', storage), 'old-link');
  assert.equal(readInviteLink('new', storage), 'new-link');
});

test('damaged links for Red are passed over, and the list of them stays as short as the list of matches', () => {
  const mixed = [null, 7, { seat: 'a' }, { seat: 'a', link: 7 }, { seat: 'good', link: 'good-link' }];
  const storage = memoryStorage({ 'empirata.inviteLink': JSON.stringify(mixed) });
  assert.equal(readInviteLink('a', storage), null);
  assert.equal(readInviteLink('good', storage), 'good-link');
  for (let i = 0; i < REMEMBERED_MATCHES_CAP; i++) storeInviteLink(`seat-${i}`, `link-${i}`, storage);
  assert.equal(readInviteLink('good', storage), null, 'the oldest link makes room');
  assert.equal(readInviteLink('seat-0', storage), 'link-0');
  assert.equal(JSON.parse(storage.getItem('empirata.inviteLink')).length, REMEMBERED_MATCHES_CAP);
});

serial('a match for two players hands the page the link for Red once, and keeps it for this seat', { timeout: 15_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-invite-'));
  const server = await listen({ directory, port: 0, dev: true, log: () => {} });
  const origin = `http://127.0.0.1:${server.address().port}`;
  globalThis.location = { origin, hash: '', pathname: '/', search: '' };
  globalThis.sessionStorage = memoryStorage();
  globalThis.document = Object.assign(new EventTarget(), {
    hidden: false,
    querySelector: (selector) => (selector.includes('empirata-match-server') ? {} : null),
  });
  const handles = [];
  try {
    globalThis.localStorage = memoryStorage();
    const live = await attachLiveMatch(() => undefined);
    handles.push(live);
    assert.equal(live.inviteLink(), null, 'no seat, no link');
    await live.begin(campaign());
    const link = live.takeInvite();
    assert.match(link, new RegExp(`^${origin}/#seat=.+`));
    assert.equal(live.takeInvite(), null, 'the sheet opens once');
    assert.equal(live.inviteLink(), link);
    assert.notEqual(link, live.seatLink(), 'Red gets a different seat');
    assert.match(globalThis.localStorage.getItem('empirata.inviteLink'), /"link"/);
    assert.equal(live.takeNote(), null, 'the sheet replaces the old status-line link');
    live.leave();
    assert.equal(live.inviteLink(), null, 'without a seat the link is not shown');

    // Against the computer there is no one to invite.
    await live.begin(campaign({ opponent: 'computer' }));
    assert.equal(live.takeInvite(), null);
    assert.equal(live.inviteLink(), null);
    live.leave();

    // A device that will not store it still shows it for this page, and says it will not last.
    globalThis.localStorage = { getItem() { return null; }, setItem() { throw new Error('denied'); } };
    await live.begin(campaign());
    assert.ok(live.takeInvite());
    assert.ok(live.inviteLink());
    assert.match(live.takeNote(), /Red/);
    live.leave();
  } finally {
    for (const handle of handles) handle.leave();
    delete globalThis.document;
    delete globalThis.localStorage;
    await new Promise((resolve) => server.close(resolve));
  }
});

/** A match server with two known seats, on a device that keeps what it is given. `gone` seats answer 401; `down` answers nothing. */
function fakeMatches() {
  const state = { gone: new Set(), down: false, final: new Set(), streams: 0, views: null, command: null };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith('/match/health')) return jsonResponse({ ok: true });
    if (state.down) throw new TypeError('network');
    const token = new Headers(init.headers).get('authorization').slice('Bearer '.length);
    if (state.gone.has(token)) return jsonResponse({ reason: 'unknown seat' }, 401);
    if (url.endsWith('/match/events')) {
      state.streams += 1;
      init.signal.addEventListener('abort', () => { state.streams -= 1; });
      return idleEvents();
    }
    if (url.endsWith('/match/commands')) return state.command;
    const view = seat(0, true, 'blue');
    if (url.endsWith('/match/view')) await state.views;
    if (url.endsWith('/match/view')) return jsonResponse({ ...view, view: { ...view.view, round: token === 'seat-a' ? 4 : 7 }, ...(state.final.has(token) ? { final: {} } : {}) });
    throw new Error(url);
  };
  globalThis.document = { querySelector: () => ({}) , addEventListener() {} };
  globalThis.localStorage = memoryStorage();
  const handles = [];
  return {
    state,
    /** A page load at `hash`, in a tab with no memory of its own. */
    async load(hash = '') {
      const location = { origin: 'http://match.test', hash, pathname: '/', search: '' };
      globalThis.location = location;
      globalThis.history = { replaceState() { location.hash = ''; } };
      globalThis.sessionStorage = memoryStorage();
      const live = await attachLiveMatch(() => {});
      handles.push(live);
      return live;
    },
    restore() {
      for (const handle of handles) handle.leave();
      globalThis.fetch = realFetch;
      delete globalThis.document;
      delete globalThis.localStorage;
      delete globalThis.history;
    },
  };
}

const rounds = live => live.matchesLeft().map(match => match.round);

serial('a match that was left is listed, without its seat token, and opens again', async () => {
  const matches = fakeMatches();
  try {
    const live = await matches.load('#seat=seat-a');
    assert.deepEqual(rounds(live), [], 'the match being played is not listed');
    assert.equal(live.remembered(), true);
    live.leave();
    assert.deepEqual(rounds(live), [4]);
    assert.ok(!JSON.stringify(live.matchesLeft()).includes('seat-a'), 'the list hands out no seat token');
    await live.openLeft(live.matchesLeft()[0].id);
    assert.equal(live.status().view.round, 4);
    assert.deepEqual(rounds(live), []);
    assert.equal(readSeatToken(), 'seat-a');
  } finally {
    matches.restore();
  }
});

serial('a match replaced by another seat link is listed, also when the link loads a new page', async () => {
  const matches = fakeMatches();
  try {
    (await matches.load('#seat=seat-a'));
    const live = await matches.load('#seat=seat-b');
    assert.equal(live.status().view.round, 7);
    assert.deepEqual(rounds(live), [4]);
  } finally {
    matches.restore();
  }
});

serial('opening a listed match from another one shows no seat in between, and lists the other', async () => {
  const matches = fakeMatches();
  try {
    await matches.load('#seat=seat-a');
    const location = { origin: 'http://match.test', hash: '#seat=seat-b', pathname: '/', search: '' };
    globalThis.location = location;
    globalThis.history = { replaceState() { location.hash = ''; } };
    const shown = [];
    let live;
    live = await attachLiveMatch(() => { if (live) shown.push(live.holdsSeat()); });
    await live.openLeft(live.matchesLeft()[0].id);
    assert.equal(shown[0], false, 'the page hears that the first match is over before the next one opens');
    assert.equal(live.status().view.round, 4);
    assert.deepEqual(rounds(live), [7]);
    live.leave();
  } finally {
    matches.restore();
  }
});

serial('a listed match the server no longer has is taken off the list, and no seat is held', async () => {
  const matches = fakeMatches();
  try {
    const live = await matches.load('#seat=seat-a');
    live.leave();
    matches.state.gone.add('seat-a');
    await live.openLeft(live.matchesLeft()[0].id);
    assert.equal(live.holdsSeat(), false);
    assert.deepEqual(rounds(live), []);
    assert.equal(live.takeNote(), 'The server no longer has that match. It was removed from your list.');
    assert.equal(readSeatToken(), null);
  } finally {
    matches.restore();
  }
});

serial('a listed match is kept while the server does not answer', async () => {
  const matches = fakeMatches();
  try {
    const live = await matches.load('#seat=seat-a');
    live.leave();
    matches.state.down = true;
    await live.openLeft(live.matchesLeft()[0].id);
    assert.equal(live.holdsSeat(), true);
    assert.equal(live.takeNote(), 'The match server is not answering.');
    live.leave();
    assert.deepEqual(rounds(live), [4]);
  } finally {
    matches.restore();
  }
});

serial('a removed match is off this device; a link that never loaded is never listed', async () => {
  const matches = fakeMatches();
  try {
    const live = await matches.load('#seat=seat-a');
    live.leave();
    live.removeLeft(live.matchesLeft()[0].id);
    assert.deepEqual(rounds(live), []);
    assert.ok(!(globalThis.localStorage.getItem('empirata.matches') ?? '').includes('seat-a'));
    matches.state.gone.add('bad');
    const bad = await matches.load('#seat=bad');
    assert.equal(bad.remembered(), false);
    bad.leave();
    assert.deepEqual(rounds(bad), []);
  } finally {
    matches.restore();
  }
});

serial('a finished match is listed as finished', async () => {
  const matches = fakeMatches();
  try {
    matches.state.final.add('seat-a');
    const live = await matches.load('#seat=seat-a');
    live.leave();
    assert.equal(live.matchesLeft()[0].finished, true);
  } finally {
    matches.restore();
  }
});

serial('removing a match erases its seat and its link for Red wherever the device kept them', async () => {
  const matches = fakeMatches();
  try {
    const live = await matches.load('#seat=seat-a');
    storeInviteLink('seat-a', 'http://match.test/play/#seat=red-a');
    live.leave();
    // Another tab took this seat last, so a new tab would return to it.
    globalThis.localStorage.setItem('empirata.lastSeat', 'seat-a');
    storeInviteLink('seat-c', 'link-c');
    live.removeLeft(live.matchesLeft()[0].id);
    assert.equal(readInviteLink('seat-c'), 'link-c', 'the link of another match stays');
    for (const key of ['empirata.matches', 'empirata.lastSeat', 'empirata.inviteLink']) {
      assert.doesNotMatch(globalThis.localStorage.getItem(key) ?? '', /seat-a|red-a/, key);
    }
    storeInviteLink('seat-b', 'http://match.test/play/#seat=red-b');
    globalThis.localStorage.setItem('empirata.lastSeat', 'seat-b');
    live.removeLeft('no such match');
    assert.equal(readInviteLink('seat-b'), 'http://match.test/play/#seat=red-b', 'another match keeps its own');
    assert.equal(globalThis.localStorage.getItem('empirata.lastSeat'), 'seat-b');
  } finally {
    matches.restore();
  }
});

serial('a match opened twice while it loads keeps one connection, and none after leaving', async () => {
  const matches = fakeMatches();
  try {
    const live = await matches.load('#seat=seat-a');
    live.leave();
    await waitFor(() => matches.state.streams === 0);
    let answer;
    matches.state.views = new Promise((resolve) => { answer = resolve; });
    const { id } = live.matchesLeft()[0];
    const first = live.openLeft(id);
    live.leave();
    const second = live.openLeft(id);
    answer();
    await Promise.all([first, second]);
    await waitFor(() => matches.state.streams > 0);
    assert.equal(matches.state.streams, 1);
    live.leave();
    await waitFor(() => matches.state.streams === 0);
  } finally {
    matches.restore();
  }
});

serial('a command still on its way in one match neither blocks nor reports in the next', async () => {
  const matches = fakeMatches();
  try {
    await matches.load('#seat=seat-a');
    const live = await matches.load('#seat=seat-b');
    let answer;
    matches.state.command = new Promise((resolve) => { answer = resolve; });
    const sent = live.command({ op: 'endTurn' });
    await live.openLeft(live.matchesLeft()[0].id);
    matches.state.command = Promise.resolve(jsonResponse({ reason: 'rejected' }, 422));
    await live.command({ op: 'endTurn' });
    assert.equal(live.takeNote(), 'The match refused that command.', 'the next match takes its own command');
    answer(jsonResponse({ reason: 'rejected' }, 422));
    await sent;
    assert.equal(live.takeNote(), null, 'the answer for the match that was left is not shown here');
    assert.equal(live.commandNotice(), null);
  } finally {
    matches.restore();
  }
});

serial('a seat link pasted into an open match ends that match on the page before the next one opens', async () => {
  const matches = fakeMatches();
  const realAdd = globalThis.addEventListener;
  const listeners = [];
  globalThis.addEventListener = (type, listener) => { if (type === 'hashchange') listeners.push(listener); };
  try {
    await matches.load('#seat=seat-a');
    listeners.length = 0;
    const shown = [];
    let live;
    live = await attachLiveMatch(() => { if (live) shown.push(live.holdsSeat()); });
    globalThis.location.hash = '#seat=seat-b';
    listeners[0]();
    await waitFor(() => live.status()?.view.round === 7);
    assert.equal(shown[0], false);
    assert.equal(readSeatToken(), 'seat-b');
    assert.deepEqual(rounds(live), [4]);
    live.leave();
  } finally {
    globalThis.addEventListener = realAdd;
    matches.restore();
  }
});
