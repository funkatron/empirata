import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canDetect,emptyKnowledge,exportSave,gameOutcome,labRoundPhases,makeCampaignMap,updateAllKnowledge,
} from '../dist/engine/index.js';

/** An observer's own square, then its neighbours in `directions` order: the order squares are first seen in. */
const OFFSETS=[[0,0],[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
const SIDES=['blue','red'];

function campaign(){
  return makeCampaignMap('continents',11,'ai-vs-ai',false,{algorithm:'organic-v1',aiPolicy:{kind:'classic-dos',grade:1}});
}

function played(rounds){
  let g=campaign();
  for(let round=0;round<rounds&&gameOutcome(g).state!=='finished';round++)for(const phase of labRoundPhases(g))g=phase(g);
  return g;
}

function unit(id,owner,kind,position){
  return {id,owner,kind,position:{...position},damage:0,spent:0,fuel:null,order:{kind:'none'},aboard:null};
}

function near(a,b){return Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))<=1;}

/** What a side sees, worked out square by square from the cities and units alone. */
function sightByHand(g,side){
  const observers=[
    ...g.cities.filter(c=>c.owner===side).map(c=>({kind:'city',position:c.position})),
    ...g.units.filter(u=>u.owner===side&&!u.aboard).map(u=>({kind:u.kind,position:u.position})),
  ];
  const visible=new Set();
  for(const o of observers)for(const [dx,dy] of OFFSETS){
    const x=o.position.x+dx,y=o.position.y+dy;
    if(x>=0&&y>=0&&x<g.width&&y<g.height)visible.add(y*g.width+x);
  }
  const fresh=g.units.filter(e=>e.owner!==side&&!e.aboard&&
    observers.some(o=>near(o.position,e.position)&&canDetect(o.kind,e.kind))).map(e=>e.id);
  return {visible:[...visible].sort((a,b)=>a-b),fresh};
}

function assertSightByHand(g,label){
  for(const side of SIDES){
    const want=sightByHand(g,side),k=g.knowledge[side];
    assert.deepEqual(k.visible,want.visible,`${label}: squares ${side} sees`);
    assert.deepEqual(k.freshEnemies,want.fresh,`${label}: enemies ${side} sees`);
  }
}

