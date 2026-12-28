import test from 'node:test';
import assert from 'node:assert/strict';
import {getPlayerView,makeRulesLab,orderGroup,runMoveToOrders,updateAllKnowledge} from '../dist/engine/index.js';
import {groupBlock,unitsInBox} from '../dist/ui/group.js';

// Manual p. 42 (Group Survey): one order to every unit in a box, wherever it applies.
const get=(g,id)=>g.units.find(u=>u.id===id);
/** Land west of x=20, sea from there on; six armies at x=14, a fighter, a transport at 20,20 with one army aboard. */
function field(){
  const g=makeRulesLab(),army=get(g,'u1'),ship=get(g,'u2');
  g.tiles=g.tiles.map((_,i)=>i%g.width<20?'land':'sea');
  g.cities=g.cities.filter(c=>c.owner);
  g.units=[];
  for(let i=0;i<5;i++)g.units.push({...structuredClone(army),id:`a${i}`,dosSlot:i,position:{x:16,y:17+i}});
  g.units.push({...structuredClone(army),id:'plane',dosSlot:10,kind:'fighter',fuel:20,position:{x:15,y:20}});
  g.units.push({...structuredClone(ship),id:'ship',dosSlot:11,kind:'transport',position:{x:20,y:20}});
  g.units.push({...structuredClone(army),id:'aboard',dosSlot:12,position:{x:20,y:20},aboard:'ship'});
  g.units.push({...structuredClone(army),id:'foe',dosSlot:13,owner:'red',position:{x:90,y:5}});
  g.knowledge.blue.terrain=[...g.tiles];
  updateAllKnowledge(g);
  return g;
}
const all=['a0','a1','a2','a3','a4','plane','ship'];

test('one Move To brings the armies of a group aboard a transport',()=>{
  const armies=['a0','a1','a2','a3','a4'];
  const {game,given}=orderGroup(field(),armies,{kind:'move-to',destination:{x:20,y:20}});
  assert.equal(given,5);
  let g=game;
  for(let i=0;i<10;i++){for(const u of g.units)u.spent=0;g=runMoveToOrders(g);}
  assert.equal(g.units.filter(u=>u.aboard==='ship').length,6);
});
test('an order reaches the units it fits and leaves the others as they were',()=>{
  const g=field(),{game,given}=orderGroup(g,all,{kind:'random'});
  assert.equal(given,6,'not the fighter');
  assert.equal(get(game,'plane').order.kind,'none');
  assert.equal(orderGroup(g,all,{kind:'load-ship'}).given,1);
  assert.equal(orderGroup(g,all,{kind:'sentry'}).given,6,'a fighter in the air cannot stand sentry');
  assert.equal(get(g,'a0').order.kind,'none','the given game is not changed');
});
test('a group order is a person\'s order: it is watched for contacts, and Clear ends it',()=>{
  const {game}=orderGroup(field(),all,{kind:'move-to',destination:{x:10,y:18}});
  assert.ok(get(game,'a0').contactWatch);
  const cleared=orderGroup(game,all,{kind:'none'}).game;
  assert.equal(get(cleared,'a0').order.kind,'none');
  assert.equal(get(cleared,'a0').contactWatch,undefined);
});
test('refused: an order that fits nobody, one that needs a unit of its own, and other players\' units',()=>{
  const g=field();
  assert.throws(()=>orderGroup(g,['a0','a1'],{kind:'load-ship'}),/No unit/);
  assert.throws(()=>orderGroup(g,all,{kind:'escort',targetId:'ship'}),/cannot be given to a group/);
  assert.throws(()=>orderGroup(g,['foe','missing'],{kind:'sentry'}),/No unit/);
});
test('the box takes own units on its squares, drawn either way, without those aboard',()=>{
  const units=getPlayerView(field(),'blue').ownUnits;
  const ids=box=>unitsInBox(units,box).map(u=>u.id).sort();
  assert.deepEqual(ids({from:{x:20,y:20},to:{x:15,y:19}}),['a2','a3','plane','ship']);
  assert.deepEqual(ids({from:{x:15,y:19},to:{x:20,y:20}}),['a2','a3','plane','ship']);
});
test('the panel counts the group by type and turns off orders that fit none of it',()=>{
  const view=getPlayerView(field(),'blue');
  const html=groupBlock(view,{from:{x:16,y:17},to:{x:16,y:21}});
  assert.match(html,/Group · 5 units/);
  assert.match(html,/Army<\/span><b>5<\/b>/);
  const off=[...html.matchAll(/data-group-order="([\w-]+)" disabled/g)].map(m=>m[1]);
  assert.deepEqual(off,['go-home','load-ship','unload-ship']);
});
