import test from 'node:test';
import assert from 'node:assert/strict';
import {adjudicateCombat,cleanShipName,eventParts,exportSave,importSave,localUnitName,makeRulesLab,nameShip,SHIP_NAME_MAX,updateAllKnowledge} from '../dist/engine/index.js';

// Manual p. 25: ships can be named, up to 16 characters and more than one word.
const get=(g,id)=>g.units.find(u=>u.id===id);

test('a named ship keeps its prefix and hull number, through a save',()=>{
  const g=importSave(exportSave(nameShip(makeRulesLab(),'u2','  Sea   Vixen ')));
  assert.equal(get(g,'u2').name,'Sea Vixen');
  assert.equal(localUnitName(get(g,'u2'),'en'),'BNS Sea Vixen (DD-2)');
});
test('an empty name gives the ship back the name the game gave it',()=>{
  const g=nameShip(nameShip(makeRulesLab(),'u2','Sea Vixen'),'u2','  ');
  assert.equal(get(g,'u2').name,undefined);
  assert.equal(localUnitName(get(g,'u2'),'en'),'BNS Spruance (DD-2)');
});
test('only your own ships can be named',()=>{
  const g=makeRulesLab();
  g.units.push({...structuredClone(get(g,'u2')),id:'foe',owner:'red'});
  for(const id of ['u1','foe','missing'])assert.throws(()=>nameShip(g,id,'Sea Vixen'),/own ships/);
});
test('names are cut to 16 characters and lose what HTML could read; letters of any language stay',()=>{
  assert.equal(cleanShipName('<img src="x">&`'),'img src x');
  assert.equal([...cleanShipName('ABCDEFGHIJKLMNOPQRSTUVWXYZ')].length,SHIP_NAME_MAX);
  assert.equal(cleanShipName('Königin Élise'),'Königin Élise');
  assert.equal(cleanShipName('St. Mary’s #2'),'St. Mary’s #2');
});
test('a save with a name the game would not have kept is refused',()=>{
  for(const [id,name] of [['u2','<b>x</b>'],['u2',''],['u2',7],['u1','Bravo']]){
    const save=JSON.parse(exportSave(makeRulesLab()));
    save.units.find(u=>u.id===id).name=name;
    assert.throws(()=>importSave(JSON.stringify(save)),/ship name/);
  }
});
test('reports use the ship\'s name, also after it is sunk',()=>{
  const g=nameShip(makeRulesLab(),'u2','Sea Vixen');
  g.units.push({...structuredClone(get(g,'u2')),id:'u9',dosSlot:9,name:undefined,owner:'red',position:{x:6,y:25}});
  delete get(g,'u9').name;
  updateAllKnowledge(g);
  const after=adjudicateCombat(g,{attackerId:'u2',defenderId:'u9',hits:['defender','defender','defender']});
  const lost=after.events.find(e=>e.code==='combat.lost'&&e.recipient==='blue');
  assert.match(lost.message,/BNS Sea Vixen \(DD-2\)/);
  assert.ok(eventParts(lost,[],[]).some(p=>p.name==='BNS Sea Vixen (DD-2)'));
});