/** A small repeatable random source, so a failure can be played again. */
function randomSource(seed){
  let state=seed>>>0;
  return ()=>{
    state=(state+0x6D2B79F5)>>>0;
    let t=state;
    t=Math.imul(t^(t>>>15),t|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}

/** One change made straight to the game, as engine code and tests do. Returns its name. */
function editInPlace(g,random,step){
  const pick=list=>list[Math.floor(random()*list.length)];
  const roll=random();
  if(roll<0.5){
    const u=pick(g.units),[dx,dy]=pick(OFFSETS.slice(1));
    u.position={x:Math.min(g.width-1,Math.max(0,u.position.x+dx)),y:Math.min(g.height-1,Math.max(0,u.position.y+dy))};
    return 'unit moved';
  }
  if(roll<0.6){
    const u=pick(g.units);
    u.aboard=u.aboard?null:pick(g.units.filter(other=>other!==u)).id;
    return 'unit boarded or landed';
  }
  if(roll<0.7){
    pick(g.cities).owner=pick(['blue','red',null]);
    return 'city changed hands';
  }
  if(roll<0.8&&g.units.length>6){
    const gone=pick(g.units);
    g.units=g.units.filter(u=>u!==gone);
    return 'unit removed';
  }
  if(roll<0.9){
    const model=pick(g.units);
    g.units.push(unit(`extra-${step}`,pick(SIDES),model.kind,model.position));
    return 'unit added';
  }
  if(roll<0.95){
    const c=pick(g.cities),[dx,dy]=pick(OFFSETS.slice(1));
    c.position={x:Math.min(g.width-1,Math.max(0,c.position.x+dx)),y:Math.min(g.height-1,Math.max(0,c.position.y+dy))};
    return 'city moved';
  }
  if(roll<0.97){
    g.knowledge[pick(SIDES)]=emptyKnowledge(g);
    return 'chart replaced';
  }
  if(roll<0.985){
    g.knowledge[pick(SIDES)].cities={};
    return 'cities forgotten';
  }
  pick(g.units).owner=pick(SIDES);
  return 'unit changed sides';
}

test('a refresh of a game changed in place equals a refresh of a copy that starts from nothing',()=>{
  const g=played(40);
  assert.ok(SIDES.every(side=>g.units.some(u=>u.owner===side)),'both sides have units');
  const random=randomSource(20261226);
  for(let step=0;step<800;step++){
    const what=editInPlace(g,random,step);
    const copy=structuredClone(g);
    updateAllKnowledge(g,false);
    updateAllKnowledge(copy,false);
    assert.equal(exportSave(g),exportSave(copy),`step ${step}, ${what}`);
    assertSightByHand(g,`step ${step}, ${what}`);
  }
});

test('through a computer vs computer game each side sees what its cities and units cover',()=>{
  let g=campaign();
  for(let round=0;round<60&&gameOutcome(g).state!=='finished';round++){
    for(const phase of labRoundPhases(g)){
      g=phase(g);
      assertSightByHand(g,`round ${g.round}`);
    }
  }
  assert.ok(g.units.length>=10,'the game produced units, so sight changed along the way');
});

test('cities charted in one refresh enter the chart in the order their squares are first seen',()=>{
  const g=campaign();
  updateAllKnowledge(g,false);
  // Armies beside every other city, placed against the order of the city list.
  const beside=g.cities.filter((_,i)=>i%2===0).reverse();
  g.units=beside.map((city,i)=>unit(`scout-${i}`,'blue','army',{x:city.position.x+(city.position.x>0?-1:1),y:city.position.y}));
  for(const c of g.cities)c.owner=null;
  g.knowledge.blue=emptyKnowledge(g);
  updateAllKnowledge(g,false);
  const firstSeen=[];
  for(const scout of g.units)for(const [dx,dy] of OFFSETS){
    const city=g.cities.find(c=>c.position.x===scout.position.x+dx&&c.position.y===scout.position.y+dy);
    if(city&&!firstSeen.includes(city.id))firstSeen.push(city.id);
  }
  assert.ok(firstSeen.length>=beside.length&&beside.length>2,'several cities are charted at once');
  assert.notDeepEqual(firstSeen,g.cities.filter(c=>firstSeen.includes(c.id)).map(c=>c.id),'the order differs from the city list');
  assert.deepEqual(Object.keys(g.knowledge.blue.cities),firstSeen);
});

test('an own fighter on or beside a foreign city reveals its production; nothing else does',()=>{
  const g=campaign();
  const city=g.cities.find(c=>c.position.x>2&&c.position.y>2&&c.position.x<g.width-3&&c.position.y<g.height-3);
  city.owner='red';
  city.production='army';
  g.cities=[city];
  const known=()=>{
    g.knowledge.blue=emptyKnowledge(g);
    updateAllKnowledge(g,false);
    return g.knowledge.blue.cities[city.id]?.productionKnown??false;
  };
  const at=(dx,dy)=>({x:city.position.x+dx,y:city.position.y+dy});
  const fighter=unit('spy','blue','fighter',at(0,0));
  g.units=[fighter];
  for(const [dx,dy] of OFFSETS){
    fighter.position=at(dx,dy);
    assert.equal(known(),true,`fighter at ${dx},${dy}`);
  }
  fighter.position=at(2,0);
  assert.equal(known(),false,'two squares away');
  fighter.position=at(1,0);
  fighter.aboard='carrier';
  g.units=[fighter,unit('carrier','blue','carrier',at(1,0))];
  assert.equal(known(),false,'aboard a carrier beside the city');
  assert.ok(g.knowledge.blue.cities[city.id],'the carrier still charts the city');
  g.units=[unit('walker','blue','army',at(1,0)),unit('theirs','red','fighter',at(0,0))];
  assert.equal(known(),false,'an army beside it, and the other side\'s fighter over it');
});

test('a unit on Sentry, Patrol or Wait wakes for an enemy in sight on or beside its square, and only then',()=>{
  const g=campaign();
  const sea=g.tiles.findIndex((t,i)=>{
    const x=i%g.width,y=Math.floor(i/g.width);
    if(x<3||y<3||x>g.width-4||y>g.height-4)return false;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)if(g.tiles[i+dy*g.width+dx]!=='sea')return false;
    return true;
  });
  assert.ok(sea>=0,'the map has open sea');
  const centre={x:sea%g.width,y:Math.floor(sea/g.width)};
  const at=(dx,dy)=>({x:centre.x+dx,y:centre.y+dy});
  g.cities=[];
  for(const order of ['sentry','patrol','skip']){
    const guard=unit('guard','blue','destroyer',centre),enemy=unit('enemy','red','cruiser',centre);
    const orderAfter=()=>{
      guard.order={kind:order};
      updateAllKnowledge(g);
      return guard.order.kind;
    };
    g.units=[guard,enemy];
    for(const [dx,dy] of OFFSETS){
      enemy.position=at(dx,dy);
      assert.equal(orderAfter(),'none',`${order}, enemy at ${dx},${dy}`);
    }
    enemy.position=at(2,0);
    assert.equal(orderAfter(),order,`${order}, enemy two squares away`);
    // Aboard: another unit has the enemy in sight beside the guard, and the guard keeps its order.
    const spotter=unit('spotter','blue','destroyer',at(2,0));
    enemy.position=at(1,0);
    guard.aboard='ship';
    g.units=[guard,enemy,spotter];
    assert.equal(orderAfter(),order,`${order}, aboard`);
    assert.deepEqual(g.knowledge.blue.freshEnemies,['enemy'],'the enemy is in sight');
    guard.aboard=null;
    // A stale sighting: a submarine seen by the destroyer, which then leaves. A battleship cannot see
    // submarines, so the old report beside it stands, and does not wake it.
    const big=unit('guard','blue','battleship',centre),sub=unit('sub','red','submarine',at(1,0));
    g.knowledge.blue=emptyKnowledge(g);
    g.units=[big,sub,spotter];
    updateAllKnowledge(g,false);
    assert.deepEqual(g.knowledge.blue.freshEnemies,['sub'],'the destroyer sees the submarine');
    sub.position={x:1,y:1};
    spotter.position={x:g.width-2,y:g.height-2};
    big.order={kind:order};
    updateAllKnowledge(g);
    assert.deepEqual(g.knowledge.blue.sightings.map(sight=>sight.position),[at(1,0)],'the old report is kept');
    assert.deepEqual(g.knowledge.blue.freshEnemies,[],'and is stale');
    assert.equal(big.order.kind,order,`${order}, stale report beside the unit`);
    g.knowledge.blue=emptyKnowledge(g);
    g.knowledge.red=emptyKnowledge(g);
  }
});
