// Owner marks (rev 7 plan 5.2, step D; WCAG 1.4.1): Red's units and cities carry a corner shape as well as a colour.
import test from 'node:test';
import assert from 'node:assert/strict';
import {drawOwnerMark,OWNER_MARK_MIN_TILE} from '../dist/ui/owner-mark.js';
import {PLAYER} from '../dist/ui/palette.js';

/** A canvas context that records what it is asked to draw. */
function recorder(){
  const calls=[];const fills=[];
  const ctx={fillStyle:'',strokeStyle:'',lineWidth:1};
  for(const name of ['save','restore','beginPath','moveTo','lineTo','closePath','rect','stroke'])ctx[name]=(...args)=>calls.push([name,...args]);
  ctx.fill=()=>{calls.push(['fill']);fills.push(ctx.fillStyle);};
  return {ctx,calls,fills};
}

test('Blue, neutral and unknown owners carry no mark',()=>{
  for(const owner of ['blue',null,undefined,'purple']){
    const {ctx,calls}=recorder();
    drawOwnerMark(ctx,owner,0,0,30);
    assert.deepEqual(calls,[],String(owner));
  }
});

test('Red is a filled triangle and Green a filled square, in the owner colour, inside the top-left of the tile',()=>{
  const red=recorder();drawOwnerMark(red.ctx,'red',60,90,30);
  assert.deepEqual(red.fills,[PLAYER.red]);
  assert.equal(red.calls.filter(([name])=>name==='lineTo').length,2,'a triangle');
  for(const [name,x,y] of red.calls.filter(([name])=>name==='moveTo'||name==='lineTo')){
    assert.ok(x>=60&&x<75&&y>=90&&y<105,`${name} ${x},${y} stays in the top-left half of the tile`);
  }
  const green=recorder();drawOwnerMark(green.ctx,'green',0,0,30);
  assert.deepEqual(green.fills,[PLAYER.green]);
  assert.equal(green.calls.filter(([name])=>name==='rect').length,1,'a square');
});

test('nothing is drawn at overview zoom',()=>{
  const {ctx,calls}=recorder();
  drawOwnerMark(ctx,'red',0,0,OWNER_MARK_MIN_TILE-1);
  assert.deepEqual(calls,[]);
});
