import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicArmyActivation,
  classicArmyBoardingClaim,
  classicArmyOnTransportGlyph,
  classicBoardGoalHolds,
  classicBoardingSentryHolds,
  classicGoalFallbackStep,
  classicWaitingTransport,
  exportSave,
  importSave,
  makeAiVsAiLab,
  playBlueOpponent,
  setOrder,
  updateAllKnowledge,
} from '../dist/engine/index.js';

function lab(ships) {
  const g = makeAiVsAiLab();
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  const army = {
    id: 'a', owner: 'blue', kind: 'army', position: { x: 10, y: 25 },
    order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null,
  };
  g.units = [army, ...ships.map((s, i) => ({
    id: `t${i}`, owner: 'blue', kind: 'transport', order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null, ...s,
  }))];
  g.active = 'blue';
  return g;
}
const set = (g, id, order) => { g.units.find(u => u.id === id).order = order; return g; };

test('0x1F6AA claims an empty own transport within 10 and sentries the army', () => {
  const g = lab([{ position: { x: 10, y: 15 } }]);
  const r = classicArmyBoardingClaim(g, 'blue', g.units[0], set);
  assert.equal(r.claimed, true);
  assert.deepEqual(r.game.units.find(u => u.id === 't0').classicBoardGoal, { x: 10, y: 25 });
  assert.equal(r.game.units.find(u => u.id === 'a').order.kind, 'sentry');
  assert.equal(r.game.units.find(u => u.id === 'a').classicBoardClaim, 't0');
  assert.notEqual(r.game.rng.draws, g.rng.draws);
});

function activate(g) {
  updateAllKnowledge(g);
  return classicArmyActivation(g, 'blue', 'a', 1, (gg, order) => setOrder(gg, 'a', order, true), () => null);
}

test('0x3E7C keeps the sentry and retargets the transport while it is still waiting', () => {
  const g = lab([{ position: { x: 10, y: 20 } }]);
  const claimed = classicArmyBoardingClaim(g, 'blue', g.units[0], set).game;
  claimed.units.find(u => u.id === 'a').position = { x: 11, y: 25 };
  delete claimed.units.find(u => u.id === 't0').classicBoardGoal;
  const act = activate(claimed);
  assert.deepEqual(act.step, { x: 10, y: 24 });
  assert.equal(act.wandered, false);
  assert.equal(act.game.units.find(u => u.id === 'a').order.kind, 'sentry');
  assert.deepEqual(act.game.units.find(u => u.id === 't0').classicBoardGoal, { x: 11, y: 25 });
});

test('a transport on the army square is a class-3 glyph, so the sentry does not hold', () => {
  const stacked = lab([{ position: { x: 10, y: 25 } }]);
  const claimed = classicArmyBoardingClaim(stacked, 'blue', stacked.units[0], set).game;
  const army = claimed.units.find(u => u.id === 'a');
  assert.equal(classicArmyOnTransportGlyph(claimed, army), true);
  assert.equal(classicBoardingSentryHolds(claimed, army), false);
});

test('an army on open sea beside its transport stays, and does not claim it again', () => {
  const stacked = lab([{ position: { x: 50, y: 40 } }]);
  stacked.units[0].position = { x: 50, y: 40 };
  for (let y = 39; y <= 41; y++) {
    for (let x = 49; x <= 51; x++) stacked.tiles[y * stacked.width + x] = 'sea';
  }
  const claimed = classicArmyBoardingClaim(stacked, 'blue', stacked.units[0], set).game;
  const stayed = activate(claimed);
  const army = stayed.game.units.find(u => u.id === 'a');
  assert.equal(stayed.step, null);
  assert.equal(stayed.wandered, false);
  assert.equal(army.order.kind, 'none');
  assert.equal(army.classicBoardClaim, undefined);
});

/** Open sea, charted, in a Chebyshev ring of `r` around `center`: no land beside the ship. */
function seaAround(g, center, r) {
  for (let y = center.y - r; y <= center.y + r; y++) {
    for (let x = center.x - r; x <= center.x + r; x++) {
      g.tiles[y * g.width + x] = 'sea';
      g.knowledge.blue.terrain[y * g.width + x] = 'sea';
    }
  }
}

