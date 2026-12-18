import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseClassicCityProduction,
  classicCityNeighborCounts,
  classicEarlyProduction0x393A,
  classicEmptyLandBeside,
  classicFighterPressure0x3B45,
  classicLivingUnitCounts,
  classicOwnArmiesNear,
  classicProducerCounts,
  emptyKnowledge,
  updateAllKnowledge,
} from '../dist/engine/index.js';

// ALG-AI-002 `0x3490` [D]; see agents/production-tree-3490-trace-2026-12-18.md.
// Rows: '.' sea, '#' land. The outer ring is the impassable rim.
function board(rows, { cities = [], units = [] } = {}) {
  const height = rows.length;
  const width = rows[0].length;
  const tiles = rows.join('').split('').map(c => (c === '#' ? 'land' : 'sea'));
  const g = {
    schema: 1,
    ruleset: 'interstel-2.05',
    mode: 'rules-lab',
    scenario: 'classic-lab',
    width,
    height,
    tiles,
    players: [
      { id: 'blue', label: 'Blue', combatEfficiency: 50, productionEfficiency: 50 },
      { id: 'red', label: 'Red', combatEfficiency: 50, productionEfficiency: 50 },
    ],
    active: 'red',
    round: 12,
    cities: cities.map(([id, x, y, production = null, progress = 0]) => ({
      id,
      position: { x, y },
      owner: 'red',
      production,
      progress,
      firstCycle: true,
    })),
    units: units.map(([id, kind, x, y, extra = {}], i) => ({
      id,
      owner: 'red',
      kind,
      position: { x, y },
      damage: 0,
      spent: 0,
      fuel: kind === 'fighter' ? 20 : null,
      order: { kind: 'none' },
      aboard: null,
      dosSlot: i + 1,
      ...extra,
    })),
    knowledge: {},
    rng: { seed: 1, draws: 0 },
    nextId: 100,
    nextEventId: 1,
    events: [],
    aiPolicy: { kind: 'classic-dos', grade: 1 },
  };
  for (const faction of ['blue', 'red']) g.knowledge[faction] = emptyKnowledge(g);
  updateAllKnowledge(g);
  return g;
}

// A coastal island; a city at (2,3) has sea to the west and land elsewhere.
const ISLAND = [
  '..........',
  '..........',
  '..######..',
  '..######..',
  '..######..',
  '..........',
  '..........',
];
const city = (g, id = 'c1') => g.cities.find(c => c.id === id);
const zero = () => ({ army: 0, fighter: 0, destroyer: 0, transport: 0, submarine: 0, cruiser: 0, carrier: 0, battleship: 0 });

test('0x30EB: 1810 counts producing cities and 15DA counts living units with cargo', () => {
  const g = board(ISLAND, {
    cities: [['c1', 2, 3, 'transport'], ['c2', 6, 3, 'transport'], ['c3', 5, 2, null]],
    units: [['a1', 'army', 4, 4], ['t1', 'transport', 1, 3], ['a2', 'army', 1, 3, { aboard: 't1' }]],
  });
  assert.equal(classicProducerCounts(g, 'red').transport, 2);
  assert.equal(classicProducerCounts(g, 'red').army, 0);
  assert.equal(classicLivingUnitCounts(g, 'red').army, 2);
  assert.equal(classicLivingUnitCounts(g, 'red').transport, 1);
});

test('1E46:0D1F and 0x38F0: true-map neighbours, empty land only when no unit or city stands there', () => {
  const g = board(ISLAND, { cities: [['c1', 2, 3]] });
  assert.deepEqual(classicCityNeighborCounts(g, city(g)), { land: 5, sea: 3 });
  assert.equal(classicEmptyLandBeside(g, city(g)), true);
  const full = board(ISLAND, {
    cities: [['c1', 2, 3], ['c2', 3, 3]],
    units: [['a1', 'army', 2, 2], ['a2', 'army', 3, 2], ['a3', 'army', 2, 4], ['a4', 'army', 3, 4]],
  });
  assert.equal(classicEmptyLandBeside(full, city(full)), false);
});

test('0x383D counts own armies within 6 with a land path, not cargo', () => {
  const g = board(ISLAND, {
    cities: [['c1', 2, 3]],
    units: [['a1', 'army', 7, 4], ['a2', 'army', 5, 2], ['t1', 'transport', 1, 3], ['a3', 'army', 1, 3, { aboard: 't1' }]],
  });
  assert.equal(classicOwnArmiesNear(g, 'red', city(g)), 2);
});

test('A fresh decision starts from an army when empty land is beside and few armies are near', () => {
  const g = board(ISLAND, { cities: [['c1', 2, 3]], units: [['a1', 'army', 2, 3]] });
  assert.equal(chooseClassicCityProduction(g, 'red', city(g), 1), 'army');
  assert.equal(chooseClassicCityProduction(g, 'red', city(g), 2), 'army');
});

