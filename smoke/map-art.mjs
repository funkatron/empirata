// Map art smoke: coast water is cut from the sea artwork, also when the terrain atlas loads after the
// first coastline is drawn. Replaces regexes on src/ui/map-art.ts (agents/test-follow-ups-ooda-plan.md, PR G).
// Run after `npm run build`. EMPIRATA_SMOKE_ENGINE=chromium|webkit (default chromium).
import test,{after,before} from 'node:test';
import assert from 'node:assert/strict';
import {launchSmokeBrowser,waitForAsync} from './browser.mjs';
import {serve} from './serve.mjs';

let server,browser;
before(async()=>{server=await serve();browser=await launchSmokeBrowser('chromium');});
after(async()=>{await browser?.close();server?.close();});

/** RGBA at (x,y) of a north coast and of a sea tile (variant 0), both drawn by the page's own map-art module. */
const sample=(page,[x,y])=>page.evaluate(async([x,y])=>{
  const {drawCoast,drawTerrain}=await import('../ui/map-art.js');
  const {COAST}=await import('../ui/coast-shape.js');
  const pixel=draw=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=33;
    const ctx=canvas.getContext('2d');draw(ctx);
    return Array.from(ctx.getImageData(x,y,1,1).data);
  };
  return {coast:pixel(ctx=>drawCoast(ctx,0,0,32,COAST.N)),sea:pixel(ctx=>drawTerrain(ctx,'sea',0,0,32,0,0))};
},[x,y]);

test('coast water is the sea artwork, also when the atlas arrives after the first coast is drawn',async()=>{
  const page=await browser.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const atlas=Promise.withResolvers();
  await page.route('**/terrain-atlas.svg',async route=>{await atlas.promise;await route.continue();});
  await page.goto(`http://127.0.0.1:${server.address().port}/play/`,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#map');
  const ready=()=>page.evaluate(async()=>(await import('../ui/map-art.js')).isTerrainAtlasReady());
  // (16,1) is water in a north coast: every column is at least 3 pixels deep.
  const point=[16,1];
  assert.equal(await ready(),false,'sanity: the atlas is held back');
  const early=await sample(page,point);
  atlas.resolve();
  await waitForAsync(page,async()=>(await import('../ui/map-art.js')).isTerrainAtlasReady(),undefined,{timeout:5000,what:'the terrain atlas'});
  const late=await sample(page,point);
  assert.equal(late.coast[3],255,'the coast pixel is opaque water');
  assert.deepEqual(late.coast,late.sea,'coast water matches the sea tile under it');
  assert.notDeepEqual(early.coast,late.coast,'the coast drawn before the atlas loaded is redrawn from it');
  assert.deepEqual(errors,[]);
  await page.close();
});