test('0x45E4 reaches a ship at sea: the goal square is accepted whatever its glyph', () => {
  const sea = lab([{ position: { x: 10, y: 24 } }]);
  sea.tiles[24 * sea.width + 10] = 'sea';
  const claimed = classicArmyBoardingClaim(sea, 'blue', sea.units[0], set).game;
  const boarding = activate(claimed);
  assert.deepEqual(boarding.step, { x: 10, y: 24 });
  assert.equal(boarding.game.units.find(u => u.id === 'a').order.kind, 'sentry');
  assert.equal(boarding.game.units.find(u => u.id === 'a').classicBoardClaim, 't0');
  assert.equal(boarding.game.rng.draws, claimed.rng.draws);
});

test('0x45E4 walks along the land toward a ship beyond the next square', () => {
  const far = lab([{ position: { x: 10, y: 23 } }]);
  far.tiles[23 * far.width + 10] = 'sea';
  const claimed = classicArmyBoardingClaim(far, 'blue', far.units[0], set).game;
  claimed.knowledge.blue.terrain[23 * far.width + 10] = 'sea';
  const walking = activate(claimed);
  // A land square beside the ship: the next step can be the ship.
  assert.equal(walking.step.y, 24);
  assert.ok(Math.abs(walking.step.x - 10) <= 1);
  assert.equal(walking.game.units.find(u => u.id === 'a').order.kind, 'sentry');
});

test('1E46:09C4 steps onto the land square toward a ship with no land beside it', () => {
  const far = lab([{ position: { x: 10, y: 21 } }]);
  const claimed = classicArmyBoardingClaim(far, 'blue', far.units[0], set).game;
  seaAround(claimed, { x: 10, y: 21 }, 1);
  const before = claimed.rng.draws;
  const stepped = activate(claimed);
  assert.deepEqual(stepped.step, { x: 10, y: 24 });
  assert.equal(stepped.game.rng.draws, before);
  assert.equal(stepped.game.units.find(u => u.id === 'a').order.kind, 'none');
  assert.equal(stepped.game.units.find(u => u.id === 'a').classicBoardClaim, undefined);
});

test('1E46:09C4 rolls one coin when the straight step is charted sea', () => {
  const blocked = lab([{ position: { x: 10, y: 21 } }]);
  const claimed = classicArmyBoardingClaim(blocked, 'blue', blocked.units[0], set).game;
  seaAround(claimed, { x: 10, y: 21 }, 1);
  claimed.tiles[24 * claimed.width + 10] = 'sea';
  claimed.knowledge.blue.terrain[24 * claimed.width + 10] = 'sea';
  const before = claimed.rng.draws;
  const stepped = activate(claimed);
  assert.equal(stepped.step.y, 24);
  assert.ok(stepped.step.x === 9 || stepped.step.x === 11);
  assert.equal(stepped.game.rng.draws, before + 1);
  assert.equal(stepped.game.units.find(u => u.id === 'a').order.kind, 'none');
});

test('1E46:09C4 takes the longer axis when the quadrant step is blocked', () => {
  const g = lab([{ position: { x: 13, y: 23 } }]);
  g.tiles[24 * g.width + 11] = 'sea';
  g.tiles[23 * g.width + 13] = 'sea';
  g.tiles[25 * g.width + 11] = 'land';
  const claimed = classicArmyBoardingClaim(g, 'blue', g.units[0], set).game;
  claimed.knowledge.blue.terrain[23 * g.width + 13] = 'sea';
  updateAllKnowledge(claimed);
  const army = claimed.units.find(u => u.id === 'a');
  const before = claimed.rng.draws;
  const view = getPlayerView(claimed, 'blue');
  const fallback = classicGoalFallbackStep(claimed, view, army, { x: 13, y: 23 }, 1);
  assert.deepEqual(fallback.step, { x: 11, y: 25 });
  assert.equal(fallback.game.rng.draws, before);
});

function claimedGame() {
  const g = lab([{ position: { x: 10, y: 20 } }]);
  return classicArmyBoardingClaim(g, 'blue', g.units[0], set).game;
}

test('0x3E7C reissues the army when its transport is destroyed, loaded, or no longer waiting', () => {
  const destroyed = claimedGame();
  destroyed.units = destroyed.units.filter(u => u.id !== 't0');
  const released = activate(destroyed);
  assert.notEqual(released.game.units.find(u => u.id === 'a').order.kind, 'sentry');
  assert.equal(released.game.units.find(u => u.id === 'a').classicBoardClaim, undefined);

  const loaded = claimedGame();
  loaded.units.push({
    id: 'c', owner: 'blue', kind: 'army', position: { x: 10, y: 20 },
    order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: 't0',
  });
  assert.notEqual(activate(loaded).game.units.find(u => u.id === 'a').order.kind, 'sentry');

  const departed = claimedGame();
  const ship = departed.units.find(u => u.id === 't0');
  delete ship.classicBoardGoal;
  ship.order = { kind: 'go-home' };
  assert.notEqual(activate(departed).game.units.find(u => u.id === 'a').order.kind, 'sentry');
});

