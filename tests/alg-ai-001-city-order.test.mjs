import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicCarrierReissue,
  classicCityOrderKeeps,
  classicShipCityOrder,
  classicWarshipComputerEscort,
  exportSave,
  importSave,
  makeAiVsAiLab,
  playAiOpponent,
} from '../dist/engine/index.js';

function paint(g, x, y, terrain) {
  const i = y * g.width + x;
  g.tiles[i] = terrain;
  g.knowledge.blue.terrain[i] = terrain;
}

function lane(g, x0, x1, y0, y1) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) paint(g, x, y, 'sea');
  }
}

function place(id, x, y, owner) {
  return {
    id, position: { x, y }, owner, production: 'army', progress: 1, firstCycle: false,
  };
}

function remember(g, city) {
  g.knowledge.blue.cities[city.id] = {
    id: city.id,
    owner: city.owner,
    production: city.production,
    productionKnown: city.owner === 'blue',
  };
  if (!g.knowledge.blue.classicCityTally) g.knowledge.blue.classicCityTally = {};
  if (city.owner !== 'blue') g.knowledge.blue.classicCityTally[city.id] = 1;
}

function ship(id, kind, x, y, order = { kind: 'none' }) {
  return {
    id, owner: 'blue', kind, position: { x, y }, order,
    spent: 0, damage: 0, fuel: null, aboard: null,
  };
}

function lab(units, cities, seed = 2) {
  const g = makeAiVsAiLab();
  g.units = units;
  g.cities = cities;
  g.knowledge.blue.cities = {};
  g.classicHuntMemory = undefined;
  g.rng = { seed, draws: 0 };
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.active = 'blue';
  lane(g, 36, 56, 29, 31);
  for (const city of cities) {
    paint(g, city.position.x, city.position.y, 'land');
    remember(g, city);
  }
  return g;
}

test('0x1DC3C keeps the nearer known city and skips a neutral one', () => {
  const near = place('near', 46, 30, 'red');
  const far = place('far', 52, 30, 'red');
  const neutral = place('neutral', 46, 32, null);
  const hidden = place('hidden', 50, 28, 'red');
  const g = lab([ship('dd', 'destroyer', 40, 30)], [near, far, neutral, hidden]);
  paint(g, 45, 32, 'sea');
  paint(g, 46, 31, 'sea');
  g.knowledge.blue.terrain[hidden.position.y * g.width + hidden.position.x] = null;
  delete g.knowledge.blue.cities.hidden;
  const chosen = classicShipCityOrder(g, g.units[0], 1);
  assert.deepEqual(chosen.position, { x: 46, y: 30 });
  assert.equal(chosen.owner, 'red');
  assert.equal(g.rng.draws, 0);
});

test('an own city stays at tally 0, and a tallied own city farther than 10 is dropped', () => {
  const own = place('own', 52, 30, 'blue');
  const g = lab([ship('cv', 'carrier', 40, 30)], [own]);
  g.units[0].classicCarrierLink = 0;
  assert.equal(classicShipCityOrder(g, g.units[0], 1), null);
  g.knowledge.blue.classicCityTally = { own: 1 };
  const found = classicShipCityOrder(g, g.units[0], 1);
  assert.deepEqual(found.position, { x: 52, y: 30 });
  assert.equal(classicCityOrderKeeps(g.units[0], found.position, found.owner), false);
  const issued = classicCarrierReissue(g, g.units[0], 1);
  assert.equal(issued.order, null);
  assert.equal(issued.destination, null);
  assert.equal(issued.game.rng.draws, 0);
});

