import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAiVsAiLab, playAiOpponent, updateAllKnowledge } from '../dist/engine/index.js';

function openSea(g) {
  for (let y = 26; y <= 36; y += 1) {
    for (let x = 34; x <= 50; x += 1) {
      const i = y * g.width + x;
      g.tiles[i] = 'sea';
      g.knowledge.blue.terrain[i] = 'sea';
    }
  }
}

test('the movement scan starts at rand() % high water, so a hole does not shrink the table', () => {
  const g = makeAiVsAiLab();
  // Seed 2's first draw is 45. Slots 0 and 3 leave high water at 4, and 45 % 4
  // is 1, so slot 3 is activated before slot 0. A start of rand() % 1000 would
  // begin at 45 and activate slot 0 first.
  g.units = [
    {
      id: 'aa', owner: 'blue', kind: 'destroyer', dosSlot: 0,
      position: { x: 40, y: 30 }, order: { kind: 'none' },
      spent: 0, damage: 0, fuel: null, aboard: null,
    },
    {
      id: 'bb', owner: 'blue', kind: 'destroyer', dosSlot: 3,
      position: { x: 44, y: 32 }, order: { kind: 'none' },
      spent: 0, damage: 0, fuel: null, aboard: null,
    },
  ];
  g.cities = [];
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.active = 'blue';
  g.rng = { seed: 2, draws: 0 };
  openSea(g);
  updateAllKnowledge(g);
  const next = playAiOpponent(g, 'blue');
  const aa = next.units.find(unit => unit.id === 'aa');
  const bb = next.units.find(unit => unit.id === 'bb');
  assert.deepEqual(bb.position, { x: 41, y: 29 });
  assert.deepEqual(aa.position, { x: 40, y: 27 });
  assert.equal(aa.spent, 3);
  assert.equal(bb.spent, 3);
});

test('each movement scan, including the deferred scan, draws a new start slot', () => {
  const g = makeAiVsAiLab();
  g.units = [
    {
      id: 'aa', owner: 'blue', kind: 'army', dosSlot: 0,
      position: { x: 10, y: 10 }, order: { kind: 'sentry' },
      spent: 0, damage: 0, fuel: null, aboard: null,
    },
    {
      id: 'bb', owner: 'blue', kind: 'army', dosSlot: 1,
      position: { x: 12, y: 10 }, order: { kind: 'sentry' },
      spent: 0, damage: 0, fuel: null, aboard: null,
    },
  ];
  g.cities = [];
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.active = 'blue';
  g.rng = { seed: 2, draws: 0 };
  g.tiles.fill('land');
  updateAllKnowledge(g);
  const next = playAiOpponent(g, 'blue');
  assert.equal(next.rng.draws, 2);
  assert.equal(next.units.find(unit => unit.id === 'aa').order.kind, 'sentry');
  assert.equal(next.units.find(unit => unit.id === 'bb').spent, 0);
});
