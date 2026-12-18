import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjudicateCityCapture,
  classicAccountStandingTallies,
  classicArmyCityTallyCap,
  classicArmyCityTask,
  classicCityTallyOf,
  classicLoadedTransportReissue,
  classicTransportCityTallyCap,
  classicTransportObjectivePick,
  exportSave,
  getPlayerView,
  importSave,
  makeAiVsAiLab,
  playAiOpponent,
  updateAllKnowledge,
} from '../dist/engine/index.js';

function army(id, x, y, order = { kind: 'none' }) {
  return {
    id, owner: 'blue', kind: 'army', position: { x, y }, order,
    spent: 0, damage: 0, fuel: null, aboard: null,
  };
}

function chart(g, tiles) {
  const keep = g.units;
  g.units = [...keep, ...tiles.map((position, i) => ({ ...army('scout', 0, 0), id: `scout-${i}`, position }))];
  updateAllKnowledge(g);
  g.units = keep;
  updateAllKnowledge(g);
}

test('the grade caps are (120 - combat) / 10 and 120 or 180 minus combat / 10', () => {
  assert.equal(classicArmyCityTallyCap(50), 7);
  assert.equal(classicTransportCityTallyCap(50, true), 115);
  assert.equal(classicTransportCityTallyCap(50, false), 175);
});

test('a foreign chart sets the tally to 1 once, and a capture stores 0 for the capturer', () => {
  const g = makeAiVsAiLab();
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.cities.push({
    id: 'n', position: { x: 20, y: 25 }, owner: 'red', production: null, progress: 0, firstCycle: true,
  });
  const spotter = army('spot', 21, 25);
  const capturer = army('cap', 20, 26);
  const transport = {
    id: 't', owner: 'blue', kind: 'transport', position: { x: 20, y: 20 },
    order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null,
  };
  g.units = [spotter, capturer, transport];
  updateAllKnowledge(g);
  assert.equal(classicCityTallyOf(g, 'blue', 'n'), 1);

  transport.order = { kind: 'move-to', destination: { x: 4, y: 4 } };
  transport.classicSailOrder = 0xd;
  updateAllKnowledge(g);
  assert.equal(transport.order.kind, 'move-to');
  assert.equal(classicCityTallyOf(g, 'blue', 'n'), 1);

  g.knowledge.red.classicCityTally = { n: 4 };
  g.knowledge.red.cities.n = { id: 'n', owner: 'red', production: null, productionKnown: false };
  const taken = adjudicateCityCapture(g, { armyId: 'cap', cityId: 'n', outcome: 'captured' });
  assert.equal(classicCityTallyOf(taken, 'blue', 'n'), 0);
  assert.equal(classicCityTallyOf(taken, 'red', 'n'), 4);
  const sailing = taken.units.find(u => u.id === 't');
  assert.equal(sailing.order.kind, 'move-to');

  taken.cities.find(c => c.id === 'n').owner = 'red';
  updateAllKnowledge(taken);
  assert.equal(taken.units.find(u => u.id === 't').order.kind, 'none');
  assert.equal(classicCityTallyOf(taken, 'blue', 'n'), 1);
  assert.equal(classicCityTallyOf(taken, 'red', 'n'), 4);
});

test('grade 2 armies stop at the cap and grade 1 does not count', () => {
  const g = makeAiVsAiLab();
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.cities.push({
    id: 'n', position: { x: 20, y: 25 }, owner: null, production: null, progress: 0, firstCycle: true,
  });
  g.units = [army('u', 10, 25)];
  chart(g, [{ x: 20, y: 25 }]);
  g.knowledge.blue.classicCityTally.n = 7;
  const blocked = classicArmyCityTask(g, getPlayerView(g, 'blue'), g.units[0], 2);
  assert.equal(blocked.destination, null);
  assert.equal(classicCityTallyOf(g, 'blue', 'n'), 7);

  g.knowledge.blue.classicCityTally.n = 6;
  const hit = classicArmyCityTask(g, getPlayerView(g, 'blue'), g.units[0], 2);
  assert.deepEqual(hit.destination, { x: 20, y: 25 });
  assert.equal(classicCityTallyOf(g, 'blue', 'n'), 7);

  g.knowledge.blue.classicCityTally.n = 7;
  const grade1 = classicArmyCityTask(g, getPlayerView(g, 'blue'), g.units[0], 1);
  assert.deepEqual(grade1.destination, { x: 20, y: 25 });
  assert.equal(classicCityTallyOf(g, 'blue', 'n'), 7);
});

function seaLane(g) {
  for (let y = 29; y <= 31; y++) {
    for (let x = 36; x <= 56; x++) {
      const i = y * g.width + x;
      g.tiles[i] = 'sea';
      g.knowledge.blue.terrain[i] = 'sea';
    }
  }
}

