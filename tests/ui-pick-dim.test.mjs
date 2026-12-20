import test from 'node:test';
import assert from 'node:assert/strict';
import {PICK_DIM_ALPHA,escortCandidates,unitAlpha} from '../dist/ui/pick-dim.js';
import {getPlayerView,makeCloseQuartersLab,setOrder} from '../dist/engine/index.js';

test('Outside a picking mode units keep their usual opacity',()=>{
  assert.equal(unitAlpha({id:'a',stale:false},null,null),1);
  assert.equal(unitAlpha({id:'a',stale:true},null,undefined),.48);
});

test('In Escort mode, units that cannot be picked are dimmed; candidates and the selected unit are not',()=>{
  const pickable=new Set(['own-2','own-3']);
  assert.equal(PICK_DIM_ALPHA,.45);
  assert.equal(unitAlpha({id:'own-2',stale:false},'own-1',pickable),1,'a candidate stays bright');
  assert.equal(unitAlpha({id:'own-1',stale:false},'own-1',pickable),1,'the unit giving the order stays bright');
  assert.equal(unitAlpha({id:'enemy',stale:false},'own-1',pickable),PICK_DIM_ALPHA,'an enemy cannot be escorted');
  assert.equal(unitAlpha({id:'enemy',stale:true},'own-1',pickable),.48*PICK_DIM_ALPHA,'a stale sighting fades further');
});

test('Escort candidates are the other friendly ships; an army or fighter has none',()=>{
  const units=[{id:'self',kind:'destroyer',aboard:null},{id:'free',kind:'cruiser',aboard:null},{id:'cargo',kind:'army',aboard:'ship'},
    {id:'ship',kind:'transport'},{id:'army',kind:'army',aboard:null},{id:'plane',kind:'fighter',aboard:null}];
  assert.deepEqual(escortCandidates(units,'self').map(u=>u.id),['free','ship']);
  assert.deepEqual(escortCandidates(units,'army'),[],'an army cannot escort');
  assert.deepEqual(escortCandidates(units,'plane'),[],'a fighter cannot escort');
});

test('Escort candidates are exactly the targets the engine accepts',()=>{
  const game=makeCloseQuartersLab();
  const ship=game.units.find(u=>u.owner==='blue'&&u.kind==='transport');
  const army=game.units.find(u=>u.owner==='blue'&&u.kind==='army');
  army.aboard=ship.id;army.position={...ship.position};
  const view=getPlayerView(game,'blue');
  let accepted=0;
  for(const unit of view.ownUnits)for(const target of view.ownUnits){
    if(target.id===unit.id)continue;
    let ok=true;
    try{setOrder(game,unit.id,{kind:'escort',targetId:target.id});}catch{ok=false;}
    if(ok)accepted++;
    assert.equal(escortCandidates(view.ownUnits,unit.id).some(c=>c.id===target.id),ok,`${unit.id} escorting ${target.id}`);
  }
  assert.ok(accepted>0,'some escorts are legal');
});
