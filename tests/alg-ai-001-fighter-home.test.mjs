import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicFighterHandledThisActivation,
  classicFighterListOrderHolds,
  classicFighterOrder6Holds,
  classicFighterTask,
  classicOrder3RandomTick,
  exportSave,
  importSave,
  makeAiVsAiLab,
  nextRandom15,
  playAiOpponent,
  updateAllKnowledge,
} from '../dist/engine/index.js';

function seaPool(g) {
  for (let y = 20; y <= 58; y++) {
    for (let x = 30; x <= 55; x++) {
      const i = y * g.width + x;
      g.tiles[i] = 'sea';
      g.knowledge.blue.terrain[i] = 'sea';
    }
  }
}

function fighter(x, y, fuel) {
  return {
    id: 'aa', owner: 'blue', kind: 'fighter', position: { x, y },
    order: { kind: 'none' }, spent: 0, damage: 0, fuel, aboard: null,
  };
}

function carrier(id, x, y) {
  return {
    id, owner: 'blue', kind: 'carrier', position: { x, y },
    order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null,
  };
}

function lab(units, cities = []) {
  const g = makeAiVsAiLab();
  seaPool(g);
  g.units = units;
  g.cities = cities;
  g.rng = { seed: 5, draws: 0 };
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.active = 'blue';
  updateAllKnowledge(g);
  return g;
}

function city(id, x, y) {
  return { id, position: { x, y }, owner: 'blue', production: 'army', progress: 1, firstCycle: false };
}

function armyRing(first, second) {
  const slots = [];
  for (let i = 0; i < 20; i++) slots.push(null);
  if (first) slots[0] = first;
  if (second) slots[1] = second;
  return slots;
}

function seedWhere(pred) {
  for (let seed = 1; seed < 100000; seed++) {
    if (pred(nextRandom15({ seed, draws: 0 }).value)) return { seed, draws: 0 };
  }
  throw new Error('no seed');
}

test('a short-fuel fighter homes the only carrier and the count goes from -1 to 0', () => {
  const g = lab([fighter(40, 30, 19), carrier('cv', 43, 30)]);
  const before = g.rng.draws;
  const task = classicFighterTask(g, g.units[0], 1, 0);
  assert.equal(task.kind, 'home');
  assert.equal(task.carrierId, 'cv');
  assert.equal(task.game.units[0].classicHomeCarrierId, 'cv');
  assert.equal(task.game.units[1].classicCarrierLink, 0);
  assert.equal(task.game.rng.draws, before + 1);
});

test('grade 1 does not pad, so fuel that covers the raw distance is enough', () => {
  const g = lab([fighter(40, 30, 5), carrier('cv', 45, 30)]);
  const task = classicFighterTask(g, g.units[0], 1, 0);
  assert.equal(task.kind, 'home');
  assert.equal(task.game.units[1].classicCarrierLink, 0);
});

test('grade 2 pads the search distance and refuses a tank that only covers the raw gap', () => {
  const g = lab([fighter(40, 30, 5), carrier('cv', 45, 30)]);
  const task = classicFighterTask(g, g.units[0], 2, 0);
  assert.equal(task.kind, 'wander');
  assert.equal(task.game.units[0].classicHomeCarrierId, undefined);
  assert.equal(task.game.units[1].classicCarrierLink, undefined);
});

test('grade 1 looks at an own city before the carrier', () => {
  const g = lab(
    [fighter(40, 30, 19), carrier('cv', 43, 30)],
    [city('port', 40, 34)],
  );
  const task = classicFighterTask(g, g.units[0], 1, 0);
  assert.equal(task.kind, 'city');
  assert.deepEqual(task.destination, { x: 40, y: 34 });
  assert.equal(task.game.units[1].classicCarrierLink, undefined);
});

test('grade 2 searches for a carrier before the city', () => {
  const g = lab(
    [fighter(40, 30, 19), carrier('cv', 43, 30)],
    [city('port', 40, 34)],
  );
  const before = g.rng.draws;
  const task = classicFighterTask(g, g.units[0], 2, 0);
  assert.equal(task.kind, 'home');
  assert.equal(task.carrierId, 'cv');
  assert.equal(task.game.rng.draws, before + 1);
});

