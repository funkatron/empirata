import test from 'node:test';
import assert from 'node:assert/strict';
import {createFieldCache,terrainFields} from '../dist/ui/terrain-field.js';
import {makeNoise,paintTerrain} from '../dist/ui/terrain-paint.js';
import {mapFromRows,randomMap,seededRandom,wholeMap} from './terrain-fixtures.mjs';

// Case numbers (C1 and so on) are those of agents/painted-terrain-ooda-plan.md, section 5.
const LEVELS=[32,64,128];
const flat=(size,color)=>Uint8Array.from({length:size*size*3},(_,i)=>color[i%3]);
/** Flat green land, yellow sand, still water, and no noise. */
const flatTextures={
  levels:LEVELS.map(pxPerCell=>({pxPerCell,size:4,grass:flat(4,[60,180,40]),sand:flat(4,[230,210,120]),water:flat(4,[128,128,128])})),
  noiseSize:4,wobble:new Float32Array(16),patch:new Float32Array(16),
};
/** Speckled textures and strong noise, so a wrong offset shows up as a wrong pixel. */
const roughTextures=(()=>{
  const random=seededRandom(9),size=64,noiseSize=64;
  const speckle=(low,high)=>Uint8Array.from({length:size*size*3},()=>low+random()*(high-low));
  return {
    levels:LEVELS.map(pxPerCell=>({pxPerCell,size,grass:speckle(40,200),sand:speckle(150,250),water:speckle(100,156)})),
    noiseSize,wobble:makeNoise(5,noiseSize,8,3,.5),patch:makeNoise(6,noiseSize,5,3,.5),
  };
})();
function paint(map,rect,pxPerCell,{textures=flatTextures,options,fields=terrainFields(map.codes,map.width,map.height,rect)}={}){
  const width=(rect.x1-rect.x0)*pxPerCell,height=(rect.y1-rect.y0)*pxPerCell,pixels=new Uint8ClampedArray(width*height*4);
  paintTerrain(pixels,fields,rect,pxPerCell,textures,options);
  return {width,height,pixels,at:(x,y)=>[...pixels.subarray((y*width+x)*4,(y*width+x)*4+4)]};
}
/** Two blank pictures are equal too, so a comparison first makes sure both elements are painted. */
function assertShowsLandAndSea(pixels){
  let land=false,sea=false;
  for(let i=0;i<pixels.length;i+=4){land||=pixels[i+1]>pixels[i+2]+40;sea||=pixels[i+2]>pixels[i]+40;}
  assert.ok(land&&sea,'sanity: the picture shows land and sea');
}
const isGrass=([r,g,b])=>g>r&&g>b;
const isSand=([r,g,b])=>r>=g&&g>b;
const isWater=([r,g,b])=>b>r&&b>=g;

test('land is green, sea is blue, and the shore between them is sand',()=>{
  const map=mapFromRows(Array(7).fill('######......')),s=64,picture=paint(map,wholeMap(map),s);
  for(let y=0;y<7;y++){
    const row=Math.floor((y+.5)*s);
    assert.ok(isGrass(picture.at(Math.floor(2.5*s),row)),`land, row ${y}: ${picture.at(Math.floor(2.5*s),row)}`);
    assert.ok(isWater(picture.at(Math.floor(9.5*s),row)),`sea, row ${y}: ${picture.at(Math.floor(9.5*s),row)}`);
    assert.ok(isSand(picture.at(Math.floor(5.95*s),row)),`beach, row ${y}: ${picture.at(Math.floor(5.95*s),row)}`);
  }
});

test('C1: every pixel near the center of a known square shows its terrain',()=>{
  const checkerboard={width:8,height:6,codes:Uint8Array.from({length:48},(_,i)=>(i%8+Math.floor(i/8))%2?1:2)};
  for(const [n,map] of [checkerboard,...Array.from({length:8},(_,seed)=>randomMap(seed+1))].entries()){
    // The strongest wobble the real noise can have, both ways.
    for(const wobble of [-.5,.5]){
      const textures={...flatTextures,wobble:new Float32Array(16).fill(wobble)};
      const s=64,picture=paint(map,wholeMap(map),s,{textures});
      for(let y=0;y<map.height;y++)for(let x=0;x<map.width;x++){
        const code=map.codes[y*map.width+x];if(!code)continue;
        for(let j=0;j<s;j++)for(let i=0;i<s;i++){
          if(Math.hypot((i+.5)/s-.5,(j+.5)/s-.5)>.2)continue;
          const color=picture.at(x*s+i,y*s+j);
          assert.equal(isWater(color),code===2,`map ${n}, wobble ${wobble}, square ${x},${y} (code ${code}), pixel ${i},${j}: ${color}`);
        }
      }
    }
  }
});

