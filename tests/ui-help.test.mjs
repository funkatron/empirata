import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {helpHtml,topicForPanel} from '../dist/ui/help.js';

test('Help follows the panel in focus',()=>{
  assert.equal(topicForPanel('selectionCard'),'selection');
  assert.equal(topicForPanel('reportsCard'),'reports');
  assert.equal(topicForPanel('overviewCard'),'reports');
  assert.equal(topicForPanel('map'),'turns');
  assert.equal(topicForPanel(null),'turns');
});

test('each topic has its title, sections and links to the other two',()=>{
  const sel=helpHtml('selection',{observing:false});
  assert.equal(sel.title,'Help · Selection');
  for(const h of ['Selection','Coordinates','Orders','Keyboard','Other topics'])assert.match(sel.body,new RegExp(`<h3>${h}</h3>`));
  assert.match(sel.body,/data-topic="reports">Reports<\/button><button type="button" class="help-topic" data-topic="turns">Turns and Undo<\/button>/);
  assert.doesNotMatch(sel.body,/data-topic="selection"/);
  const rep=helpHtml('reports',{observing:false});
  assert.equal(rep.title,'Help · Reports');
  for(const h of ['Reports','Names and places','Lab messages','Overview'])assert.match(rep.body,new RegExp(`<h3>${h}</h3>`));
  assert.match(rep.body,/Show order paths draws every standing order/);
  const turns=helpHtml('turns',{observing:false});
  for(const h of ['Your turn','Undo','Map controls','Keyboard'])assert.match(turns.body,new RegExp(`<h3>${h}</h3>`));
});

test('the keyboard table matches the keys the game handles today',()=>{
  const body=helpHtml('turns',{observing:false}).body;
  const rows=[...body.matchAll(/<th scope="row">([^<]+)<\/th>/g)].map(m=>m[1]);
  assert.deepEqual(rows,['Tab, N','Ctrl+Z','Arrows','Esc','Shift+Arrows','Enter','+ / −']);
  const main=readFileSync(new URL('../src/ui/main.ts',import.meta.url),'utf8');
  for(const handled of ["ev.key==='Tab'","target===canvas&&!ev.shiftKey","ev.key==='n'","ev.key.toLowerCase()==='z'","ev.key==='Escape'","q:{x:-1,y:-1}","ev.key==='+'","ev.key==='-'","cursorKeyDelta(ev.key,ev.shiftKey)","ev.key==='Enter'"])
    assert.ok(main.includes(handled),`main.ts handles ${handled}`);
  assert.ok(!main.includes("ev.key==='u'"),'U is retired; Undo is Ctrl/⌘+Z (plan 3.4)');
  assert.match(body,/Shift\+Tab leaves/);
  assert.match(body,/<h3>Undo end turn<\/h3>/,'shipped in 4.2');
});

test('observers get Help without orders, Undo or order keys',()=>{
  const turns=helpHtml('turns',{observing:true}).body;
  assert.match(turns,/<h3>Observing<\/h3>/);
  assert.doesNotMatch(turns,/<h3>(Your turn|Undo)<\/h3>|<th scope="row">Tab, N</);
  assert.doesNotMatch(helpHtml('selection',{observing:true}).body,/<h3>(Orders|Keyboard)<\/h3>/);
  assert.doesNotMatch(helpHtml('reports',{observing:true}).body,/Show order paths/);
});

test('Help is a panel, not a dialog, and the hint toast is gone',()=>{
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  assert.doesNotMatch(html,/id="helpDialog"/);
  assert.match(html,/id="helpButton"[^>]*aria-controls="helpCard" aria-expanded="false"/);
  assert.match(html,/<section class="panel help-panel" id="helpCard"[^>]*hidden>/);
  assert.match(html,/<span id="toast" class="status-text prose"><\/span>/);
});
