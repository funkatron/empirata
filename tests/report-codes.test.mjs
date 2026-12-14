import test from 'node:test';
import assert from 'node:assert/strict';
import {ENGINE_NAMES,cityRef,renderReport,typeRef,unitRef} from '../dist/engine/reports.js';
import {REPORTS_EN} from '../dist/i18n/en/reports.js';
import {formatMessage} from '../dist/i18n/format.js';
import {advanceLabRound,exportSave,importSave,makeCloseQuartersLab} from '../dist/engine/index.js';
import {makeCampaign} from '../scripts/campaign-maps.mjs';
import * as engine from '../dist/engine/index.js';

const army=unitRef({id:'u1',owner:'blue',kind:'army'}),ship=unitRef({id:'u2',owner:'blue',kind:'transport'});
const fighter=unitRef({id:'u3',owner:'red',kind:'fighter'}),carrier=unitRef({id:'u4',owner:'red',kind:'carrier'});
const city=cityRef('c7');
const A='u1 (Blue 1st Infantry Division)',T='u2 (BNS Zeilin (AP-2))',F='u3 (Red 3rd Fighter Squadron “Vipers”)',C='u4 (RNS Lexington (CV-4))';

/** The English every code must keep: these are the sentences the engine wrote before codes existed. */
const ENGLISH=[
  ['lab.loaded',{},'Rules laboratory loaded. Manual-based combat and city assaults are active; cargo and autopilot orders are unfinished.'],
  ['lab.policy',{policy:'classic',grade:1},'Computer policy: Classic DOS · computer grade 1 (ALG-AI-003). Classic mode is staged; incompleteness is expected.'],
  ['lab.policy',{policy:'modern'},'Computer policy: Modern (experimental, frozen) (ALG-AI-003). Classic mode is staged; incompleteness is expected.'],
  ['lab.closeQuarters',{},'Close Quarters: select a blue unit, then an adjacent enemy or gold city. Combat and capture use the Interstel manual probabilities; Red responds during the next round using the same combat rules.'],
  ['lab.invasion',{},'AI Invasion demonstration: a loaded Red transport is approaching your Blue island outpost. End rounds to watch its naval approach and landing.'],
  ['lab.aiVsAi',{},'AI versus AI laboratory: both factions act automatically. Advance rounds to observe a deterministic skirmish.'],
  ['lab.cleanCampaign',{},'Clean computer campaign: one city each, no starting units. Production begins on each faction turn. Lab terrain; original DOS placement is not verified.'],
  ['lab.classicPass',{grade:2},'Classic DOS AI (grade 2): ALG-AI-002 production + ALG-AI-001 activation pass.'],
  ['production.set',{type:typeRef('battleship'),city},'Production set to Battleship at c7; previous progress discarded.'],
  ['production.completed',{city,type:typeRef('army'),unit:army},`c7 completed Army: ${A}.`],
  ['production.overpopulated',{},'The world is overpopulated. Production is temporarily halted.'],
  ['cargo.loaded',{cargo:army,ship},`${A} loaded aboard ${T}.`],
  ['cargo.ready',{ship,count:3},`${T}: 3 embarked units ready for individual landing orders.`],
  ['cargo.boarded',{army,ship,aboard:2,capacity:'6'},`${A} boarded ${T} (2/6).`],
  ['cargo.landed',{army,ship},`${A} landed from ${T}.`],
  ['cargo.lostOverCapacity',{cargo:army,ship},`${A} was lost when ${T} exceeded capacity.`],
  ['cargo.unloadedInPort',{cargo:army,city},`${A} unloaded in friendly port c7.`],
  ['fighter.landedAboard',{fighter,ship:carrier},`${F} landed aboard ${C} and refueled.`],
  ['fighter.launched',{fighter,carrier},`${F} launched from ${C}.`],
  ['fighter.noFuelAtLaunch',{fighter},`${F} ran out of fuel after launch.`],
  ['fighter.crashed',{unit:fighter},`${F} ran out of fuel and crashed.`],
  ['fighter.crashedAirborne',{unit:fighter},`${F} ran out of fuel while airborne and crashed.`],
  ['fighter.lostOverCity',{unit:fighter,city},`${F} was lost over c7.`],
  ['repair.done',{unit:carrier},`${C} repaired one damage point in port.`],
  ['order.escortUnavailable',{unit:army},`${A}: escort target unavailable.`],
  ['order.noRoute',{unit:army},`${A}: no safe route; standing order cleared.`],
  ['order.contact',{unit:army},`${A}: contact requires manual orders.`],
  ['order.interrupted',{unit:army},`${A}: route interrupted; standing order cleared.`],
  ['order.woken',{unit:army,order:'sentry'},`${A}: sentry awakened by adjacent enemy contact.`],
  ['order.woken',{unit:army,order:'patrol'},`${A}: patrol interrupted by adjacent enemy contact.`],
  ['order.woken',{unit:army,order:'wait'},`${A}: wait order ended by adjacent enemy contact.`],
  ['combat.won',{winner:army,loser:fighter,advanced:true},`${A} defeated ${F} and advanced.`],
  ['combat.won',{winner:army,loser:fighter,advanced:false},`${A} defeated ${F}.`],
  ['combat.lost',{loser:fighter,winner:army},`${F} was destroyed in combat with ${A}.`],
  ['city.attackFailed',{army,city},`${A} was lost attacking c7.`],
  ['city.repelled',{city},'c7 repelled an attacking army.'],
  ['city.captured',{city,army},`c7 captured. ${A} joined its permanent garrison. Assign production.`],
  ['city.lost',{city},'c7 was captured by an enemy army.'],
  ['ai.objectivePaused',{ship,objective:city},`${T} paused stalled objective c7 for 12 rounds.`],
  ['ai.objectiveAssigned',{ship,objective:city},`${T} assigned city objective c7.`],
  ['ai.objectiveCleared',{ship},`${T} cleared its city objective.`],
  ['ai.assembling',{ship,objective:city},`${T} assembling for c7; wait limited to 12 rounds.`],
  ['ai.blocked',{ship,x:'12',y:'40'},`${T} blocked at (12, 40): no accessible adjacent sea or friendly port.`],
  ['resign.offered',{},'The computer wishes to resign! Accept or decline when prompted.'],
  ['resign.accepted',{cities:4,units:9},'You accepted the resignation. 4 cities and the remaining computer forces (9 units) are removed from play.'],
  ['resign.announced',{computer:'red',human:'blue'},'RED resigned; BLUE assumes their cities.'],
  ['resign.declined',{},'You declined the resignation. The computer will fight on.'],
];

test('every report code renders the English the engine has always written',()=>{
  for(const [code,args,english] of ENGLISH)assert.equal(renderReport(code,args,'en',ENGINE_NAMES),english,code);
  assert.deepEqual(new Set(ENGLISH.map(([code])=>code)),new Set(Object.keys(REPORTS_EN)),'every code is pinned, and nothing else');
});

test('reports in a played campaign carry a code, and their English is that code rendered',()=>{
  let g=makeCampaign(engine,'islands',17,{aiPolicy:{kind:'classic-dos',grade:1},density:'standard'});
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
