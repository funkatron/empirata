import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicCarrierFighterCity,
  classicCarrierReissue,
  classicGrade2CarrierClearsOrder,
  classicOrder9Holds,
  classicStationChartKeepsGoing,
  exportSave,
  importSave,
  makeAiVsAiLab,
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

function carrier(x, y) {
  return {
    id: 'cv', owner: 'blue', kind: 'carrier', position: { x, y },
    order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null,
  };
}

function lab(units, cities) {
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

function city(id, x, y, production) {
  return {
    id, position: { x, y }, owner: 'blue', production, progress: 1, firstCycle: false,
  };
}

test('the fighter-city scan keeps the later city on a tie and ignores a city within 10', () => {
  const tied = lab(
    [carrier(40, 30)],
    [city('early', 40, 45, 'fighter'), city('late', 40, 15, 'fighter'), city('army', 40, 48, 'army')],
  );
  assert.deepEqual(classicCarrierFighterCity(tied, tied.units[0]), { x: 40, y: 15 });

  const near = lab([carrier(40, 30)], [city('close', 40, 40, 'fighter')]);
  assert.equal(classicCarrierFighterCity(near, near.units[0]), null);
  const before = near.rng.draws;
  const skipped = classicCarrierReissue(near, near.units[0], 1);
  // The station probe does not run inside 10. The city is ours, so its tally
  // stays 0 and order 0xB does not take it. Neither call draws.
  assert.equal(skipped.order, null);
  assert.equal(skipped.destination, null);
  assert.equal(skipped.game.rng.draws, before);
});

test('a far fighter city consumes the n=10 window and stays within 10 of that city', () => {
  const g = lab([carrier(40, 30)], [city('far', 40, 52, 'fighter')]);
  const issued = classicCarrierReissue(g, g.units[0], 1);
  assert.ok(issued.destination);
  const away = Math.max(
    Math.abs(issued.destination.x - 40),
    Math.abs(issued.destination.y - 52),
  );
  assert.ok(away <= 10);
  assert.ok(issued.game.rng.draws > g.rng.draws);
  assert.ok(issued.game.rng.draws - g.rng.draws <= 40);
});

test('a non-negative 180C skips the city probe and hunts', () => {
  const g = lab([carrier(40, 30)], [city('far', 40, 52, 'fighter')]);
  g.units[0].classicCarrierLink = 0;
  g.classicHuntMemory = { blue: { transport: [{ x: 44, y: 30 }] } };
  const before = g.rng.draws;
  const issued = classicCarrierReissue(g, g.units[0], 1);
  assert.deepEqual(issued.destination, { x: 44, y: 30 });
  assert.equal(issued.game.rng.draws, before);
});

test('charted sea keeps order 0xA and a city does not', () => {
  const g = lab([carrier(40, 30)], []);
  assert.equal(classicStationChartKeepsGoing(g, 'blue', { x: 42, y: 30 }), true);
  g.tiles[31 * g.width + 41] = 'land';
  g.cities = [city('port', 41, 30, 'fighter')];
  updateAllKnowledge(g);
  assert.equal(classicStationChartKeepsGoing(g, 'blue', { x: 41, y: 31 }), false);
  assert.equal(classicStationChartKeepsGoing(g, 'blue', { x: 41, y: 30 }), false);
});

test('grade 2 clears a carrier order other than Load while 180C is negative', () => {
  const ship = carrier(40, 30);
  ship.order = { kind: 'move-to', destination: { x: 44, y: 30 } };
  ship.classicStationOrder = true;
  assert.equal(classicGrade2CarrierClearsOrder(ship, 2), true);
  assert.equal(classicGrade2CarrierClearsOrder(ship, 1), false);
  ship.classicCarrierLink = 1;
  assert.equal(classicGrade2CarrierClearsOrder(ship, 2), false);
  ship.classicCarrierLink = undefined;
  ship.order = { kind: 'load-ship' };
  assert.equal(classicGrade2CarrierClearsOrder(ship, 2), false);
});

test('a grade-1 carrier sails the station tile and holds on arrival', () => {
  const g = lab([carrier(40, 30)], [city('far', 40, 52, 'fighter')]);
  const turned = playAiOpponent(g, 'blue');
  const sailing = turned.units.find(u => u.id === 'cv');
  assert.equal(sailing.classicStationOrder, true);
  assert.equal(sailing.order.kind, 'move-to');
  const goal = sailing.order.destination;
  const away = Math.max(Math.abs(goal.x - 40), Math.abs(goal.y - 52));
  assert.ok(away <= 10);

  sailing.position = { ...goal };
  sailing.spent = 0;
  turned.active = 'blue';
  const held = playAiOpponent(turned, 'blue');
  const parked = held.units.find(u => u.id === 'cv');
  assert.equal(parked.order.kind, 'sentry');
  assert.equal(parked.classicStationOrder, true);
  assert.deepEqual(parked.position, goal);

  parked.spent = 0;
  held.active = 'blue';
  const stayed = playAiOpponent(held, 'blue');
  const still = stayed.units.find(u => u.id === 'cv');
  // The fighter city is ours, so its tally stays 0. Order 9 does not keep.
  assert.notEqual(still.order.kind, 'sentry');
  assert.equal(still.classicStationOrder, undefined);
});

test('0x40E4 keeps a station while a tallied city is within 6 and drops one farther away', () => {
  const near = lab(
    [{ ...carrier(40, 30), order: { kind: 'sentry' }, classicStationOrder: true, classicStationAt: { x: 40, y: 30 }, classicCarrierLink: 0 }],
    [city('near', 42, 30, 'army')],
  );
  near.knowledge.blue.classicCityTally = { near: 1 };
  assert.equal(classicOrder9Holds(near, near.units[0], { x: 40, y: 30 }), true);
  const kept = playAiOpponent(near, 'blue');
  const parked = kept.units.find(u => u.id === 'cv');
  assert.equal(parked.order.kind, 'sentry');
  assert.equal(parked.classicStationOrder, true);
  assert.deepEqual(parked.position, { x: 40, y: 30 });

  const far = lab(
    [{ ...carrier(40, 30), order: { kind: 'sentry' }, classicStationOrder: true, classicStationAt: { x: 40, y: 30 }, classicCarrierLink: 0 }],
    [city('far', 40, 37, 'army')],
  );
  far.knowledge.blue.classicCityTally = { far: 1 };
  assert.equal(classicOrder9Holds(far, far.units[0], { x: 40, y: 30 }), false);
  const dropped = playAiOpponent(far, 'blue');
  assert.equal(dropped.units.find(u => u.id === 'cv').classicStationOrder, undefined);
});

test('grade 2 drops the station order on the next activation', () => {
  const g = lab([carrier(40, 30)], [city('far', 40, 52, 'army')]);
  g.aiPolicy = { kind: 'classic-dos', grade: 2 };
  g.units[0].order = { kind: 'move-to', destination: { x: 48, y: 30 } };
  g.units[0].classicStationOrder = true;
  const turned = playAiOpponent(g, 'blue');
  const ship = turned.units.find(u => u.id === 'cv');
  assert.equal(ship.classicStationOrder, undefined);
});

test('a station order survives a save', () => {
  const g = lab([carrier(40, 30)], [city('far', 40, 52, 'fighter')]);
  g.units[0].order = { kind: 'move-to', destination: { x: 42, y: 30 } };
  g.units[0].classicStationOrder = true;
  g.units[0].classicStationAt = { x: 42, y: 30 };
  g.units[0].classicCarrierLink = -1;
  const saved = importSave(exportSave(g));
  assert.equal(saved.units[0].classicStationOrder, true);
  assert.deepEqual(saved.units[0].classicStationAt, { x: 42, y: 30 });
  assert.equal(saved.units[0].classicCarrierLink, -1);
  const bad = exportSave(g);
  const parsed = JSON.parse(bad);
  parsed.units[0].classicStationOrder = false;
  assert.throws(() => importSave(JSON.stringify(parsed)), /station order/);
});
