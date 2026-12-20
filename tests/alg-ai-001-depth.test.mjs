import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicEscortStep,
  classicSanitizeTransportOrder,
  makeRulesLab,
  updateAllKnowledge,
} from '../dist/engine/index.js';

test('classicSanitizeTransportOrder clears escort on empty transport', () => {
  const tr = { kind: 'transport', order: { kind: 'escort', targetId: 'u1' } };
  assert.deepEqual(classicSanitizeTransportOrder(tr, 0), { kind: 'none' });
  assert.equal(classicSanitizeTransportOrder(tr, 1), null);
  assert.equal(classicSanitizeTransportOrder({ ...tr, order: { kind: 'load-ship' } }, 0), null);
  assert.equal(classicSanitizeTransportOrder({ ...tr, order: { kind: 'go-home' } }, 0), null);
});

test('classicEscortStep moves toward a station tile beside the target', () => {
  const g = makeRulesLab();
  g.tiles.fill('sea');
  const target = {
    ...g.units.find(u => u.kind === 'destroyer'),
    id: 'lead',
    owner: 'red',
    kind: 'destroyer',
    position: { x: 50, y: 30 },
    order: { kind: 'none' },
    fuel: null,
  };
  const escort = {
    ...target,
    id: 'escort',
    position: { x: 47, y: 30 },
    order: { kind: 'escort', targetId: 'lead' },
  };
  g.units = [escort, target];
  g.rng = { seed: 0xface1234, draws: 0 };
  updateAllKnowledge(g, false);
  const { step } = classicEscortStep(g, escort, 1);
  assert.ok(step);
  assert.equal(Math.max(Math.abs(step.x - escort.position.x), Math.abs(step.y - escort.position.y)), 1);
});