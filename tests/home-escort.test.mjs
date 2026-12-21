import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCampaignMap,makeRulesLab,escortSquares,goHomeTarget,setOrder,runMoveToOrders,advanceLabRound,updateAllKnowledge,importSave,exportSave} from '../dist/engine/index.js';
const get=(g,id)=>g.units.find(u=>u.id===id);

// DOS Go Home (0x11FBE): ships go to the nearest own port they can reach,
// fighters to the nearest own city or carrier within full fuel, and armies cannot.
test('Go Home sails a ship into a friendly port and clears order without combat',()=>{
 let g=makeRulesLab();
 g=setOrder(g,'u2',{kind:'go-home'});
 g=runMoveToOrders(g);
 assert.deepEqual(get(g,'u2').position,{x:8,y:25});
 assert.equal(get(g,'u2').order.kind,'none');
 assert.equal(g.rng.draws,0);
});
test('Go Home continues across turns and selects a reachable friendly port',()=>{
 let g=makeRulesLab();
 get(g,'u2').position={x:1,y:25};updateAllKnowledge(g);
 g=setOrder(g,'u2',{kind:'go-home'});
 for(let round=0;round<12&&get(g,'u2').order.kind!=='none';round++)
   g=round===0?runMoveToOrders(g):advanceLabRound(g);
 assert.deepEqual(get(g,'u2').position,{x:8,y:25});
 assert.equal(get(g,'u2').order.kind,'none');
});
test('Go Home is refused for an army',()=>{
 const g=makeRulesLab();
 assert.equal(goHomeTarget(g,get(g,'u1')),null);
 assert.throws(()=>setOrder(g,'u1',{kind:'go-home'}),/Armies cannot go home/);
});
const fighterAt=(g,position)=>{g.units.push({...structuredClone(get(g,'u1')),id:'fighter',kind:'fighter',fuel:20,position});updateAllKnowledge(g);return g;};
test('Go Home lands a fighter on a nearer friendly carrier',()=>{
 let g=fighterAt(makeRulesLab(),{x:2,y:20});
 g.units.push({...structuredClone(get(g,'u2')),id:'carrier',kind:'carrier',position:{x:2,y:25}});updateAllKnowledge(g);
 assert.deepEqual(goHomeTarget(g,get(g,'fighter')),{x:2,y:25});
 g=runMoveToOrders(setOrder(g,'fighter',{kind:'go-home'}));
 assert.deepEqual(get(g,'fighter').position,{x:2,y:25});
 assert.equal(get(g,'fighter').aboard,'carrier');
 assert.equal(get(g,'fighter').order.kind,'none');
});
test('Go Home is refused for a fighter with no city or carrier within its fuel range',()=>{
 const g=fighterAt(makeRulesLab(),{x:29,y:25});
 assert.equal(goHomeTarget(g,get(g,'fighter')),null);
 assert.throws(()=>setOrder(g,'fighter',{kind:'go-home'}),/within reach/);
 get(g,'fighter').position={x:28,y:25};
 assert.deepEqual(goHomeTarget(g,get(g,'fighter')),{x:8,y:25},'20 squares is in range');
});
// A second blue destroyer at sea, west of the lab's destroyer u2 (both in the sea west of the city at 8,25).
const withEscortShip=g=>{g.units.push({...structuredClone(get(g,'u2')),id:'escort',position:{x:1,y:25}});updateAllKnowledge(g);return g;};
test('Escort follows another friendly ship without stacking or combat',()=>{
 let g=withEscortShip(makeRulesLab());
 g=setOrder(g,'escort',{kind:'escort',targetId:'u2'});
 for(let i=0;i<8;i++)g=i===0?runMoveToOrders(g):advanceLabRound(g);
 const follower=get(g,'escort'),target=get(g,'u2');
 assert.ok(Math.max(Math.abs(follower.position.x-target.position.x),Math.abs(follower.position.y-target.position.y))<=2,'within two squares (manual p. 39)');
 assert.notDeepEqual(follower.position,target.position);
 assert.equal(follower.order.kind,'escort');
 assert.equal(g.rng.draws,0);
});
test('An escort keeps station behind the course of the ship it escorts',()=>{
 const g=withEscortShip(makeRulesLab());
 const target=get(g,'u2'),escort=get(g,'escort');
 target.position={x:5,y:25};target.order={kind:'go-direction',direction:{x:1,y:0}};
 escort.position={x:3,y:25};
 assert.deepEqual(escortSquares(g,escort,target),[],'two squares behind holds station');
 for(const ahead of [{x:6,y:25},{x:7,y:25},{x:5,y:24}]){
   escort.position=ahead;
   const squares=escortSquares(g,escort,target);
   assert.ok(squares.length>0);
   assert.ok(squares.every(p=>p.x<5&&Math.max(Math.abs(p.x-5),Math.abs(p.y-25))<=2),JSON.stringify(ahead));
 }
 target.order={kind:'none'};escort.position={x:7,y:25};
 assert.deepEqual(escortSquares(g,escort,target),[],'a ship with no course may be escorted from any side');
});
test('Escort refuses enemy, self, and nonexistent target',()=>{
 const g=makeRulesLab();
 for(const targetId of ['u2','u3','absent'])
   assert.throws(()=>setOrder(g,'u2',{kind:'escort',targetId}),/Escort/);
});
test('Only a ship can escort, and only another friendly ship (DOS E key; manual p. 39)',()=>{
 const g=withEscortShip(makeRulesLab());
 assert.throws(()=>setOrder(g,'u1',{kind:'escort',targetId:'u2'}),/Only a ship can escort/,'an army cannot escort');
 assert.throws(()=>setOrder(g,'escort',{kind:'escort',targetId:'u1'}),/another friendly ship/,'a ship cannot escort an army');
 const fighter={...structuredClone(get(g,'u1')),id:'fighter',kind:'fighter',fuel:20,position:{x:9,y:24}};
 g.units.push(fighter);
 assert.throws(()=>setOrder(g,'fighter',{kind:'escort',targetId:'u2'}),/Only a ship can escort/,'a fighter cannot escort');
 assert.throws(()=>setOrder(g,'escort',{kind:'escort',targetId:'fighter'}),/another friendly ship/,'a ship cannot escort a fighter');
 assert.equal(setOrder(g,'escort',{kind:'escort',targetId:'u2'}).units.find(u=>u.id==='escort').order.kind,'escort');
});
test('Escort clears order if its target disappears',()=>{
 let g=withEscortShip(makeRulesLab());
 g=setOrder(g,'escort',{kind:'escort',targetId:'u2'});
 g.units=g.units.filter(u=>u.id!=='u2');updateAllKnowledge(g);
 g=runMoveToOrders(g);
 assert.equal(get(g,'escort').order.kind,'none');
});
test('Go Home and Escort roundtrip through save files',()=>{
 let g=withEscortShip(makeRulesLab());
 g=setOrder(g,'escort',{kind:'escort',targetId:'u2'});
 g=setOrder(g,'u2',{kind:'go-home'});
 assert.deepEqual(importSave(exportSave(g)).units,g.units);
});
test('Malformed escort references are rejected by save validation',()=>{
 const g=makeRulesLab();
 for(const targetId of ['u3','u1','missing']){
   const edited=structuredClone(g);
   edited.units[0].order={kind:'escort',targetId};
   assert.throws(()=>importSave(JSON.stringify(edited)),/escort/i);
 }
});
test('A saved escort that involves an army or fighter loads with no order',()=>{
 // Saves from before 0.13.8 could hold these; loading must not fail.
 const g=withEscortShip(makeRulesLab());
 const armyEscort=structuredClone(g);armyEscort.units.find(u=>u.id==='u1').order={kind:'escort',targetId:'u2'};
 assert.equal(importSave(JSON.stringify(armyEscort)).units.find(u=>u.id==='u1').order.kind,'none');
 const escortingArmy=structuredClone(g);escortingArmy.units.find(u=>u.id==='escort').order={kind:'escort',targetId:'u1'};
 assert.equal(importSave(JSON.stringify(escortingArmy)).units.find(u=>u.id==='escort').order.kind,'none');
 const shipEscort=structuredClone(g);shipEscort.units.find(u=>u.id==='escort').order={kind:'escort',targetId:'u2'};
 assert.equal(importSave(JSON.stringify(shipEscort)).units.find(u=>u.id==='escort').order.kind,'escort','a ship escort is kept');
});

