// Page structure smoke: the controls a player and a screen reader find, by role and name, and what the
// stylesheet does in the states it is for. It replaces regexes on public/index.html and public/styles.css
// (agents/brittle-ui-tests-ooda-plan.md, PR D). Run after `npm run build`.
// EMPIRATA_SMOKE_ENGINE=chromium|webkit (default chromium).
import test,{after,before} from 'node:test';
import assert from 'node:assert/strict';
import {launchSmokeBrowser} from './browser.mjs';
import {serve} from './serve.mjs';

let server,browser;
before(async()=>{server=await serve();browser=await launchSmokeBrowser('chromium');});
after(async()=>{await browser?.close();server?.close();});

async function openPage(width=1194,height=834){
  const page=await browser.newPage({viewport:{width,height}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  return {page,errors};
}
const count=(page,selector)=>page.locator(selector).count();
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
  if(!(await page.locator('#testScenariosMenu').evaluate(el=>el.open)))await page.locator('#testScenariosMenu > summary').click();
  await page.locator('#aiVsAiGame').click();
  await page.waitForFunction(()=>document.body.classList.contains('cvc'));
  if(await page.locator('#gameMenuDialog').evaluate(d=>d.open))await closeMenu(page);
}

test('Game menu: campaign setup, lab, saved games, and the note on the current game',async()=>{
  const {page,errors}=await openPage();
  await openMenu(page);
  const dialog=page.locator('#gameMenuDialog');
  assert.ok(await dialog.getByRole('region',{name:'Campaign setup, test scenarios, and save files'}).isVisible());
  assert.ok(await dialog.getByRole('button',{name:'Start new campaign'}).isVisible());
  const policies=await page.locator('#campaignAiPolicy option').evaluateAll(options=>options.map(o=>o.value));
  assert.ok(policies.length>0&&!policies.includes('modern-experimental'),'the Game menu does not offer Modern AI');
  assert.equal(await page.locator('#campaignAlgorithm').inputValue(),'organic-v1');
  assert.equal(await page.locator('#campaignDensity').inputValue(),'standard');
  assert.ok(await page.locator('#campaignOpponent').isDisabled(),'no match server: no human opponent');
  for(const id of ['campaignEmail','campaignLayout','campaignSeedSource','campaignSeed','campaignClassicGrade','copyMapSeed','exportMapRecipe','importMapRecipe','testScenariosMenu','savedGamesMenu','savedGamesList','turnStatus','scenarioName','stackDialog','stackChoices','stackTitle','fitWorld'])
    assert.equal(await count(page,`#${id}`),1,`#${id}`);
  for(const gone of ['startSkirmish','campaignMap','campaignPreset','helpDialog'])assert.equal(await count(page,`#${gone}`),0,`#${gone} is retired`);
  await page.locator('#testScenariosMenu > summary').click();
  assert.ok(await dialog.getByRole('button',{name:'Continents · seed 83'}).isVisible(),'study maps are in the Lab');
  await page.locator('#testScenariosMenu > summary').click();
  const saved=page.locator('#savedGamesMenu');
  assert.equal(await saved.evaluate(el=>el.tagName),'DETAILS');
  assert.match(await page.locator('#savedGamesSummary').textContent(),/^Saved games ·/);
  await page.locator('#savedGamesSummary').click();
  assert.ok(await saved.getByRole('button',{name:'Export JSON'}).isVisible());
  assert.ok(await saved.getByRole('button',{name:'Import JSON'}).isVisible());
  assert.ok(await saved.getByRole('list').isVisible());
  assert.notEqual((await page.locator('#currentGameNote').textContent()).trim(),'','the menu says what happens to the current game');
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
