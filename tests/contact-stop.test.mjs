import test from 'node:test';
import assert from 'node:assert/strict';
import {endTurn,exportSave,importSave,makeRulesLab,moveUnit,runMoveToOrders,setFlightPath,setOrder,updateAllKnowledge} from '../dist/engine/index.js';

// Manual pp. 25-26, 40, 45: a unit on Move To or Go Direction wakes beside an enemy unit or a city; the player may then
// attack, go round, or let it carry on. A fighter on Go Direction also wakes ten spaces out.
const get=(g,id)=>g.units.find(u=>u.id===id);
const has=(g,code)=>g.events.some(e=>e.code===code);
const EAST={kind:'go-direction',direction:{x:1,y:0}};
/** Open sea with Blue's ship u2 at 20,20, homes far away, and what `extra` adds. */
function sea(extra=()=>{}){
  const g=makeRulesLab();
  g.tiles=g.tiles.map(()=>'sea');
  g.cities=g.cities.filter(c=>c.owner);
  g.units=g.units.filter(u=>u.id==='u2');
  Object.assign(get(g,'u2'),{position:{x:20,y:20}});
  extra(g);
  updateAllKnowledge(g);
  return g;
}
const foe=(x,y,extra={})=>g=>{g.units.push({...structuredClone(get(g,'u2')),id:'foe',dosSlot:50,owner:'red',position:{x,y},...extra});};
const order=(g,o,id='u2')=>runMoveToOrders(setOrder(g,id,o));
/** End Blue's turn and Red's (nobody plays Red here). */
const round=g=>endTurn(endTurn(g));

// Each enemy is beside the third square of the route that order takes.
for(const [name,o,at] of [['Go Direction',EAST,[23,21]],['Move To',{kind:'move-to',destination:{x:40,y:20}},[23,19]]])
  test(`${name}: a ship stops beside an enemy ship, keeps its order, and carries on when the turn ends`,()=>{
    let g=order(sea(foe(...at)),o);
    assert.equal(get(g,'u2').position.x,22);
    assert.equal(get(g,'u2').order.kind,o.kind);
    assert.equal(get(g,'u2').contactWatch.stopped,true);
    assert.ok(has(g,'order.stoppedByUnit'));
    g=endTurn(g);
    assert.equal(get(g,'u2').position.x,23,'the move it had left');
  });

test('the same enemy does not stop the unit twice',()=>{
  let g=order(sea(foe(23,21)),EAST);
  g=round(g);
  assert.equal(get(g,'u2').position.x,26);
  assert.equal(g.events.filter(e=>e.code==='order.stoppedByUnit').length,1);
});

test('giving the order again moves the unit on at once; an order given beside an enemy is not stopped by it',()=>{
  const g=order(sea(foe(23,21)),EAST);
  assert.equal(get(order(g,EAST),'u2').position.x,23);
});

test('a unit stopped by its last move waits at the start of the next turn',()=>{
  let g=order(sea(foe(24,21)),EAST);
  assert.equal(get(g,'u2').position.x,23);
  assert.equal(get(g,'u2').contactWatch.stopped,undefined);
  g=round(g);
  assert.equal(get(g,'u2').position.x,23);
  assert.equal(get(g,'u2').contactWatch.stopped,true);
  assert.equal(get(g,'u2').spent,0);
});

test('a neutral city stops a unit; its own city does not',()=>{
  const city=owner=>g=>{g.tiles[21*g.width+23]='land';g.cities.push({id:'c9',position:{x:23,y:21},owner,production:null,progress:0,firstCycle:true});};
  const stopped=order(sea(city(null)),EAST);
  assert.equal(get(stopped,'u2').position.x,22);
  assert.ok(has(stopped,'order.stoppedByCity'));
  assert.equal(get(order(sea(city('blue')),EAST),'u2').position.x,23);
});

test('a hidden submarine does not stop a ship that cannot detect it',()=>{
  const g=sea(foe(23,21,{kind:'submarine'}));
  get(g,'u2').kind='battleship';
  updateAllKnowledge(g);
  assert.equal(get(order(g,EAST),'u2').position.x,22,'both moves taken');
  assert.ok(!has(order(g,EAST),'order.stoppedByUnit'));
});

test('a fighter on Go Direction stops with half its fuel, and flies on only when told to or at the end of the turn',()=>{
  const g=sea(s=>{Object.assign(get(s,'u2'),{kind:'fighter',fuel:20});});
  let state=order(g,EAST);
  assert.equal(get(state,'u2').fuel,15);
  state=round(state);
  assert.equal(get(state,'u2').fuel,10);
  state=round(state);
  assert.equal(get(state,'u2').fuel,10,'it waits for the player');
  assert.equal(get(state,'u2').contactWatch.stopped,true);
  assert.ok(has(state,'order.stoppedForFuel'));
  assert.equal(get(endTurn(state),'u2').fuel,5);
});

test('a stopped fighter spends its turn flying its route, not circling',()=>{
  const g=sea(s=>{Object.assign(get(s,'u2'),{kind:'fighter',fuel:20});foe(22,21)(s);});
  const stopped=order(g,EAST);
  assert.equal(get(stopped,'u2').position.x,21);
  const flown=get(endTurn(stopped),'u2');
  assert.equal(flown.position.x,25);
  assert.equal(flown.fuel,15);
});

test('moving by hand ends the order and the wait; a save keeps the wait',()=>{
  const g=order(sea(foe(23,21)),EAST);
  assert.deepEqual(get(importSave(exportSave(g)),'u2').contactWatch,get(g,'u2').contactWatch);
  const moved=get(moveUnit(g,'u2',{x:22,y:19}),'u2');
  assert.equal(moved.order.kind,'none');
  assert.equal(moved.contactWatch,undefined);
  const broken=JSON.parse(exportSave(g));
  broken.units.find(u=>u.id==='u2').contactWatch={known:[7]};
  assert.throws(()=>importSave(JSON.stringify(broken)),/contact watch/);
});

test('a fighter on a flight path is watched too',()=>{
  let g=sea(s=>{
    s.cities.find(c=>c.id==='c-red').owner='blue';
    Object.assign(s.cities.find(c=>c.id==='c-red'),{position:{x:20,y:25}});
    s.tiles[25*s.width+20]='land';
    Object.assign(get(s,'u2'),{kind:'fighter',fuel:20,position:{x:8,y:25}});
  });
  g=round(setFlightPath(g,'c-blue','c-red'));
  assert.equal(get(g,'u2').order.kind,'move-to');
  assert.deepEqual(get(g,'u2').contactWatch,{known:[]});
});

test('orders a person gives Red in a live match are carried out: an escort follows its ship',()=>{
  const g=sea(s=>{
    Object.assign(get(s,'u2'),{owner:'red'});
    s.units.push({...structuredClone(get(s,'u2')),id:'big',dosSlot:51,kind:'cruiser',position:{x:30,y:20}});
    Object.assign(s,{scenario:'user-vs-computer',aiPolicy:{kind:'classic-dos',grade:1},active:'red'});
  });
  const after=order(g,{kind:'escort',targetId:'big'});
  assert.ok(get(after,'u2').position.x>20);
});