test('Go Home may enter an owned city containing another friendly unit',()=>{
 let g=makeRulesLab();
 const guard={...structuredClone(get(g,'u1')),id:'guard',position:{x:8,y:25}};
 g.units.push(guard);updateAllKnowledge(g);
 g=setOrder(g,'u2',{kind:'go-home'});
 g=runMoveToOrders(g);
 assert.deepEqual(get(g,'u2').position,{x:8,y:25});
 assert.equal(get(g,'u2').order.kind,'none');
});

test('ships keep their own speeds under escort: a destroyer leaving a transport behind (manual p. 39)',()=>{
 // "Destroyers can move three spaces per turn, whereas all the other ships move only two ...
 // the destroyer will soon leave the following ship far behind." Nothing slows down to stay together.
 let g=makeCampaignMap('islands',7,'user-vs-computer',false,{size:'small'});
 g.tiles.fill('sea');g.cities=[];
 const base={owner:'blue',spent:0,aboard:null,damage:0,fuel:null};
 g.units=[
   {...base,id:'lead',kind:'destroyer',position:{x:10,y:15},order:{kind:'go-direction',direction:{x:1,y:0}}},
   {...base,id:'follow',kind:'transport',position:{x:8,y:15},order:{kind:'escort',targetId:'lead'}},
 ];
 updateAllKnowledge(g,false);
 const gap=()=>Math.max(Math.abs(get(g,'lead').position.x-get(g,'follow').position.x),Math.abs(get(g,'lead').position.y-get(g,'follow').position.y));
 for(let turn=0;turn<3;turn++){for(const u of g.units)u.spent=0;g=runMoveToOrders(g);}
 assert.equal(get(g,'lead').position.x,19,'the destroyer moved 3 squares a turn');
 assert.equal(get(g,'follow').order.kind,'escort');
 assert.ok(gap()>2,`the transport fell behind (gap ${gap()})`);
});
