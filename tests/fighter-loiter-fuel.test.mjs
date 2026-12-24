import test from 'node:test';import assert from 'node:assert/strict';
import {makeRulesLab,endTurn,moveUnit,setOrder,updateAllKnowledge,exportSave,importSave,playAiOpponent} from '../dist/engine/index.js';
import {movementAllowance} from '../dist/engine/units.js';
import {reportOf} from './report-match.mjs';
function airborne(){const g=makeRulesLab(),base=g.units[0];g.units=[{...structuredClone(base),id:'f',owner:'blue',kind:'fighter',position:{x:40,y:50},fuel:20}];g.tiles[50*g.width+40]='sea';g.tiles[50*g.width+41]='sea';updateAllKnowledge(g);return g;}
test('Stationary airborne fighters burn fuel each owner turn and crash',()=>{
 let g=airborne();for(let i=0;i<3;i++){g=endTurn(g);assert.equal(g.units[0].fuel,15-i*5);g=endTurn(g);}
 g=endTurn(g);assert.equal(g.units.length,0);assert.ok(g.events.some(e=>e.kind==='fuel'&&reportOf(['fighter.crashed','fighter.crashedAirborne'])(e)));
});
test('Movement and loitering charge a single turn budget, and skip cannot evade it',()=>{
 const g=airborne(),moved=moveUnit(g,'f',{x:41,y:50});assert.equal(moved.units[0].fuel,19);assert.equal(endTurn(moved).units[0].fuel,15);
 const skipped=setOrder(g,'f',{kind:'skip'});assert.equal(skipped.units[0].fuel,15);assert.equal(endTurn(skipped).units[0].fuel,15);
 assert.equal(g.units[0].fuel,20);assert.deepEqual(endTurn(importSave(exportSave(moved))),endTurn(moved));
});
test('Classic AI charges loiter fuel when an activation ends, and endTurn does not charge twice',()=>{
  const g=makeRulesLab();
  g.aiPolicy={kind:'classic-dos',grade:1};
  const base=g.units.find(u=>u.kind==='army');
  g.units=[{...structuredClone(base),id:'f',owner:'blue',kind:'fighter',fuel:20,spent:0,position:{x:40,y:50},aboard:null,order:{kind:'none'}}];
  g.tiles[50*g.width+40]='sea';
  g.active='blue';
  updateAllKnowledge(g);
  const turned=playAiOpponent(g,'blue');
  const jet=turned.units.find(u=>u.id==='f');
  assert.ok(jet);
  assert.equal(jet.fuel,15);
  assert.equal(jet.spent,movementAllowance(jet));
  const afterEnd=endTurn(turned);
  const later=afterEnd.units.find(u=>u.id==='f');
  assert.ok(later);
  assert.equal(later.fuel,15);
});
test('Friendly city and carrier-based fighters do not consume loiter fuel',()=>{
 const g=airborne();g.units[0].position={...g.cities.find(c=>c.owner==='blue').position};assert.equal(endTurn(g).units[0].fuel,20);
 const h=airborne();h.units.push({...structuredClone(h.units[0]),id:'carrier',kind:'carrier',fuel:null});h.units[0].aboard='carrier';assert.equal(endTurn(h).units.find(u=>u.id==='f').fuel,20);
});
