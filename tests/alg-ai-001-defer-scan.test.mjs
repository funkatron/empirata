import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAiVsAiLab, playAiOpponent, updateAllKnowledge } from '../dist/engine/index.js';

function ship(id, x, destinationX) {
  return {
    id,
    owner: 'blue',
    kind: 'destroyer',
    position: { x, y: 30 },
    order: { kind: 'move-to', destination: { x: destinationX, y: 30 } },
    spent: 0,
    damage: 0,
    fuel: null,
    aboard: null,
  };
}

function lane(units) {
  const g = makeAiVsAiLab();
  g.units = units;
  g.cities = [];
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.active = 'blue';
  g.rng = { seed: 2, draws: 0 };
  g.tiles.fill('land');
  for (let y = 28; y <= 32; y += 1) {
    for (let x = 38; x <= 46; x += 1) {
      const i = y * g.width + x;
      const sea = y === 30 && x >= 40 && x <= 44;
      g.tiles[i] = sea ? 'sea' : 'land';
      g.knowledge.blue.terrain[i] = sea ? 'sea' : 'land';
    }
  }
  updateAllKnowledge(g);
  return g;
}

test('a ship that already stepped is not activated again', () => {
  const next = playAiOpponent(lane([ship('aa', 40, 42)]), 'blue');
  const moved = next.units.find(unit => unit.id === 'aa');
  assert.deepEqual(moved.position, { x: 42, y: 30 });
  assert.equal(moved.spent, 2);
});

test('a ship blocked on a one-square lane moves after the blocker leaves', () => {
  const next = playAiOpponent(lane([ship('aa', 40, 43), ship('bb', 41, 44)]), 'blue');
  const aa = next.units.find(unit => unit.id === 'aa');
  const bb = next.units.find(unit => unit.id === 'bb');
  assert.deepEqual(bb.position, { x: 44, y: 30 });
  assert.deepEqual(aa.position, { x: 43, y: 30 });
  assert.equal(aa.spent, 3);
});
