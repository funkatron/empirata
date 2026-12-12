import test from 'node:test';
import assert from 'node:assert/strict';
import {isLabMessage,reportsHtml} from '../dist/ui/reports.js';

const event=(id,message,kind='system')=>({id,round:1,recipient:'blue',kind,message});
const lab=[
  'Classic DOS AI (grade 1): ALG-AI-002 production + ALG-AI-001 activation pass.',
  'u3 (HMS Test) assigned city objective c1.',
  'u3 (HMS Test) cleared its city objective.',
  'u3 (HMS Test) assembling for c1; wait limited to 12 rounds.',
  'Clean computer campaign: one city each, no starting units.',
];

test('Lab messages are hidden by default and shown on request',()=>{
  const view={width:1,height:1,cells:[null],ownUnits:[],enemies:[],
    events:[event(1,'The computer wishes to resign!'),...lab.map((m,i)=>event(i+2,m))]};
  const hidden=reportsHtml(view,{cities:[]});
  assert.match(hidden,/wishes to resign/);
  assert.doesNotMatch(hidden,/Classic DOS AI|objective|assembling|Clean computer/);
  assert.match(reportsHtml(view,{cities:[]},true),/Classic DOS AI/);
});

test('Only system events can be lab messages',()=>{
  for(const message of lab)assert.equal(isLabMessage(event(1,message)),true,message);
  assert.equal(isLabMessage(event(1,'u3 (X): sentry awakened by adjacent enemy contact.')),false);
  assert.equal(isLabMessage(event(1,lab[0],'combat')),false);
});

test('Reports show round and kind, coloured player names, name links with sprites, and a coordinate chip',async()=>{
  const e=await import('../dist/engine/index.js');
  const g=e.makeCloseQuartersLab();
  const view0=e.getPlayerView(g,'blue');
  const blue=view0.ownUnits[0],red=view0.enemies[0],gone={...blue,id:'u999'};
  const city=g.cities.find(c=>c.owner==='blue')??g.cities[0];
  const view={...view0,events:[
    event(1,`${e.unitLabel(blue)} attacked ${e.unitLabel(red)} and destroyed it.`,'combat'),
    event(2,`${e.unitLabel(gone)} was destroyed by ${e.unitLabel(red)}.`,'combat'),
    event(3,`${city.id} completed Army: ${e.unitLabel(blue)}.`,'production'),
  ]};
  const html=reportsHtml(view,g);
  const [production,lost,won]=html.split('<article class="report">').slice(1);
  assert.match(won,/^<time>ROUND 1 · COMBAT<\/time><p>/);
  // Live units and known cities: a button with the owner's sprite and the name.
  assert.match(won,new RegExp(`<button type="button" class="report-link nm" data-unit="${blue.id}"><svg[^]*?</svg><span>${e.unitName(blue)}</span></button>`));
  assert.match(production,new RegExp(`data-city="${city.id}"><svg`));
  // A unit that is gone is plain text, its player name still in colour.
  assert.match(lost,/<span class="report-gone"><b class="pl pl-blue">Blue<\/b> /);
  assert.ok(!lost.includes('data-unit="u999"'));
  // The chip centres on the first place the report names that is still on the map.
  assert.match(won,new RegExp(`<button type="button" class="xy" data-center="${blue.position.x},${blue.position.y}"`));
  assert.match(lost,new RegExp(`data-center="${red.position.x},${red.position.y}"`));
  assert.ok(!/Inspect/.test(html));
});

test('A report that names nothing still on the map has no chip',()=>{
  const view={width:1,height:1,cells:[null],ownUnits:[],enemies:[],events:[event(1,'The computer wishes to resign!')]};
  const html=reportsHtml(view,{cities:[]});
  assert.match(html,/<article class="report"><time>ROUND 1 · SYSTEM<\/time><p>The computer wishes to resign!<\/p><\/article>/);
});
