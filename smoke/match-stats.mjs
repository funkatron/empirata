// Match statistics: in the Overview panel for a watched computer vs computer game, and in the game-over dialog of every game.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {serve} from './serve.mjs';
import {launchSmokeBrowser,openLab} from './browser.mjs';
import {advanceLabRound,exportSave,makeCampaignMap,sideStats,STAT_KEYS} from '../dist/engine/index.js';

const locales=(process.env.EMPIRATA_LAYOUT_LOCALES??'en,de').split(',').map(s=>s.trim()).filter(Boolean);

/** A watch game that Blue has already won: Red has no city and no unit left. */
function finishedWatchSave(){
  let game=makeCampaignMap('islands',7,'ai-vs-ai',false,{algorithm:'organic-v1',aiPolicy:{kind:'classic-dos',grade:2}});
  for(let round=0;round<12;round++)game=advanceLabRound(game);
  const save=JSON.parse(exportSave(game));
  save.units=save.units.filter(unit=>unit.owner!=='red');
  for(const city of save.cities)if(city.owner==='red')city.owner=null;
  return {json:JSON.stringify(save),blue:sideStats(game,'blue'),red:sideStats(game,'red')};
}
/** A game against the computer that the human (Blue) has already won, with some rounds of counted play behind it. */
function finishedOwnSave(){
  let game=makeCampaignMap('islands',7,'ai-vs-ai',false,{algorithm:'organic-v1',aiPolicy:{kind:'classic-dos',grade:2}});
  for(let round=0;round<12;round++)game=advanceLabRound(game);
  const blue=sideStats(game,'blue'),red=sideStats(game,'red');
  const save=JSON.parse(exportSave(game));
  const own=JSON.parse(exportSave(makeCampaignMap('islands',7,'user-vs-computer',false,{algorithm:'organic-v1'})));
  save.scenario=own.scenario;
  save.units=save.units.filter(unit=>unit.owner!=='red');
  for(const city of save.cities)if(city.owner==='red')city.owner=null;
  return {json:JSON.stringify(save),scenario:own.scenario,blue,red};
}
/** The table as rows of [Blue, Red] numbers, by reading its cells. */
const numbers=table=>table.locator('tbody tr').evaluateAll(rows=>rows.map(row=>[...row.querySelectorAll('td')].map(cell=>Number(cell.textContent))));

