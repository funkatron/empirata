import test from 'node:test';
import assert from 'node:assert/strict';
import * as engine from '../dist/engine/index.js';
import {attackTargets,coordinateChip,ownerName,selectedUnitBlock,spectatorUnitBlock} from '../dist/ui/inspector-panel.js';

// Close Quarters: u1 army at 9,25 beside Red army u3 (10,25) and neutral Oakridge (10,24);
// u2 destroyer at 7,25 beside Red submarine u6 (6,25); u9 carrier at 4,26 with nothing beside it.
const game=engine.makeCloseQuartersLab();
const view=engine.getPlayerView(game,'blue');
const own=id=>view.ownUnits.find(u=>u.id===id);
const orderIds=['moveToButton','sentryButton','skipButton','homeButton','directionButton','patrolButton','escortButton','clearButton'];

test('Selection (unit) shows a portrait banner, a meta line with a coordinate chip, and readouts without boxes',()=>{
  const html=selectedUnitBlock(view,own('u2'));
  assert.match(html,/<div class="sel-banner"><span class="unit-portrait portrait-destroyer faction-blue"[^>]*><\/span>\s*<h3 class="selection-title">BNS Spruance \(DD-2\)<\/h3><\/div>/);
  assert.match(html,/<div class="meta"><span><b class="pl pl-blue">Blue<\/b> · Destroyer · Awaiting orders<\/span><button type="button" class="xy" data-center="7,25" aria-label="Center on 7, 25"/);
  assert.match(html,/<div class="kv"><span>Moves left<\/span><b>3 of 3<\/b><\/div><div class="kv"><span>Damage<\/span><b>0 of 3<\/b><\/div>/);
  assert.ok(!html.includes('class="datum"'),'values are readouts, not boxes');
});

test('Order grids keep every order button, icon over label, four to a row',()=>{
  const html=selectedUnitBlock(view,own('u1'));
  const grids=[...html.matchAll(/<div class="order-grid">([\s\S]*?)<\/div>/g)].map(m=>m[1]);
  assert.equal(grids.length,2);
  const ids=grids.flatMap(grid=>[...grid.matchAll(/id="(\w+)"/g)].map(m=>m[1]));
  assert.deepEqual(ids,orderIds);
  for(const grid of grids)assert.equal((grid.match(/<button /g)??[]).length,4);
  assert.match(html,/id="directionButton" class="vb" aria-pressed="false"><svg[^>]*>[\s\S]*?<\/svg><span>Direction<\/span>/);
  assert.match(html,/id="clearButton" class="vb"><svg[^>]*>[\s\S]*?<\/svg><span>Clear<\/span>/);
  assert.match(html,/<p class="grp">Orders<\/p>[\s\S]*<p class="grp">Other orders<\/p>/);
});

test('Combat sits apart with one Attack per visible target beside the unit',()=>{
  const army=selectedUnitBlock(view,own('u1'));
  assert.match(army,/<hr class="sel-rule"\/><p class="grp grp-combat">Combat<\/p>/);
  const attacks=[...army.matchAll(/data-attack="(\d+,\d+)"/g)].map(m=>m[1]);
  assert.deepEqual(attacks.sort(),['10,24','10,25'],'the Red army and the neutral city');
  assert.match(army,/Attack <b class="pl pl-red">Red<\/b> army · 10, 25/);
  assert.match(army,/Attack <b class="pl pl-neutral">Neutral<\/b> city Oakridge · 10, 24/);
  assert.match(army,/<p class="hint">Combat is final and cannot be undone.<\/p>/);
  // Only armies attack cities: the destroyer is offered the submarine alone.
  assert.deepEqual(attackTargets(view,own('u2')).map(t=>`${t.at.x},${t.at.y}`),['6,25']);
  // Nothing beside the carrier: no Combat group at all.
  const carrier=selectedUnitBlock(view,own('u9'));
  assert.ok(!carrier.includes('grp-combat')&&!carrier.includes('data-attack'));
});

test('Panels carry no explanatory notes; the spectator view has values and no controls',()=>{
  assert.ok(!selectedUnitBlock(view,own('u2')).includes('Tap a neighbouring square'));
  const spectator=spectatorUnitBlock(view,own('u2'));
  assert.ok(!/<button/.test(spectator),'spectators get no controls');
  assert.match(spectator,/<div class="kv"><span>Moves left<\/span>/);
});

test('Coordinate chips and owner names',()=>{
  assert.match(coordinateChip({x:3,y:41}),/^<button type="button" class="xy" data-center="3,41" aria-label="Center on 3, 41" title="Center on 3, 41"><svg[\s\S]*<\/svg>3, 41<\/button>$/);
  assert.equal(ownerName('red'),'<b class="pl pl-red">Red</b>');
  assert.equal(ownerName(null),'<b class="pl pl-neutral">Neutral</b>');
});
