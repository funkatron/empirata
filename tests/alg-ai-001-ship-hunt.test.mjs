import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicRememberHuntSighting,
  classicShipHunt,
  classicWarshipComputerEscort,
  exportSave,
  importSave,
  makeAiVsAiLab,
  playAiOpponent,
  updateAllKnowledge,
} from '../dist/engine/index.js';

function chartSea(g, faction, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * g.width + x;
      g.tiles[i] = 'sea';
      g.knowledge[faction].terrain[i] = 'sea';
    }
  }
}

function ship(id, kind, x, y, order = { kind: 'none' }) {
  return {
    id, owner: 'blue', kind, position: { x, y }, order,
    spent: 0, damage: 0, fuel: null, aboard: null,
  };
}

function lab(units, grade = 1) {
  const g = makeAiVsAiLab();
  g.units = units;
  g.aiPolicy = { kind: 'classic-dos', grade };
  g.active = 'blue';
  g.rng = { seed: 2, draws: 0 };
  chartSea(g, 'blue', 36, 28, 48, 32);
  return g;
}

test('hunt memory keeps five locations per ship type and ignores armies', () => {
  const g = lab([ship('dd', 'destroyer', 40, 30)]);
  const spots = [
    { x: 41, y: 30 },
    { x: 42, y: 30 },
    { x: 43, y: 30 },
    { x: 44, y: 30 },
    { x: 45, y: 30 },
  ];
  for (const spot of spots) classicRememberHuntSighting(g, 'blue', 'transport', spot);
  classicRememberHuntSighting(g, 'blue', 'transport', spots[0]);
  assert.deepEqual(g.classicHuntMemory.blue.transport, spots);
  classicRememberHuntSighting(g, 'blue', 'transport', { x: 46, y: 30 });
  assert.deepEqual(g.classicHuntMemory.blue.transport, [
    { x: 46, y: 30 },
    spots[0],
    spots[1],
    spots[2],
    spots[3],
  ]);
  classicRememberHuntSighting(g, 'blue', 'army', { x: 41, y: 31 });
  assert.equal(g.classicHuntMemory.blue.army, undefined);
  classicRememberHuntSighting(g, 'blue', 'cruiser', { x: 41, y: 31 });
  assert.deepEqual(g.classicHuntMemory.blue.cruiser[0], { x: 41, y: 31 });

  const modern = makeAiVsAiLab();
  classicRememberHuntSighting(modern, 'blue', 'transport', { x: 41, y: 30 });
  assert.equal(modern.classicHuntMemory, undefined);

  const saved = importSave(exportSave(g));
  assert.deepEqual(saved.classicHuntMemory.blue.transport[0], { x: 46, y: 30 });
});

test('a sighting of an enemy ship is recorded, and a fresh army is not', () => {
  const g = lab([
    ship('dd', 'destroyer', 40, 30),
    { id: 't', owner: 'red', kind: 'transport', position: { x: 41, y: 30 }, order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null },
    { id: 'a', owner: 'red', kind: 'army', position: { x: 40, y: 31 }, order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null },
  ]);
  updateAllKnowledge(g);
  assert.deepEqual(g.classicHuntMemory.blue.transport, [
    { x: 41, y: 30 }, null, null, null, null,
  ]);
  assert.equal(g.classicHuntMemory.blue.army, undefined);
});

test('0x1DE2A uses the hunt mask, then the shorter sea path, and keeps the earlier tie', () => {
  const g = lab([ship('dd', 'destroyer', 40, 30)]);
  classicRememberHuntSighting(g, 'blue', 'cruiser', { x: 41, y: 30 });
  classicRememberHuntSighting(g, 'blue', 'destroyer', { x: 44, y: 30 });
  classicRememberHuntSighting(g, 'blue', 'transport', { x: 41, y: 30 });
  const nearer = classicShipHunt(g, g.units[0], 1);
  assert.deepEqual(nearer, { x: 41, y: 30 });

  const tied = lab([ship('dd', 'destroyer', 40, 30)]);
  classicRememberHuntSighting(tied, 'blue', 'destroyer', { x: 42, y: 30 });
  classicRememberHuntSighting(tied, 'blue', 'transport', { x: 38, y: 30 });
  assert.deepEqual(classicShipHunt(tied, tied.units[0], 1), { x: 42, y: 30 });

  const sub = lab([ship('s', 'submarine', 40, 30)]);
  classicRememberHuntSighting(sub, 'blue', 'cruiser', { x: 41, y: 30 });
  classicRememberHuntSighting(sub, 'blue', 'transport', { x: 43, y: 30 });
  assert.deepEqual(classicShipHunt(sub, sub.units[0], 1), { x: 43, y: 30 });

  g.knowledge.blue.terrain[30 * g.width + 46] = 'land';
  g.tiles[30 * g.width + 46] = 'land';
  classicRememberHuntSighting(g, 'blue', 'submarine', { x: 46, y: 30 });
  assert.deepEqual(classicShipHunt(g, g.units[0], 1), { x: 41, y: 30 });
});

test('a reissued warship hunts before it escorts, on grade 1 and grade 2', () => {
  const g = lab([
    ship('t', 'transport', 40, 31),
    ship('dd', 'destroyer', 40, 30),
  ]);
  classicRememberHuntSighting(g, 'blue', 'transport', { x: 42, y: 30 });
  const grade1 = classicWarshipComputerEscort(g, g.units[1], 1);
  assert.equal(grade1.kind, 'hunt');
  assert.deepEqual(grade1.destination, { x: 42, y: 30 });

  g.aiPolicy = { kind: 'classic-dos', grade: 2 };
  const grade2 = classicWarshipComputerEscort(g, g.units[1], 2);
  assert.equal(grade2.kind, 'hunt');

  const kept = lab([
    ship('t', 'transport', 40, 31),
    ship('dd', 'destroyer', 40, 30, { kind: 'escort', targetId: 't' }),
  ], 2);
  classicRememberHuntSighting(kept, 'blue', 'transport', { x: 42, y: 30 });
  assert.equal(classicWarshipComputerEscort(kept, kept.units[1], 2).kind, 'keep');

  const carrier = lab([
    ship('c', 'carrier', 40, 30),
  ]);
  classicRememberHuntSighting(carrier, 'blue', 'transport', { x: 42, y: 30 });
  assert.equal(classicWarshipComputerEscort(carrier, carrier.units[0], 1).kind, 'skip');

  const next = playAiOpponent(g, 'blue');
  const moved = next.units.find(u => u.id === 'dd');
  // The hunt is two steps east. On the second square the order tick's random
  // ring step (`0x3F0C`) turns it north onto coastal water at 42,28, which the
  // move check `099C` and the grade-2 danger probe `0x4B52` allow, and it
  // spends its allowance before reaching the hunt square.
  assert.deepEqual(moved.position, { x: 41, y: 29 });
  assert.deepEqual(moved.order, { kind: 'move-to', destination: { x: 42, y: 30 } });
  assert.equal(moved.spent, 3);
});

test('a warship that has reached its hunt square chooses again', () => {
  const g = lab([
    ship('dd', 'destroyer', 42, 30, { kind: 'move-to', destination: { x: 42, y: 30 } }),
  ]);
  classicRememberHuntSighting(g, 'blue', 'transport', { x: 42, y: 30 });
  classicRememberHuntSighting(g, 'blue', 'transport', { x: 44, y: 30 });
  const again = classicWarshipComputerEscort(g, g.units[0], 1);
  assert.equal(again.kind, 'hunt');
  assert.deepEqual(again.destination, { x: 44, y: 30 });
});
