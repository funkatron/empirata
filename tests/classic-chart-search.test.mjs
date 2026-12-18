import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicChartGlyphs,classicChartPathCost,classicChartPathCosts,classicChartTable,classicPathBudget,classicRoutePath,classicRouteStep,classicTilePassableChart,
  classicUnitReachableGoal,directions,getPlayerViewShared,labRoundPhases,makeCampaignMap,playable,
} from '../dist/engine/index.js';

const GRADE=2;
/** A late game: both sides have fleets, armies and stacked squares. */
function lateGame(rounds=200){
  let g=makeCampaignMap('continents',17,'ai-vs-ai',false,{aiPolicy:{kind:'classic-dos',grade:GRADE}});
  for(let round=0;round<rounds;round++)for(const phase of labRoundPhases(g))g=phase(g);
  return g;
}
/**
 * A fresh walk per question. The computer's searches test the DOS table on the
 * chart glyph: `which` is 'sea-2b3e' for the `006C` cost and reach (whatever
 * the unit), and 'unit-mask' for the `014A` route step. The goal
 * square is reached whatever its glyph (DOS `0x1B01A`). `which` null is the
 * route a person follows: `classicTilePassableChart`, goal included.
 */
function reference(game,unit,destination,allowFriendlyOnGoal=false,which='sea-2b3e'){
  const strict=which===null;
  const glyphs=strict?null:classicChartGlyphs(game,getPlayerViewShared(game,unit.owner),unit.owner);
  const table=strict?null:classicChartTable(game,unit,GRADE,which);
  const at=p=>p.y*game.width+p.x;
  const start=at(unit.position),goal=at(destination);
  if(start===goal)return {depth:0,path:[{...unit.position}]};
  const view=getPlayerViewShared(game,unit.owner);
  const budget=classicPathBudget(unit.position,destination);
  const seen=new Set([start]),parent=new Map(),queue=[{idx:start,depth:0}];
  let found=null;
  for(let head=0;head<queue.length;head++){
    const {idx:here,depth}=queue[head];
    if(here===goal){found=depth;break;}
    if(depth>=budget)continue;
    const x=here%game.width,y=Math.floor(here/game.width);
    for(const d of directions){
      const pos={x:x+d.x,y:y+d.y};
      if(pos.x<0||pos.y<0||pos.x>=game.width||pos.y>=game.height)continue;
      const k=at(pos);
      if(seen.has(k))continue;
      const onGoal=k===goal&&!strict;
      const open=strict
        ?classicTilePassableChart(game,view,unit.owner,unit,pos,GRADE,allowFriendlyOnGoal&&k===goal)
        :playable(game,pos)&&table[glyphs[k]]===1;
      if(!onGoal&&!open)continue;
      seen.add(k);parent.set(k,here);queue.push({idx:k,depth:depth+1});
    }
  }
  if(found===null)return {depth:null,path:null};
  const path=[];
  for(let cursor=goal;cursor!==undefined;cursor=parent.get(cursor))path.unshift({x:cursor%game.width,y:Math.floor(cursor/game.width)});
  return {depth:found,path};
}
/** Destinations spread over the map, plus every city and every own unit's square. */
function destinations(game,unit){
  const spots=[];
  for(let y=1;y<game.height;y+=5)for(let x=1;x<game.width;x+=5)spots.push({x,y});
  for(const city of game.cities)spots.push(city.position);
  for(const other of game.units)if(other.owner===unit.owner&&!other.aboard)spots.push(other.position);
  return spots;
}
function movers(game){
  const picked=[];
  for(const kind of ['transport','destroyer','battleship','army','fighter','submarine']){
    for(const owner of ['blue','red']){
      const unit=game.units.find(u=>u.kind===kind&&u.owner===owner&&!u.aboard);
      if(unit)picked.push(unit);
    }
  }
  return picked;
}

const game=lateGame();

test('the late game has the units and stacks the searches are checked on',()=>{
  const kinds=new Set(movers(game).map(u=>u.kind));
  assert.ok(kinds.has('transport')&&kinds.has('army'),[...kinds].join(','));
  assert.ok(game.units.length>=40,`${game.units.length} units`);
});

