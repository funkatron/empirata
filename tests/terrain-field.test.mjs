import test from 'node:test';
import assert from 'node:assert/strict';
import {DEPENDENCY_RADIUS,FIELD_BLOCK,SAMPLES,createFieldCache,terrainFields} from '../dist/ui/terrain-field.js';
import {mapFromRows,randomMap,randomRect,seededRandom,wholeMap} from './terrain-fixtures.mjs';

// Case numbers (C1 and so on) are those of agents/painted-terrain-ooda-plan.md, section 5.
const CENTER_RADIUS=.2;
const fieldsOf=(map,rect=wholeMap(map))=>terrainFields(map.codes,map.width,map.height,rect);
/** Every sample of square (x,y), its border included, with its place in the square (0..1). */
function* samplesIn(fields,x,y){
  for(let j=0;j<=SAMPLES;j++)for(let i=0;i<=SAMPLES;i++){
    const at=((y-fields.y0)*SAMPLES+j)*fields.columns+(x-fields.x0)*SAMPLES+i;
    yield {u:i/SAMPLES,v:j/SAMPLES,shore:fields.shore[at],open:fields.open[at]};
  }
}
function* squaresOf({width,height,codes}){
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)yield {x,y,code:codes[y*width+x]};
}
/** The fields over `rect`, cut out of fields that cover more. */
function cut(fields,rect){
  const columns=(rect.x1-rect.x0)*SAMPLES+1,rows=(rect.y1-rect.y0)*SAMPLES+1,out={shore:[],open:[]};
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
    const at=((rect.y0-fields.y0)*SAMPLES+j)*fields.columns+(rect.x0-fields.x0)*SAMPLES+i;
    out.shore.push(fields.shore[at]);out.open.push(fields.open[at]);
  }
  return out;
}
/** Two empty fields are equal too, so a comparison first makes sure there is a coast to compare. */
const assertHasCoast=(fields,label)=>assert.ok(fields.shore.some(v=>v>.5)&&fields.shore.some(v=>v<-.5),`sanity: ${label} has a coast`);
/** Exact equality, with the first difference in the message. */
function assertSameSamples(actual,expected,label){
  for(const name of ['shore','open']){
    assert.equal(actual[name].length,expected[name].length,`${label}: ${name} length`);
    const at=Array.prototype.findIndex.call(actual[name],(value,i)=>value!==expected[name][i]);
    assert.equal(at,-1,`${label}: ${name} differs at sample ${at}: ${actual[name][at]} and ${expected[name][at]}`);
  }
}
const checkerboard=(()=>{
  const width=12,height=10;
  return {width,height,codes:Uint8Array.from({length:width*height},(_,i)=>(i%width+Math.floor(i/width))%2?1:2)};
})();
const filled=code=>({width:9,height:7,codes:new Uint8Array(63).fill(code)});

test('C1: near its center, every known square is its own terrain',()=>{
  const maps=[...Array.from({length:20},(_,seed)=>randomMap(seed+1)),filled(1),filled(2),checkerboard];
  maps.forEach((map,n)=>{
    const fields=fieldsOf(map);
    for(const {x,y,code} of squaresOf(map)){
      if(!code)continue;
      const sign=code===1?1:-1;
      for(const s of samplesIn(fields,x,y))if(Math.hypot(s.u-.5,s.v-.5)<=CENTER_RADIUS)
        assert.ok(s.shore*sign>.1,`map ${n}, square ${x},${y} (code ${code}): shore ${s.shore} at ${s.u},${s.v}`);
    }
  });
});

