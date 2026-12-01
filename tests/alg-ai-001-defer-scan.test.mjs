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

test('reaching a move-to with a point left re-ticks and spends that point', () => {
  const next = playAiOpponent(lane([ship('aa', 40, 42)]), 'blue');
  const moved = next.units.find(unit => unit.id === 'aa');
  // Two steps land on the destination. The next square calls the order tick
  // again, and the leftover point carries the ship one square farther.
  // The lane still has x=44, so a second activation would have gone there.
  assert.deepEqual(moved.position, { x: 43, y: 30 });
  assert.equal(moved.spent, 3);
  assert.equal(moved.order.kind, 'none');
});

test('a ship blocked on a one-square lane moves after the blocker leaves', () => {
  const next = playAiOpponent(lane([ship('aa', 40, 43), ship('bb', 41, 44)]), 'blue');
  const aa = next.units.find(unit => unit.id === 'aa');
  const bb = next.units.find(unit => unit.id === 'bb');
  assert.deepEqual(bb.position, { x: 44, y: 30 });
  assert.deepEqual(aa.position, { x: 43, y: 30 });
  assert.equal(aa.spent, 3);
});
