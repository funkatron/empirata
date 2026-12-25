// Page structure smoke: the controls a player and a screen reader find, by role and name, and what the
// stylesheet does in the states it is for. It replaces regexes on public/play/index.html and public/styles.css
// (agents/brittle-ui-tests-ooda-plan.md, PR D). Run after `npm run build`.
// EMPIRATA_SMOKE_ENGINE=chromium|webkit (default chromium).
import test,{after,before} from 'node:test';
import assert from 'node:assert/strict';
import {firstVisitPage,launchSmokeBrowser,openLab} from './browser.mjs';
import {serve} from './serve.mjs';
import {catalogFor} from '../dist/i18n/catalog.js';
import {formatMessage} from '../dist/i18n/format.js';
import {advanceLabRound,exportSave,importSave,makeCampaignMap} from '../dist/engine/index.js';

let server,browser;
before(async()=>{server=await serve();browser=await launchSmokeBrowser('chromium');});
after(async()=>{await browser?.close();server?.close();});

async function openPage(width=1194,height=834){
  const page=await browser.newPage({viewport:{width,height}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  return {page,errors};
}
const count=(page,selector)=>page.locator(selector).count();
/** Open a panel from its bottom-bar toggle if it is closed. */
async function setPanelOpen(page,toggleId){
  const toggle=page.locator(`#${toggleId}`);
  if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click();
}
/** Whether `inner` sits inside `outer` in the page. */
const inside=(page,inner,outer)=>page.evaluate(([i,o])=>!!document.querySelector(i)?.closest(o),[inner,outer]);
async function openMenu(page){
  await page.getByRole('button',{name:'Game menu, campaigns and saved games'}).click();
  await page.locator('#gameMenuDialog').waitFor({state:'visible'});
}
async function closeMenu(page){
  await page.evaluate(()=>document.querySelector('#gameMenuDialog').close());
}
async function startObserving(page){
  await openMenu(page);
  await openLab(page);
  await page.locator('#aiVsAiGame').click();
  await page.waitForFunction(()=>document.body.classList.contains('cvc'));
  if(await page.locator('#gameMenuDialog').evaluate(d=>d.open))await closeMenu(page);
}

test('Game menu: Play, Saved and Settings tabs, and the note on the current game',async()=>{
  const {page,errors}=await openPage();
  await openMenu(page);
  const dialog=page.locator('#gameMenuDialog');
  const tabs=dialog.getByRole('tablist',{name:'Game menu sections'});
  assert.equal(await tabs.getByRole('tab',{selected:true}).getAttribute('id'),'gameTabPlay','the menu opens on Play');
  assert.ok(await dialog.getByRole('tabpanel').getByRole('button',{name:'Start new campaign'}).isVisible());
  assert.equal(await dialog.getByRole('tabpanel').count(),1,'one panel shows at a time');
  assert.deepEqual(await page.locator('#campaignClassicGrade option').evaluateAll(options=>options.map(o=>o.value)),['1','2'],'the menu does not offer Modern AI');
  assert.equal(await count(page,'#campaignAlgorithm'),0,'no choice of coastline: every new map is Organic');
  assert.equal(await page.locator('#campaignDensity').inputValue(),'standard');
  assert.ok(await page.locator('#campaignOpponentHuman').isDisabled(),'no match server: no human opponent');
  assert.ok(await page.locator('#campaignEmail').isHidden(),'no email field against the computer');
  for(const id of ['campaignEmail','campaignSeedSource','campaignSeed','campaignClassicGrade','copyMapSeed','exportMapRecipe','importMapRecipe','showLabTools','savedGamesList','turnStatus','scenarioName','stackDialog','stackChoices','stackTitle','fitWorld'])
    assert.equal(await count(page,`#${id}`),1,`#${id}`);
  for(const gone of ['startSkirmish','campaignMap','campaignPreset','helpDialog','campaignMode','campaignAiPolicy','testScenariosMenu','savedGamesMenu'])
    assert.equal(await count(page,`#${gone}`),0,`#${gone} is retired`);
  assert.notEqual((await page.locator('#currentGameNote').textContent()).trim(),'','the menu says what happens to the current game');
  await page.locator('#gameTabPlay').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'gameTabSaved','arrow keys move between tabs');
  const saved=page.locator('#gamePanelSaved');
  assert.ok(await saved.isVisible(),'the arrow key also selects the tab');
  assert.ok(await saved.getByRole('button',{name:'Export JSON'}).isVisible());
  assert.ok(await saved.getByRole('button',{name:'Import JSON'}).isVisible());
  assert.ok(await saved.getByRole('list').isVisible());
  assert.deepEqual(errors,[]);
});

test('first visit: the Game menu opens on Play by itself, once',async()=>{
  const page=await firstVisitPage(browser,{viewport:{width:390,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
  await page.locator('#gameMenuDialog').waitFor({state:'visible'});
  assert.equal(await page.locator('#gameTabPlay').getAttribute('aria-selected'),'true','it opens on Play');
  assert.ok(await page.locator('#startCampaign').isVisible(),'Start is in view');
  await page.keyboard.press('Escape');
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  assert.equal(await page.locator('#gameMenuDialog').evaluate(d=>d.open),false,'not on the next visit');
  assert.deepEqual(errors,[]);
  await page.close();
});

test('Game menu: Watch computers on Play starts computer vs computer on the chosen map, without lab tools',async()=>{
  const {page,errors}=await openPage();
  await openMenu(page);
  assert.ok(await page.locator('#gameTabLab').isHidden(),'lab tools are off');
  assert.deepEqual(await page.locator('input[name=campaignOpponent]').evaluateAll(inputs=>inputs.map(i=>i.value)),['computer','human','watch']);
  await page.locator('#campaignOpponentWatch').check();
  assert.ok(await page.locator('#campaignEmail').isHidden(),'no email field when no one is invited');
  await page.locator('#gamePanelPlay input[name=campaignLayout][value=islands]').check();
  await page.locator('#startCampaign').click();
  await page.waitForFunction(()=>document.body.classList.contains('cvc'));
  assert.ok(await page.locator('#observerActions').isVisible(),'watching shows Play and +N');
  assert.match(await page.locator('#scenarioName').textContent(),/ISLANDS/);
  // The one step left is Play, so the message names it first: a phone shows only its first line.
  const play=(await page.locator('#autoPlay').textContent()).trim();
  assert.ok((await page.locator('#toast').textContent()).split('.')[0].includes(play),'the message starts with the Play button');
  assert.deepEqual(errors,[]);
});

test('Game menu: a smaller map size is named in the summary and starts a game on that grid',async()=>{
  const {page,errors}=await openPage();
  await openMenu(page);
  await page.locator('#campaignOpponentWatch').check();
  await page.locator('#campaignMore summary').click();
  const summary=page.locator('#campaignMoreSummary');
  const plain=await summary.textContent();
  await page.locator('#campaignSize').selectOption('tiny');
  assert.notEqual(await summary.textContent(),plain,'the summary names the map size');
  await page.locator('#campaignRoundLimit').selectOption('200');
  assert.ok((await summary.textContent()).includes('200'),'the summary names the round limit');
  await page.locator('#startCampaign').click();
  await page.waitForFunction(()=>document.body.classList.contains('cvc'));
  assert.match(await page.locator('#scenarioName').getAttribute('title'),/30×18/);
  // Fit frames the whole smaller grid.
  await page.locator('#fitWorld').click();
  const camera=await page.evaluate(()=>window.empirataMapPaintProbe.camera()),box=await page.locator('#map').boundingBox();
  assert.ok(camera.tileSize>2.5*Math.min(box.width/100,box.height/60),'Fit zooms in on a Tiny grid');
  assert.ok(Math.abs(camera.centerX-15)<0.5&&Math.abs(camera.centerY-9)<0.5,'and centres it');
  assert.deepEqual(errors,[]);
});

test('A watched game with a round limit ends when its last round is over and shows the result',async()=>{
  const {page,errors}=await openPage();
  let game=makeCampaignMap('islands',7,'ai-vs-ai',false,{density:'tiny',aiPolicy:{kind:'classic-dos',grade:2}});
  game.roundLimit=3;
  for(let round=0;round<2;round++)game=advanceLabRound(game);
  assert.equal(game.round,3);
  await page.locator('#saveFile').setInputFiles({name:'limit.json',mimeType:'application/json',buffer:Buffer.from(exportSave(game))});
  await page.waitForFunction(()=>document.body.classList.contains('cvc'));
  assert.ok(await page.locator('#endgameDialog').isHidden(),'the last round is still to play');
  assert.ok(await page.locator('#advanceRounds').isEnabled());
  await page.locator('#advanceRounds').click();
  await page.locator('#endgameDialog').waitFor({state:'visible'});
  assert.ok(await page.locator('#endgameStats table').isVisible(),'the statistics are there to read');
  assert.equal(await page.locator('#round').textContent(),'3','the status line shows the last round played, not the next one');
  assert.match(await page.locator('#endgameDialog').textContent(),/\b3\b/,'the result names the same round');
  assert.ok(await page.locator('#advanceRounds').isDisabled(),'no more rounds after the limit');
  assert.deepEqual(errors,[]);
});

test('New game after a finished campaign keeps the map and rolls new dice',async()=>{
  const {page,errors}=await openPage();
  const seed=556771287;
  let game=makeCampaignMap('continents',seed,'ai-vs-ai',false,{density:'tiny',aiPolicy:{kind:'classic-dos',grade:1}});
  game.roundLimit=1;
  game=advanceLabRound(game);
  await page.locator('#saveFile').setInputFiles({name:'done.json',mimeType:'application/json',buffer:Buffer.from(exportSave(game))});
  await page.locator('#endgameDialog').waitFor({state:'visible'});
  const exported=async()=>{
    const [download]=await Promise.all([page.waitForEvent('download'),page.evaluate(()=>document.getElementById('exportSave').click())]);
    const chunks=[];for await(const chunk of await download.createReadStream())chunks.push(chunk);
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  };
  const dice=new Set();
  for(let replay=0;replay<2;replay++){
    await page.locator('#endgameNewGame').click();
    await page.waitForFunction(()=>document.querySelector('#round').textContent==='1');
    const next=await exported();
    assert.deepEqual(next.campaignMap,game.campaignMap,'the same map');
    assert.deepEqual(next.tiles,game.tiles);
    assert.equal(next.rng.draws,0,'a fresh game');
    assert.notEqual(next.rng.seed,makeCampaignMap('continents',seed,'ai-vs-ai',false,{density:'tiny'}).rng.seed,'dice not fixed by the map seed');
    dice.add(next.rng.seed);
    // Finish it again so the result dialog offers New game once more.
    next.roundLimit=1;
    await page.locator('#saveFile').setInputFiles({name:'again.json',mimeType:'application/json',buffer:Buffer.from(exportSave(advanceLabRound(importSave(JSON.stringify(next)))))});
    await page.locator('#endgameDialog').waitFor({state:'visible'});
  }
  assert.equal(dice.size,2,'each New game rolls its own dice');
  assert.deepEqual(errors,[]);
});

/** The retirement notice as the page words it, read from the catalog. */
const ELLIPSE_RETIRED=formatMessage('en',catalogFor('en').ui['notice.ellipseRetired'],{notice:''}).trim();
async function exportedGame(page){
  const [download]=await Promise.all([page.waitForEvent('download'),page.evaluate(()=>document.getElementById('exportSave').click())]);
  const chunks=[];for await(const chunk of await download.createReadStream())chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

test('New game after a finished Ellipse game starts an Organic map with the same layout, seed and density, and says so',async()=>{
  const {page,errors}=await openPage();
  // An Ellipse game, as saved before 0.13.19. Only the engine can still make one.
  let game=makeCampaignMap('islands',17,'ai-vs-ai',false,{algorithm:'ellipse-v1',aiPolicy:{kind:'classic-dos',grade:1}});
  assert.equal(game.campaignMap.algorithm,'ellipse-v1');
  game.roundLimit=1;
  game=advanceLabRound(game);
  await page.locator('#saveFile').setInputFiles({name:'ellipse.json',mimeType:'application/json',buffer:Buffer.from(exportSave(game))});
  await page.locator('#endgameDialog').waitFor({state:'visible'});
  assert.match(await page.locator('#scenarioName').getAttribute('title'),/ellipse-v1/,'the old game still loads and is named as it was made');
  await page.locator('#endgameNewGame').click();
  await page.waitForFunction(()=>document.querySelector('#round').textContent==='1');
  const next=await exportedGame(page);
  assert.deepEqual(next.campaignMap,{layout:'islands',seed:17,algorithm:'organic-v1',density:'sparse'});
  assert.deepEqual(next.tiles,makeCampaignMap('islands',17,'ai-vs-ai',false,{algorithm:'organic-v1',density:'sparse'}).tiles);
  assert.ok((await page.locator('#toast').textContent()).includes(ELLIPSE_RETIRED),'the notice says Ellipse maps were retired');
  assert.deepEqual(errors,[]);
});

test('An Ellipse map recipe starts an Organic map with the same seed and says so at load and at Start; an Organic recipe gets no notice',async()=>{
  const {page,errors}=await openPage();
  const recipe=(algorithm,seed)=>({name:'recipe.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({kind:'empirata-map-recipe',version:1,layout:'archipelago',seed,algorithm,density:'sparse'}))});
  const toast=()=>page.locator('#toast').textContent();
  /** In the open Game menu, load a recipe from Settings, then press Start on Play. Returns both notices and the game that started. */
  async function loadAndStart(algorithm,seed){
    await openMenu(page);
    await page.locator('#gameTabSettings').click();
    await page.locator('#recipeFile').setInputFiles(recipe(algorithm,seed));
    await page.waitForFunction(value=>document.querySelector('#campaignSeed').value===value,String(seed));
    const atLoad=await toast();
    await page.locator('#gameTabPlay').click();
    await page.locator('#startCampaign').click();
    await page.waitForFunction(value=>document.querySelector('#scenarioName').getAttribute('title')?.includes(`seed ${value}`),String(seed));
    return {atLoad,atStart:await toast(),game:await exportedGame(page)};
  }
  const organic=await loadAndStart('organic-v1',83);
  assert.ok(!organic.atLoad.includes(ELLIPSE_RETIRED)&&!organic.atStart.includes(ELLIPSE_RETIRED),'an Organic recipe is not called retired');
  assert.deepEqual(organic.game.campaignMap,{layout:'archipelago',seed:83,algorithm:'organic-v1',density:'sparse'});
  const ellipse=await loadAndStart('ellipse-v1',211);
  assert.ok(ellipse.atLoad.includes(ELLIPSE_RETIRED),'loading says Ellipse maps were retired');
  assert.ok(ellipse.atLoad.includes('organic-v1')&&!ellipse.atLoad.includes('ellipse-v1'),'the notice names the map that will be made');
  assert.ok(ellipse.atStart.includes(ELLIPSE_RETIRED),'Start says it again');
  assert.deepEqual(ellipse.game.campaignMap,{layout:'archipelago',seed:211,algorithm:'organic-v1',density:'sparse'});
  // The new game is Organic, so starting its layout and seed again is not called retired.
  await openMenu(page);
  await page.locator('#startCampaign').click();
  await page.waitForFunction(text=>!document.querySelector('#toast').textContent.includes(text),ELLIPSE_RETIRED);
  assert.deepEqual(errors,[]);
});

test('Export map recipe on a lab game writes the Play fields as an Organic recipe',async()=>{
  const {page,errors}=await openPage();
  await openMenu(page);
  await page.locator('input[name="campaignLayout"][value="islands"]').check();
  await page.locator('#campaignMore summary').click();
  await page.locator('#campaignDensity').selectOption('sparse');
  await page.locator('#campaignSeedSource').selectOption('custom');
  await page.locator('#campaignSeed').fill('4242');
  await page.locator('#gameTabSettings').click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#exportMapRecipe').click()]);
  const chunks=[];for await(const chunk of await download.createReadStream())chunks.push(chunk);
  assert.deepEqual(JSON.parse(Buffer.concat(chunks).toString('utf8')),{kind:'empirata-map-recipe',version:1,layout:'islands',seed:4242,algorithm:'organic-v1',density:'sparse'});
  assert.deepEqual(errors,[]);
});

test('The result dialog is named and described, and Inspect, View result and Export work',async()=>{
  const {page,errors}=await openPage();
  let game=makeCampaignMap('continents',556771287,'ai-vs-ai',false,{density:'tiny',aiPolicy:{kind:'classic-dos',grade:1}});
  game.roundLimit=1;
  game=advanceLabRound(game);
  await page.locator('#saveFile').setInputFiles({name:'done.json',mimeType:'application/json',buffer:Buffer.from(exportSave(game))});
  const dialog=page.locator('#endgameDialog');
  await dialog.waitFor({state:'visible'});
  // Its accessible name is the result, and its description is the detail line.
  const title=(await page.locator('#endgameTitle').innerText()).trim();
  assert.ok(title,'the result has a heading');
  assert.ok(await page.getByRole('dialog',{name:title}).isVisible(),'the dialog is named by its heading');
  const described=await dialog.evaluate(el=>document.getElementById(el.getAttribute('aria-describedby'))?.textContent.trim());
  assert.ok(described,'the dialog is described by its detail line');
  // Export final game downloads the game on the page.
  const [download]=await Promise.all([page.waitForEvent('download'),dialog.getByRole('button',{name:'Export final game'}).click()]);
  const chunks=[];for await(const chunk of await download.createReadStream())chunks.push(chunk);
  const saved=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  assert.deepEqual(saved.campaignMap,game.campaignMap,'the exported game is the finished one');
  assert.equal(saved.round,game.round);
  // Inspect final map closes the dialog; View result brings it back.
  if(await dialog.isHidden())await page.locator('#resultReview').click();
  await dialog.getByRole('button',{name:'Inspect final map'}).click();
  await dialog.waitFor({state:'hidden'});
  await setPanelOpen(page,'toggleOverview');
  await page.getByRole('button',{name:'View result'}).click();
  await dialog.waitFor({state:'visible'});
  assert.deepEqual(errors,[]);
});

test('Every unit type, and every city or port by owner, shows its own picture',async()=>{
  const {page,errors}=await openPage();
  // Render each heading with the page's own code and styles, and read what the browser will paint.
  const shown=await page.evaluate(async()=>{
    const {unitHeading,cityHeading}=await import('../ui/inspector-panel.js');
    const {UNIT_TYPES}=await import('../engine/index.js');
    const holder=document.getElementById('inspector');
    const painted=async html=>{
      holder.innerHTML=html;
      const style=getComputedStyle(holder.querySelector('[role="img"]'));
      const sheet=/url\("([^"]+)"\)/.exec(style.backgroundImage)?.[1]??'';
      const image=new Image();image.src=sheet;
      const loaded=sheet?await image.decode().then(()=>image.naturalWidth>0,()=>false):false;
      return {sheet:sheet.split('/').pop(),loaded,at:style.backgroundPosition};
    };
    const blueUnits={},redUnits={},places={};
    for(const kind of UNIT_TYPES){
      blueUnits[kind]=await painted(unitHeading({id:'u1',owner:'blue',kind}));
      redUnits[kind]=await painted(unitHeading({id:'u1',owner:'red',kind}));
    }
    for(const owner of ['blue','red','green',null])for(const coastal of [false,true])
      places[`${owner??'neutral'} ${coastal?'port':'city'}`]=await painted(cityHeading({id:'c1',owner},coastal,'Known city'));
    return {blueUnits,redUnits,places};
  });
  for(const group of ['blueUnits','redUnits','places']){
    const pictures=Object.entries(shown[group]);
    assert.ok(pictures.length>=8,`sanity: ${pictures.length} ${group}`);
    for(const [name,picture] of pictures)assert.ok(picture.loaded,`${group} ${name}: its picture sheet (${picture.sheet||'none'}) loads`);
    assert.equal(new Set(pictures.map(([,picture])=>picture.at)).size,pictures.length,`each of the ${group} has its own place on its sheet`);
  }
  assert.deepEqual(errors,[]);
});

test('Settings links back to the webpage, and the webpage is not the game',async()=>{
  const {page,errors}=await openPage();
  await openMenu(page);
  await page.locator('#gameTabSettings').click();
  await page.getByRole('link',{name:'Empirata website'}).click();
  await page.waitForURL(`http://127.0.0.1:${server.address().port}/`);
  await page.getByRole('link',{name:'Play now'}).waitFor();
  assert.equal(await count(page,'#map'),0,'the game is not at the site root');
  assert.deepEqual(errors,[]);
});

test('Game menu: with Seed on Random, reopening the menu keeps Random and Start makes a new map',async()=>{
  const {page,errors}=await openPage();
  const shownSeed=async()=>(await page.locator('#scenarioName').textContent()).match(/SEED (\d+)/)?.[1];
  await openMenu(page);
  await page.locator('#campaignMore summary').click();
  assert.equal(await page.locator('#campaignSeedSource').inputValue(),'random','Random is the default');
  await page.locator('#startCampaign').click();
  await page.waitForFunction(()=>/SEED \d+/.test(document.querySelector('#scenarioName').textContent));
  const first=await shownSeed();
  await openMenu(page);
  assert.equal(await page.locator('#campaignSeedSource').inputValue(),'random','the menu keeps the player\'s choice');
  assert.equal(await page.locator('#campaignSeed').inputValue(),first,'the seed field shows the current map\'s seed');
  assert.equal(await page.locator('#campaignSeed').getAttribute('readonly'),'','and it is read-only under Random');
  await page.locator('#startCampaign').click();
  await page.waitForFunction(seed=>{const m=document.querySelector('#scenarioName').textContent.match(/SEED (\d+)/);return m&&m[1]!==seed;},first);
  assert.deepEqual(errors,[]);
});

test('Game menu: Lab appears only after Show lab tools, without moving the other tabs, and stays after a reload',async()=>{
  const {page,errors}=await openPage();
  await openMenu(page);
  assert.ok(await page.locator('#gameTabLab').isHidden(),'Lab is hidden by default');
  const boxes=()=>page.locator('.game-tabs [role=tab]').evaluateAll(tabs=>tabs.slice(0,3).map(tab=>{const r=tab.getBoundingClientRect();return [r.x,r.y,r.width,r.height];}));
  const before=await boxes();
  await openLab(page);
  assert.deepEqual(await boxes(),before,'Play, Saved and Settings keep their places');
  assert.ok(await page.locator('#gamePanelLab').getByRole('button',{name:'Close Quarters'}).isVisible(),'the lab fixtures are in Lab');
  assert.equal(await count(page,'#studyStart'),0,'no Ellipse study maps');
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  await openMenu(page);
  assert.ok(await page.locator('#gameTabLab').isVisible(),'the setting is remembered');
  await page.locator('#gameTabSettings').click();
  await page.locator('#showLabTools').uncheck();
  assert.ok(await page.locator('#gameTabLab').isHidden(),'turning it off hides Lab again');
  // Lab keeps its clean computer vs computer start; the Play tab's map is watched from Play.
  await openLab(page);
  assert.equal(await count(page,'#campaignCvc'),0,'no second Watch computers in Lab');
  await page.locator('#aiVsAiGame').click();
  await page.waitForFunction(()=>document.body.classList.contains('cvc'));
  assert.deepEqual(errors,[]);
});

test('map and bottom bar: names, pressed toggles, one heading',async()=>{
  const {page,errors}=await openPage();
  const nav=page.getByRole('navigation',{name:'Map and turn controls'});
  const zoom=nav.getByRole('group',{name:'Zoom'});
  for(const name of ['Zoom out','Zoom in'])assert.ok(await zoom.getByRole('button',{name}).isVisible(),name);
  assert.ok(await nav.getByRole('button',{name:'Center'}).isVisible());
  for(const [id,panel] of [['toggleSelection','selectionCard'],['toggleReports','reportsCard'],['toggleOverview','overviewCard']]){
    const toggle=page.locator(`#${id}`);
    assert.equal(await toggle.getAttribute('aria-controls'),panel,`${id} names its panel`);
    assert.equal(await count(page,`#${panel}`),1);
    assert.equal(await toggle.getAttribute('aria-pressed'),'true',`${id} starts pressed on a wide first visit`);
  }
  const headings=page.getByRole('heading',{level:1});
  assert.equal(await headings.count(),1,'one h1');
  assert.equal((await headings.textContent()).trim(),'EMPIRATA');
  const map=page.getByRole('application',{name:'Game map'});
  const describedBy=await map.getAttribute('aria-describedby');
  assert.notEqual((await page.locator(`#${describedBy}`).textContent()).trim(),'','the map describes its keyboard controls');
  assert.equal(await page.getByLabel('Observe',{exact:true}).evaluate(el=>el.tagName),'SELECT');
  assert.deepEqual(errors,[]);
});

test('panels float in the map with a title and a Close button; Overview and Reports hold their parts',async()=>{
  const {page,errors}=await openPage();
  for(const [id,title] of [['selectionCard','Selection'],['reportsCard','Reports'],['overviewCard','Overview']]){
    const panel=page.locator(`#${id}`);
    assert.ok(await inside(page,`#${id}`,'.canvas-holder'),`${title} floats over the map`);
    assert.ok(await panel.getByRole('heading',{name:title}).isVisible(),`${title} has its title`);
    assert.ok(await panel.getByRole('button',{name:`Close ${title}`}).isVisible(),`${title} has a Close button`);
  }
  assert.equal(await count(page,'.sidebar'),0,'the sidebar is gone');
  for(const id of ['spectatorCard','gameResult','cityCount','labOrderGoals','roundSpeed'])assert.ok(await inside(page,`#${id}`,'#overviewCard'),`${id} is in Overview`);
  for(const id of ['autoPlay','advanceRounds'])assert.ok(!(await inside(page,`#${id}`,'#overviewCard')),`${id} is not in Overview`);
  assert.ok(await page.evaluate(()=>{const r=document.querySelector('#reportsCard');const m=r.querySelector('#labMessages'),e=r.querySelector('#events');return !!m&&!!e&&!!(m.compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING);}),'Reports holds lab messages, then events');
  const overview=page.locator('#overviewCard');
  const row=label=>overview.locator('.kv',{hasText:label});
  for(const label of ['Controlled cities','Active units','Visible enemies','Awaiting orders']){
    assert.ok(await row(label).isVisible(),`${label} shows in a player game`);
    assert.notEqual((await row(label).locator('b').textContent()).trim(),'',`${label} has a value`);
  }
  assert.ok(await row('Current view').isHidden(),'Current view is for observing');
  const paths=page.getByLabel('Show order paths');
  assert.ok(await paths.isChecked());
  const tap=await page.locator('label[for="labOrderGoals"]').evaluate(el=>el.getBoundingClientRect().height);
  assert.ok(tap>=44,`the Show order paths line is a full tap target (${tap}px)`);
  await startObserving(page);
  assert.ok(await row('Current view').isVisible(),'observing shows Current view');
  assert.ok(await row('Awaiting orders').isHidden(),'observing hides Awaiting orders');
  assert.ok(await page.getByLabel('Show entire map beneath fog (75%)').isChecked(),'observers see the whole map beneath fog by default');
  assert.deepEqual(errors,[]);
});

test('breakpoints: one panel at a time below 700 px, the dock from 1024 px',async()=>{
  const shown=page=>page.evaluate(()=>['selectionCard','reportsCard','overviewCard'].filter(id=>!document.getElementById(id).hidden&&getComputedStyle(document.getElementById(id)).display!=='none'));
  for(const [width,both] of [[699,false],[700,true]]){
    const {page,errors}=await openPage(width,900);
    for(const id of ['toggleSelection','toggleReports']){
      const toggle=page.locator(`#${id}`);
      if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click();
    }
    const open=await shown(page);
    assert.equal(open.includes('selectionCard')&&open.includes('reportsCard'),both,`${width}px: ${both?'both panels show':'one panel at a time'} (${open})`);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  for(const [width,docked] of [[1023,false],[1024,true]]){
    const {page,errors}=await openPage(width,800);
    assert.equal(await page.evaluate(()=>document.body.classList.contains('docked')),docked,`${width}px: dock ${docked?'on':'off'}`);
    if(docked){
      const [overview,reports]=await Promise.all(['#overviewCard','#reportsCard'].map(id=>page.locator(id).boundingBox()));
      assert.ok(overview.y<reports.y,'Overview sits above Reports in the dock');
      assert.ok(await page.getByRole('group',{name:'Dock'}).getByRole('button',{name:'Hide dock'}).isVisible());
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
});

test('high contrast and reduced transparency make the panels solid',async()=>{
  const {page,errors}=await openPage();
  await page.emulateMedia({contrast:'more'});
  const solid=await page.evaluate(()=>{
    const probe=document.createElement('div');probe.style.background='var(--panel)';document.body.append(probe);
    const panel=getComputedStyle(probe).backgroundColor;probe.remove();
    return {panel,of:Object.fromEntries(['#selectionCard','#statusLine','#targetCard'].map(id=>[id,getComputedStyle(document.querySelector(id)).backgroundColor]))};
  });
  for(const [id,color] of Object.entries(solid.of))assert.equal(color,solid.panel,`${id} is solid under prefers-contrast: more`);
  // Browsers cannot emulate prefers-reduced-transparency yet, so read the rule through the CSSOM.
  const reduced=await page.evaluate(()=>{
    const rules=[...document.styleSheets].flatMap(sheet=>{try{return [...sheet.cssRules];}catch{return [];}});
    const media=rules.filter(rule=>rule instanceof CSSMediaRule&&rule.conditionText.includes('prefers-reduced-transparency'));
    return media.some(rule=>[...rule.cssRules].some(inner=>inner.selectorText?.split(',').map(s=>s.trim()).includes('.panel')&&/var\(--panel\)/.test(inner.style.background||inner.style.backgroundColor)));
  });
  assert.ok(reduced,'a prefers-reduced-transparency rule paints .panel with var(--panel)');
  assert.deepEqual(errors,[]);
});

test('status line, strip and preview card hold the right parts',async()=>{
  const {page,errors}=await openPage();
  for(const id of ['mapBusy','mapBusyMeter','orderBanner','orderCancel','statusMessage','toast','undoEndTurn'])assert.ok(await inside(page,`#${id}`,'#statusLine'),`${id} is in the status line`);
  for(const id of ['orderConfirm','autoPlay','advanceRounds'])assert.ok(!(await inside(page,`#${id}`,'#statusLine')),`${id} is not in the status line`);
  assert.equal(await page.locator('#mapBusyMeter').evaluate(el=>el.tagName),'PROGRESS');
  // Screen readers hear the status line change, politely.
  assert.ok(await page.getByRole('status').evaluateAll(nodes=>nodes.some(node=>node.id==='statusLine')),'the status line is a status region');
  assert.equal(await page.locator('#statusLine').evaluate(el=>el.getAttribute('aria-live')??'polite'),'polite');
  assert.ok(await page.locator('#undoEndTurn').isHidden(),'Undo end turn waits for End turn');
  for(const gone of ['#orderStatus','.map-busy','.map-message','.toolbar','.topstate','.map-key'])assert.equal(await count(page,gone),0,`${gone} is retired`);
  const strip=page.getByRole('region',{name:'Map key and turn'});
  const text=await strip.textContent();
  for(const word of ['Land','Sea','Unexplored'])assert.ok(text.includes(word),`the strip keys ${word}`);
  for(const id of ['round','stripTurn'])assert.ok(await inside(page,`#${id}`,'section.strip'),`${id} is in the strip`);
  const [stripBox,barBox]=await Promise.all([strip.boundingBox(),page.getByRole('navigation',{name:'Map and turn controls'}).boundingBox()]);
  assert.ok(stripBox.y+stripBox.height<=barBox.y+1,'the strip sits above the bottom bar');
  const card=page.locator('#targetCard');
  assert.ok(await inside(page,'#targetCard','.canvas-holder'),'the preview card is an overlay on the map');
  assert.equal(await card.getAttribute('role'),'group');
  assert.equal(await count(page,`#${await card.getAttribute('aria-labelledby')}`),1,'the card is named by its heading');
  for(const name of ['Confirm','Cancel'])assert.equal(await card.getByRole('button',{name,includeHidden:true}).count(),1,`the card has ${name}`);
  assert.equal(await page.getByRole('group',{name:'Direction',includeHidden:true}).count(),1,'the direction ring is a named group');
  assert.deepEqual(errors,[]);
});

test('status line: a long message stops at its last whole line, with no part of the next one showing',async()=>{
  const {page,errors}=await openPage(390,844);
  const cut=await page.evaluate(()=>{
    const long='A long message that wraps onto more lines than the status line keeps, so it has to be cut. '.repeat(4);
    const found=[];
    for(const text of document.querySelectorAll('.status-line .status-text')){
      const part=text.closest('.status-part'),wasHidden=part.hidden,before=text.innerHTML;
      part.hidden=false;text.textContent=long;
      const box=text.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(text);
      // A line is either inside the box or entirely below it; one that crosses the bottom edge shows a sliver.
      for(const line of range.getClientRects())if(line.top<box.bottom-0.5&&line.bottom>box.bottom+0.5)found.push(part.id);
      text.innerHTML=before;part.hidden=wasHidden;
    }
    return [...new Set(found)];
  });
  assert.deepEqual(cut,[],'no status text shows a sliver of a hidden line');
  assert.deepEqual(errors,[]);
});

test('stack picker: cargo follows its ship, indented, and long German names stay inside their rows at 320 px',async()=>{
  const context=await browser.newContext({viewport:{width:320,height:640}});
  await context.addInitScript(()=>localStorage.setItem('empirata.locale','de'));
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  await page.evaluate(async()=>{
    const e=await import('/engine/index.js');const g=e.makeRulesLab();
    const add=(kind,extra={})=>{const u={id:`t${g.nextId++}`,owner:'blue',kind,position:{x:8,y:25},damage:0,spent:0,fuel:null,order:{kind:'none'},aboard:null,...extra};g.units.push(u);return u;};
    g.units.find(u=>u.owner==='blue'&&u.kind==='army').position={x:8,y:25};
    const ship=add('transport');add('army',{aboard:ship.id});add('battleship',{damage:3});
    e.updateAllKnowledge(g);await e.saveLocally(g);
  });
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  await page.evaluate(()=>window.empirataMapPaintProbe.selectMapCell({x:8,y:25}));
  await page.locator('#stackDialog').waitFor({state:'visible'});
  const rows=await page.$$eval('#stackChoices .pick',picks=>picks.map(b=>{
    const r=b.getBoundingClientRect();
    return {kind:b.dataset.pick.split(':')[0],cargo:b.classList.contains('cargo'),left:r.left,
      overflow:b.scrollWidth>b.clientWidth+1||[...b.querySelectorAll('span,small')].some(s=>s.getBoundingClientRect().right>r.right+0.5)};
  }));
  const units=rows.filter(r=>r.kind==='unit');
  assert.deepEqual(units.map(r=>r.cargo),[false,false,true,false],'army, transport, the army aboard it, battleship');
  assert.ok(units[2].left>units[1].left,'cargo is indented under its ship');
  assert.deepEqual(rows.filter(r=>r.overflow),[],'no name or detail runs past its row');
  assert.deepEqual(errors,[]);
  await context.close();
});

test('Help is a panel tied to its button, not a dialog',async()=>{
  const {page,errors}=await openPage();
  const button=page.getByRole('button',{name:'Help',exact:true});
  assert.equal(await button.getAttribute('aria-expanded'),'false');
  const panel=page.locator(`#${await button.getAttribute('aria-controls')}`);
  assert.ok(await panel.isHidden());
  assert.notEqual(await panel.evaluate(el=>el.tagName),'DIALOG');
  await button.click();
  assert.equal(await button.getAttribute('aria-expanded'),'true');
  assert.ok(await panel.isVisible());
  await page.keyboard.press('Escape');
  assert.ok(await panel.isHidden(),'Escape closes Help');
  assert.ok(await button.evaluate(el=>el===document.activeElement),'focus returns to the Help button');
  assert.deepEqual(errors,[]);
});
