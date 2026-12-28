import test from 'node:test';
import assert from 'node:assert/strict';
import {adjudicateCombat,disembarkArmy,endTurn,exportSave,importSave,loadShip,makeRulesLab,moveUnit,runMoveToOrders,setOrder,unloadShip,updateAllKnowledge} from '../dist/engine/index.js';

const get=(g,id)=>g.units.find(u=>u.id===id);
const round=g=>endTurn(endTurn(g));
/** Land west of x=20, sea from there on. Blue's army u1 at 15,20 and transport u2 at `ship`; homes out of the way. */
function coast(ship={x:20,y:20},change=()=>{}){
  const g=makeRulesLab();
  g.tiles=g.tiles.map((_,i)=>i%g.width<20?'land':'sea');
  g.cities=g.cities.filter(c=>c.owner);
  g.units=g.units.filter(u=>u.owner==='blue');
  get(g,'u1').position={x:15,y:20};
  Object.assign(get(g,'u2'),{kind:'transport',position:ship});
  change(g);
  // The whole map is charted.
  g.knowledge.blue.terrain=[...g.tiles];
  updateAllKnowledge(g);
  return g;
}
const more=(g,n,extra)=>{for(let i=0;i<n;i++)g.units.push({...structuredClone(get(g,'u1')),id:`m${i}`,dosSlot:50+i,...extra});};

test('Move To takes an army to a transport and aboard (manual pp. 42, 44)',()=>{
  let g=runMoveToOrders(setOrder(coast(),'u1',{kind:'move-to',destination:{x:20,y:20}}));
  for(let i=0;i<4;i++)g=round(g);
  assert.equal(get(g,'u1').aboard,'u2');
  assert.equal(get(g,'u1').order.kind,'none');
});

test('Move To a full transport ends beside it with a report, and nobody is lost',()=>{
  let g=coast(undefined,s=>more(s,6,{position:{x:20,y:20},aboard:'u2'}));
  g=runMoveToOrders(setOrder(g,'u1',{kind:'move-to',destination:{x:20,y:20}}));
  for(let i=0;i<5;i++)g=round(g);
  assert.equal(get(g,'u1').position.x,19);
  assert.equal(get(g,'u1').aboard,null);
  assert.ok(g.events.some(e=>e.code==='order.interrupted'));
});

test('a fighter on Move To a carrier follows it when it sails (manual p. 45)',()=>{
  let g=coast({x:40,y:20},s=>{get(s,'u2').kind='carrier';Object.assign(get(s,'u1'),{kind:'fighter',fuel:20,position:{x:32,y:20}});});
  g=runMoveToOrders(setOrder(g,'u1',{kind:'move-to',destination:{x:40,y:20}}));
  g=moveUnit(g,'u2',{x:41,y:20});
  assert.deepEqual(get(g,'u1').order.destination,{x:41,y:20});
  assert.deepEqual(get(importSave(exportSave(g)),'u1').order,get(g,'u1').order);
  g=round(g);
  assert.equal(get(g,'u1').aboard,'u2');
});

test('a fighter gives up the chase, still in the air, when the carrier is lost or out of its range',()=>{
  const start=coast({x:40,y:20},s=>{get(s,'u2').kind='carrier';Object.assign(get(s,'u1'),{kind:'fighter',fuel:9,position:{x:32,y:20}});});
  const chasing=setOrder(start,'u1',{kind:'move-to',destination:{x:40,y:20}});
  const away=structuredClone(chasing);
  get(away,'u2').position={x:42,y:20};get(away,'u1').order.destination={x:42,y:20};
  const lost=structuredClone(chasing);lost.units=lost.units.filter(u=>u.id!=='u2');
  for(const g of [away,lost]){
    const after=get(runMoveToOrders(g),'u1');
    assert.equal(after.order.kind,'none');
    assert.equal(after.spent,0);
  }
});

test('an army that steps beside a loading transport boards at once (manual p. 44)',()=>{
  const g=moveUnit(loadShip(coast(undefined,s=>{get(s,'u1').position={x:18,y:20};}),'u2'),'u1',{x:19,y:20});
  assert.equal(get(g,'u1').aboard,'u2');
  const other=moveUnit(coast(undefined,s=>{get(s,'u1').position={x:18,y:20};}),'u1',{x:19,y:20});
  assert.equal(get(other,'u1').aboard,null,'not without Load Ship');
});

function damagedInAFight(kind,cargoKind,n){
  const g=coast({x:21,y:20},s=>{
    get(s,'u2').kind=kind;
    more(s,n,{kind:cargoKind,fuel:cargoKind==='fighter'?20:null,position:{x:21,y:20},aboard:'u2'});
    get(s,'u1').position={x:5,y:5};
    s.units.push({...structuredClone(get(s,'u2')),id:'foe',dosSlot:90,owner:'red',kind:'destroyer',position:{x:22,y:20}});
  });
  g.active='red';
  const after=adjudicateCombat(g,{attackerId:'foe',defenderId:'u2',hits:['attacker','defender','defender','defender']});
  after.active='blue';
  return after;
}
const aboard=g=>g.units.filter(u=>u.aboard==='u2').length;

test('a damaged transport keeps its surplus armies until it moves, so they can be landed (manual p. 22)',()=>{
  const g=damagedInAFight('transport','army',6);
  assert.equal(aboard(g),6);
  assert.equal(aboard(importSave(exportSave(g))),6);
  assert.equal(aboard(moveUnit(g,'u2',{x:21,y:21})),4,'moving loses two');
  let near=structuredClone(g);
  for(const u of near.units)if(u.id==='u2'||u.aboard)u.position={x:20,y:20};
  near=disembarkArmy(disembarkArmy(near,'m0',{x:19,y:20}),'m1',{x:19,y:21});
  near=moveUnit(near,'u2',{x:21,y:20});
  assert.equal(aboard(near),4);
  assert.ok(get(near,'m0')&&get(near,'m1'),'both landed armies live');
});

test('a damaged carrier loses its surplus fighters at once (manual p. 23)',()=>{
  assert.equal(aboard(damagedInAFight('carrier','fighter',8)),7);
});

test('a ship that wins a fight and advances takes its cargo along',()=>{
  const g=coast({x:21,y:20},s=>{
    more(s,2,{position:{x:21,y:20},aboard:'u2'});
    s.units.push({...structuredClone(get(s,'u2')),id:'foe',dosSlot:90,owner:'red',position:{x:22,y:20}});
  });
  const after=adjudicateCombat(g,{attackerId:'u2',defenderId:'foe',hits:['attacker','attacker','attacker']});
  for(const id of ['u2','m0','m1'])assert.deepEqual(get(after,id).position,{x:22,y:20});
});

test('Unload marks the units aboard as awaiting orders until the ship moves or they get one (manual p. 52)',()=>{
  const g=unloadShip(coast(undefined,s=>more(s,2,{position:{x:20,y:20},aboard:'u2'})),'u2');
  assert.equal(get(g,'m0').wokenAboard,true);
  assert.equal(get(importSave(exportSave(g)),'m0').wokenAboard,true);
  assert.equal(get(moveUnit(g,'u2',{x:21,y:20}),'m0').wokenAboard,undefined);
  assert.equal(get(setOrder(g,'m0',{kind:'sentry'}),'m0').wokenAboard,undefined);
  const landed=disembarkArmy(g,'m0',{x:19,y:20});
  assert.equal(get(landed,'m0').wokenAboard,undefined);
  assert.equal(get(landed,'m1').wokenAboard,true);
});
