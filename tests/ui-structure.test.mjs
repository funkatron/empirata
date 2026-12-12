import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
const panelsSource=readFileSync(new URL('../src/ui/panels.ts',import.meta.url),'utf8');

test('Semantic UI: global Game menu and map-local viewport controls',()=>{
  assert.match(html,/id="gameMenu"/);
  assert.match(html,/id="startCampaign"/);
  assert.match(html,/id="campaignAlgorithm"/);
  assert.match(html,/id="campaignDensity"/);
  assert.match(html,/id="campaignLayout"/);
  assert.match(html,/id="campaignSeedSource"/);
  assert.match(html,/id="campaignSeed"/);
  assert.match(html,/id="campaignAiPolicy"/);
  assert.match(html,/id="campaignClassicGrade"/);
  assert.ok(!html.includes('modern-experimental'),'the Game menu must not offer Modern');
  assert.match(html,/value="random"/);
  assert.match(html,/id="testScenariosMenu"/);
  assert.match(html,/class="studyMapButton"/);
  assert.match(html,/data-layout="continents" data-seed="83"/);
  assert.match(html,/id="copyMapSeed"/);
  assert.match(html,/id="exportMapRecipe"/);
  assert.match(html,/id="importMapRecipe"/);
  assert.match(html,/value="organic-v1" selected/);
  assert.match(html,/value="standard" selected/);
  assert.match(html,/class="game-dialog-row game-dialog-row--seed"/);
  assert.match(html,/id="gameMenuDialog"/);
  assert.match(html,/id="fitWorld"/);
  assert.ok(!html.includes('id="startSkirmish"'),'scenario start must not live in map toolbar');
  assert.ok(!html.includes('id="campaignMap"'),'legacy combined layout:seed select was replaced');
  assert.ok(!html.includes('id="campaignPreset"'),'study presets live under Test scenarios');
});

