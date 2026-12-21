import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRulesLab,setFlightPath,advanceLabRound,updateAllKnowledge,exportSave,importSave} from '../dist/engine/index.js';

// Manual p. 40: a flight path runs between two of your cities, at most 20 squares apart.
// Fighters landing in or built in the first city fly on to the second.
const city=(g,id)=>g.cities.find(c=>c.id===id);
const withFrontier=()=>{const g=makeRulesLab();city(g,'c1').owner='blue';city(g,'c3').owner='blue';return g;};

test('a flight path joins two of your cities within 20 squares',()=>{
 const g=withFrontier();
 assert.equal(city(setFlightPath(g,'c-blue','c1'),'c-blue').flightPath,'c1');
 assert.throws(()=>setFlightPath(g,'c-blue','c3'),/20-square/,'c3 is 25 squares away');
 assert.throws(()=>setFlightPath(g,'c-blue','c-red'),/your cities/);
 assert.throws(()=>setFlightPath(g,'c-blue','c-blue'),/another/);
 assert.throws(()=>setFlightPath(g,'c-red','c-blue'),/your cities/);
 assert.equal(city(setFlightPath(setFlightPath(g,'c-blue','c1'),'c-blue',null),'c-blue').flightPath,undefined);
});
test('an idle fighter in the city flies on along the path at the start of the turn',()=>{
 let g=setFlightPath(withFrontier(),'c-blue','c1');
 g.units.push({...structuredClone(g.units[0]),id:'f',kind:'fighter',fuel:20,position:{x:8,y:25},order:{kind:'none'}});
 g.units.push({...structuredClone(g.units[0]),id:'s',kind:'fighter',fuel:20,position:{x:8,y:25},order:{kind:'sentry'}});
 updateAllKnowledge(g);
 for(let round=0;round<4&&!(g.units.find(u=>u.id==='f').position.x===20);round++)g=advanceLabRound(g);
 assert.deepEqual(g.units.find(u=>u.id==='f').position,{x:20,y:16});
 assert.deepEqual(g.units.find(u=>u.id==='s').position,{x:8,y:25},'a sentried fighter stays');
 assert.equal(g.rng.draws,0);
});
test('a flight path to a lost city is dropped',()=>{
 let g=setFlightPath(withFrontier(),'c-blue','c1');
 city(g,'c1').owner='red';
 g=advanceLabRound(g);
 assert.equal(city(g,'c-blue').flightPath,undefined);
});
test('flight paths round-trip through a save, and a bad one is rejected',()=>{
 const g=setFlightPath(withFrontier(),'c-blue','c1');
 assert.equal(city(importSave(exportSave(g)),'c-blue').flightPath,'c1');
 const bad=JSON.parse(exportSave(g));
 const saved=(bad.game??bad).cities.find(c=>c.id==='c-blue');saved.flightPath='nowhere';
 assert.throws(()=>importSave(JSON.stringify(bad)),/flight path/i);
});