test('a full tank draws rand%3 and remainder 2 wanders without homing', () => {
  const g = lab([fighter(40, 30, 20), carrier('cv', 43, 30)]);
  g.rng = seedWhere(value => value % 3 === 2);
  const task = classicFighterTask(g, g.units[0], 1, 0);
  assert.equal(task.kind, 'wander');
  assert.equal(task.game.units[0].classicHomeCarrierId, undefined);
  assert.equal(task.game.units[1].classicCarrierLink, undefined);
  assert.equal(task.game.rng.draws, 1);
});

test('a full tank with remainder 0 flies to the first remembered army inside the halved radius', () => {
  const g = lab([fighter(40, 30, 20), carrier('cv', 43, 30)]);
  g.rng = seedWhere(value => value % 3 === 0);
  g.classicArmyRing = { blue: armyRing({ x: 48, y: 30 }, { x: 42, y: 30 }) };
  const task = classicFighterTask(g, g.units[0], 1, 0);
  assert.equal(task.kind, 'list');
  assert.deepEqual(task.destination, { x: 48, y: 30 });
  assert.equal(task.game.units[0].classicFighterListOrder, true);
  assert.equal(task.game.units[0].classicHomeCarrierId, undefined);
  assert.equal(task.game.rng.draws, 1);
});

test('remainder 0 skips a slot outside the radius and an empty slot', () => {
  const g = lab([fighter(40, 30, 20)]);
  g.rng = seedWhere(value => value % 3 === 0);
  g.classicArmyRing = { blue: armyRing({ x: 51, y: 30 }, { x: 44, y: 30 }) };
  const task = classicFighterTask(g, g.units[0], 1, 0);
  assert.equal(task.kind, 'list');
  assert.deepEqual(task.destination, { x: 44, y: 30 });
});

test('remainder 2 wanders even when a remembered army is close', () => {
  const g = lab([fighter(40, 30, 20), carrier('cv', 43, 30)]);
  g.rng = seedWhere(value => value % 3 === 2);
  g.classicArmyRing = { blue: armyRing({ x: 42, y: 30 }) };
  const task = classicFighterTask(g, g.units[0], 1, 0);
  assert.equal(task.kind, 'wander');
  assert.equal(task.game.units[0].classicFighterListOrder, undefined);
  assert.equal(task.game.rng.draws, 1);
});

test('remainder 1 misses the carrier and then takes the remembered army', () => {
  const g = lab([fighter(40, 30, 20)]);
  g.rng = seedWhere(value => value % 3 === 1);
  g.classicArmyRing = { blue: armyRing({ x: 46, y: 30 }) };
  const task = classicFighterTask(g, g.units[0], 1, 0);
  assert.equal(task.kind, 'list');
  assert.deepEqual(task.destination, { x: 46, y: 30 });
  assert.equal(task.game.rng.draws, 2);
});

test('a short tank that misses the carrier still takes a remembered army inside its fuel', () => {
  const g = lab([fighter(40, 30, 8)]);
  g.classicArmyRing = { blue: armyRing({ x: 48, y: 30 }) };
  const task = classicFighterTask(g, g.units[0], 1, 0);
  assert.equal(task.kind, 'list');
  assert.deepEqual(task.destination, { x: 48, y: 30 });
  assert.equal(task.game.rng.draws, 1);
});

test('a short tank ignores a remembered army farther than the fuel', () => {
  const g = lab([fighter(40, 30, 8)]);
  g.classicArmyRing = { blue: armyRing({ x: 49, y: 30 }) };
  const task = classicFighterTask(g, g.units[0], 1, 0);
  assert.equal(task.kind, 'wander');
});

test('the list order holds while the square is inside the fuel', () => {
  const unit = fighter(40, 30, 8);
  unit.classicFighterListOrder = true;
  unit.order = { kind: 'move-to', destination: { x: 48, y: 30 } };
  assert.equal(classicFighterListOrderHolds(unit), true);
  unit.order = { kind: 'move-to', destination: { x: 40, y: 30 } };
  assert.equal(classicFighterListOrderHolds(unit), false);
  unit.order = { kind: 'move-to', destination: { x: 49, y: 30 } };
  assert.equal(classicFighterListOrderHolds(unit), false);
});