test('C2: a one-square island or lake stays inside its square',()=>{
  const rows=['.......','.......','.......','...#...','.......','.......','.......'];
  const lake=rows.map(row=>row.replace(/[.#]/g,c=>c==='.'?'#':'.'));
  for(const [name,map,sign] of [['island',mapFromRows(rows),1],['lake',mapFromRows(lake),-1]]){
    for(const s of samplesIn(fieldsOf(map),3,3)){
      if(s.u===.5&&s.v===.5)assert.ok(s.shore*sign>0,`${name} center: ${s.shore}`);
      if(s.u===0||s.u===1||s.v===0||s.v===1)assert.ok(s.shore*sign<0,`${name} border ${s.u},${s.v}: ${s.shore}`);
    }
  }
});

test('C2: a one-square island is round, and so are the shallows around it',()=>{
  const fields=fieldsOf(mapFromRows(Array.from({length:7},(_,y)=>y===3?'...#...':'.......')));
  /** Walks out from the center until the distance falls to `level`, mixing the four samples around each step. */
  const reach=(angle,level)=>{
    for(let r=0;r<2;r+=.005){
      const u=(3.5+Math.cos(angle)*r)*SAMPLES,v=(3.5+Math.sin(angle)*r)*SAMPLES,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
      const at=j*fields.columns+i,f=fields.shore;
      if((f[at]*(1-a)+f[at+1]*a)*(1-b)+(f[at+fields.columns]*(1-a)+f[at+fields.columns+1]*a)*b<=level)return r;
    }
    return Infinity;
  };
  for(const [name,level] of [['land',0],['shallows',-.3],['outer shallows',-.4]]){
    const reaches=Array.from({length:32},(_,n)=>reach(n*Math.PI/16,level)),least=Math.min(...reaches),most=Math.max(...reaches);
    assert.ok(least>.2&&most/least<1.05,`the ${name} reach ${least.toFixed(3)} to ${most.toFixed(3)} squares`);
  }
});

test('C3: known squares have no coast along the edge of the unknown',()=>{
  const rows=['????????','????????','??###???','??####??','???##???','????????','????????'];
  const sea=rows.map(row=>row.replaceAll('#','.'));
  for(const [name,map,sign] of [['land',mapFromRows(rows),1],['sea',mapFromRows(sea),-1]]){
    const fields=fieldsOf(map);
    for(const {x,y,code} of squaresOf(map))if(code)for(const s of samplesIn(fields,x,y))
      assert.ok(s.shore*sign>=.5,`${name} ${x},${y} at ${s.u},${s.v}: ${s.shore}`);
  }
});

test('C4: a rectangle worked out alone equals that part of the whole map',()=>{
  const random=seededRandom(4);
  for(let n=0;n<10;n++){
    const map=randomMap(100+n),{width,height}=map,whole=fieldsOf(map);
    assertHasCoast(whole,`map ${n}`);
    const corner=[{x0:0,y0:0,x1:3,y1:2},{x0:width-2,y0:height-3,x1:width,y1:height}][n];
    const rect=corner??randomRect(random,map);
    assertSameSamples(fieldsOf(map,rect),cut(whole,rect),`map ${n}, ${JSON.stringify(rect)}`);
  }
});

test('C5: a changed square changes nothing more than five squares away',()=>{
  for(let seed=1;seed<=8;seed++){
    const map=randomMap(seed),x=12,y=8,at=y*map.width+x;
    for(const code of [0,1,2]){
      if(code===map.codes[at])continue;
      const changed={...map,codes:map.codes.slice()};changed.codes[at]=code;
      const before=fieldsOf(map),after=fieldsOf(changed);
      for(const square of squaresOf(map)){
        if(Math.max(Math.abs(square.x-x),Math.abs(square.y-y))<=DEPENDENCY_RADIUS)continue;
        const rect={x0:square.x,y0:square.y,x1:square.x+1,y1:square.y+1};
        assertSameSamples(cut(after,rect),cut(before,rect),`seed ${seed}, code ${code}, square ${square.x},${square.y}`);
      }
    }
  }
  const coast=mapFromRows(Array(5).fill('######......')),moved={...coast,codes:coast.codes.slice()};
  moved.codes[2*12+6]=1;
  const beside={x0:5,y0:2,x1:6,y1:3};
  assert.notDeepEqual(cut(fieldsOf(moved),beside).shore,cut(fieldsOf(coast),beside).shore,'the square beside it changes');
});

test('C14: the kept field equals one worked out from scratch after any changes',()=>{
  const map=randomMap(77,34,23),{width,height,codes}=map,random=seededRandom(14),cache=createFieldCache(width,height);
  cache.ensure(codes,wholeMap(map));
  assertHasCoast(cache.fields,'the kept field');
  assertSameSamples(cache.fields,fieldsOf(map),'first fill');
  for(let n=0;n<50;n++){
    const x=Math.floor(random()*width),y=Math.floor(random()*height);
    codes[y*width+x]=Math.floor(random()*3);
    cache.invalidate({x0:x-DEPENDENCY_RADIUS,y0:y-DEPENDENCY_RADIUS,x1:x+DEPENDENCY_RADIUS+1,y1:y+DEPENDENCY_RADIUS+1});
    cache.ensure(codes,wholeMap(map));
    assertSameSamples(cache.fields,fieldsOf(map),`change ${n} at ${x},${y}`);
  }
});

test('the kept field works out only what is asked for, and starts again after clear',()=>{
  const width=FIELD_BLOCK*3,height=FIELD_BLOCK,rect={x0:1,y0:1,x1:2,y1:2};
  const big=code=>new Uint8Array(width*height).fill(code);
  const cache=createFieldCache(width,height);
  cache.ensure(big(1),rect);
  assert.ok(cut(cache.fields,rect).shore.every(v=>v===1),'the asked block is land');
  cache.ensure(big(2),rect);
  assert.ok(cut(cache.fields,rect).shore.every(v=>v===1),'a block that is not stale is kept');
  const far={x0:width-1,y0:0,x1:width,y1:1};
  cache.ensure(big(2),far);
  assert.ok(cut(cache.fields,far).shore.every(v=>v===-1),'a block not asked for before is worked out now');
  cache.clear();cache.ensure(big(2),rect);
  assert.ok(cut(cache.fields,rect).shore.every(v=>v===-1),'after clear the block is worked out again');
});

test('a mirrored map has a mirrored coast',()=>{
  for(let seed=1;seed<=6;seed++){
    const map=randomMap(seed),{width,height,codes}=map;
    const mirrored={...map,codes:codes.map((_,i)=>codes[Math.floor(i/width)*width+width-1-i%width])};
    const flipped={...map,codes:codes.map((_,i)=>codes[(height-1-Math.floor(i/width))*width+i%width])};
    const a=fieldsOf(map),b=fieldsOf(mirrored),c=fieldsOf(flipped);
    assertHasCoast(a,`map ${seed}`);
    for(let j=0;j<a.rows;j++)for(let i=0;i<a.columns;i++){
      const value=a.shore[j*a.columns+i],across=b.shore[j*a.columns+a.columns-1-i],down=c.shore[(a.rows-1-j)*a.columns+i];
      assert.ok(Math.abs(value-across)<1e-6,`seed ${seed}, left to right at ${i},${j}: ${value} and ${across}`);
      assert.ok(Math.abs(value-down)<1e-6,`seed ${seed}, top to bottom at ${i},${j}: ${value} and ${down}`);
    }
  }
});

test('a straight coast runs along the boundary of its squares',()=>{
  const fields=fieldsOf(mapFromRows(Array(7).fill('######......')));
  for(let j=0;j<fields.rows;j++){
    const row=fields.shore.subarray(j*fields.columns,(j+1)*fields.columns),after=row.findIndex(v=>v<=0);
    assert.ok(after>0,`row ${j} crosses from land to sea`);
    const crossing=(after-1+row[after-1]/(row[after-1]-row[after]))/SAMPLES;
    assert.ok(Math.abs(crossing-6)<=.05,`row ${j} crosses at ${crossing}`);
  }
});

test('the open sea is open, and water by the coast is not',()=>{
  const fields=fieldsOf(mapFromRows(Array(5).fill('##............')));
  const share=x=>Math.max(...[...samplesIn(fields,x,2)].map(s=>s.open));
  assert.equal(Math.min(...[...samplesIn(fields,12,2)].map(s=>s.open)),1);
  assert.ok(share(2)<.9,`beside the coast: ${share(2)}`);
});