test('a sentry army with no boarding claim stays on Sentry', () => {
  const g = lab([]);
  g.units[0].order = { kind: 'sentry' };
  const act = activate(g);
  assert.equal(act.step, null);
  assert.equal(act.game.units[0].order.kind, 'sentry');
});

test('0x1F6AA ignores transports beyond 10 squares but still draws the RNG', () => {
  const g = lab([{ position: { x: 10, y: 14 } }]);
  const r = classicArmyBoardingClaim(g, 'blue', g.units[0], set);
  assert.equal(r.claimed, false);
  assert.equal(r.game.rng.draws, g.rng.draws + 1);
});

test('waiting transport must be own, empty and on no tactical order', () => {
  const g = lab([{ position: { x: 10, y: 20 } }, { position: { x: 10, y: 21 }, owner: 'red' }, { position: { x: 10, y: 22 }, order: { kind: 'go-home' } }]);
  assert.equal(classicWaitingTransport(g, g.units[1], 'blue'), true);
  assert.equal(classicWaitingTransport(g, g.units[2], 'blue'), false);
  assert.equal(classicWaitingTransport(g, g.units[3], 'blue'), false);
  g.units.push({ id: 'c', owner: 'blue', kind: 'army', position: { x: 10, y: 20 }, order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: 't0' });
  assert.equal(classicWaitingTransport(g, g.units[1], 'blue'), false);
});

import { classicTransportExploreTarget, classicLoadedTransportReissue, getPlayerView, playAiOpponent } from '../dist/engine/index.js';

test('0x1D114 reissue draws a coin plus explore tries and returns a playable target or null', () => {
  const g = lab([{ position: { x: 10, y: 20 } }]);
  g.units.push({ id: 'cargo', owner: 'blue', kind: 'army', position: { x: 10, y: 20 }, order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: 't0' });
  updateAllKnowledge(g);
  const view = getPlayerView(g, 'blue');
  const r = classicLoadedTransportReissue(g, view, g.units.find(u => u.id === 't0'), 1);
  assert.ok(r.game.rng.draws > g.rng.draws);
  if (r.destination) {
    assert.ok(r.destination.x >= 0 && r.destination.x < g.width && r.destination.y >= 0 && r.destination.y < g.height);
    assert.ok(r.sailOrder === 0xb || r.sailOrder === 0xd);
    assert.equal(r.wanderHeading, null);
  } else {
    assert.equal(r.sailOrder, 3);
    assert.equal(typeof r.wanderHeading, 'number');
  }
});

test('0x1D16C rolls one heading when both targets miss, and a later miss keeps it', () => {
  const g = lab([{ position: { x: 10, y: 20 } }]);
  g.units.push({
    id: 'cargo', owner: 'blue', kind: 'army', position: { x: 10, y: 20 },
    order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: 't0',
  });
  g.cities = [];
  updateAllKnowledge(g);
  const view = getPlayerView(g, 'blue');
  const charted = {
    ...view,
    cells: view.cells.map((cell, i) => ({ ...cell, terrain: g.tiles[i], city: null })),
  };
  const ship = g.units.find(u => u.id === 't0');
  const before = g.rng.draws;
  const first = classicLoadedTransportReissue(g, charted, ship, 1);
  assert.equal(first.destination, null);
  assert.equal(first.sailOrder, 3);
  assert.equal(first.cityId, null);
  assert.equal(typeof first.wanderHeading, 'number');
  assert.ok(first.wanderHeading >= 0 && first.wanderHeading <= 7);
  assert.equal(first.game.rng.draws, before + 12);
  ship.classicSailOrder = 3;
  const again = classicLoadedTransportReissue(first.game, charted, ship, 1);
  assert.equal(again.destination, null);
  assert.equal(again.sailOrder, 3);
  assert.equal(again.wanderHeading, null);
  assert.equal(again.game.rng.draws, first.game.rng.draws + 11);
});

