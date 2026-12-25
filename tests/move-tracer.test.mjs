import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceLabRound, exportSave, makeCampaignMap, setMoveTracer } from '../dist/engine/index.js';

const watched = () => makeCampaignMap('continents', 4242, 'ai-vs-ai', false, { algorithm: 'organic-v1', aiPolicy: { kind: 'classic-dos', grade: 1 } });

test('A step listener hears single-square steps and does not change play', () => {
  let plain = watched();
  let heard = watched();
  const steps = [];
  for (let round = 0; round < 40; round++) {
    plain = advanceLabRound(plain);
    const before = setMoveTracer((id, from, to) => steps.push({ id, from, to }));
    try { heard = advanceLabRound(heard); } finally { setMoveTracer(before); }
  }
  assert.equal(exportSave(heard), exportSave(plain));
  assert.ok(steps.length > 50, `expected many steps in 40 rounds, heard ${steps.length}`);
  for (const { from, to } of steps) {
    assert.equal(Math.max(Math.abs(from.x - to.x), Math.abs(from.y - to.y)), 1);
  }
});

test('A cleared listener hears nothing more', () => {
  const steps = [];
  const listener = (id, from, to) => steps.push({ id, from, to });
  assert.equal(setMoveTracer(listener), null);
  assert.equal(setMoveTracer(null), listener);
  let game = watched();
  for (let round = 0; round < 10; round++) game = advanceLabRound(game);
  assert.equal(steps.length, 0);
});
