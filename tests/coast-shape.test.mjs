import test from 'node:test';
import assert from 'node:assert/strict';
import {COAST,CORNER_RADIUS,SHORE_SIZE,coastMaskAt,shoreRimPixels,shoreWaterPixels} from '../dist/ui/coast-shape.js';

const S=SHORE_SIZE;
const DIAGONALS=[COAST.NE,COAST.SE,COAST.SW,COAST.NW];
/** Water pixels as "x,y" strings. */
const waterSet=mask=>{const w=shoreWaterPixels(mask),out=new Set();for(let i=0;i<w.length;i++)if(w[i])out.add(`${i%S},${Math.floor(i/S)}`);return out;};
/** Distance from the centre of pixel "x,y" to the corner point of the tile that a diagonal bit names. */
function fromCorner(bit,pixel){
  const [x,y]=pixel.split(',').map(Number);
  const right=bit===COAST.NE||bit===COAST.SE,bottom=bit===COAST.SE||bit===COAST.SW;
  return Math.hypot(right?S-x-.5:x+.5,bottom?S-y-.5:y+.5);
}
/** Depth of water in from the top of column x. */
const columnDepth=(water,x)=>{let d=0;while(d<S&&water[d*S+x])d++;return d;};
/** The rim as a map from "x,y" to ink. */
const rimInks=mask=>new Map(shoreRimPixels(mask).map(r=>[`${r.x},${r.y}`,r.ink]));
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

test('a straight shore is one gentle wave, and the other sides mirror it',()=>{
  const north=shoreWaterPixels(COAST.N),south=shoreWaterPixels(COAST.S),west=shoreWaterPixels(COAST.W),east=shoreWaterPixels(COAST.E);
  for(let x=0;x<S;x++){
    const depth=columnDepth(north,x);
    assert.ok(depth>=3&&depth<=5,`column ${x} is ${depth} deep`);
    for(let y=depth;y<S;y++)assert.equal(north[y*S+x],0,`no water below the shore in column ${x}`);
    if(x>0)assert.ok(Math.abs(depth-columnDepth(north,x-1))<=1,`column ${x} steps by one pixel at most`);
  }
  // Fewer turns than the old zigzag: the depth changes direction once in the tile.
  const depths=[...Array(S).keys()].map(x=>columnDepth(north,x));
  const rises=depths.slice(1).filter((d,i)=>d>depths[i]).length,falls=depths.slice(1).filter((d,i)=>d<depths[i]).length;
  assert.ok(rises<=2&&falls<=2,`depths ${depths}`);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    assert.equal(south[y*S+x],north[(S-1-y)*S+x],'south is north flipped');
    assert.equal(west[y*S+x],north[x*S+y],'west is north transposed');
    assert.equal(east[y*S+x],west[y*S+(S-1-x)],'east is west flipped');
  }
});

test('a straight shore joins the next tile along it',()=>{
  const north=shoreWaterPixels(COAST.N),rim=rimInks(COAST.N);
  for(let y=0;y<S;y++){
    assert.equal(north[y*S],north[y*S+S-1],`row ${y}: water at the left end matches the right end`);
    assert.equal(rim.get(`0,${y}`)==='shallows',rim.get(`${S-1},${y}`)==='shallows',`row ${y}: shallows match`);
    assert.equal(rim.has(`0,${y}`),rim.has(`${S-1},${y}`),`row ${y}: rim matches`);
  }
});

test('a land corner between two sea sides is a wide, even curve',()=>{
  for(const [bit,sides] of [[COAST.NE,COAST.N|COAST.E],[COAST.SE,COAST.S|COAST.E],[COAST.SW,COAST.S|COAST.W],[COAST.NW,COAST.N|COAST.W]]){
    const water=shoreWaterPixels(sides);
    const land=[];for(let i=0;i<water.length;i++)if(!water[i])land.push(`${i%S},${Math.floor(i/S)}`);
    // A square corner leaves land within 8 px of the tile corner; the curve keeps it at least 9 away.
    const nearest=Math.min(...land.map(p=>fromCorner(bit,p)));
    assert.ok(nearest>=9,`corner ${bit}: nearest land is ${nearest.toFixed(1)} px from the corner`);
  }
  // Going round the arc, the shore only ever moves one way: no notch, no spur.
  const water=shoreWaterPixels(COAST.N|COAST.E);
  for(let x=S-CORNER_RADIUS+1;x<S;x++)assert.ok(columnDepth(water,x)>=columnDepth(water,x-1),`column ${x}`);
});

test('a one-tile island is round',()=>{
  const water=shoreWaterPixels(COAST.N|COAST.E|COAST.S|COAST.W);
  let land=0;
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    land+=water[y*S+x]?0:1;
    assert.equal(water[y*S+x],water[x*S+(S-1-y)],`quarter turn at ${x},${y}`);
  }
  const radius=CORNER_RADIUS-3;
  assert.ok(Math.abs(land-Math.PI*radius*radius)<Math.PI*radius*radius*.1,`${land} land pixels`);
});

test('a diagonal sea contact between two land sides carves a round cove that meets both shores',()=>{
  for(const bit of DIAGONALS){
    const cove=waterSet(bit);
    for(const pixel of cove)assert.ok(fromCorner(bit,pixel)<6,`cove ${bit} pixel ${pixel} is near the corner`);
    // Round, not a 45-degree triangle: the pixel three in on the diagonal is water.
    const right=bit===COAST.NE||bit===COAST.SE,bottom=bit===COAST.SE||bit===COAST.SW;
    assert.ok(cove.has(`${right?S-4:3},${bottom?S-4:3}`),`cove ${bit} reaches 3 in on the diagonal`);
    // It reaches as far along each edge as the straight shores beside it reach in.
    const edgeDepth=columnDepth(shoreWaterPixels(COAST.N),0);
    assert.ok(cove.has(`${right?S-edgeDepth:edgeDepth-1},${bottom?S-1:0}`),`cove ${bit} meets the shore`);
    assert.ok(!cove.has(`${right?S-1-edgeDepth:edgeDepth},${bottom?S-1:0}`),`cove ${bit} stops at the shore`);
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
    for(const pixel of waterSet(mask))
      assert.ok(DIAGONALS.some(bit=>(mask&bit)&&fromCorner(bit,pixel)<6),`mask ${mask} pixel ${pixel} is in a corner`);
  }
});

test('the rim follows the water outline without gaps, inside the overlay',()=>{
  assert.equal(waterSet(0).size,0);
  assert.deepEqual(shoreRimPixels(0),[]);
  for(let mask=1;mask<256;mask++){
    const water=shoreWaterPixels(mask),rim=rimInks(mask);
    for(const r of shoreRimPixels(mask))assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=S&&r.y+r.h<=S,`mask ${mask} rect ${JSON.stringify(r)}`);
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const wet=water[y*S+x],ink=rim.get(`${x},${y}`);
      const touches=[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>{
        const nx=x+dx,ny=y+dy;return nx>=0&&nx<S&&ny>=0&&ny<S&&water[ny*S+nx]!==wet;
      });
      if(wet){
        assert.ok(ink===undefined||ink==='shallows',`mask ${mask} ${x},${y}: only shallows on water`);
        if(touches)assert.equal(ink,'shallows',`mask ${mask} ${x},${y}: water edge is shallows`);
      }else{
        assert.notEqual(ink,'shallows',`mask ${mask} ${x},${y}: no shallows on land`);
        if(touches)assert.ok(ink==='sand'||ink==='highlight',`mask ${mask} ${x},${y}: land edge is beach`);
      }
    }
  }
});
