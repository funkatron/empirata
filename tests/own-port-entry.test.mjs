import test from 'node:test';
import assert from 'node:assert/strict';
import {MAX_FIGHTER_FUEL,launchFighter,makeRulesLab,moveUnit,runMoveToOrders,setOrder,updateAllKnowledge} from '../dist/engine/index.js';

// Manual p. 26: a city holds any number of its owner's units. DOS `12C2:099C`: an own city is a legal move
// whatever ship is docked there. So a docked ship neither blocks nor takes aboard a unit entering the port.
const PORT={x:8,y:25},WEST={x:7,y:25},EAST={x:9,y:25};
const get=(g,id)=>g.units.find(u=>u.id===id);

/** The lab's Blue home port with `shipKind` docked and `cargo` units aboard; `u1` waits to the east. */
function port({unitKind,shipKind,cargo,fuel=null}){
  const g=makeRulesLab(),unit=get(g,'u1'),ship=get(g,'u2');
  Object.assign(unit,{kind:unitKind,position:{...EAST},fuel});
  Object.assign(ship,{kind:shipKind,position:{...PORT}});
  for(let i=0;i<cargo;i++)
    g.units.push({...structuredClone(unit),id:`cargo-${i}`,dosSlot:100+i,position:{...PORT},aboard:'u2',fuel:unitKind==='fighter'?MAX_FIGHTER_FUEL:null});
  updateAllKnowledge(g);
  return g;
}

for(const [cargo,state] of [[6,'full'],[0,'empty']])
  test(`an army enters its own port beside ${state==='full'?'a full':'an empty'} transport and stays ashore`,()=>{
    const army=get(moveUnit(port({unitKind:'army',shipKind:'transport',cargo}),'u1',PORT),'u1');
    assert.deepEqual(army.position,PORT);
    assert.equal(army.aboard,null);
    assert.equal(army.spent,1);
  });

for(const [cargo,state] of [[8,'full'],[0,'empty']])
  test(`a fighter on its last fuel lands in its own port beside ${state==='full'?'a full':'an empty'} carrier and refuels`,()=>{
    const fighter=get(moveUnit(port({unitKind:'fighter',shipKind:'carrier',cargo,fuel:1}),'u1',PORT),'u1');
    assert.deepEqual(fighter.position,PORT);
    assert.equal(fighter.aboard,null);
    assert.equal(fighter.fuel,MAX_FIGHTER_FUEL);
  });

test('Move To brings an army into its own port past a full transport',()=>{
  const army=get(runMoveToOrders(setOrder(port({unitKind:'army',shipKind:'transport',cargo:6}),'u1',{kind:'move-to',destination:PORT})),'u1');
  assert.deepEqual(army.position,PORT);
  assert.equal(army.order.kind,'none');
});

test('an army that entered the port is taken aboard when the transport leaves',()=>{
  const g=moveUnit(moveUnit(port({unitKind:'army',shipKind:'transport',cargo:0}),'u1',PORT),'u2',WEST);
  assert.equal(get(g,'u1').aboard,'u2');
});

test('a carrier at sea launches a fighter into an own port that already holds a unit',()=>{
  const g=port({unitKind:'fighter',shipKind:'carrier',cargo:0,fuel:MAX_FIGHTER_FUEL});
  get(g,'u2').position={...WEST};
  Object.assign(get(g,'u1'),{position:{...WEST},aboard:'u2'});
  g.units.push({...structuredClone(get(g,'u1')),id:'guard',dosSlot:100,kind:'army',position:{...PORT},aboard:null,fuel:null});
  updateAllKnowledge(g);
  const fighter=get(launchFighter(g,'u1',PORT),'u1');
  assert.deepEqual(fighter.position,PORT);
  assert.equal(fighter.aboard,null);
  assert.equal(fighter.fuel,MAX_FIGHTER_FUEL);
});

test('away from a city, a full transport still refuses an army',()=>{
  const g=port({unitKind:'army',shipKind:'transport',cargo:6});
  for(const u of g.units)if(u.id==='u2'||u.aboard)u.position={...WEST};
  get(g,'u1').position={...PORT};
  updateAllKnowledge(g);
  assert.throws(()=>moveUnit(g,'u1',WEST),/Transport is full/);
});