test('path cost, reachability, route step and route path equal the per-question search',()=>{
  let reached=0,missed=0;
  for(const unit of movers(game)){
    for(const destination of destinations(game,unit)){
      const want=reference(game,unit,destination);
      const where=`${unit.kind} ${unit.id} to ${destination.x},${destination.y}`;
      assert.equal(classicChartPathCost(game,unit,destination,GRADE),want.depth,where);
      assert.equal(classicUnitReachableGoal(game,unit,destination,GRADE),want.depth!==null,where);
      assert.deepEqual(classicRoutePath(game,unit,destination,GRADE),reference(game,unit,destination,false,null).path,where);
      const step=reference(game,unit,destination,false,'unit-mask');
      assert.deepEqual(classicRouteStep(game,unit,destination,GRADE),step.depth?step.path[1]:null,where);
      if(want.depth)reached++;else missed++;
    }
  }
  assert.ok(reached>50&&missed>50,`both outcomes were exercised (${reached} reached, ${missed} not)`);
});

test("the computer reaches a goal square it cannot enter; a person's route does not",()=>{
  let differed=0;
  for(const unit of movers(game)){
    for(const other of game.units){
      if(other.owner!==unit.owner||other.aboard||other.id===unit.id)continue;
      const want=reference(game,unit,other.position,true);
      const step=reference(game,unit,other.position,true,'unit-mask');
      const where=`${unit.id} to ${other.id}`;
      assert.equal(classicUnitReachableGoal(game,unit,other.position,GRADE,true),want.depth!==null,where);
      assert.equal(classicUnitReachableGoal(game,unit,other.position,GRADE),want.depth!==null,where);
      assert.deepEqual(classicRouteStep(game,unit,other.position,GRADE,true),step.depth?step.path[1]:null,where);
      if(want.depth!==null&&classicRoutePath(game,unit,other.position,GRADE)===null)differed++;
    }
  }
  assert.ok(differed>0,'some friendly squares are reached only because the goal square is accepted');
});

test('one shared search gives the same cost as a search per destination',()=>{
  let fits=0,over=0;
  for(const unit of movers(game)){
    const cost=classicChartPathCosts(game,unit,GRADE);
    for(const destination of destinations(game,unit)){
      const want=reference(game,unit,destination).depth;
      assert.equal(cost(destination),want,`${unit.kind} ${unit.id} to ${destination.x},${destination.y}`);
      if(want)fits++;else over++;
    }
  }
  assert.ok(fits>50&&over>50,`${fits} within budget, ${over} not`);
});

test('a winding path longer than the destination\'s own budget does not count',()=>{
  // Later the charts are open enough that no sea path winds; round 60 still has many.
  const game=lateGame(60);
  // Depths with the deepest budget and no goal, by the per-square rule.
  const at=p=>p.y*game.width+p.x;
  let winding=0;
  for(const unit of game.units){
    if(unit.aboard)continue;
    const view=getPlayerViewShared(game,unit.owner);
    const glyphs=classicChartGlyphs(game,view,unit.owner);
    const table=classicChartTable(game,unit,GRADE,'sea-2b3e');
    const depth=new Map([[at(unit.position),0]]),queue=[unit.position];
    for(let head=0;head<queue.length;head++){
      const here=queue[head],d=depth.get(at(here));
      if(d>=125)continue;
      for(const step of directions){
        const pos={x:here.x+step.x,y:here.y+step.y};
        if(pos.x<0||pos.y<0||pos.x>=game.width||pos.y>=game.height||depth.has(at(pos)))continue;
        if(!playable(game,pos)||table[glyphs[at(pos)]]!==1)continue;
        depth.set(at(pos),d+1);queue.push(pos);
      }
    }
    const cost=classicChartPathCosts(game,unit,GRADE);
    for(const pos of queue){
      if(depth.get(at(pos))<=classicPathBudget(unit.position,pos))continue;
      winding++;
      assert.equal(cost(pos),null,`${unit.id} to ${pos.x},${pos.y}`);
      assert.equal(classicChartPathCost(game,unit,pos,GRADE),null,`${unit.id} to ${pos.x},${pos.y}`);
    }
  }
  assert.ok(winding>0,'the game has squares that are in reach but past their budget');
});
