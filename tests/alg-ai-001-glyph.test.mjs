import test from 'node:test';
import assert from 'node:assert/strict';
import { classicDosPlayerIndex, makeRulesLab } from '../dist/engine/index.js';

test('classicDosPlayerIndex is the player slot, 0 for an unknown side', () => {
  const g = makeRulesLab();
  assert.equal(classicDosPlayerIndex(g, g.players[0].id), 0);
  assert.equal(classicDosPlayerIndex(g, g.players[1].id), 1);
  assert.equal(classicDosPlayerIndex(g, 'nobody'), 0);
});