function transportGame(owner) {
  const g = makeAiVsAiLab();
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.rng = { seed: 2, draws: 0 };
  seaLane(g);
  g.cities.push({
    id: 'port', position: { x: 46, y: 30 }, owner, production: null, progress: 0, firstCycle: true,
  });
  g.tiles[30 * g.width + 46] = 'land';
  const ship = {
    id: 't0', owner: 'blue', kind: 'transport', position: { x: 45, y: 30 },
    order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null,
  };
  const cargo = army('cargo', 45, 30);
  cargo.aboard = 't0';
  g.units = [ship, cargo];
  updateAllKnowledge(g);
  return g;
}

test('grade 2 transports honor the neutral and enemy caps, and a hit adds cargo', () => {
  const neutral = transportGame(null);
  assert.equal(classicCityTallyOf(neutral, 'blue', 'port'), 1);
  for (const id of Object.keys(neutral.knowledge.blue.classicCityTally)) {
    neutral.knowledge.blue.classicCityTally[id] = 115;
  }
  neutral.knowledge.blue.classicCityTally.port = 115;
  const view = getPlayerView(neutral, 'blue');
  const ship = neutral.units.find(u => u.id === 't0');
  assert.equal(classicTransportObjectivePick(neutral, view, ship, 2), null);
  neutral.knowledge.blue.classicCityTally.port = 114;
  const under = classicTransportObjectivePick(neutral, view, ship, 2);
  assert.equal(under.cityId, 'port');
  neutral.knowledge.blue.classicCityTally.port = 200;
  assert.equal(classicTransportObjectivePick(neutral, view, ship, 1).cityId, 'port');

  const enemy = transportGame('red');
  for (const id of Object.keys(enemy.knowledge.blue.classicCityTally)) {
    enemy.knowledge.blue.classicCityTally[id] = 175;
  }
  enemy.knowledge.blue.classicCityTally.port = 175;
  const enemyView = getPlayerView(enemy, 'blue');
  const enemyShip = enemy.units.find(u => u.id === 't0');
  assert.equal(classicTransportObjectivePick(enemy, enemyView, enemyShip, 2), null);
  enemy.knowledge.blue.classicCityTally.port = 174;
  assert.equal(classicTransportObjectivePick(enemy, enemyView, enemyShip, 2).cityId, 'port');

  const issued = transportGame(null);
  const fresh = getPlayerView(issued, 'blue');
  const loaded = classicLoadedTransportReissue(issued, fresh, issued.units.find(u => u.id === 't0'), 1);
  assert.equal(loaded.sailOrder, 0xb);
  assert.equal(loaded.wanderHeading, null);
  assert.equal(loaded.cityId, 'port');
  assert.equal(classicCityTallyOf(loaded.game, 'blue', 'port'), 2);
  assert.equal(loaded.game.rng.draws, 1);
});

test('a standing army order adds 1 and a standing transport order adds cargo', () => {
  const g = makeAiVsAiLab();
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.cities.push({
    id: 'n', position: { x: 20, y: 25 }, owner: null, production: null, progress: 0, firstCycle: true,
  });
  const mover = army('u', 10, 25, { kind: 'move-to', destination: { x: 20, y: 25 } });
  const ship = {
    id: 't0', owner: 'blue', kind: 'transport', position: { x: 12, y: 25 },
    order: { kind: 'move-to', destination: { x: 30, y: 25 } },
    classicSailOrder: 0xb, classicSailCityId: 'n',
    spent: 0, damage: 0, fuel: null, aboard: null,
  };
  const cargo = army('cargo', 12, 25);
  cargo.aboard = 't0';
  const explorer = {
    id: 'ex', owner: 'blue', kind: 'transport', position: { x: 14, y: 25 },
    order: { kind: 'move-to', destination: { x: 20, y: 25 } },
    classicSailOrder: 0xd,
    spent: 0, damage: 0, fuel: null, aboard: null,
  };
  g.units = [mover, ship, cargo, explorer];
  g.active = 'blue';
  chart(g, [{ x: 20, y: 25 }]);
  assert.equal(classicCityTallyOf(g, 'blue', 'n'), 1);
  classicAccountStandingTallies(g, 'blue');
  assert.equal(classicCityTallyOf(g, 'blue', 'n'), 3);

  g.knowledge.blue.classicCityTally.n = 0;
  classicAccountStandingTallies(g, 'blue');
  assert.equal(classicCityTallyOf(g, 'blue', 'n'), 0);

  g.units = [army('u', 10, 25, { kind: 'move-to', destination: { x: 20, y: 25 } })];
  g.knowledge.blue.classicCityTally.n = 1;
  const turned = playAiOpponent(g, 'blue');
  assert.equal(classicCityTallyOf(turned, 'blue', 'n'), 2);
});