test('every pixel is opaque',()=>{
  const map=randomMap(3);
  for(const s of [32,128]){
    const {pixels}=paint(map,{x0:0,y0:0,x1:6,y1:5},s);
    for(let i=3;i<pixels.length;i+=4)if(pixels[i]!==255)assert.fail(`alpha ${pixels[i]} at ${i}`);
  }
});

test('C4: a block painted alone equals that part of the whole map, from its own field or the kept one',()=>{
  const map=randomMap(21,14,11),cache=createFieldCache(map.width,map.height),textures=roughTextures;
  cache.ensure(map.codes,wholeMap(map));
  for(const s of [32,128]){
    const whole=paint(map,wholeMap(map),s,{textures});
    assertShowsLandAndSea(whole.pixels);
    for(const rect of [{x0:0,y0:0,x1:4,y1:3},{x0:5,y0:2,x1:9,y1:8},{x0:10,y0:8,x1:14,y1:11}]){
      for(const fields of [undefined,cache.fields]){
        const block=paint(map,rect,s,{textures,...(fields&&{fields})});
        for(let y=0;y<block.height;y++){
          const from=((rect.y0*s+y)*whole.width+rect.x0*s)*4;
          const expected=whole.pixels.subarray(from,from+block.width*4),actual=block.pixels.subarray(y*block.width*4,(y+1)*block.width*4);
          assert.ok(Buffer.from(actual).equals(Buffer.from(expected)),`${s} px, ${JSON.stringify(rect)}, row ${y}`);
        }
      }
    }
  }
});

test('C15: the short paths paint what the full path paints',()=>{
  // A straight coast with wide open sea beside it, and crooked coasts, where squares come close to a short path's limit.
  const straight=mapFromRows(Array(13).fill('######..........')),crooked=[1,2,3,4].map(seed=>randomMap(seed));
  const pictures=[[straight,32,wholeMap(straight)],[straight,128,{x0:2,y0:2,x1:14,y1:5}],[straight,512,{x0:4,y0:3,x1:7,y1:5}],
    ...crooked.map(map=>[map,32,wholeMap(map)])];
  pictures.forEach(([map,s,rect],n)=>{
    const short=paint(map,rect,s,{textures:roughTextures}).pixels,full=paint(map,rect,s,{textures:roughTextures,options:{plain:true}}).pixels;
    assertShowsLandAndSea(full);
    let worst=0;for(let i=0;i<short.length;i++)worst=Math.max(worst,Math.abs(short[i]-full[i]));
    assert.ok(worst<=1,`picture ${n} at ${s} px: a channel differs by ${worst}`);
  });
});

test('noise is repeatable, centered on zero, and joins at its edges',()=>{
  const size=128,noise=makeNoise(5,size,8,4,.5);
  assert.deepEqual(makeNoise(5,size,8,4,.5),noise);
  assert.notDeepEqual(makeNoise(6,size,8,4,.5),noise);
  const mean=noise.reduce((sum,v)=>sum+v,0)/noise.length;
  assert.ok(noise.every(v=>v>=-.5&&v<=.5));
  assert.ok(Math.abs(mean)<.1,`mean ${mean}`);
  let inside=0,across=0;
  for(let y=0;y<size;y++){
    for(let x=1;x<size;x++)inside=Math.max(inside,Math.abs(noise[y*size+x]-noise[y*size+x-1]));
    across=Math.max(across,Math.abs(noise[y*size]-noise[y*size+size-1]));
  }
  assert.ok(inside>0&&across<=inside,`step across the edge ${across}, largest step inside ${inside}`);
});
