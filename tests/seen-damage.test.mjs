import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRulesLab,adjudicateCombat,getPlayerView,knownDamageNow,exportSave,importSave,updateAllKnowledge} from '../dist/engine/index.js';

const copy=(u,patch)=>({...structuredClone(u),...patch});
/** Blue army u1 beside a red cruiser; the cruiser wins after taking `hitsOnCruiser` hits. */
function cruiserWins(hitsOnCruiser,priorDamage=0){
  const g=makeRulesLab();
  g.units.push(copy(g.units[1],{id:'enemy',owner:'red',kind:'cruiser',damage:priorDamage,position:{x:10,y:25}}));
  updateAllKnowledge(g);
  const hits=[...Array(hitsOnCruiser).fill('attacker'),'defender'];
  return {before:g,after:adjudicateCombat(g,{attackerId:'u1',defenderId:'enemy',hits})};
}

test('The loser records the hits its unit landed on the winner, and the view carries them',()=>{
  const {before,after}=cruiserWins(2);
  assert.deepEqual(after.knowledge.blue.seenDamage.enemy,{damage:2,round:before.round});
  assert.equal(after.knowledge.red.seenDamage?.u1,undefined,'the winner learns nothing it keeps: the loser is gone');
  const sight=getPlayerView(after,'blue').enemies.find(e=>e.id==='enemy');
  assert.ok(sight,'the cruiser stays on the chart as a sighting');
  assert.equal(sight.damageAtLeast,2);
  assert.equal(before.knowledge.blue.seenDamage,undefined,'adjudication does not touch its input');
});

test('Damage the enemy already had, and nobody saw, is not counted',()=>{
  const {after}=cruiserWins(1,3);
  assert.equal(after.units.find(u=>u.id==='enemy').damage,4);
  assert.equal(after.knowledge.blue.seenDamage.enemy.damage,1);
});

test('A second fight adds to what was seen',()=>{
  const {after:first}=cruiserWins(1);
  const g=structuredClone(first);
  g.units.push(copy(g.units.find(u=>u.kind==='army'&&u.owner==='blue')??makeRulesLab().units[0],{id:'u9',owner:'blue',kind:'army',damage:0,spent:0,position:{x:9,y:25}}));
  const second=adjudicateCombat(g,{attackerId:'u9',defenderId:'enemy',hits:['attacker','attacker','defender']});
  assert.equal(second.knowledge.blue.seenDamage.enemy.damage,3);
  assert.equal(getPlayerView(second,'blue').enemies.find(e=>e.id==='enemy').damageAtLeast,3);
});

test('Ships may repair one point a round after they were seen; armies and fighters never repair',()=>{
  const entry={damage:3,round:10};
  assert.equal(knownDamageNow(entry,'cruiser',10),3);
  assert.equal(knownDamageNow(entry,'cruiser',12),1);
  assert.equal(knownDamageNow(entry,'cruiser',20),0);
  assert.equal(knownDamageNow(entry,'army',20),3);
  assert.equal(knownDamageNow(entry,'fighter',20),3);
  assert.equal(knownDamageNow(undefined,'army',1),0);
  const {after}=cruiserWins(2);
  const later={...structuredClone(after),round:after.round+2};
  assert.equal(getPlayerView(later,'blue').enemies.find(e=>e.id==='enemy').damageAtLeast,undefined,'two rounds later the cruiser may be whole');
});

test('Seen damage is never more than the real damage',()=>{
  const {after}=cruiserWins(2);
  const g=structuredClone(after);
  g.knowledge.blue.seenDamage.enemy={damage:5,round:g.round};
  g.units.find(u=>u.id==='enemy').damage=2;
  g.units.push(copy(makeRulesLab().units[0],{id:'u9',owner:'blue',kind:'army',damage:0,spent:0,position:{x:9,y:25}}));
  const next=adjudicateCombat(g,{attackerId:'u9',defenderId:'enemy',hits:['attacker','defender']});
  assert.equal(next.knowledge.blue.seenDamage.enemy.damage,next.units.find(u=>u.id==='enemy').damage);
});

test('A destroyed unit is forgotten',()=>{
  const {after}=cruiserWins(1);
  const g=structuredClone(after);
  g.units.push(copy(makeRulesLab().units[0],{id:'u9',owner:'blue',kind:'army',damage:0,spent:0,position:{x:9,y:25}}));
  const left=8-g.units.find(u=>u.id==='enemy').damage;
  const won=adjudicateCombat(g,{attackerId:'u9',defenderId:'enemy',hits:Array(left).fill('attacker')});
  assert.equal(won.units.some(u=>u.id==='enemy'),false);
  assert.equal(won.knowledge.blue.seenDamage.enemy,undefined);
});

test('Saves keep seen damage; old saves without it load; bad entries are refused',()=>{
  const {after}=cruiserWins(2);
  assert.deepEqual(importSave(exportSave(after)).knowledge.blue.seenDamage,{enemy:after.knowledge.blue.seenDamage.enemy});
  const old=JSON.parse(exportSave(after));
  delete old.game?.knowledge?.blue?.seenDamage;delete old.knowledge?.blue?.seenDamage;
  assert.doesNotThrow(()=>importSave(JSON.stringify(old)));
  const bad=JSON.parse(exportSave(after));
  const k=(bad.game??bad).knowledge.blue;k.seenDamage={enemy:{damage:-1,round:1}};
  assert.throws(()=>importSave(JSON.stringify(bad)),/seen damage/);
});
