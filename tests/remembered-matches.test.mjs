import test from 'node:test';
import assert from 'node:assert/strict';
import { REMEMBERED_MATCHES_CAP, REMEMBERED_MATCHES_KEY, forgetMatch, matchesLeft, readMatches, rememberMatch } from '../dist/multiplayer/remembered-matches.js';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
}

const seat = (overrides = {}) => ({ you: 'blue', opponent: 'computer', view: { round: 3 }, map: { layout: 'islands' }, ...overrides });
const tokens = storage => readMatches(storage).map(match => match.token);

test('a match is remembered with its side, opponent, map, round and time', () => {
  const storage = memoryStorage();
  assert.equal(rememberMatch(storage, 'secret', seat(), 1000), true);
  const [match] = readMatches(storage);
  const { id, ...facts } = match;
  assert.deepEqual(facts, { token: 'secret', you: 'blue', opponent: 'computer', layout: 'islands', round: 3, finished: false, seenAt: 1000 });
  assert.ok(id && !id.includes('secret'));
});

test('Red is not sent the map, and a finished match says so', () => {
  const storage = memoryStorage();
  rememberMatch(storage, 'r', seat({ you: 'red', opponent: 'human', map: null, final: {} }), 1);
  const [match] = readMatches(storage);
  assert.equal(match.layout, null);
  assert.equal(match.finished, true);
});

test('seeing a match again updates its one entry and keeps its id', () => {
  const storage = memoryStorage();
  rememberMatch(storage, 'a', seat(), 1);
  const { id } = readMatches(storage)[0];
  rememberMatch(storage, 'a', seat({ view: { round: 9 } }), 2);
  const all = readMatches(storage);
  assert.equal(all.length, 1);
  assert.equal(all[0].id, id);
  assert.equal(all[0].round, 9);
});

test('the list leaves out the match being played and puts the last seen first', () => {
  const storage = memoryStorage();
  rememberMatch(storage, 'old', seat(), 1);
  rememberMatch(storage, 'new', seat(), 3);
  rememberMatch(storage, 'playing', seat(), 4);
  assert.deepEqual(matchesLeft(readMatches(storage), 'playing').map(match => match.token), ['new', 'old']);
  assert.deepEqual(matchesLeft(readMatches(storage), null).map(match => match.token), ['playing', 'new', 'old']);
});

test('a forgotten match is gone and the others stay', () => {
  const storage = memoryStorage();
  rememberMatch(storage, 'a', seat(), 1);
  rememberMatch(storage, 'b', seat(), 2);
  forgetMatch(storage, 'a');
  assert.deepEqual(tokens(storage), ['b']);
});

test('past the limit the oldest finished match drops first, then the oldest', () => {
  const storage = memoryStorage();
  for (let i = 0; i < REMEMBERED_MATCHES_CAP; i++) rememberMatch(storage, `m${i}`, seat(i === 5 ? { final: {} } : {}), i);
  assert.equal(tokens(storage).length, REMEMBERED_MATCHES_CAP);
  rememberMatch(storage, 'x', seat(), 1000);
  assert.ok(!tokens(storage).includes('m5'));
  assert.ok(tokens(storage).includes('m0'));
  rememberMatch(storage, 'y', seat(), 1001);
  assert.ok(!tokens(storage).includes('m0'));
  assert.equal(tokens(storage).length, REMEMBERED_MATCHES_CAP);
});

test('a finished match just seen is not the one dropped to make room for itself', () => {
  const storage = memoryStorage();
  for (let i = 0; i < REMEMBERED_MATCHES_CAP; i++) rememberMatch(storage, `m${i}`, seat(), i);
  rememberMatch(storage, 'won', seat({ final: {} }), 1000);
  assert.ok(tokens(storage).includes('won'));
  assert.ok(!tokens(storage).includes('m0'));
});

test('damaged text, damaged entries and refused storage do no harm', () => {
  for (const text of ['{', 'null', '{"a":1}', '"x"']) assert.deepEqual(readMatches(memoryStorage({ [REMEMBERED_MATCHES_KEY]: text })), []);
  const storage = memoryStorage();
  rememberMatch(storage, 'good', seat(), 1);
  const good = readMatches(storage)[0];
  const mixed = [good, null, { ...good, round: 'many' }, { ...good, you: 'green' }, { ...good, token: '' }, { ...good, layout: 'moon' }, { ...good, seenAt: null }, { ...good, seenAt: 1e300 }];
  assert.deepEqual(readMatches(memoryStorage({ [REMEMBERED_MATCHES_KEY]: JSON.stringify(mixed) })), [good]);
  const refusing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() {} };
  assert.deepEqual(readMatches(refusing), []);
  assert.equal(rememberMatch(refusing, 'a', seat(), 1), false);
  assert.doesNotThrow(() => forgetMatch(refusing, 'a'));
  assert.equal(rememberMatch(null, 'a', seat(), 1), false);
  assert.deepEqual(readMatches(null), []);
});
