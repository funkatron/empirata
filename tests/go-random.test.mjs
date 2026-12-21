import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRulesLab,setOrder,runMoveToOrders,advanceLabRound,updateAllKnowledge,terrainAt} from '../dist/engine/index.js';

// Manual p. 41: Go Random wanders, never into danger; the unit wakes beside an
// enemy unit or city; an army boards a transport with room. Fighters cannot.
const get=(g,id)=>g.units.find(u=>u.id===id);

test('an army wanders on land and a ship at sea, without fighting',()=>{
 let g=makeRulesLab();
 g=setOrder(setOrder(g,'u1',{kind:'random'}),'u2',{kind:'random'});
 for(let i=0;i<6;i++)g=i?advanceLabRound(g):runMoveToOrders(g);
 const army=get(g,'u1'),ship=get(g,'u2');
 assert.notDeepEqual(army.position,{x:9,y:25},'the army moved');
 assert.equal(terrainAt(g,army.position),'land');
 assert.equal(terrainAt(g,ship.position),'sea');
 assert.equal(army.order.kind,'random');
 assert.ok(g.events.every(e=>e.kind!=='combat'),'no combat');
});
test('a wandering unit wakes beside an enemy unit',()=>{
 let g=makeRulesLab();
 g.units.push({...structuredClone(get(g,'u1')),id:'foe',owner:'red',position:{x:10,y:25}});
 updateAllKnowledge(g);
 g=runMoveToOrders(setOrder(g,'u1',{kind:'random'}));
 assert.deepEqual(get(g,'u1').position,{x:9,y:25});
 assert.equal(get(g,'u1').order.kind,'none');
});
test('a wandering army may board its own transport, and stops wandering there',()=>{
 let boarded=0;
 for(let seed=1;seed<=40;seed++){
   let g=makeRulesLab();g.rng={seed,draws:0};
   Object.assign(get(g,'u2'),{kind:'transport',position:{x:7,y:25}});
   get(g,'u1').position={x:8,y:25};updateAllKnowledge(g);
   g=runMoveToOrders(setOrder(g,'u1',{kind:'random'}));
   const army=get(g,'u1');
   if(army.aboard){boarded++;assert.equal(army.order.kind,'none');}
 }
 assert.ok(boarded>0,'some seed boards the transport');
});