test('a carrier with fighters aboard sails to a known enemy city when the hunt misses', () => {
  const enemy = place('enemy', 48, 30, 'red');
  const g = lab([ship('cv', 'carrier', 40, 30)], [enemy], 5);
  g.units[0].classicCarrierLink = 2;
  const issued = classicCarrierReissue(g, g.units[0], 1);
  assert.equal(issued.order, 'city');
  assert.deepEqual(issued.destination, { x: 48, y: 30 });

  const turned = playAiOpponent(g, 'blue');
  const sailing = turned.units.find(u => u.id === 'cv');
  assert.equal(sailing.classicCitySail, true);
  assert.equal(sailing.order.kind, 'move-to');
  assert.deepEqual(sailing.order.destination, { x: 48, y: 30 });
  const away = Math.max(Math.abs(sailing.position.x - 48), Math.abs(sailing.position.y - 30));
  assert.ok(away < 8);
  assert.ok(away >= 2);
});

test('an odd reissue coin sends a warship to the city, and an even coin escorts', () => {
  const enemy = place('enemy', 48, 30, 'red');
  const units = [
    ship('t', 'transport', 40, 31),
    ship('dd', 'destroyer', 40, 30),
  ];
  const odd = lab(units, [enemy], 2);
  const city = classicWarshipComputerEscort(odd, odd.units[1], 1);
  assert.equal(city.kind, 'city');
  assert.deepEqual(city.destination, { x: 48, y: 30 });
  assert.equal(city.game.rng.draws, 1);

  // Grade 2 ships will not enter the coastal square beside the city, so the
  // call runs and the coin is spent, and the city is not taken.
  const grade2 = classicWarshipComputerEscort(odd, odd.units[1], 2);
  assert.equal(grade2.kind, 'skip');
  assert.equal(grade2.game.rng.draws, 1);

  const even = lab(units, [enemy], 3);
  const escorted = classicWarshipComputerEscort(even, even.units[1], 1);
  assert.equal(escorted.kind, 'attached');
  assert.equal(escorted.targetId, 't');
  assert.equal(escorted.game.rng.draws, 2);
});

test('order 0xB drops beside the city and keeps sailing while the city is still 2 or more away', () => {
  const enemy = place('enemy', 46, 30, 'red');
  const beside = lab([
    ship('dd', 'destroyer', 45, 30, { kind: 'move-to', destination: { x: 46, y: 30 } }),
  ], [enemy]);
  beside.units[0].classicCitySail = true;
  const dropped = playAiOpponent(beside, 'blue');
  const idle = dropped.units.find(u => u.id === 'dd');
  assert.equal(idle.classicCitySail, undefined);
  const stillSailing = idle.order.kind === 'move-to'
    && idle.order.destination.x === 46
    && idle.order.destination.y === 30;
  assert.equal(stillSailing, false);

  const outbound = lab([
    ship('dd', 'destroyer', 40, 30, { kind: 'move-to', destination: { x: 46, y: 30 } }),
  ], [enemy]);
  outbound.units[0].classicCitySail = true;
  const sailed = playAiOpponent(outbound, 'blue');
  const moving = sailed.units.find(u => u.id === 'dd');
  assert.equal(moving.classicCitySail, true);
  assert.equal(moving.order.kind, 'move-to');
  const away = Math.max(Math.abs(moving.position.x - 46), Math.abs(moving.position.y - 30));
  assert.ok(away < 6);
  assert.ok(away >= 2);
});

test('a city sail survives a save, and a fighter cannot carry the flag', () => {
  const enemy = place('enemy', 48, 30, 'red');
  const g = lab([ship('dd', 'destroyer', 40, 30)], [enemy]);
  g.units[0].classicCitySail = true;
  g.units[0].order = { kind: 'move-to', destination: { x: 48, y: 30 } };
  const loaded = importSave(exportSave(g));
  assert.equal(loaded.units[0].classicCitySail, true);

  const fighter = ship('aa', 'fighter', 40, 30);
  fighter.fuel = 20;
  fighter.classicCitySail = true;
  const bad = lab([fighter], []);
  const parsed = JSON.parse(exportSave(bad));
  assert.throws(() => importSave(JSON.stringify(parsed)), /Invalid classic city sail/);
});