test('0x31A4: each turn a nonzero city word goes back to 1 before the standing adds, so it does not pile up', () => {
  const g = makeAiVsAiLab();
  g.aiPolicy = { kind: 'classic-dos', grade: 2 };
  g.cities.push({
    id: 'n', position: { x: 20, y: 25 }, owner: 'red', production: null, progress: 0, firstCycle: true,
  });
  g.units = [army('u', 10, 25, { kind: 'move-to', destination: { x: 20, y: 25 } })];
  g.active = 'blue';
  chart(g, [{ x: 20, y: 25 }]);
  g.knowledge.blue.classicCityTally.n = 176;
  classicAccountStandingTallies(g, 'blue');
  assert.equal(classicCityTallyOf(g, 'blue', 'n'), 2);
  classicAccountStandingTallies(g, 'blue');
  assert.equal(classicCityTallyOf(g, 'blue', 'n'), 2);
  g.units = [];
  classicAccountStandingTallies(g, 'blue');
  assert.equal(classicCityTallyOf(g, 'blue', 'n'), 1);
});

test('a legacy save seeds known foreign cities without resetting, and a 0 survives', () => {
  const g = makeAiVsAiLab();
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.cities.push({
    id: 'n', position: { x: 20, y: 25 }, owner: 'red', production: null, progress: 0, firstCycle: true,
  });
  const spotter = army('spot', 21, 25);
  const transport = {
    id: 't', owner: 'blue', kind: 'transport', position: { x: 20, y: 20 },
    order: { kind: 'move-to', destination: { x: 4, y: 4 } },
    classicSailOrder: 0xd,
    spent: 0, damage: 0, fuel: null, aboard: null,
  };
  g.units = [spotter, transport];
  updateAllKnowledge(g);
  transport.order = { kind: 'move-to', destination: { x: 4, y: 4 } };
  transport.classicSailOrder = 0xd;
  const legacy = JSON.parse(exportSave(g));
  delete legacy.knowledge.blue.classicCityTally;
  const loaded = importSave(JSON.stringify(legacy));
  assert.equal(classicCityTallyOf(loaded, 'blue', 'n'), 1);
  assert.equal(loaded.units.find(u => u.id === 't').classicSailOrder, 0xd);
  assert.equal(loaded.units.find(u => u.id === 't').order.kind, 'move-to');

  g.knowledge.blue.classicCityTally.n = 4;
  const kept = importSave(exportSave(g));
  assert.equal(classicCityTallyOf(kept, 'blue', 'n'), 4);

  const bad = JSON.parse(exportSave(g));
  bad.knowledge.blue.classicCityTally.n = -1;
  assert.throws(() => importSave(JSON.stringify(bad)), /Invalid classic city tally/);

  g.units[1].classicSailCityId = 'n';
  g.units[1].classicSailOrder = 0xb;
  const sailed = importSave(exportSave(g));
  assert.equal(sailed.units.find(u => u.id === 't').classicSailCityId, 'n');
  const fighter = JSON.parse(exportSave(g));
  const unit = fighter.units.find(u => u.id === 't');
  unit.kind = 'fighter';
  unit.fuel = 20;
  delete unit.classicSailOrder;
  assert.throws(() => importSave(JSON.stringify(fighter)), /Invalid classic sail city/);
});

test('0xDA38 keeps the shorter sea path when Chebyshev prefers the walled city', () => {
  const g = makeAiVsAiLab();
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.cities = [
    { id: 'open', position: { x: 50, y: 24 }, owner: 'red', production: null, progress: 0, firstCycle: true },
    { id: 'wall', position: { x: 53, y: 30 }, owner: 'red', production: null, progress: 0, firstCycle: true },
  ];
  g.tiles.fill('sea');
  g.tiles[24 * g.width + 50] = 'land';
  g.tiles[30 * g.width + 53] = 'land';
  for (let y = 28; y <= 32; y++) g.tiles[y * g.width + 51] = 'land';
  const ship = {
    id: 't0', owner: 'blue', kind: 'transport', position: { x: 50, y: 30 },
    order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null,
  };
  const cargo = army('cargo', 50, 30);
  cargo.aboard = 't0';
  g.units = [ship, cargo];
  const spots = [];
  for (let y = 22; y <= 34; y++) {
    for (let x = 47; x <= 56; x++) spots.push({ x, y });
  }
  chart(g, spots);
  g.knowledge.blue.classicCityTally = { open: 1, wall: 1 };
  const view = getPlayerView(g, 'blue');
  const pick = classicTransportObjectivePick(g, view, ship, 1);
  assert.equal(pick.cityId, 'open');
});
