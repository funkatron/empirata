// Keyboard map cursor (rev 7 plan 5.2, step C): keys, movement, start square and the screen-reader readout.
import test from 'node:test';
import assert from 'node:assert/strict';
import {cursorKeyDelta,cursorStart,describeCell,moveCursor} from '../dist/ui/map-cursor.js';

const name=unit=>`unit ${unit.id}`;
function view({cells,ownUnits=[],enemies=[]}){
  return {width:3,height:2,active:'blue',round:1,cells,ownCities:[],ownUnits,enemies,events:[]};
}
const sea={terrain:'sea',visible:true,city:null};
const land={terrain:'land',visible:true,city:null};
const dark={terrain:null,visible:false,city:null};
const unit=(id,x,y,extra={})=>({id,owner:'blue',kind:'army',position:{x,y},aboard:null,...extra});

test('the cursor moves only with Shift, by arrows and by the diagonal letters',()=>{
  assert.equal(cursorKeyDelta('ArrowUp',false),null);
  assert.equal(cursorKeyDelta('Enter',true),null);
  assert.equal(cursorKeyDelta('q',true),null,'a lower-case letter means Shift was not held');
  const expected={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],Q:[-1,-1],E:[1,-1],Z:[-1,1],C:[1,1]};
  for(const [key,[x,y]] of Object.entries(expected))assert.deepEqual(cursorKeyDelta(key,true),{x,y},key);
});

test('the cursor stays on the map at every edge',()=>{
  assert.deepEqual(moveCursor({x:0,y:0},{x:-1,y:-1},3,2),{x:0,y:0});
  assert.deepEqual(moveCursor({x:2,y:1},{x:1,y:1},3,2),{x:2,y:1});
  assert.deepEqual(moveCursor({x:1,y:0},{x:1,y:1},3,2),{x:2,y:1});
});

test('the cursor starts at the order target, then the unit, then the city, then the map centre',()=>{
  const at=(x,y)=>({x,y});
  assert.deepEqual(cursorStart({target:at(1,1),unit:at(2,2),city:at(3,3),center:at(4,4)}),at(1,1));
  assert.deepEqual(cursorStart({target:null,unit:at(2,2),city:at(3,3),center:at(4,4)}),at(2,2));
  assert.deepEqual(cursorStart({target:null,unit:null,city:at(3,3),center:at(4,4)}),at(3,3));
  assert.deepEqual(cursorStart({target:null,unit:null,city:null,center:at(4,4)}),at(4,4));
});

test('the readout says the position, the ground, the city and the units',()=>{
  const city={terrain:'land',visible:true,city:{id:'c1',owner:'red',production:null,productionKnown:false}};
  const neutral={terrain:'land',visible:true,city:{id:'c2',owner:null,production:null,productionKnown:false}};
  const v=view({
    cells:[dark,sea,city,land,neutral,land],
    ownUnits:[unit('a',0,1),unit('b',0,1),unit('c',0,1),unit('d',1,0,{aboard:'ship'})],
    enemies:[{id:'e',owner:'red',kind:'army',position:{x:2,y:1},observedRound:1,stale:true}],
  });
  assert.equal(describeCell(v,{x:0,y:0},name),'0, 0. Unexplored.');
  assert.equal(describeCell(v,{x:1,y:0},name),'1, 0. Sea.','a unit aboard a ship is not listed on the square');
  assert.match(describeCell(v,{x:2,y:0},name),/^2, 0\. Land\. Red city \S/);
  assert.match(describeCell(v,{x:1,y:1},name),/^1, 1\. Land\. Neutral city \S/);
  assert.equal(describeCell(v,{x:0,y:1},name),'0, 1. Land. unit a. unit b. unit c. 3 units here.');
  assert.equal(describeCell(v,{x:2,y:1},name),'2, 1. Land. unit e, last seen earlier.');
});