test('a loaded transport with nothing to sail to wanders under sail order 3', () => {
  const g = lab([{ position: { x: 5, y: 2 } }]);
  g.units.push({
    id: 'cargo', owner: 'blue', kind: 'army', position: { x: 5, y: 2 },
    order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: 't0',
  });
  g.cities = [];
  g.knowledge.blue.terrain = g.tiles.slice();
  const turned = playAiOpponent(g, 'blue');
  const ship = turned.units.find(u => u.id === 't0');
  assert.equal(ship.order.kind, 'none');
  assert.equal(ship.classicSailOrder, 3);
  assert.equal(typeof ship.classicWander.direction, 'number');
  assert.notDeepEqual(ship.position, { x: 10, y: 20 });
});

test('0x4924 explore target tries at most 10 random cells and only takes uncharted ones', () => {
  const g = lab([{ position: { x: 10, y: 20 } }]);
  updateAllKnowledge(g);
  const view = getPlayerView(g, 'blue');
  const known = view.cells.map(c => ({ ...c, terrain: c.terrain ?? 'sea' }));
  const none = classicTransportExploreTarget(g, { ...view, cells: known });
  assert.equal(none.target, null);
  assert.equal(none.game.rng.draws, g.rng.draws + 10);
});

function transport(id, position, sail) {
  return {
    id, owner: 'blue', kind: 'transport', position, spent: 0, damage: 0, fuel: null, aboard: null,
    order: { kind: 'move-to', destination: { x: 4, y: 4 } },
    classicSailOrder: sail,
  };
}

test('0x1E901 clears explore orders within 10 of a newly charted foreign city and leaves objectives', () => {
  const g = lab([]);
  g.cities.push({ id: 'far', position: { x: 50, y: 25 }, owner: null, production: null, progress: 0, firstCycle: true });
  g.units = [
    { id: 'spot', owner: 'blue', kind: 'army', position: { x: 51, y: 25 }, order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null },
    transport('near', { x: 50, y: 24 }, 0xd),
    transport('far-ship', { x: 50, y: 14 }, 0xd),
    transport('objective', { x: 50, y: 26 }, 0xb),
  ];
  updateAllKnowledge(g);
  assert.equal(g.units.find(u => u.id === 'near').order.kind, 'none');
  assert.equal(g.units.find(u => u.id === 'near').classicSailOrder, undefined);
  assert.equal(g.units.find(u => u.id === 'far-ship').order.kind, 'move-to');
  assert.equal(g.units.find(u => u.id === 'objective').order.kind, 'move-to');
  assert.equal(g.units.find(u => u.id === 'objective').classicSailOrder, 0xb);

  g.units.find(u => u.id === 'near').order = { kind: 'move-to', destination: { x: 4, y: 4 } };
  g.units.find(u => u.id === 'near').classicSailOrder = 0xd;
  updateAllKnowledge(g);
  assert.equal(g.units.find(u => u.id === 'near').order.kind, 'move-to');

  const home = g.cities.find(c => c.owner === 'blue');
  delete g.knowledge.blue.cities[home.id];
  const own = transport('own', { ...home.position }, 0xd);
  g.units.push(own);
  updateAllKnowledge(g);
  assert.equal(g.units.find(u => u.id === 'own').order.kind, 'move-to');
});

test('0x1E901 clears a wandering loaded transport within 10 of a newly charted foreign city', () => {
  const g = lab([]);
  g.cities.push({ id: 'far', position: { x: 50, y: 25 }, owner: null, production: null, progress: 0, firstCycle: true });
  g.units = [
    { id: 'spot', owner: 'blue', kind: 'army', position: { x: 51, y: 25 }, order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null },
    {
      id: 'near', owner: 'blue', kind: 'transport', position: { x: 50, y: 24 },
      order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null,
      classicSailOrder: 3, classicWander: { direction: 4 },
    },
    {
      id: 'far-ship', owner: 'blue', kind: 'transport', position: { x: 50, y: 14 },
      order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null,
      classicSailOrder: 3, classicWander: { direction: 2 },
    },
  ];
  updateAllKnowledge(g);
  const near = g.units.find(u => u.id === 'near');
  assert.equal(near.order.kind, 'none');
  assert.equal(near.classicSailOrder, undefined);
  assert.equal(near.classicWander, undefined);
  const farShip = g.units.find(u => u.id === 'far-ship');
  assert.equal(farShip.classicSailOrder, 3);
  assert.deepEqual(farShip.classicWander, { direction: 2 });
});

test('an embarked army on open sea stays aboard', () => {
  const g = lab([{ position: { x: 50, y: 40 } }]);
  g.cities = [];
  g.units[0].position = { x: 50, y: 40 };
  g.units[0].aboard = 't0';
  for (let y = 38; y <= 42; y++) {
    for (let x = 48; x <= 52; x++) g.tiles[y * g.width + x] = 'sea';
  }
  const act = activate(g);
  assert.equal(act.step, null);
  assert.equal(act.wandered, false);
  const played = playBlueOpponent(act.game);
  assert.equal(played.units.find(u => u.id === 'a').aboard, 't0');
});

