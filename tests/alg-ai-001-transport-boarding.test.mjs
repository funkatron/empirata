import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicArmyActivation,
  classicArmyBoardingClaim,
  classicWaitingTransport,
  exportSave,
  importSave,
  makeAiVsAiLab,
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
  assert.equal(act.step, null);
  assert.equal(act.wandered, false);
  assert.equal(act.game.units.find(u => u.id === 'a').order.kind, 'sentry');
  assert.deepEqual(act.game.units.find(u => u.id === 't0').classicBoardGoal, { x: 11, y: 25 });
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

import { classicTransportExploreTarget, classicLoadedTransportReissue, getPlayerView } from '../dist/engine/index.js';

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
  } else {
    assert.equal(r.sailOrder, null);
  }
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
