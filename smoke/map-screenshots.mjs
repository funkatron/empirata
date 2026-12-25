// Reproducible, opt-in WebKit captures for reviewing map rendering changes.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {serve} from './serve.mjs';
import {openLab,skipFirstVisit} from './browser.mjs';

const VIEWPORT_PROFILES={
  desktop:{width:1024,height:768,deviceScaleFactor:1,prefix:''},
  'ipad-portrait':{width:834,height:1194,deviceScaleFactor:2,prefix:'ipad-portrait-'},
  'ipad-landscape':{width:1194,height:834,deviceScaleFactor:2,prefix:'ipad-landscape-'},
};
const profileNames=(process.env.EMPIRATA_SCREENSHOT_PROFILES??'desktop').split(',').map(s=>s.trim()).filter(Boolean);

const {webkit}=await import(process.env.EMPIRATA_PLAYWRIGHT_MODULE??'playwright');
const output=resolve(process.env.EMPIRATA_SCREENSHOT_DIR??'artifacts/map-screenshots');
const server=await serve();

async function captureScenario(page,prefix){
  const shots=[];
  async function capture(name){
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const canvas=page.locator('#map');
    const size=await canvas.evaluate(el=>({width:el.width,height:el.height,cssWidth:el.clientWidth,cssHeight:el.clientHeight}));
    assert.ok(size.width>0&&size.height>0,'Map canvas must have dimensions');
    const file=`${prefix}${name}.png`;
    await page.screenshot({path:resolve(output,file),animations:'disabled',fullPage:true});
    shots.push({file,...size});
  }
  await page.locator('#gameMenu').click();
  await page.locator('#gameMenuDialog').waitFor({state:'visible'});
  // Watch computers on Continents, sparse, seed 83, from the Play tab.
  await page.locator('#campaignOpponentWatch').check();
  await page.locator('input[name="campaignLayout"][value="continents"]').check();
  await page.locator('#campaignMore summary').click();
  await page.locator('#campaignDensity').selectOption('sparse');
  await page.locator('#campaignSeedSource').selectOption('custom');
  await page.locator('#campaignSeed').fill('83');
  await page.locator('#startCampaign').click();
  await page.waitForFunction(()=>document.querySelector('#round')?.textContent==='1');
  await page.locator('#fitWorld').click();
  await capture('01-fit-world');
  // A tap in CvC shows its production/inspection in the Selection panel, scrolled to the top.
  const home=await page.evaluate(async()=>{
    const {makeCampaignMap}=await import('/engine/index.js');
    const g=makeCampaignMap('continents',83,'ai-vs-ai',false,{algorithm:'organic-v1',density:'sparse'});
    return g.cities.find(c=>c.owner==='blue').position;
  });
  await page.evaluate(p=>window.empirataMapPaintProbe.selectMapCell(p),home);
  assert.match(await page.locator('#inspector').innerText(),/Producing/i);
  const inView=await page.locator('#inspector').evaluate(element=>{
    const panel=element.closest('.panel'),body=element.closest('.panel-body');
    return !panel.hidden&&getComputedStyle(panel).visibility==='visible'&&body.scrollTop===0;
  });
  assert.ok(inView,'A tapped CvC city must show its inspector in the Selection panel');
  await capture('01b-cvc-inspector-selected');
  for(let i=0;i<6;i++)await page.locator('#zoomIn').click();
  await page.locator('#recenter').click();
  await capture('02-normal');
  for(let i=0;i<12;i++)await page.locator('#zoomIn').click();
  await capture('03-zoomed-in');
  // The ordinary zoomed-in frame is not the maximum. Capture the actual camera limit separately.
  // Each zoom-in click adds 4 CSS pixels; 220 steps cover the largest supported profile.
  await page.locator('#zoomIn').evaluate(button=>{for(let i=0;i<220;i++)button.click();});
  await capture('04-maximum-zoom');
  await page.locator('#gameMenu').click();
  await page.locator('#gameMenuDialog').waitFor({state:'visible'});
  await openLab(page);
  await page.locator('#invasionGame').click();
  await page.locator('#recenter').click();
  await capture('05-invasion');
  return shots;
}

let browser;
try{
  browser=skipFirstVisit(await webkit.launch({headless:true}));
  const allShots=[];
  const profiles=[];
  for(const name of profileNames){
    const profile=VIEWPORT_PROFILES[name];
    if(!profile)throw new Error(`Unknown screenshot profile: ${name}`);
    profiles.push({name,...profile});
    const page=await browser.newPage({
      viewport:{width:profile.width,height:profile.height},
      deviceScaleFactor:profile.deviceScaleFactor,
      reducedMotion:'reduce',
    });
    const errors=[];
    page.on('console',message=>{if(message.type()==='error')errors.push('console: '+message.text());});
    page.on('requestfailed',request=>errors.push('request: '+request.url()+' '+request.failure()?.errorText));
    page.on('pageerror',error=>errors.push(error.message));
    page.on('dialog',dialog=>dialog.accept());
    await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
    const shots=await captureScenario(page,profile.prefix);
    assert.deepEqual(errors,[],`Browser must not report uncaught errors (${name})`);
    allShots.push(...shots);
    // Fully revealed artwork showcase avoids fog-of-war obscuring the terrain review.
    await page.goto(`http://127.0.0.1:${server.address().port}/terrain-showcase.html`);
    await page.locator('#map').waitFor();
    await page.waitForFunction(()=>window.__terrainShowcaseReady===true,null,{timeout:15000}).catch(async error=>{throw new Error(`Terrain showcase did not initialize: ${JSON.stringify({url:page.url(),errors,ready:await page.evaluate(()=>window.__terrainShowcaseReady??null)})}`,{cause:error});});
    const showcaseFile=`${profile.prefix}06-terrain-showcase.png`;
    await page.screenshot({path:resolve(output,showcaseFile),animations:'disabled',fullPage:true});
    allShots.push({file:showcaseFile,scenario:'fully revealed synthetic island'});
    await page.close();
  }
  await mkdir(output,{recursive:true});
  const metadata={
    purpose:'Human-reviewed screenshot baseline, not an automatic visual pass/fail',
    commit:process.env.GITHUB_SHA??null,
    browser:'Playwright WebKit',
    profiles,
    scenarios:['continents:83 / ai-vs-ai / round 1','CvC spectator city selection / inspector visible','AI Invasion staged test'],
    note:'Set EMPIRATA_SCREENSHOT_PROFILES=desktop,ipad-portrait,ipad-landscape for full matrix. Normal view adds six zoom clicks after fit; zoomed-in adds twelve more; maximum zoom drives the zoom control to its viewport-aware cap.',
    shots:allShots,
  };
  await writeFile(resolve(output,'manifest.json'),JSON.stringify(metadata,null,2)+'\n');
  console.log(`Saved ${allShots.length} screenshots and manifest to ${output}`);
}finally{
  if(browser)await browser.close();
  await new Promise(done=>server.close(done));
}
