import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCommand,
  createSession,
  rememberEmail,
  sessionFromStored,
  storedFromSession,
  viewSession,
} from '../dist/multiplayer/multiplayer-match-session.js';

function request(opponent, email = null) {
  return {
    layout: 'islands',
    algorithm: 'organic-v1',
    density: 'sparse',
    seed: 11,
    opponent,
    grade: 1,
    email,
  };
}

test('a match request for an Ellipse map is refused: the generator was retired from play', () => {
  const tokens = { blue: 'blue-seat', red: 'red-seat' };
  assert.throws(() => createSession('match-ellipse', { ...request('human'), algorithm: 'ellipse-v1' }, tokens), /Invalid match request/);
  assert.doesNotThrow(() => createSession('match-organic', request('human'), tokens));
});

function humanMatch(email = null) {
  const tokens = { blue: 'blue-seat', red: 'red-seat' };
  const { session, created } = createSession('match-1', request('human', email), tokens);
  return { session, tokens, created };
}

function computerMatch(email = null) {
  const tokens = { blue: 'blue-seat', red: null };
  const { session, created } = createSession('match-1', request('computer', email), tokens);
  return { session, tokens, created };
}

function unitPositions(session) {
  return session.game.units.map(unit => ({
    id: unit.id,
    owner: unit.owner,
    x: unit.position.x,
    y: unit.position.y,
    spent: unit.spent,
  }));
}

