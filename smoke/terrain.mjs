// Painted terrain smoke: the texture files load, land, sea and unexplored squares are painted as such, the
// timings are taken, and the map still shows when the textures do not arrive. Case numbers (C6, C10) are those of
// agents/painted-terrain-ooda-plan.md, section 5. No time limits here: CI machines vary.
// Run after `npm run build`. EMPIRATA_SMOKE_ENGINE=chromium|webkit (default chromium).
import test,{after,before} from 'node:test';
import assert from 'node:assert/strict';
import {launchSmokeBrowser} from './browser.mjs';
import {serve} from './serve.mjs';

let server,browser;
before(async()=>{server=await serve();browser=await launchSmokeBrowser('chromium');});
after(async()=>{await browser?.close();server?.close();});

async function openShowcase({blockTextures=false}={}){
  const page=await browser.newPage({viewport:{width:1194,height:834}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  if(blockTextures)await page.route('**/terrain/*.webp',route=>route.abort());
  await page.goto(`http://127.0.0.1:${server.address().port}/terrain-showcase.html`);
  await page.waitForFunction(()=>window.__terrainShowcaseReady===true);
  return {page,errors};
}
/** What the island picture shows: every color in the middle of a square that is land, sea or unexplored. */
const squareColors=(page,kind)=>page.evaluate(kind=>{
  const canvas=document.querySelector('[data-testid="island"]'),{x,y}=window.terrainShowcase.squares[kind];
  const size=canvas.width/window.terrainShowcase.width,half=Math.round(size*.1),middle=Math.round(size/2);
  const {data}=canvas.getContext('2d').getImageData(x*size+middle-half,y*size+middle-half,half*2,half*2);
  const colors=new Set();
  for(let i=0;i<data.length;i+=4)colors.add([...data.subarray(i,i+4)].join());
  return [...colors].map(color=>color.split(',').map(Number));
},kind);
const greenest=([r,g,b])=>g>r&&g>b;
const bluest=([r,g,b])=>b>r&&b>g;

test('the showcase paints land, sea and unexplored squares from the textures, and takes every timing',async()=>{
  const {page,errors}=await openShowcase();
  const land=await squareColors(page,'land'),sea=await squareColors(page,'sea'),unexplored=await squareColors(page,'unexplored');
  assert.ok(land.every(greenest),`land: ${land.find(c=>!greenest(c))}`);
  assert.ok(sea.every(bluest),`sea: ${sea.find(c=>!bluest(c))}`);
  assert.ok(land.length>10&&sea.length>3,`textured, not flat: ${land.length} and ${sea.length} colors`);
  assert.equal(unexplored.length,1,'an unexplored square is one flat color (C10)');
  await page.waitForFunction(()=>document.querySelector('[data-testid="timings"]').getAttribute('aria-busy')==='false');
  const times=await page.locator('[data-testid="time"]').allTextContents();
  assert.ok(times.length>=8,`${times.length} timings`);
  for(const time of times)assert.match(time,/^\d+(\.\d)? ms$/);
  assert.deepEqual(errors,[]);
  await page.close();
});

test('C6: without the textures the map shows in flat colors, and says so',async()=>{
  const {page,errors}=await openShowcase({blockTextures:true});
  const land=await squareColors(page,'land'),sea=await squareColors(page,'sea');
  assert.equal(land.length,1);assert.ok(greenest(land[0]),`land: ${land[0]}`);
  assert.equal(sea.length,1);assert.ok(bluest(sea[0]),`sea: ${sea[0]}`);
  await page.getByRole('status').filter({hasText:'did not load'}).waitFor();
  assert.equal(await page.locator('[data-testid="time"]').count(),0,'nothing is timed without textures');
  assert.deepEqual(errors,[]);
  await page.close();
});
