import test from 'node:test';
import assert from 'node:assert/strict';
import {PICK_DIM_ALPHA,unitAlpha} from '../dist/ui/pick-dim.js';

test('Outside a picking mode units keep their usual opacity',()=>{
  assert.equal(unitAlpha({id:'a',stale:false},null,null),1);
  assert.equal(unitAlpha({id:'a',stale:true},null,undefined),.48);
});

test('In Escort mode, units that cannot be picked are dimmed; candidates and the selected unit are not',()=>{
  const pickable=new Set(['own-2','own-3']);
  assert.equal(PICK_DIM_ALPHA,.45);
  assert.equal(unitAlpha({id:'own-2',stale:false},'own-1',pickable),1,'a candidate stays bright');
  assert.equal(unitAlpha({id:'own-1',stale:false},'own-1',pickable),1,'the unit giving the order stays bright');
  assert.equal(unitAlpha({id:'enemy',stale:false},'own-1',pickable),PICK_DIM_ALPHA,'an enemy cannot be escorted');
  assert.equal(unitAlpha({id:'enemy',stale:true},'own-1',pickable),.48*PICK_DIM_ALPHA,'a stale sighting fades further');
});