function placeArmy(session, owner) {
  const city = session.game.cities.find(candidate => candidate.owner === owner);
  assert.ok(city, `${owner} should own a city`);
  const unit = {
    id: `${owner}-army`,
    owner,
    kind: 'army',
    position: { x: city.position.x, y: city.position.y },
    damage: 0,
    spent: 0,
    fuel: null,
    order: { kind: 'none' },
    aboard: null,
  };
  session.game.units.push(unit);
  return unit;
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

test("a red command on blue's turn is rejected and the revision stays", () => {
  const { session, tokens } = humanMatch();
  const before = unitPositions(session);
  const result = applyCommand(session, tokens.red, {
    commandId: 'red-end',
    revision: 0,
    command: { op: 'endTurn' },
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'rejected');
  assert.equal(session.revision, 0);
  assert.equal(session.game.active, 'blue');
  assert.deepEqual(unitPositions(session), before);
});

test('blue cannot move a unit red owns', () => {
  const { session, tokens } = humanMatch();
  const unit = placeArmy(session, 'red');
  const before = unitPositions(session);
  const result = applyCommand(session, tokens.blue, {
    commandId: 'take-red',
    revision: 0,
    command: {
      op: 'moveUnit',
      unitId: unit.id,
      to: { x: unit.position.x + 1, y: unit.position.y },
      protectedCargo: [],
    },
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'rejected');
  assert.equal(session.revision, 0);
  assert.deepEqual(unitPositions(session), before);
});

test("blue endTurn against a human red makes red active, and red's move is accepted", () => {
  const { session, tokens } = humanMatch();
  const ended = applyCommand(session, tokens.blue, {
    commandId: 'end-blue',
    revision: 0,
    command: { op: 'endTurn' },
  });
  assert.equal(ended.ok, true);
  assert.equal(session.revision, 1);
  assert.equal(session.game.active, 'red');
  assert.equal(ended.seat.yourTurn, false);
  assert.equal(viewSession(session, tokens.red).yourTurn, true);

  const unit = placeArmy(session, 'red');
  const stayed = applyCommand(session, tokens.red, {
    commandId: 'red-stay',
    revision: 1,
    command: { op: 'stayUnit', unitId: unit.id },
  });
  assert.equal(stayed.ok, true);
  assert.equal(session.revision, 2);
  assert.equal(session.game.units.find(candidate => candidate.id === unit.id).spent > 0, true);
});

test('blue endTurn against a computer runs that seat and returns the turn to blue', { timeout: 120000 }, () => {
  const { session, tokens } = computerMatch();
  let activeWhenAnnounced = null;
  const ended = applyCommand(session, tokens.blue, {
    commandId: 'end-blue',
    revision: 0,
    command: { op: 'endTurn' },
  }, {
    onActivity(_activity, game) { activeWhenAnnounced = game.active; },
  });
  assert.equal(ended.ok, true);
  assert.equal(ended.activity, 'computer');
  assert.equal(activeWhenAnnounced, 'red');
  assert.equal(session.revision, 1);
  assert.equal(session.game.active, 'blue');
  assert.equal(ended.seat.yourTurn, true);
  assert.equal(ended.seat.you, 'blue');
});

test('the same command id and body returns the stored view and does not change the revision', () => {
  const { session, tokens } = humanMatch();
  const unit = placeArmy(session, 'blue');
  const envelope = {
    commandId: 'stay-once',
    revision: 0,
    command: { op: 'stayUnit', unitId: unit.id },
  };
  const first = applyCommand(session, tokens.blue, envelope);
  assert.equal(first.ok, true);
  const revision = session.revision;
  const spent = session.game.units.find(candidate => candidate.id === unit.id).spent;
  const second = applyCommand(session, tokens.blue, envelope);
  assert.equal(second.ok, true);
  assert.deepEqual(second.seat, first.seat);
  assert.equal(second.notice, null);
  assert.deepEqual(second.changed, []);
  assert.equal(session.revision, revision);
  assert.equal(session.game.units.find(candidate => candidate.id === unit.id).spent, spent);
  const restored = sessionFromStored(session.id, storedFromSession(session));
  assert.equal(restored.revision, session.revision);
  assert.equal(restored.accepted.get('stay-once').body, session.accepted.get('stay-once').body);
  restored.game.units.find(candidate => candidate.id === unit.id).spent = 99;
  assert.equal(session.game.units.find(candidate => candidate.id === unit.id).spent, spent);
});

test('the same command id with a different body conflicts', () => {
  const { session, tokens } = humanMatch();
  const unit = placeArmy(session, 'blue');
  const first = applyCommand(session, tokens.blue, {
    commandId: 'same-id',
    revision: 0,
    command: { op: 'stayUnit', unitId: unit.id },
  });
  assert.equal(first.ok, true);
  const revision = session.revision;
  const active = session.game.active;
  const conflict = applyCommand(session, tokens.blue, {
    commandId: 'same-id',
    revision,
    command: { op: 'endTurn' },
  });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.reason, 'conflict');
  assert.equal(session.revision, revision);
  assert.equal(session.game.active, active);
});

test('a stale revision is rejected and the game is unchanged', () => {
  const { session, tokens } = humanMatch();
  const before = unitPositions(session);
  const result = applyCommand(session, tokens.blue, {
    commandId: 'stale-end',
    revision: 4,
    command: { op: 'endTurn' },
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'stale');
  assert.equal(session.revision, 0);
  assert.equal(session.game.active, 'blue');
  assert.deepEqual(unitPositions(session), before);
});

test("red's view has no tiles, no rng, and no enemy unit outside red's sightings", () => {
  const { session, tokens } = humanMatch();
  placeArmy(session, 'blue');
  const view = viewSession(session, tokens.red);
  assert.ok(view);
  const keys = keysOf(view);
  assert.equal(keys.has('tiles'), false);
  assert.equal(keys.has('rng'), false);
  assert.equal(view.map, null, 'red is not sent the map recipe: its seed would show the whole starting map');
  assert.equal(keys.has('seed'), false);
  assert.equal(view.view.ownUnits.every(unit => unit.owner === 'red'), true);
  const sighted = new Set(session.game.knowledge.red.sightings.map(sight => sight.id));
  const leaked = [];
  function walk(value, seen = new Set()) {
    if (!value || typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    if (value.owner === 'blue' && typeof value.id === 'string' && !sighted.has(value.id)) leaked.push(value.id);
    for (const child of Object.values(value)) walk(child, seen);
  }
  walk(JSON.parse(JSON.stringify(view)));
  assert.deepEqual(leaked, []);
});

test('an undo command is rejected and the game is unchanged', () => {
  const { session, tokens } = humanMatch();
  const before = unitPositions(session);
  const result = applyCommand(session, tokens.blue, {
    commandId: 'undo-1',
    revision: 0,
    command: { op: 'undo' },
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'rejected');
  assert.equal(session.revision, 0);
  assert.deepEqual(unitPositions(session), before);
});

test('respondResign is accepted only for the human named on a pending offer', () => {
  const { session, tokens } = humanMatch();
  session.game.classicResignPending = { computer: 'red', human: 'blue', round: session.game.round };
  const blocked = applyCommand(session, tokens.blue, {
    commandId: 'end-while-offered',
    revision: 0,
    command: { op: 'endTurn' },
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'rejected');
  assert.equal(session.revision, 0);
  assert.ok(session.game.classicResignPending);

  const wrongSeat = applyCommand(session, tokens.red, {
    commandId: 'red-answers',
    revision: 0,
    command: { op: 'respondResign', accept: true },
  });
  assert.equal(wrongSeat.ok, false);
  assert.equal(wrongSeat.reason, 'rejected');
  assert.equal(session.revision, 0);

  const accepted = applyCommand(session, tokens.blue, {
    commandId: 'blue-answers',
    revision: 0,
    command: { op: 'respondResign', accept: false },
  });
  assert.equal(accepted.ok, true);
  assert.equal(session.revision, 1);
  assert.equal(session.game.classicResignPending, undefined);
});

test('a turn that reaches a human with an email records one notice', () => {
  const { session, tokens } = humanMatch();
  const seen = rememberEmail(session, tokens.red, 'red@example.com');
  assert.ok(seen);
  assert.equal(session.revision, 0);
  const ended = applyCommand(session, tokens.blue, {
    commandId: 'end-for-mail',
    revision: 0,
    command: { op: 'endTurn' },
  });
  assert.equal(ended.ok, true);
  assert.deepEqual(ended.notice, {
    email: 'red@example.com',
    round: session.game.round,
    faction: 'red',
  });
});

test('a computer seat records no notice', { timeout: 120000 }, () => {
  const { session, tokens } = computerMatch('blue@example.com');
  assert.equal(session.blue.email, 'blue@example.com');
  assert.equal(session.red, null);
  const ended = applyCommand(session, tokens.blue, {
    commandId: 'end-computer',
    revision: 0,
    command: { op: 'endTurn' },
  });
  assert.equal(ended.ok, true);
  assert.equal(ended.notice, null);
  assert.equal(session.game.active, 'blue');
});

test("a human opponent's join path carries red's token in the hash, and a computer opponent has no red seat", () => {
  const human = humanMatch();
  assert.equal(human.created.token, human.tokens.blue);
  assert.equal(human.created.joinPath, '/play/#seat=red-seat');
  assert.equal(human.created.matchId, 'match-1');
  assert.ok(human.session.red);
  assert.equal(human.session.red.token, 'red-seat');

  const computer = computerMatch();
  assert.equal(computer.created.joinPath, null);
  assert.equal(computer.session.red, null);
  assert.equal(viewSession(computer.session, 'red-seat'), null);
});

test('rememberEmail on an unknown token returns null', () => {
  const { session, tokens } = humanMatch();
  assert.equal(rememberEmail(session, 'someone-else', 'person@example.com'), null);
  const cleared = rememberEmail(session, tokens.blue, 'not an email');
  assert.ok(cleared);
  assert.equal(session.blue.email, null);
  assert.equal(session.red.email, null);
  assert.equal(session.revision, 0);
  assert.equal(viewSession(session, tokens.blue).you, 'blue');
});

test('a rejected command leaves the revision unchanged', () => {
  const { session, tokens } = humanMatch();
  const before = unitPositions(session);
  const result = applyCommand(session, tokens.blue, {
    commandId: 'missing-unit',
    revision: 0,
    command: {
      op: 'moveUnit',
      unitId: 'missing-unit',
      to: { x: 1, y: 1 },
      protectedCargo: [],
    },
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'rejected');
  assert.equal(session.revision, 0);
  assert.deepEqual(unitPositions(session), before);
});

test('blue, who chose the map, gets its recipe in the seat view', () => {
  const { session, tokens } = humanMatch();
  const view = viewSession(session, tokens.blue);
  const asked = request('human');
  assert.deepEqual(
    { layout: view.map.layout, seed: view.map.seed, algorithm: view.map.algorithm, density: view.map.density },
    { layout: asked.layout, seed: asked.seed, algorithm: asked.algorithm, density: asked.density },
  );
  const computer = computerMatch();
  assert.equal(viewSession(computer.session, computer.tokens.blue).map.seed, request('computer').seed);
});

test('a seat can name its own ship; a name that is not text is refused', () => {
  const { session, tokens } = humanMatch();
  const ship = placeArmy(session, 'blue');
  Object.assign(ship, { id: 'blue-ship', kind: 'destroyer' });
  const send = (commandId, name) => applyCommand(session, tokens.blue, {
    commandId, revision: session.revision, command: { op: 'nameShip', shipId: ship.id, name },
  });
  const named = send('name-1', 'Sea Vixen');
  assert.equal(named.ok, true);
  assert.equal(named.seat.view.ownUnits.find(u => u.id === ship.id).name, 'Sea Vixen');
  assert.equal(send('name-2', { bad: true }).ok, false);
});

test('a seat can give one order to several units; a malformed group is refused', () => {
  const { session, tokens } = humanMatch();
  const unit = placeArmy(session, 'blue');
  session.game.units.push({ ...structuredClone(unit), id: 'blue-army-2' });
  const send = (commandId, unitIds, order) => applyCommand(session, tokens.blue, {
    commandId, revision: session.revision, command: { op: 'orderGroup', unitIds, order },
  });
  assert.equal(send('group-1', 'blue-army', { kind: 'sentry' }).ok, false);
  const given = send('group-2', [unit.id, 'blue-army-2'], { kind: 'sentry' });
  assert.equal(given.ok, true);
  assert.deepEqual(given.seat.view.ownUnits.map(u => u.order.kind), ['sentry', 'sentry']);
});

test('only the most recent accepted commands are kept, so a saved match stops growing', () => {
  const { session, tokens } = humanMatch();
  const ids = [];
  for (let turn = 0; turn < 20; turn += 1) {
    const token = session.game.active === 'blue' ? tokens.blue : tokens.red;
    const commandId = `end-${turn}`;
    ids.push(commandId);
    const result = applyCommand(session, token, { commandId, revision: session.revision, command: { op: 'endTurn' } });
    assert.equal(result.ok, true);
  }
  const stored = storedFromSession(session);
  assert.equal(stored.accepted.length, 8);
  assert.deepEqual(stored.accepted.map(command => command.commandId), ids.slice(-8));
});

test('a repeated command is still answered while it is among the most recent, and is stale after that', () => {
  const { session, tokens } = humanMatch();
  const envelopes = [];
  for (let turn = 0; turn < 9; turn += 1) {
    const token = session.game.active === 'blue' ? tokens.blue : tokens.red;
    const envelope = { commandId: `end-${turn}`, revision: session.revision, command: { op: 'endTurn' } };
    envelopes.push({ token, envelope });
    assert.equal(applyCommand(session, token, envelope).ok, true);
  }
  const revision = session.revision;
  const latest = envelopes[8];
  const repeated = applyCommand(session, latest.token, latest.envelope);
  assert.equal(repeated.ok, true);
  assert.equal(repeated.seat.revision, revision);
  const oldest = envelopes[0];
  const forgotten = applyCommand(session, oldest.token, oldest.envelope);
  assert.equal(forgotten.ok, false);
  assert.equal(forgotten.reason, 'stale');
  assert.equal(session.revision, revision);
});
