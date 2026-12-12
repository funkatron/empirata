// Opponent marks (rev 7 plan 5.2, step D; WCAG 1.4.1): an opponent's units and cities carry a corner triangle as well as
// a colour. Your own side and neutral cities carry none (Edward, 2026-12-12).
import test from 'node:test';
import assert from 'node:assert/strict';
import {drawOwnerMark,isOpponent,OWNER_MARK_MIN_TILE} from '../dist/ui/owner-mark.js';
import {PLAYER} from '../dist/ui/palette.js';

/** A canvas context that records what it is asked to draw. */
function recorder(){
  const calls=[];const fills=[];
  const ctx={fillStyle:'',strokeStyle:'',lineWidth:1,lineJoin:''};
  for(const name of ['save','restore','beginPath','moveTo','lineTo','closePath','rect','stroke'])ctx[name]=(...args)=>calls.push([name,...args]);
  ctx.fill=()=>{calls.push(['fill']);fills.push(ctx.fillStyle);};
  return {ctx,calls,fills};
}

test('every side but the viewer\'s is an opponent; neutral and unknown owners are not',()=>{
  assert.equal(isOpponent('red','blue'),true);
  assert.equal(isOpponent('blue','red'),true);
  assert.equal(isOpponent('green','blue'),true);
  assert.equal(isOpponent('blue','blue'),false);
  for(const owner of [null,undefined,'purple'])assert.equal(isOpponent(owner,'blue'),false,String(owner));
});

test('your own side and neutral cities carry no mark',()=>{
  for(const [owner,viewer] of [['blue','blue'],['red','red'],[null,'blue']]){
    const {ctx,calls}=recorder();
    drawOwnerMark(ctx,owner,viewer,0,0,30);
    assert.deepEqual(calls,[],`${owner} seen by ${viewer}`);
  }
});

test('an opponent gets a filled triangle in its own colour, inside the top-left of the tile',()=>{
  for(const [owner,viewer] of [['red','blue'],['blue','red']]){
    const {ctx,calls,fills}=recorder();
    drawOwnerMark(ctx,owner,viewer,60,90,30);
    assert.deepEqual(fills,[PLAYER[owner]],owner);
    assert.equal(calls.filter(([name])=>name==='lineTo').length,2,'a triangle');
    for(const [name,x,y] of calls.filter(([name])=>name==='moveTo'||name==='lineTo')){
      assert.ok(x>=60&&x<75&&y>=90&&y<105,`${name} ${x},${y} stays in the top-left half of the tile`);
    }
  }
});

test('nothing is drawn at overview zoom',()=>{
  const {ctx,calls}=recorder();
  drawOwnerMark(ctx,'red','blue',0,0,OWNER_MARK_MIN_TILE-1);
  assert.deepEqual(calls,[]);
});