test('City stack selector dialog is present for U1 inspection flows',()=>{
  assert.match(html,/id="stackDialog"/);
  assert.match(html,/id="stackChoices"/);
  assert.match(html,/id="stackTitle"/);
  assert.doesNotMatch(html,/<form method="dialog"><button>Cancel/,'Cancel is part of the rendered picker');
  assert.match(css,/\.stack-dialog::backdrop\{/);
});

test('CvC observer has a checked-by-default full-map fog toggle',()=>{
  assert.match(html,/<input type="checkbox" id="spectatorTerrain" checked\/>/);
  assert.match(html,/Show entire map beneath fog \(75%\)/);
  assert.match(html,/Unexplored terrain has 75% fog; explored but unseen terrain has 52%/);
});

test('Game menu and map toolbar expose screen-reader labels',()=>{
  assert.match(html,/id="gameMenu"[^>]*aria-label="Game menu, campaigns and saved games"/);
  assert.match(html,/class="game-dialog-body" role="region" aria-label="Campaign setup, test scenarios, and save files"/);
  assert.match(html,/class="game-dialog-footer[^"]*"[^>]*>[\s\S]*id="startCampaign"/);
  assert.match(html,/<nav class="bottombar" aria-label="Map and turn controls">/);
  assert.match(html,/class="bb-seg" role="group" aria-label="Zoom"/);
  assert.match(html,/id="zoomOut"[^>]*aria-label="Zoom out"/);
  assert.match(html,/id="zoomIn"[^>]*aria-label="Zoom in"/);
  assert.match(html,/id="recenter"[^>]*>Center<\/button>/);
});

test('bottom bar panel toggles name their panels and start pressed',()=>{
  for(const [id,panel] of [['toggleSelection','selectionCard'],['toggleReports','reportsCard'],['toggleOverview','overviewCard']]){
    assert.match(html,new RegExp(`id="${id}"[^>]*data-panel="${panel}" aria-controls="${panel}" aria-pressed="true"`));
    assert.match(html,new RegExp(`id="${panel}"`));
  }
  assert.match(html,/id="nextUnit"[^>]*>[\s\S]*?id="nextCount"/);
});

test('floating panels sit over the map, each with a gold title and a Close button, and the sidebar is gone',()=>{
  assert.ok(!html.includes('class="sidebar"'),'the sidebar is replaced by floating panels');
  const holder=html.match(/<div class="canvas-holder">[\s\S]*?<div id="statusLine"/);
  assert.ok(holder,'map holder');
  for(const [panel,title] of [['selectionCard','Selection'],['reportsCard','Reports'],['overviewCard','Overview']]){
    const section=holder[0].match(new RegExp(`<section class="panel" id="${panel}"[\\s\\S]*?</section>\\n`));
    assert.ok(section,`${panel} floats in the map holder`);
    assert.match(section[0],new RegExp(`<h2 id="${panel}Title"><span data-icon="[a-z]+" aria-hidden="true"></span>${title}</h2>`));
    assert.match(section[0],new RegExp(`class="panel-close" data-icon="close" data-panel="${panel}" aria-label="Close ${title}"`));
    assert.match(section[0],/class="panel-body"[\s\S]*class="fade fade-top"[\s\S]*class="fade fade-bottom"/);
  }
  const overview=holder[0].match(/<section class="panel" id="overviewCard"[\s\S]*?<\/section>\n/)[0];
  for(const id of ['spectatorCard','gameResult','cityCount','labOrderGoals'])assert.match(overview,new RegExp(`id="${id}"`),`${id} lives in Overview`);
  assert.match(holder[0],/id="reportsCard"[\s\S]*id="labMessages"[\s\S]*id="events"/);
  assert.match(css,/@media\(max-width:699px\)\{\s*\.panels\{/,'narrow breakpoint for one panel at a time');
  assert.match(css,/prefers-reduced-transparency:reduce\)\{\.panel\{background:var\(--panel\)/);
  assert.match(css,/prefers-contrast:more\)\{\.panel,\.status-line,\.target-card\{background:var\(--panel\)/);
  assert.match(panelsSource,/NARROW_QUERY='\(max-width: 699px\)'/,'panels.ts and the stylesheet share the breakpoint');
});

test('Overview counts are .kv readouts and Show order paths is a checkbox line',()=>{
  const overview=html.match(/<section class="panel" id="overviewCard"[\s\S]*?<\/section>\n/)[0];
  const list=overview.match(/<div class="kv-list readouts">[\s\S]*?<\/label><\/div>/);
  assert.ok(list,'one .kv list');
  for(const [label,id] of [['Controlled cities','cityCount'],['Active units','unitCount'],['Visible enemies','threatCount'],['Awaiting orders','awaitingCount'],['Current view','viewFaction']])
    assert.match(list[0],new RegExp(`<div class="kv[^"]*"><span>${label}</span><b id="${id}">`),`${label} is a .kv row`);
  assert.match(list[0],/<label class="check-row paths-toggle" for="labOrderGoals"><input id="labOrderGoals" type="checkbox" checked\/>Show order paths<\/label>/);
  assert.ok(!/statrow|<strong id=/.test(overview),'no old stat rows');
  assert.match(css,/body:not\(\.cvc\) \.kv-cvc\{display:none\}/);
  assert.match(css,/body\.cvc \.kv-player\{display:none\}/);
  assert.match(css,/\.check-row\{[^}]*min-height:var\(--tap\)/,'the checkbox line is a full tap target');
});

test('from 1024 px, Overview and Reports dock at the left of the map with one Hide dock command',()=>{
  const panels=html.match(/<div id="panels" class="panels">[\s\S]*?<section/)[0];
  assert.match(panels,/class="dock-head" role="group" aria-label="Dock"[\s\S]*<button type="button" id="hideDock" data-icon="hideDock"[^>]*>Hide dock<\/button>/);
  assert.match(panelsSource,/DOCK_QUERY='\(min-width: 1024px\)'/);
  assert.match(panelsSource,/const DOCKED=\['overviewCard','reportsCard'\]/,'only Overview and Reports dock');
  assert.match(css,/body\.docked \.canvas-holder\{--dock-w:288px\}/,'288 px dock');
  assert.match(css,/#map\{position:absolute;top:0;left:var\(--dock-w\);width:calc\(100% - var\(--dock-w\)\)/,'the map narrows beside the dock');
  assert.match(css,/body\.docked #overviewCard\{grid-area:2\/1\/3\/2/,'Overview above Reports');
  assert.match(css,/body\.docked #reportsCard\{grid-area:3\/1\/4\/2/);
});

test('one status line over the map holds waits, order targeting and messages',()=>{
  const line=html.match(/<div id="statusLine"[\s\S]*?<\/span>\n\s*<\/div>/);
  assert.ok(line,'status line inside the map holder');
  for(const id of ['mapBusy','mapBusyMeter','orderBanner','orderCancel','statusMessage','toast'])
    assert.match(line[0],new RegExp(`id="${id}"`));
  assert.ok(!line[0].includes('id="orderConfirm"'),'Confirm is on the preview card at the marker (plan 3.1)');
  assert.match(line[0],/class="spin"/);
  assert.match(line[0],/<progress id="mapBusyMeter"/);
  for(const gone of ['orderStatus','map-busy','map-message','class="toolbar"','class="topstate"','class="map-key"'])
    assert.ok(!html.includes(gone),`${gone} is replaced by the status line or strip`);
});

test('the status strip carries the map key, round and turn above the bottom bar',()=>{
  const strip=html.match(/<section class="strip" aria-label="Map key and turn">[\s\S]*?<\/section>/);
  assert.ok(strip,'status strip');
  for(const word of ['Land','Sea','Unexplored'])assert.ok(strip[0].includes(word));
  assert.match(strip[0],/id="round"/);
  assert.match(strip[0],/id="stripTurn"/);
  assert.ok(html.indexOf('class="strip"')<html.indexOf('class="bottombar"'),'strip sits above the bottom bar');
  assert.match(html,/id="labOrderGoals"/,'Show order paths moved into Overview');
});

test('the page ships its own icon, so nothing requests /favicon.ico',()=>{
  const page=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  const icon=page.match(/<link rel="icon" type="image\/png" sizes="64x64" href="data:image\/png;base64,([A-Za-z0-9+/=]+)"\/>/);
  assert.ok(icon,'an inline PNG icon in <head>');
  const bytes=Buffer.from(icon[1],'base64');
  assert.deepEqual([...bytes.subarray(0,8)],[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a],'a real PNG');
  assert.ok(bytes.length<2048,'small enough to inline');
  assert.ok(page.indexOf('rel="icon"')<page.indexOf('</head>'));
});

test('the page has one main heading and the map names its keyboard controls',()=>{
  const beforeDialogs=html.slice(0,html.indexOf('<dialog'));
  assert.equal((beforeDialogs.match(/<h1[\s>]/g)??[]).length,1,'one h1 in the page outside dialogs');
  assert.match(beforeDialogs,/<h1 class="brand-name"><strong>EMPIRATA<\/strong><\/h1>/);
  assert.match(html,/<canvas id="map" tabindex="0" role="application" aria-label="Game map" aria-describedby="mapHint"><\/canvas><p id="mapHint" class="visually-hidden">/);
  assert.match(html,/<label for="spectatorSide">Observe<\/label><select id="spectatorSide">/);
});
