import test from 'node:test';
import assert from 'node:assert/strict';
import * as engine from '../dist/engine/index.js';
import {advanceLabRound,eventParts,readableEvent,readableReport,reportParts,unitName,unitTypeName,factionName,UNIT_TYPES,makeCloseQuartersLab,makeAiVsAiLab} from '../dist/engine/index.js';
import {makeCampaign} from '../scripts/campaign-maps.mjs';
import {isLabMessage} from '../dist/ui/reports.js';
import {ENGLISH} from './report-samples.mjs';

/** Reports from played games of every kind, with the units and cities a full view would know. */
function playedReports(){
  const games=[];
  for(const [layout,policy] of [['islands',{kind:'classic-dos',grade:1}],['continents',{kind:'modern-experimental'}]]){
    let g=makeCampaign(engine,layout,17,{algorithm:'organic-v1',aiPolicy:policy,density:'standard'});
    for(let r=0;r<60;r++)g=advanceLabRound(g);
    games.push(g);
  }
  let lab=makeAiVsAiLab();for(let r=0;r<20;r++)lab=advanceLabRound(lab);
  games.push(lab,makeCloseQuartersLab());
  return games.flatMap(g=>g.events.map(event=>({event,units:g.units,cities:g.cities})));
}

test('a coded report shows the same names and text as reading its English did',()=>{
  const reports=playedReports();
  assert.ok(reports.length>50,`${reports.length} reports`);
  const codes=new Set();
  for(const {event,units,cities} of reports){
    assert.ok(event.code,`event ${event.id} has a code`);
    codes.add(event.code);
    assert.deepEqual(eventParts(event,units,cities),reportParts(event.message,units,cities),event.message);
    assert.equal(readableEvent(event,units,cities),readableReport(event.message,units,cities));
  }
  assert.ok(codes.size>=8,`${codes.size} kinds of report: ${[...codes]}`);
});

test('every report code splits into the same parts as its English did',()=>{
  for(const [code,args,message] of ENGLISH){
    const units=Object.values(args).filter(a=>a&&typeof a==='object'&&'unit' in a).map(a=>a.unit);
    const cities=[{id:'c7'}];
    assert.deepEqual(eventParts({code,args,message},units,cities),reportParts(message,units,cities),code);
  }
});

test('a report from before codes is still read from its English',()=>{
  const event={message:'u3 (Blue 3rd Infantry Division) was lost attacking c-red (ALG-AI-003).'};
  assert.deepEqual(eventParts(event,[{id:'u3'}],[{id:'c-red'}]),reportParts(event.message,[{id:'u3'}],[{id:'c-red'}]));
});

test('a coded report names a unit that is no longer on the map',()=>{
  const event={message:'',code:'combat.lost',args:{loser:engine.unitRef({id:'u40',owner:'red',kind:'submarine'}),winner:engine.unitRef({id:'u2',owner:'blue',kind:'destroyer'})}};
  const parts=eventParts(event,[],[]);
  assert.deepEqual(parts.filter(p=>'unit' in p).map(p=>p.unit),['u40','u2']);
  assert.equal(readableEvent(event,[],[]),`${unitName({id:'u40',owner:'red',kind:'submarine'})} was destroyed in combat with ${unitName({id:'u2',owner:'blue',kind:'destroyer'})}.`);
});

test('lab notes are recognised by code exactly as they were by text',()=>{
  for(const [code,args,message] of ENGLISH){
    const event={kind:'system',code,args,message};
    assert.equal(isLabMessage(event),isLabMessage({kind:'system',message}),code);
  }
  for(const {event} of playedReports()){
    const {code,args,...old}=event;
    assert.equal(isLabMessage(event),isLabMessage(old),event.message);
  }
});

/** The ordinal endings of the naming code from before names came from the catalog. */
function oldOrdinal(n){const last=n%100;return `${n}${last>=11&&last<=13?'th':n%10===1?'st':n%10===2?'nd':n%10===3?'rd':'th'}`;}
test('unit names from the catalog keep their numbering and endings; armies are Mechanized Infantry since 0.13.29',()=>{
  const FACTION={blue:'Blue',red:'Red',green:'Green'};
  for(const owner of ['blue','red','green'])for(let n=1;n<=1200;n++){
    const army=unitName({id:`u${n}`,owner,kind:'army'});
    assert.equal(army,`${FACTION[owner]} ${oldOrdinal(n)} Mechanized Infantry Division`);
    assert.match(unitName({id:`u${n}`,owner,kind:'fighter'}),new RegExp(`^${FACTION[owner]} ${oldOrdinal(n)} Fighter Squadron “[A-Za-z]+”$`));
    assert.match(unitName({id:`u${n}`,owner,kind:'battleship'}),new RegExp(`\\(BB-${n}\\)$`));
  }
  assert.equal(engine.localUnitName({id:'u21',owner:'red',kind:'army'},'en'),'Red 21st Mechanized Infantry Division');
  assert.equal(factionName('green','en'),'Green');
  assert.deepEqual(UNIT_TYPES.map(k=>unitTypeName(k,'en')),UNIT_TYPES.map(k=>engine.STATS[k].name));
});