test('a full tank skips an own city within 5 and still homes', () => {
  const g = lab(
    [fighter(40, 30, 20), carrier('cv', 43, 30)],
    [city('near', 40, 34)],
  );
  g.rng = seedWhere(value => value % 3 !== 2);
  const task = classicFighterTask(g, g.units[0], 1, 0);
  assert.equal(task.kind, 'home');
  assert.equal(task.carrierId, 'cv');
});

test('grade 2 stay keeps a homed fighter and does not draw', () => {
  const g = lab(
    [fighter(40, 30, 19), carrier('cv', 42, 30)],
    [city('port', 40, 34)],
  );
  g.units[0].classicHomeCarrierId = 'cv';
  g.units[1].classicCarrierLink = 0;
  const before = g.rng.draws;
  const task = classicFighterTask(g, g.units[0], 2, 6);
  assert.equal(task.kind, 'home');
  assert.equal(task.carrierId, 'cv');
  assert.equal(task.game.units[1].classicCarrierLink, 0);
  assert.equal(task.game.rng.draws, before);
});

test('order 8 clears the home without a decrement, then the flag-0 search can take that carrier', () => {
  const g = lab([fighter(40, 30, 19), carrier('cv', 43, 30)]);
  g.units[0].classicHomeCarrierId = 'cv';
  g.units[1].classicCarrierLink = 0;
  g.units[1].order = { kind: 'go-home' };
  const task = classicFighterTask(g, g.units[0], 2, 6);
  assert.equal(task.kind, 'home');
  assert.equal(task.carrierId, 'cv');
  assert.equal(task.game.units[1].classicCarrierLink, 1);
});

test('a grade-2 search skips a carrier whose count is above its HP, then the flag-0 search takes it', () => {
  const g = lab([fighter(40, 30, 19), carrier('cv', 43, 30)]);
  g.units[1].classicCarrierLink = 9;
  const task = classicFighterTask(g, g.units[0], 2, 0);
  assert.equal(task.kind, 'home');
  assert.equal(task.game.units[1].classicCarrierLink, 10);
  assert.equal(task.game.rng.draws, 2);
});

test('switching carriers decrements the old count', () => {
  const g = lab([
    fighter(40, 30, 19),
    carrier('old', 70, 70),
    carrier('cv', 43, 30),
  ]);
  g.units[0].classicHomeCarrierId = 'old';
  g.units[1].classicCarrierLink = 0;
  const task = classicFighterTask(g, g.units[0], 1, 0);
  assert.equal(task.kind, 'home');
  assert.equal(task.carrierId, 'cv');
  assert.equal(task.game.units[1].classicCarrierLink, undefined);
  assert.equal(task.game.units[2].classicCarrierLink, 0);
});

test('an own city clears the home and decrements the carrier', () => {
  const g = lab(
    [fighter(40, 30, 19), carrier('cv', 60, 30)],
    [city('port', 40, 36)],
  );
  g.units[0].classicHomeCarrierId = 'cv';
  g.units[1].classicCarrierLink = 0;
  const task = classicFighterTask(g, g.units[0], 1, 0);
  assert.equal(task.kind, 'city');
  assert.equal(task.game.units[0].classicHomeCarrierId, undefined);
  assert.equal(task.game.units[1].classicCarrierLink, undefined);
});

test('order 6 holds only while the carrier is ours, afloat, and inside the fuel', () => {
  const g = lab([fighter(40, 30, 8), carrier('cv', 44, 30)]);
  g.units[0].classicHomeCarrierId = 'cv';
  assert.equal(classicFighterOrder6Holds(g, g.units[0]), true);
  g.units[0].fuel = 3;
  assert.equal(classicFighterOrder6Holds(g, g.units[0]), false);
  g.units[0].fuel = 8;
  g.units[1].owner = 'red';
  assert.equal(classicFighterOrder6Holds(g, g.units[0]), false);
});

test('grade 2 order 3 with fuel still above the threshold does not search', () => {
  const g = lab([fighter(40, 30, 19), carrier('cv', 43, 30)]);
  const before = g.rng.draws;
  const task = classicFighterTask(g, g.units[0], 2, 3);
  assert.equal(task.kind, 'wander');
  assert.equal(task.game.rng.draws, before);
  assert.equal(task.game.units[1].classicCarrierLink, undefined);
  assert.equal(task.game.units[0].classicHomeCarrierId, undefined);
});