test('an embarked army beside uncharted land steps off', () => {
  const g = lab([{ position: { x: 50, y: 40 } }]);
  g.cities = [];
  const army = g.units[0];
  army.position = { x: 50, y: 40 };
  army.aboard = 't0';
  army.classicWander = { direction: 2 };
  for (let y = 38; y <= 42; y++) {
    for (let x = 48; x <= 52; x++) g.tiles[y * g.width + x] = 'sea';
  }
  g.tiles[39 * g.width + 50] = 'land';
  g.tiles[38 * g.width + 50] = 'land';
  // The transport has a lower slot and would sail first; with no moves left it stays beside the land.
  g.units.find(u => u.id === 't0').spent = 99;
  const act = activate(g);
  assert.deepEqual(act.step, { x: 50, y: 39 });
  assert.equal(act.wandered, true);
  const played = playBlueOpponent(act.game);
  const landed = played.units.find(u => u.id === 'a');
  assert.equal(landed.aboard, null);
  assert.deepEqual(landed.position, { x: 50, y: 39 });
});

test('0x4418 drops a claim on the army\'s own square, or with no land path from the ship', () => {
  const g = lab([{ position: { x: 10, y: 23 } }]);
  g.tiles[23 * g.width + 10] = 'sea';
  updateAllKnowledge(g);
  const ship = g.units.find(u => u.id === 't0');
  const view = () => getPlayerView(g, 'blue');
  // The claim is the army's square, whose glyph is the player's own (6C82).
  assert.equal(classicBoardGoalHolds(g, view(), ship, { x: 10, y: 25 }), false);
  // Once the army has left that square, a land path from the ship keeps the order.
  g.units.find(u => u.id === 'a').position = { x: 11, y: 25 };
  updateAllKnowledge(g);
  assert.equal(classicBoardGoalHolds(g, view(), ship, { x: 10, y: 25 }), true);
  seaAround(g, { x: 10, y: 23 }, 1);
  assert.equal(classicBoardGoalHolds(g, view(), ship, { x: 10, y: 25 }), false);
});

test('a claimed transport draws a fresh heading instead of sailing to its army', () => {
  const g = lab([{ position: { x: 10, y: 22 } }]);
  seaAround(g, { x: 10, y: 22 }, 1);
  const claimed = classicArmyBoardingClaim(g, 'blue', g.units[0], set).game;
  updateAllKnowledge(claimed);
  const ship = claimed.units.find(u => u.id === 't0');
  assert.deepEqual(ship.classicBoardGoal, { x: 10, y: 25 });
  const played = playBlueOpponent(claimed);
  const sailed = played.units.find(u => u.id === 't0');
  assert.equal(sailed.classicSailOrder, 0xe);
  assert.ok(played.rng.draws > claimed.rng.draws);
});

test('a boarding sentry walks onto its transport', () => {
  const g = lab([{ position: { x: 10, y: 24 } }]);
  g.tiles[24 * g.width + 10] = 'sea';
  const claimed = classicArmyBoardingClaim(g, 'blue', g.units[0], set).game;
  // The ship has a lower slot; with no moves left it waits beside the army.
  claimed.units.find(u => u.id === 't0').spent = 99;
  updateAllKnowledge(claimed);
  const played = playBlueOpponent(claimed);
  assert.equal(played.units.find(u => u.id === 'a').aboard, 't0');
});

test('boarding claim and sailing order survive a save and reject bad values', () => {
  const g = claimedGame();
  g.units.find(u => u.id === 't0').classicSailOrder = 0xd;
  const back = importSave(exportSave(g));
  assert.equal(back.units.find(u => u.id === 'a').classicBoardClaim, 't0');
  assert.equal(back.units.find(u => u.id === 't0').classicSailOrder, 0xd);
  const bad = JSON.parse(exportSave(g));
  bad.units.find(u => u.id === 'a').classicBoardClaim = '';
  assert.throws(() => importSave(JSON.stringify(bad)), /Invalid classic boarding claim/);
  const badSail = JSON.parse(exportSave(g));
  badSail.units.find(u => u.id === 't0').classicSailOrder = 4;
  assert.throws(() => importSave(JSON.stringify(badSail)), /Invalid classic sailing order/);
});