test('An in-progress build is kept, and a finished ship keeps its type', () => {
  const g = board(ISLAND, { cities: [['c1', 2, 3, 'cruiser', 4]] });
  assert.equal(chooseClassicCityProduction(g, 'red', city(g), 1), 'cruiser');
  const done = board(ISLAND, { cities: [['c1', 2, 3, 'cruiser', 0]] });
  assert.equal(chooseClassicCityProduction(done, 'red', city(done), 1), 'cruiser');
});

test('Grade 2: a ship city switches to armies while fewer cities build armies than transports', () => {
  const g = board(ISLAND, { cities: [['c1', 2, 3, 'cruiser'], ['c2', 6, 3, 'transport']] });
  assert.equal(chooseClassicCityProduction(g, 'red', city(g), 2), 'army');
  assert.equal(chooseClassicCityProduction(g, 'red', city(g), 1), 'cruiser');
});

test('Grade 2: a fighter city switches to armies once a fighter lives and no city builds armies', () => {
  const g = board(ISLAND, { cities: [['c1', 2, 3, 'fighter']], units: [['f1', 'fighter', 5, 3]] });
  assert.equal(chooseClassicCityProduction(g, 'red', city(g), 2), 'army');
  const none = board(ISLAND, { cities: [['c1', 2, 3, 'fighter']] });
  assert.equal(chooseClassicCityProduction(none, 'red', city(none), 2), 'fighter');
});

test('An army city keeps armies until more than 5 own armies are near', () => {
  const near = n => Array.from({ length: n }, (_, i) => [`a${i}`, 'army', 4 + (i % 4), 2 + Math.floor(i / 4)]);
  const five = board(ISLAND, { cities: [['c1', 2, 3, 'army']], units: near(5) });
  assert.equal(chooseClassicCityProduction(five, 'red', city(five), 1), 'army');
  // Six near, empty land still beside, one army city: keep.
  const six = board(ISLAND, { cities: [['c1', 2, 3, 'army']], units: near(6) });
  assert.equal(classicEmptyLandBeside(six, city(six)), true);
  assert.equal(chooseClassicCityProduction(six, 'red', city(six), 1), 'army');
  // Six near and two army cities: decide afresh, which on a crowded coast leaves armies.
  const two = board(ISLAND, { cities: [['c1', 2, 3, 'army'], ['c2', 7, 4, 'army']], units: near(6) });
  assert.notEqual(chooseClassicCityProduction(two, 'red', city(two), 1), 'army');
});

test('Grade 2: a coastal army city adds a transport when none is built and two cities build armies', () => {
  const g = board(ISLAND, { cities: [['c1', 2, 3, 'army'], ['c2', 6, 3, 'army']] });
  assert.equal(chooseClassicCityProduction(g, 'red', city(g), 2), 'transport');
  assert.equal(chooseClassicCityProduction(g, 'red', city(g), 1), 'army');
});

test('0x393A: one city builds a transport while none is alive, else an army', () => {
  const living = zero();
  assert.equal(classicEarlyProduction0x393A(living, zero(), 1, 'army', 1), 'transport');
  assert.equal(classicEarlyProduction0x393A({ ...living, transport: 1 }, zero(), 1, 'army', 1), 'army');
});

test('0x393A: with more cities an army city goes to the ship mix and other types stay', () => {
  assert.equal(classicEarlyProduction0x393A(zero(), zero(), 2, 'army', 1), 'transport');
  assert.equal(classicEarlyProduction0x393A(zero(), zero(), 2, 'cruiser', 1), 'cruiser');
});

test('0x393A runs for a city with no land neighbour', () => {
  const rows = ['.......', '.......', '...#...', '.......', '.......'];
  const g = board(rows, { cities: [['c1', 3, 2]] });
  assert.equal(classicCityNeighborCounts(g, city(g)).land, 0);
  assert.equal(chooseClassicCityProduction(g, 'red', city(g), 1), 'transport');
});

test('0x3B45 inland: fighter while 3 x fighters < armies, then army only with empty land beside', () => {
  const living = { ...zero(), army: 4, fighter: 1 };
  assert.deepEqual(classicFighterPressure0x3B45(living, false, 3, true, 0), { pick: 'fighter', settled: true });
  const even = { ...zero(), army: 3, fighter: 1 };
  assert.deepEqual(classicFighterPressure0x3B45(even, false, 3, true, 0), { pick: 'army', settled: true });
  assert.deepEqual(classicFighterPressure0x3B45(even, false, 3, false, 0), { pick: 'fighter', settled: true });
});

test('0x3B45 coastal: army with at most 2 near and empty land, else a fighter settled by cityCount / 2', () => {
  assert.deepEqual(classicFighterPressure0x3B45(zero(), true, 3, true, 2), { pick: 'army', settled: true });
  assert.deepEqual(classicFighterPressure0x3B45(zero(), true, 3, true, 3), { pick: 'fighter', settled: true });
  assert.deepEqual(classicFighterPressure0x3B45({ ...zero(), fighter: 1 }, true, 3, false, 0), {
    pick: 'fighter',
    settled: false,
  });
});
