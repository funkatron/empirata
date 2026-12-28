import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicChartGlyphs,classicLandPath2AD8,classicLandTable2AD8Passable,classicPathBudget,classicUnitReachableGoal,
  classicUnitReachableGoals,directions,gameOutcome,getChartSourceShared,getPlayerView,getPlayerViewShared,knowledgeRoutePath,
  labRoundPhases,makeCampaignMap,makeRulesLab,movementAllowance,playable,runMoveToOrders,setOrder,updateAllKnowledge,
} from '../dist/engine/index.js';

const GRADE=2;
const SIDES=['blue','red'];

function campaign(){
  return makeCampaignMap('continents',17,'ai-vs-ai',false,{algorithm:'organic-v1',aiPolicy:{kind:'classic-dos',grade:GRADE}});
}

let lateGame=null;
/** A game far enough along that both sides have armies, ships and stacked squares. Never changed by a test. */
function late(){
  if(lateGame)return lateGame;
  let g=campaign();
  for(let round=0;round<120;round++)for(const phase of labRoundPhases(g))g=phase(g);
  lateGame=g;
  return g;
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

function playableSquares(g,random,count){
  const squares=[];
  while(squares.length<count){
    const p={x:1+Math.floor(random()*(g.width-2)),y:1+Math.floor(random()*(g.height-2))};
    if(playable(g,p))squares.push(p);
  }
  return squares;
}

/** Same values, and the same keys in the same order. */
function assertSameView(shared,fresh,label){
  assert.deepEqual(shared,fresh,label);
  assert.equal(JSON.stringify(shared),JSON.stringify(fresh),`${label}: key order`);
}

test('the shared view equals a fresh view in every field through a computer vs computer game',()=>{
  let g=campaign();
  for(let round=0;round<40&&gameOutcome(g).state!=='finished';round++){
    for(const phase of labRoundPhases(g)){
      g=phase(g);
      for(const side of SIDES)assertSameView(getPlayerViewShared(g,side),getPlayerView(g,side),`${side}, round ${g.round}`);
    }
  }
  assert.ok(g.units.length>10,'the game produced units');
});

test('a shared view is a snapshot: later changes to a unit or city reach new views only',()=>{
  const g=structuredClone(late());
  const mine=()=>g.units.filter(u=>u.owner==='blue');
  const changes=[
    ['moved',()=>{const u=mine()[0];u.position={x:u.position.x+1,y:u.position.y};}],
    ['moved in place',()=>{mine()[1].position.x+=1;}],
    ['order changed',()=>{mine()[2].order={kind:'move-to',destination:{x:5,y:5}};}],
    ['destination changed in place',()=>{mine()[2].order.destination.y=6;}],
    ['a field added',()=>{mine()[3].classicBoardGoal={x:2,y:2};}],
    ['a field removed',()=>{delete mine()[3].classicBoardGoal;}],
    ['fields in another order',()=>{const u=mine()[4],spent=u.spent;delete u.spent;u.spent=spent;}],
    ['two plain fields added',()=>{const u=mine()[4];u.noteA=1;u.noteB=2;}],
    ['those two in the other order',()=>{const u=mine()[4];delete u.noteA;u.noteA=1;}],
    ['a list field',()=>{mine()[5].trail=[{x:1,y:1},{x:2,y:2}];}],
    ['a longer list',()=>{mine()[5].trail.push({x:3,y:3});}],
    ['a list entry changed in place',()=>{mine()[5].trail[0].x=9;}],
    ['aboard',()=>{mine()[6].aboard=mine()[7].id;}],
    ['a unit removed',()=>{const gone=mine()[8];g.units=g.units.filter(u=>u!==gone);}],
    ['a unit changed sides',()=>{g.units.find(u=>u.owner==='red').owner='blue';}],
    ['city production',()=>{const c=g.cities.find(city=>city.owner==='blue');c.production=c.production==='army'?'fighter':'army';c.progress=3;}],
    ['a city changed hands',()=>{g.cities.find(city=>city.owner==='red').owner='blue';}],
  ];
  assert.ok(mine().length>9,'enough units to change');
  const earlier=[];
  for(const [what,change] of changes){
    const before=getPlayerViewShared(g,'blue');
    earlier.push([what,before,JSON.stringify(before)]);
    change();
    assertSameView(getPlayerViewShared(g,'blue'),getPlayerView(g,'blue'),what);
    assert.notEqual(JSON.stringify(getPlayerViewShared(g,'blue')),earlier.at(-1)[2],`${what}: the new view shows the change`);
  }
  for(const [what,view,text] of earlier)assert.equal(JSON.stringify(view),text,`the view taken before "${what}" is unchanged`);
});

test('shared cells follow a chart that changes and then changes back',()=>{
  const g=structuredClone(late());
  const k=g.knowledge.blue;
  const same=label=>assert.deepEqual(getPlayerViewShared(g,'blue').cells,getPlayerView(g,'blue').cells,label);
  same('at the start');
  const city=g.cities.find(c=>k.cities[c.id]&&k.cities[c.id].owner!=='blue');
  assert.ok(city,'blue has charted a city it does not own');
  const owner=k.cities[city.id].owner;
  k.cities[city.id].owner='blue';
  same('city report changed');
  k.cities[city.id].owner=owner;
  same('city report changed back');
  const charted=k.terrain.findIndex(t=>t!==null);
  const terrain=k.terrain[charted];
  k.terrain[charted]=null;
  same('square forgotten');
  k.terrain[charted]=terrain;
  same('square charted again');
  const seen=k.visible.slice();
  k.visible=seen.slice(1);
  same('square out of sight');
  k.visible=seen;
  same('square in sight again');
});

test('units and cities of a shared view cannot be written to',()=>{
  const g=structuredClone(late());
  const view=getPlayerViewShared(g,'blue');
  assert.throws(()=>{view.ownUnits[0].spent=9;},TypeError);
  assert.throws(()=>{view.ownUnits[0].position.x=0;},TypeError);
  assert.throws(()=>{view.ownUnits[0].extra=true;},TypeError);
  assert.throws(()=>{delete view.ownUnits[0].order;},TypeError);
  assert.throws(()=>{view.ownCities[0].production='army';},TypeError);
  assert.throws(()=>{view.ownCities[0].position.y=0;},TypeError);
  const fresh=getPlayerView(g,'blue');
  fresh.ownUnits[0].spent=9;
  fresh.ownCities[0].progress=99;
  assert.notEqual(g.units.find(u=>u.id===fresh.ownUnits[0].id).spent,9,'a fresh view is still a private copy');
});

test('the chart read in place draws the same glyphs as a view',()=>{
  let g=campaign();
  let unitsOnChart=0;
  for(let round=0;round<40&&gameOutcome(g).state!=='finished';round++){
    for(const phase of labRoundPhases(g)){
      g=phase(g);
      for(const side of SIDES){
        const fromView=classicChartGlyphs(g,getPlayerView(g,side),side);
        assert.deepEqual(classicChartGlyphs(g,getChartSourceShared(g,side),side),fromView,`${side}, round ${g.round}`);
        unitsOnChart+=fromView.filter(glyph=>glyph>3&&glyph%10!==4).length;
      }
    }
  }
  assert.ok(unitsOnChart>0,'units were drawn on the charts');
  assert.throws(()=>getChartSourceShared(g,'nobody'),/Unknown faction/);
});

test('trying goals one after another answers each as its own search would',()=>{
  const g=late();
  const random=randomSource(7);
  let reached=0,missed=0;
  const ships=g.units.filter(u=>!u.aboard&&!['army','fighter'].includes(u.kind)).slice(0,12);
  assert.ok(ships.length>3,'the game has ships');
  for(const ship of ships){
    const reachable=classicUnitReachableGoals(g,ship,GRADE);
    const goals=[...playableSquares(g,random,40),{...ship.position},...g.units.filter(u=>u.owner===ship.owner&&u.kind==='transport'&&!u.aboard).slice(0,4).map(u=>u.position)];
    for(const goal of goals){
      const want=classicUnitReachableGoal(g,ship,goal,GRADE);
      assert.equal(reachable(goal),want,`${ship.kind} ${ship.id} to ${goal.x},${goal.y}`);
      if(want)reached++;else missed++;
    }
  }
  assert.ok(reached>10&&missed>10,`both answers occur (${reached} reached, ${missed} not)`);
});

/** The land search as a plain walk: a queue of squares with their depth, a set and a map. */
function landPathByHand(g,view,from,to){
  const at=p=>p.y*g.width+p.x;
  const start=at(from),goal=at(to);
  if(start===goal)return 'here';
  const budget=classicPathBudget(from,to);
  const parent=new Map(),seen=new Set([start]),queue=[{idx:start,depth:0}];
  for(let head=0;head<queue.length;head++){
    const {idx:here,depth}=queue[head];
    if(here===goal){
      let cursor=goal;
      while(parent.get(cursor)!==start)cursor=parent.get(cursor);
      return {x:cursor%g.width,y:Math.floor(cursor/g.width)};
    }
    if(depth>=budget)continue;
    for(const d of directions){
      const pos={x:here%g.width+d.x,y:Math.floor(here/g.width)+d.y};
      if(!playable(g,pos))continue;
      const k=at(pos);
      if(k!==goal&&!classicLandTable2AD8Passable(g,view,pos))continue;
      if(seen.has(k))continue;
      seen.add(k);parent.set(k,here);queue.push({idx:k,depth:depth+1});
    }
  }
  return null;
}

test('the army land search takes the same first step as a plain walk',()=>{
  const g=late();
  const random=randomSource(11);
  let steps=0,none=0;
  for(const side of SIDES){
    const view=getPlayerViewShared(g,side);
    const armies=g.units.filter(u=>u.owner===side&&u.kind==='army'&&!u.aboard).slice(0,15);
    assert.ok(armies.length>3,`${side} has armies`);
    for(const army of armies){
      const near=playableSquares(g,random,40).map(p=>({x:Math.min(g.width-2,Math.max(1,army.position.x+(p.x%15)-7)),y:Math.min(g.height-2,Math.max(1,army.position.y+(p.y%15)-7))}));
      for(const goal of [...near,...playableSquares(g,random,6),{...army.position}]){
        const want=landPathByHand(g,view,army.position,goal);
        assert.deepEqual(classicLandPath2AD8(g,view,army.position,goal),want,`${army.id} to ${goal.x},${goal.y}`);
        if(want===null)none++;else if(want!=='here')steps++;
      }
    }
  }
  assert.ok(steps>50&&none>50,`paths found and not found (${steps} and ${none})`);
});

test('a Move To order steps along the route drawn for it',()=>{
  const g=late();
  assert.equal(g.active,'blue');
  const random=randomSource(13);
  let moved=0,stayed=0;
  const armies=g.units.filter(u=>u.owner==='blue'&&u.kind==='army'&&!u.aboard&&u.spent===0&&movementAllowance(u)===1).slice(0,25);
  assert.ok(armies.length>5,'blue has fresh armies');
  for(const army of armies){
    const near=playableSquares(g,random,6).map(p=>({x:Math.min(g.width-2,Math.max(1,army.position.x+(p.x%9)-4)),y:Math.min(g.height-2,Math.max(1,army.position.y+(p.y%9)-4))}));
    for(const destination of [...near,...g.cities.filter(c=>c.owner==='blue').slice(0,3).map(c=>c.position)]){
      if(destination.x===army.position.x&&destination.y===army.position.y)continue;
      const ordered=setOrder(g,army.id,{kind:'move-to',destination});
      const path=knowledgeRoutePath(ordered,ordered.units.find(u=>u.id===army.id),destination);
      const after=runMoveToOrders(ordered).units.find(u=>u.id===army.id);
      if(!after)continue;
      const still=after.position.x===army.position.x&&after.position.y===army.position.y&&!after.aboard;
      if(still){stayed++;continue;}
      assert.ok(path&&path.length>1,`${army.id} moved, so a route exists`);
      assert.deepEqual(after.position,path[1],`${army.id} to ${destination.x},${destination.y}`);
      moved++;
    }
  }
  assert.ok(moved>20,`armies moved (${moved} moved, ${stayed} stayed)`);
});

test('a Move To order may end in an own city that already holds a unit',()=>{
  const g=makeRulesLab();
  const army=g.units.find(u=>u.owner==='blue'&&u.kind==='army');
  const square={x:army.position.x+1,y:army.position.y};
  assert.equal(g.tiles[square.y*g.width+square.x],'land','the square beside the army is land');
  g.cities.push({id:'port',position:square,owner:'blue',production:null,progress:0,firstCycle:true});
  g.units.push({id:'garrison',owner:'blue',kind:'army',position:{...square},damage:0,spent:0,fuel:null,order:{kind:'sentry'},aboard:null});
  updateAllKnowledge(g,false);
  const after=runMoveToOrders(setOrder(g,army.id,{kind:'move-to',destination:square}));
  assert.deepEqual(after.units.find(u=>u.id===army.id).position,square);
});

test('a Move To order goes around an enemy unit in sight',()=>{
  const g=makeRulesLab();
  const army=g.units.find(u=>u.owner==='blue'&&u.kind==='army');
  const {x,y}=army.position;
  // The search tries the square up and to the right first, so that is where the enemy stands.
  const enemyAt={x:x+1,y:y-1},around={x:x+1,y},destination={x:x+2,y};
  for(const p of [enemyAt,around,destination])assert.equal(g.tiles[p.y*g.width+p.x],'land',`${p.x},${p.y} is land`);
  g.units=g.units.filter(u=>u.owner==='blue');
  const ordered=setOrder(g,army.id,{kind:'move-to',destination});
  const open=knowledgeRoutePath(ordered,ordered.units.find(u=>u.id===army.id),destination);
  assert.deepEqual(open[1],enemyAt,'with nobody there the route starts up and to the right');
  ordered.units.push({id:'blocker',owner:'red',kind:'army',position:{...enemyAt},damage:0,spent:0,fuel:null,order:{kind:'none'},aboard:null});
  updateAllKnowledge(ordered,false);
  assert.deepEqual(ordered.knowledge.blue.freshEnemies,['blocker'],'blue sees the enemy');
  // Ordered with the enemy already in sight, so the contact does not stop the army (contact-stop.test.mjs).
  const after=runMoveToOrders(setOrder(ordered,army.id,{kind:'move-to',destination}));
  assert.deepEqual(after.units.find(u=>u.id===army.id).position,around);
  assert.ok(after.units.some(u=>u.id==='blocker'),'nobody was attacked');
});
