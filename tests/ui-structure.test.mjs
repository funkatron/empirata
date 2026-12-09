import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');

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
  assert.match(html,/Choose a unit or the city to inspect/);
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

test('one status line over the map holds waits, order targeting and messages',()=>{
  const line=html.match(/<div id="statusLine"[\s\S]*?<\/div><\/div>/);
  assert.ok(line,'status line inside the map holder');
  for(const id of ['mapBusy','mapBusyMeter','orderBanner','orderConfirm','orderCancel','statusMessage','toast'])
    assert.match(line[0],new RegExp(`id="${id}"`));
  assert.match(line[0],/class="spin"/);
  assert.match(line[0],/<progress id="mapBusyMeter"/);
  for(const gone of ['orderStatus','map-busy','map-message','class="toolbar"','class="topstate"','class="map-key"'])
    assert.ok(!html.includes(gone),`${gone} is replaced by the status line or strip`);
});

test('the status strip carries the map key, round and turn above the bottom bar',()=>{
  const strip=html.match(/<div class="strip"[\s\S]*?<\/div>/);
  assert.ok(strip,'status strip');
  for(const word of ['Land','Sea','Unexplored'])assert.ok(strip[0].includes(word));
  assert.match(strip[0],/id="round"/);
  assert.match(strip[0],/id="stripTurn"/);
  assert.ok(html.indexOf('class="strip"')<html.indexOf('class="bottombar"'),'strip sits above the bottom bar');
  assert.match(html,/id="labOrderGoals"/,'Show order paths moved into Overview');
});