test('a homed fighter at fuel 12 keeps its order-3 heading and does not draw', () => {
  const g = lab([fighter(40, 30, 12)]);
  g.units[0].classicHomeCarrierId = 'cv';
  const tick = classicOrder3RandomTick(g, g.units[0], 4);
  assert.equal(tick.directionIndex, 4);
  assert.equal(tick.game.rng.draws, g.rng.draws);
});

test('a wandering fighter whose heading is still on the map is not reissued', () => {
  const ship = carrier('cv', 50, 50);
  const g = lab([fighter(40, 30, 19), ship]);
  g.units[0].classicWander = { direction: 4 };
  assert.equal(classicFighterHandledThisActivation(g, g.units[0]), false);
  const turned = playAiOpponent(g, 'blue');
  const moved = turned.units.find(unit => unit.id === 'aa');
  assert.equal(moved.classicHomeCarrierId, undefined);
  assert.ok(moved.classicWander);
});

test('0x3F64: a wandering fighter at or below its fuel threshold is tasked again and heads for an own city', () => {
  const at = fuel => {
    const g = lab([fighter(40, 30, fuel)], [city('home', 34, 30)]);
    g.units[0].classicWander = { direction: 2 };
    return g;
  };
  assert.equal(classicFighterHandledThisActivation(at(11), at(11).units[0]), false);
  const low = at(10);
  assert.equal(classicFighterHandledThisActivation(low, low.units[0]), true);
  const turned = playAiOpponent(low, 'blue');
  const moved = turned.units.find(unit => unit.id === 'aa');
  assert.ok(moved, 'the fighter is still flying');
  assert.ok(Math.max(Math.abs(moved.position.x - 34), Math.abs(moved.position.y - 30)) < 6, 'it closed on the city');
  const homed = at(14);
  homed.units[0].classicHomeCarrierId = 'cv';
  assert.equal(classicFighterHandledThisActivation(homed, homed.units[0]), true);
});

test('a reissued fighter flies to the carrier and boards in the same activation', () => {
  const g = lab(
    [fighter(40, 30, 19), carrier('zz', 42, 30)],
    [{ id: 'near', position: { x: 44, y: 30 }, owner: 'red', production: 'army', progress: 1, firstCycle: false }],
  );
  g.units[1].order = { kind: 'sentry' };
  g.units[1].classicStationOrder = true;
  g.units[1].classicStationAt = { x: 42, y: 30 };
  // Order 9 stays only while a tallied city is within 6. This one is not ours.
  g.knowledge.blue.classicCityTally = { near: 1 };
  const first = playAiOpponent(g, 'blue');
  const stepped = first.units.find(unit => unit.id === 'aa');
  assert.equal(stepped.classicHomeCarrierId, 'zz');
  assert.equal(stepped.aboard, 'zz');
  assert.equal(stepped.fuel, 20);
  assert.deepEqual(stepped.position, { x: 42, y: 30 });
  assert.equal(first.units.find(unit => unit.id === 'zz').classicCarrierLink, 0);
});

test('the home id and the city flag survive a save', () => {
  const g = lab([fighter(40, 30, 19), carrier('cv', 43, 30)], [city('port', 40, 36)]);
  g.units[0].classicHomeCarrierId = 'cv';
  g.units[0].order = { kind: 'move-to', destination: { x: 43, y: 30 } };
  const saved = importSave(exportSave(g));
  assert.equal(saved.units[0].classicHomeCarrierId, 'cv');
  const parsed = JSON.parse(exportSave(g));
  parsed.units[0].classicHomeCarrierId = 4;
  assert.throws(() => importSave(JSON.stringify(parsed)), /home carrier/);
  parsed.units[0].classicHomeCarrierId = 'cv';
  parsed.units[0].classicFighterCityOrder = 'yes';
  assert.throws(() => importSave(JSON.stringify(parsed)), /fighter city order/);
  parsed.units[0].classicFighterCityOrder = true;
  parsed.units[0].classicFighterListOrder = true;
  const listed = importSave(JSON.stringify(parsed));
  assert.equal(listed.units[0].classicFighterListOrder, true);
  parsed.units[0].classicFighterListOrder = 'yes';
  assert.throws(() => importSave(JSON.stringify(parsed)), /fighter list order/);
});
