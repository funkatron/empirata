import test from 'node:test';
import assert from 'node:assert/strict';
import {adjudicateCityCapture,adjudicateCombat,endTurn,exportSave,getPlayerView,importSave,makeRulesLab,updateAllKnowledge} from '../dist/engine/index.js';
import {replayFrames} from '../dist/ui/attack-replay.js';

// Manual p. 37 (Combat Report): every attack on your units in the last turn can be replayed.
const get=(g,id)=>g.units.find(u=>u.id===id);
/** Red to move in round 1, its destroyer beside Blue's (which has one hit already) and its army beside Blue's port. */
function redsTurn(){
  const g=makeRulesLab();
  Object.assign(get(g,'u2'),{damage:1});
  g.units.push({...structuredClone(get(g,'u2')),id:'foe',dosSlot:9,owner:'red',damage:0,position:{x:6,y:25}});
  Object.assign(get(g,'u3'),{position:{x:8,y:24}});
  updateAllKnowledge(g);
  return endTurn(g);
}
const attack=(g,hits)=>adjudicateCombat(g,{attackerId:'foe',defenderId:'u2',hits});

test('an attack is kept for the side attacked, with its squares, strengths and hits, and for no one else',()=>{
  const g=attack(redsTurn(),['defender','attacker','attacker']);
  const [event,...rest]=getPlayerView(g,'blue').attacks;
  assert.equal(rest.length,0);
  assert.deepEqual(event.fight,{from:{x:6,y:25},at:{x:7,y:25},attacker:{owner:'red',kind:'destroyer',damage:0},
    defender:{owner:'blue',kind:'destroyer',damage:1},hits:'daa',attackerWon:true});
  assert.deepEqual(getPlayerView(g,'red').attacks,[]);
  assert.deepEqual(getPlayerView(importSave(exportSave(g)),'blue').attacks,[event]);
});
test('an attack that failed and an attack on a city are kept too',()=>{
  const g=attack(redsTurn(),['defender','defender','defender']);
  assert.equal(getPlayerView(g,'blue').attacks[0].fight.attackerWon,false);
  for(const outcome of ['captured','repelled']){
    const after=adjudicateCityCapture(redsTurn(),{armyId:'u3',cityId:'c-blue',outcome});
    const {fight}=getPlayerView(after,'blue').attacks[0];
    assert.equal(fight.defender,null);
    assert.equal(fight.attackerWon,outcome==='captured');
    assert.deepEqual(fight.at,{x:8,y:25});
  }
});
test('the attacks stay for the player\'s next turn and are gone the turn after',()=>{
  let g=endTurn(attack(redsTurn(),['defender','attacker','attacker']));
  assert.equal(g.active,'blue');
  assert.equal(getPlayerView(g,'blue').attacks.length,1);
  g=endTurn(endTurn(g));
  assert.equal(getPlayerView(g,'blue').attacks.length,0);
});
test('the pictures count strength down hit by hit to the outcome',()=>{
  const {fight}=getPlayerView(attack(redsTurn(),['defender','attacker','attacker']),'blue').attacks[0];
  assert.deepEqual(replayFrames(fight).map(f=>[f.attacker,f.defender,f.struck,f.done]),[
    [3,2,null,false],[2,2,'attacker',false],[2,1,'defender',false],[2,0,'defender',false],[2,0,null,true]]);
});
test('a save with a broken fight record is refused',()=>{
  const save=JSON.parse(exportSave(attack(redsTurn(),['defender','attacker','attacker'])));
  save.events.find(e=>e.fight).fight.hits='ax';
  assert.throws(()=>importSave(JSON.stringify(save)),/fight record/);
});
