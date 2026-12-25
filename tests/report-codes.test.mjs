import test from 'node:test';
import assert from 'node:assert/strict';
import {ENGINE_NAMES,renderReport} from '../dist/engine/reports.js';
import {ENGLISH} from './report-samples.mjs';
import {REPORTS_EN} from '../dist/i18n/en/reports.js';
import {formatMessage} from '../dist/i18n/format.js';
import {advanceLabRound,exportSave,importSave,makeCloseQuartersLab} from '../dist/engine/index.js';
import {makeCampaign} from '../scripts/campaign-maps.mjs';
import * as engine from '../dist/engine/index.js';

test('every report code renders the English the engine has always written',()=>{
  for(const [code,args,english] of ENGLISH)assert.equal(renderReport(code,args,'en',ENGINE_NAMES),english,code);
  assert.deepEqual(new Set(ENGLISH.map(([code])=>code)),new Set(Object.keys(REPORTS_EN)),'every code is pinned, and nothing else');
});

test('reports in a played campaign carry a code, and their English is that code rendered',()=>{
  let g=makeCampaign(engine,'islands',17,{algorithm:'organic-v1',aiPolicy:{kind:'classic-dos',grade:1},density:'standard'});
  for(let r=0;r<40;r++)g=advanceLabRound(g);
  const codes=new Set();
  for(const event of g.events){
    assert.ok(event.code in REPORTS_EN,`event ${event.id} has a code`);
    assert.equal(renderReport(event.code,event.args,'en',ENGINE_NAMES),event.message);
    codes.add(event.code);
  }
  assert.ok(codes.size>=3,`several kinds of report: ${[...codes]}`);
});

test('reports survive a save, and a report from before codes still loads',()=>{
  const g=makeCloseQuartersLab();
  assert.deepEqual(importSave(exportSave(g)).events,g.events);
  const old=structuredClone(g);
  for(const event of old.events){delete event.code;delete event.args;}
  assert.deepEqual(importSave(exportSave(old)).events.map(e=>e.message),g.events.map(e=>e.message));
});

test('the formatter handles plurals and number formats per language',()=>{
  const turns='{n, plural, one {# turn} other {# turns}}';
  assert.equal(formatMessage('en',turns,{n:1}),'1 turn');
  assert.equal(formatMessage('en',turns,{n:2}),'2 turns');
  assert.equal(formatMessage('de','{n, plural, one {# Zug} other {# Züge}}',{n:1234}),'1.234 Züge');
  assert.equal(formatMessage('en','{a, select, true {yes} other {no}}',{a:true}),'yes');
});
