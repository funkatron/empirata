import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicDamagedShipSeeksPort,
  classicNearestRepairCity,
  classicSanitizeTransportOrder,
  emptyKnowledge,
  exportSave,
  importSave,
  makeRulesLab,
  playRedOpponent,
  updateAllKnowledge,
} from '../dist/engine/index.js';

function redSea(damage, x, order = { kind: 'none' }) {
  const g = makeRulesLab();
  const city = g.cities.find(c => c.id === 'c-red');
  g.units = [
    {
      ...g.units.find(u => u.id === 'u3'),
      id: 'hull',
      kind: 'destroyer',
      owner: 'red',
      position: { x, y: city.position.y },
      damage,
      order,
      spent: 0,
      fuel: null,
    },
  ];
  g.active = 'red';
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  for (const faction of ['blue', 'red', 'green']) g.knowledge[faction] = emptyKnowledge(g);
  updateAllKnowledge(g, false);
  return g;
}

test('0x3D10 does not retarget a ship that is already repairing', () => {
  const g = makeRulesLab();
  const ship = { ...g.units[0], kind: 'destroyer', damage: 2, order: { kind: 'go-home' } };
  assert.equal(classicDamagedShipSeeksPort(ship, 0), false);
  assert.equal(classicSanitizeTransportOrder({ ...ship, kind: 'transport' }, 0), null);
});

test('0x1D842 pins the nearest own city and keeps it when a closer city appears', () => {
  const g = redSea(2, 82);
  const home = g.cities.find(c => c.id === 'c-red');
  g.cities.push({
    id: 'far',
    position: { x: 90, y: home.position.y },
    owner: 'red',
    production: null,
    progress: 0,
    firstCycle: true,
  });
  const first = playRedOpponent(g);
  const sailing = first.units.find(u => u.id === 'hull');
  assert.equal(sailing.order.kind, 'go-home');
  assert.deepEqual(sailing.order.destination, { x: home.position.x, y: home.position.y });
  assert.ok(sailing.position.x < 82);

  first.cities.push({
    id: 'closer',
    position: { x: sailing.position.x, y: sailing.position.y },
    owner: 'red',
    production: null,
    progress: 0,
    firstCycle: true,
  });
  sailing.spent = 0;
  const second = playRedOpponent(first);
  const still = second.units.find(u => u.id === 'hull');
  assert.deepEqual(still.order.destination, { x: home.position.x, y: home.position.y });
  assert.deepEqual(importSave(exportSave(second)).units.find(u => u.id === 'hull').order, still.order);
});

test('a docked ship keeps order 8 until the activation after its HP is full', () => {
  const g = redSea(2, 80);
  const home = g.cities.find(c => c.id === 'c-red').position;
  g.units[0].kind = 'transport';
  const once = playRedOpponent(g);
  const first = once.units.find(u => u.id === 'hull');
  assert.equal(first.damage, 1);
  assert.deepEqual(first.position, home);
  assert.equal(first.order.kind, 'go-home');

  first.spent = 0;
  const twice = playRedOpponent(once);
  const second = twice.units.find(u => u.id === 'hull');
  assert.equal(second.damage, 0);
  assert.equal(second.order.kind, 'go-home');

  second.spent = 0;
  const thrice = playRedOpponent(twice);
  const third = thrice.units.find(u => u.id === 'hull');
  assert.equal(third.damage, 0);
  assert.notEqual(third.order.kind, 'go-home');
});

test('the repair search ignores a city at the 0x2710 sentinel and keeps the earlier tie', () => {
  const g = makeRulesLab();
  const ship = { ...g.units[0], owner: 'red', position: { x: 10, y: 10 } };
  g.cities = [
    { id: 'b', position: { x: 12, y: 10 }, owner: 'red', production: null, progress: 0, firstCycle: true },
    { id: 'a', position: { x: 10, y: 12 }, owner: 'red', production: null, progress: 0, firstCycle: true },
    { id: 'far', position: { x: 10 + 0x2710, y: 10 }, owner: 'red', production: null, progress: 0, firstCycle: true },
  ];
  assert.deepEqual(classicNearestRepairCity(g, ship), { x: 10, y: 12 });
  g.cities = [g.cities[2]];
  assert.equal(classicNearestRepairCity(g, ship), null);
});
