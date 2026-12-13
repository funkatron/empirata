import test from 'node:test';
import assert from 'node:assert/strict';
import {COAST,SHORE_SIZE,coastMaskAt,shoreRimPixels,shoreWaterPixels} from '../dist/ui/coast-shape.js';

const S=SHORE_SIZE;
const DIAGONALS=[COAST.NE,COAST.SE,COAST.SW,COAST.NW];
/** Water pixels as "x,y" strings. */
const waterSet=mask=>{const w=shoreWaterPixels(mask),out=new Set();for(let i=0;i<w.length;i++)if(w[i])out.add(`${i%S},${Math.floor(i/S)}`);return out;};
/** Pixels within 5 of the corner of a diagonal bit where xx+yy passes `keep` (<=4 the cove, ===5 its rim). */
function corner(bit,keep){
  const right=bit===COAST.NE||bit===COAST.SE,bottom=bit===COAST.SE||bit===COAST.SW,out=new Set();
  for(let yy=0;yy<5;yy++)for(let xx=0;xx<5;xx++)if(keep(xx+yy))out.add(`${right?S-1-xx:xx},${bottom?S-1-yy:yy}`);
  return out;
}
/** Terrain codes for a 3x3 map with the centre land and `sea` neighbours sea (0 unknown, 1 land, 2 sea). */
function around(sea,others=1){
  const codes=new Uint8Array(9).fill(others);codes[4]=1;
  for(const [dx,dy] of sea)codes[(1+dy)*3+(1+dx)]=2;
  return codes;
}

test('each known sea neighbour sets exactly its own bit',()=>{
  const offsets=[[0,-1,COAST.N],[1,0,COAST.E],[0,1,COAST.S],[-1,0,COAST.W],[1,-1,COAST.NE],[1,1,COAST.SE],[-1,1,COAST.SW],[-1,-1,COAST.NW]];
  for(const [dx,dy,bit] of offsets)assert.equal(coastMaskAt(around([[dx,dy]]),3,3,1,1),bit,`sea at ${dx},${dy}`);
  assert.equal(coastMaskAt(around(offsets.map(([dx,dy])=>[dx,dy])),3,3,1,1),255);
});

test('unknown ground and the map edge are not sea',()=>{
  assert.equal(coastMaskAt(around([],0),3,3,1,1),0,'unknown neighbours draw no coast');
  // A corner cell of an all-sea map has only three neighbours on the map.
  const sea=new Uint8Array(9).fill(2);
  assert.equal(coastMaskAt(sea,3,3,0,0),COAST.E|COAST.S|COAST.SE);
  assert.equal(coastMaskAt(sea,3,3,2,2),COAST.N|COAST.W|COAST.NW);
});

test('a north coast is water down to the shore depth, and the other sides mirror it',()=>{
  const north=shoreWaterPixels(COAST.N),south=shoreWaterPixels(COAST.S),west=shoreWaterPixels(COAST.W),east=shoreWaterPixels(COAST.E);
  for(let x=0;x<S;x++){
    let depth=0;while(depth<S&&north[depth*S+x])depth++;
    assert.ok(depth>=3&&depth<=5,`column ${x} is ${depth} deep`);
    for(let y=depth;y<S;y++)assert.equal(north[y*S+x],0,`no water below the shore in column ${x}`);
  }
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    assert.equal(south[y*S+x],north[(S-1-y)*S+x],'south is north flipped');
    assert.equal(west[y*S+x],north[x*S+y],'west is north transposed');
    assert.equal(east[y*S+x],west[y*S+(S-1-x)],'east is west flipped');
  }
});

test('a diagonal sea contact between two land sides carves a small corner cove',()=>{
  for(const bit of DIAGONALS){
    assert.deepEqual(waterSet(bit),corner(bit,sum=>sum<=4),`cove ${bit}`);
    assert.equal(waterSet(bit).size,15);
    const rim=shoreRimPixels(bit);
    assert.deepEqual(new Set(rim.map(r=>`${r.x},${r.y}`)),corner(bit,sum=>sum===5),`rim of cove ${bit}`);
    assert.ok(rim.every(r=>r.ink==='sand'&&r.w===1&&r.h===1));
    assert.equal(rim.length,4);
  }
});

test('a diagonal beside a sea side adds nothing: no spur, no cove',()=>{
  const beside={[COAST.NE]:[COAST.N,COAST.E],[COAST.SE]:[COAST.S,COAST.E],[COAST.SW]:[COAST.S,COAST.W],[COAST.NW]:[COAST.N,COAST.W]};
  for(const bit of DIAGONALS)for(const side of [...beside[bit],beside[bit][0]|beside[bit][1]]){
    assert.deepEqual(waterSet(side|bit),waterSet(side),`water of ${side}|${bit}`);
    assert.deepEqual(shoreRimPixels(side|bit),shoreRimPixels(side),`rim of ${side}|${bit}`);
  }
});

test('diagonal-only masks keep their water in the corners',()=>{
  for(let mask=1;mask<256;mask++){
    if(mask&(COAST.N|COAST.E|COAST.S|COAST.W))continue;
    for(const pixel of waterSet(mask)){
      const [x,y]=pixel.split(',').map(Number);
      assert.ok(Math.min(x,S-1-x)+Math.min(y,S-1-y)<=4,`mask ${mask} pixel ${pixel} is in a corner`);
    }
  }
});

test('every rim rectangle lies inside the overlay, and a coastless cell has none',()=>{
  assert.equal(waterSet(0).size,0);
  assert.deepEqual(shoreRimPixels(0),[]);
  for(let mask=1;mask<256;mask++)for(const r of shoreRimPixels(mask))
    assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=S&&r.y+r.h<=S,`mask ${mask} rect ${JSON.stringify(r)}`);
});