for(const locale of locales)test(`Match statistics for a watched game${locale==='en'?'':` (${locale})`}`,async t=>{
  const server=await serve();
  let browser;
  try{
    browser=await launchSmokeBrowser('webkit');
    const page=await browser.newPage({viewport:{width:1024,height:1366},locale});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',dialog=>dialog.accept());
    await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
    await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
    const overview=page.locator('#spectatorStats table'),ending=page.locator('#endgameStats');

    await t.test('a running game with a human shows no statistics',async()=>{
      assert.equal(await overview.isVisible(),false);
      assert.equal(await ending.isVisible(),false);
    });

    await t.test('the Overview panel lists every counter for both sides and counts as rounds pass',async()=>{
      await page.locator('#gameMenu').click();
      await page.locator('#gameMenuDialog').waitFor({state:'visible'});
      await openLab(page);
      const fixture=page.locator('#aiVsAiGame');
      await fixture.scrollIntoViewIfNeeded();
      await fixture.click();
      await page.waitForFunction(()=>document.querySelector('#round').textContent==='1');
      await overview.waitFor({state:'visible'});
      assert.equal(await overview.locator('caption').count(),1);
      assert.equal(await overview.locator('thead th[scope=col]').count(),2);
      assert.equal(await overview.locator('tbody th[scope=row]').count(),STAT_KEYS.length);
      assert.deepEqual(await numbers(overview),STAT_KEYS.map(()=>[0,0]));
      await page.locator('#roundSpeed').selectOption('10');
      await page.locator('#advanceRounds').click();
      await page.waitForFunction(()=>document.querySelector('#round').textContent==='11');
      const after=await numbers(overview);
      assert.ok(after.every(row=>row.length===2&&row.every(Number.isInteger)));
      assert.ok(after.flat().some(value=>value>0),'ten rounds of play change at least one counter');
      // Ten finished rounds give each chart a line for both sides, and the picture has a spoken summary.
      const charts=page.locator('#spectatorStats .match-chart');
      assert.equal(await charts.count(),2);
      assert.equal(await charts.locator('polyline').count(),4);
      for(const label of await charts.locator('svg').evaluateAll(nodes=>nodes.map(node=>[node.getAttribute('role'),node.getAttribute('aria-label')])))
        assert.ok(label[0]==='img'&&label[1].length>0);
      const height=await charts.first().locator('svg').evaluate(node=>node.getBoundingClientRect().height);
      await page.locator('#advanceRounds').click();
      await page.waitForFunction(()=>document.querySelector('#round').textContent==='21');
      assert.equal(await charts.first().locator('svg').evaluate(node=>node.getBoundingClientRect().height),height,'more history does not change the chart height');
      assert.equal(await ending.isVisible(),false);
      if(process.env.EMPIRATA_SCREENSHOT_DIR){
        await mkdir(process.env.EMPIRATA_SCREENSHOT_DIR,{recursive:true});
        await page.screenshot({path:resolve(process.env.EMPIRATA_SCREENSHOT_DIR,`match-stats-overview-${locale}.png`)});
      }
    });

    await t.test('the game-over dialog repeats the table with the saved numbers',async()=>{
      const {json,blue,red}=finishedWatchSave();
      await page.locator('#saveFile').setInputFiles({name:'finished.json',mimeType:'application/json',buffer:Buffer.from(json)});
      await page.locator('#endgameDialog').waitFor({state:'visible'});
      await ending.waitFor({state:'visible'});
      assert.deepEqual(await numbers(ending.locator('table')),STAT_KEYS.map(key=>[blue[key],red[key]]));
      assert.equal(await ending.locator('.match-chart').count(),2);
      assert.equal(await ending.locator('.match-stats-seed').count(),1,'a campaign map names its seed');
      const box=await ending.boundingBox(),dialog=await page.locator('#endgameDialog').boundingBox();
      assert.ok(box.x>=dialog.x&&box.x+box.width<=dialog.x+dialog.width+0.5,'the table fits inside the dialog');
      if(process.env.EMPIRATA_SCREENSHOT_DIR)
        await page.screenshot({path:resolve(process.env.EMPIRATA_SCREENSHOT_DIR,`match-stats-endgame-${locale}.png`)});
    });
    await t.test('a finished game against the computer shows both sides in the game-over dialog, not in the Overview panel',async()=>{
      const {json,scenario,blue,red}=finishedOwnSave();
      assert.notEqual(scenario,'ai-vs-ai');
      if(await page.locator('#endgameDialog').isVisible())await page.keyboard.press('Escape');
      await page.locator('#saveFile').setInputFiles({name:'won.json',mimeType:'application/json',buffer:Buffer.from(json)});
      await page.locator('#endgameDialog').waitFor({state:'visible'});
      await ending.waitFor({state:'visible'});
      assert.deepEqual(await numbers(ending.locator('table')),STAT_KEYS.map(key=>[blue[key],red[key]]));
      assert.equal(await ending.locator('.match-chart').count(),2);
      assert.equal(await overview.isVisible(),false);
      const box=await ending.boundingBox(),dialog=await page.locator('#endgameDialog').boundingBox();
      assert.ok(box.x>=dialog.x&&box.x+box.width<=dialog.x+dialog.width+0.5,'the table fits inside the dialog');
      if(process.env.EMPIRATA_SCREENSHOT_DIR)
        await page.screenshot({path:resolve(process.env.EMPIRATA_SCREENSHOT_DIR,`match-stats-own-endgame-${locale}.png`)});
    });
    await t.test('when the dialog is taller than the screen it opens at the top, and the focused button is in view',async()=>{
      if(await page.locator('#endgameDialog').isVisible())await page.keyboard.press('Escape');
      await page.setViewportSize({width:1180,height:700});
      try{
        const {json}=finishedWatchSave();
        await page.locator('#saveFile').setInputFiles({name:'short.json',mimeType:'application/json',buffer:Buffer.from(json)});
        const dialog=page.locator('#endgameDialog');
        await dialog.waitFor({state:'visible'});
        await ending.waitFor({state:'visible'});
        assert.ok(await dialog.evaluate(d=>d.scrollHeight>d.clientHeight),'the statistics make the dialog scroll at this size');
        const frame=await dialog.boundingBox();
        const inside=box=>box.y>=frame.y-0.5&&box.y+box.height<=frame.y+frame.height+0.5;
        assert.ok(inside(await page.locator('#endgameTitle').boundingBox()),'the winner is announced in view');
        assert.equal(await page.evaluate(()=>document.activeElement?.id),'endgameInspect');
        assert.ok(inside(await page.locator('#endgameInspect').boundingBox()),'the focused button is in view');
        if(process.env.EMPIRATA_SCREENSHOT_DIR)
          await page.screenshot({path:resolve(process.env.EMPIRATA_SCREENSHOT_DIR,`match-stats-endgame-short-${locale}.png`)});
      }finally{await page.setViewportSize({width:1024,height:1366});}
    });
    assert.deepEqual(errors,[]);
  }finally{
    await browser?.close();
    await new Promise(done=>server.close(done));
  }
});
