import test from 'node:test';
import assert from 'node:assert/strict';
import {END_TURN_GRACE_MS,endTurnGraceMs} from '../dist/ui/end-turn-grace.js';

test('End turn can be undone for 3 s (Edward 2026-12-12)',()=>{
  assert.equal(END_TURN_GRACE_MS,3000);
  assert.equal(endTurnGraceMs(undefined),3000);
});

test('a smoke may set any non-negative number; anything else gets the default',()=>{
  assert.equal(endTurnGraceMs(0),0);
  assert.equal(endTurnGraceMs(50),50);
  for(const bad of [-1,'50',null,Number.NaN])assert.equal(endTurnGraceMs(bad),3000,String(bad));
});
