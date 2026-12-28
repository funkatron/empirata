import test from 'node:test';
import assert from 'node:assert/strict';
import {disembarkArmy,exportSave,makeCampaignMap,makeRulesLab,playAiOpponent,updateAllKnowledge} from '../dist/engine/index.js';

// An army may attack straight from its transport (Edward, 2026-12-27). DOS: the army type step 0x1F376 steps into an
// adjacent foreign city, or attacks an army or fighter (mask 0xC0), from a transport square.
const SHIP={x:7,y:25},LAND={x:8,y:24},PORT={x:8,y:25},SEA={x:6,y:25};
const get=(g,id)=>g.units.find(u=>u.id===id);
/** The lab with Blue's army u1 and a second army aboard Blue's transport u2, beside the home port. */
function aboard(){
  const g=makeRulesLab();
  Object.assign(get(g,'u2'),{kind:'transport',position:{...SHIP}});
  Object.assign(get(g,'u1'),{position:{...SHIP},aboard:'u2'});
  g.units.push({...structuredClone(get(g,'u1')),id:'mate',dosSlot:100});
  updateAllKnowledge(g);
  return g;
}
function withEnemy(kind,position){
  const g=aboard();
  g.units.push({...structuredClone(get(g,'u1')),id:'foe',dosSlot:101,owner:'red',kind,position:{...position},aboard:null,fuel:kind==='fighter'?20:null});
  updateAllKnowledge(g);
  return g;
}
/** The first seed at which `act` ends as `wanted` says. */
function seedWhere(make,act,wanted){
  for(let seed=1;seed<=50;seed++){
    const g=make();g.rng={seed,draws:0};
    const after=act(g);
    if(wanted(after))return after;
  }
  throw new Error('no seed gives this outcome');
}
const land=g=>disembarkArmy(g,'u1',LAND);

for(const kind of ['army','fighter'])
  test(`an army that beats ${kind==='army'?'an army':'a fighter'} from its transport goes ashore`,()=>{
    const g=seedWhere(()=>withEnemy(kind,LAND),land,after=>!get(after,'foe'));
    const army=get(g,'u1');
    assert.deepEqual(army.position,LAND);
    assert.equal(army.aboard,null);
    assert.equal(army.spent,1);
  });

test('an army that loses from its transport is gone; the ship, its other cargo and the ship\'s moves stay',()=>{
  const g=seedWhere(()=>withEnemy('army',LAND),land,after=>!get(after,'u1'));
  assert.ok(get(g,'foe'));
  assert.equal(get(g,'mate').aboard,'u2');
  assert.equal(get(g,'u2').spent,0);
  assert.equal(get(g,'u2').damage,0);
});

test('an army captures a neutral or enemy city from its transport and becomes the garrison',()=>{
  for(const owner of [null,'red']){
    const make=()=>{const g=aboard();g.cities.find(c=>c.id==='c-blue').owner=owner;updateAllKnowledge(g);return g;};
    const g=seedWhere(make,start=>disembarkArmy(start,'u1',PORT),after=>after.cities.find(c=>c.id==='c-blue').owner==='blue');
    assert.equal(get(g,'u1'),undefined);
    assert.equal(get(g,'mate').aboard,'u2');
  }
});

test('refused, with the game unchanged: a ship or a fighter over the sea, and an army without a move',()=>{
  for(const [make,to] of [
    [()=>withEnemy('destroyer',SEA),SEA],
    [()=>withEnemy('fighter',SEA),SEA],
    [()=>{const g=withEnemy('army',LAND);get(g,'u1').spent=1;return g;},LAND],
  ]){
    const g=make(),before=exportSave(g);
    assert.throws(()=>disembarkArmy(g,'u1',to,true));
    assert.equal(exportSave(g),before);
  }
});

test('a city alone on a one-square island can be captured (Archipelago seed 3)',()=>{
  const g=makeCampaignMap('archipelago',3,'user-vs-computer',false,{algorithm:'organic-v1',density:'standard'});
  const city=g.cities.find(c=>c.position.x===9&&c.position.y===57);
  const at={x:city.position.x+1,y:city.position.y};
  const template=get(aboard(),'u1');
  g.units.push({...structuredClone(template),id:'ship',dosSlot:1,kind:'transport',position:at,aboard:null});
  for(let i=0;i<6;i++)g.units.push({...structuredClone(template),id:`a${i}`,dosSlot:2+i,position:{...at},aboard:'ship'});
  updateAllKnowledge(g);
  let state=g;
  for(let i=0;i<6&&state.cities.find(c=>c.id===city.id).owner!=='blue';i++)state=disembarkArmy(state,`a${i}`,city.position);
  assert.equal(state.cities.find(c=>c.id===city.id).owner,'blue');
});

/** Red's classic computer to move, with Red's armies u1 and mate aboard u2 beside a Blue unit. */
function computerTurn(kind,position){
  const g=withEnemy(kind,position);
  for(const u of g.units)u.owner=u.owner==='blue'?'red':'blue';
  g.cities.find(c=>c.id==='c-blue').owner='red';
  Object.assign(g,{aiPolicy:{kind:'classic-dos',grade:1},scenario:'user-vs-computer',active:'red'});
  updateAllKnowledge(g);
  return playAiOpponent(g,'red');
}
test('the classic computer\'s armies attack an enemy army from a transport',()=>{
  const g=computerTurn('army',LAND);
  assert.ok(!get(g,'foe')||!get(g,'u1')||!get(g,'mate'),'a fight took place');
});
