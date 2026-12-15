import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePick,stackPickerHtml} from '../dist/ui/stack-picker.js';

const city={id:'c1',owner:'blue',position:{x:42,y:27}};
const army={id:'u1',kind:'army',owner:'blue',position:{x:42,y:27},order:{kind:'none'},damage:0,spent:0};
const sub={id:'u9',kind:'submarine',owner:'red',position:{x:42,y:27}};
const view={width:1,height:1,cells:[],ownUnits:[army],enemies:[],ownCities:[{...city,production:'army'}],events:[]};

test('the stack picker offers the city and each unit to inspect, with portraits and a detail line',()=>{
  const {title,body}=stackPickerHtml(view,{city,coastal:true,own:[army],enemies:[sub],observing:false});
  assert.match(title,/ · 42, 27$/);
  assert.match(body,/<p>Choose what to inspect\.<\/p>/);
  const picks=[...body.matchAll(/<button type="button" class="pick" data-pick="([^"]+)">/g)].map(m=>m[1]);
  assert.deepEqual(picks,['city:c1','unit:u1','contact:u9'],'city first, then own units, then enemies');
  assert.match(body,/class="thumb unit-portrait place-portrait owner-blue" style="--col:1;--row:0"/,'port portrait for a coastal Blue city');
  assert.match(body,/<b class="pl pl-blue">Blue<\/b> port · producing Army/);
  assert.match(body,/class="thumb unit-portrait faction-blue" style="--col:0;--row:0"/);
  assert.match(body,/<b class="pl pl-blue">Blue<\/b> army · awaiting orders/);
  assert.match(body,/class="thumb unit-portrait faction-red" style="--col:0;--row:2"/,'submarine cell');
  assert.match(body,/<b class="pl pl-red">Red<\/b> submarine<\/small>/);
});

test('the stack picker never offers Attack; Cancel and a pointer to Selection close it',()=>{
  const {body}=stackPickerHtml({...view,ownCities:[]},{city:{...city,owner:'red'},coastal:false,own:[],enemies:[sub],observing:false});
  assert.doesNotMatch(body,/Attack with|data-attack/);
  assert.match(body,/<b class="pl pl-red">Red<\/b> city<\/small>/,'no production shown for a city that is not ours');
  assert.match(body,/<button type="button" class="picker-cancel" data-pick="cancel">[\s\S]*<span>Cancel<\/span><\/button><p class="hint">Orders, including Attack, are in Selection\.<\/p>/);
  const observing=stackPickerHtml(view,{city,coastal:false,own:[],enemies:[sub],observing:true}).body;
  assert.doesNotMatch(observing,/class="hint"/,'observers have no orders to point to');
});

test('picker choices parse back',()=>{
  assert.deepEqual(parsePick('unit:u1'),{kind:'unit',id:'u1'});
  assert.deepEqual(parsePick('city:c1'),{kind:'city',id:'c1'});
  assert.equal(parsePick('cancel'),'cancel');
  assert.equal(parsePick('attack:1,2'),null);
});

test('cargo follows its ship, indented and named as aboard it',()=>{
  const ship={...army,id:'s1',kind:'transport'},cargo={...army,id:'u2',aboard:'s1'},other={...army,id:'u3'};
  const {body}=stackPickerHtml(view,{city,coastal:true,own:[ship,other,cargo],enemies:[],observing:false});
  const picks=[...body.matchAll(/<button type="button" class="([^"]+)" data-pick="([^"]+)">/g)].map(m=>[m[2],m[1]]);
  assert.deepEqual(picks.map(p=>p[0]),['city:c1','unit:s1','unit:u2','unit:u3','cancel'],'the army aboard comes right after its transport');
  assert.equal(picks.find(p=>p[0]==='unit:u2')[1],'pick cargo');
  assert.equal(picks.find(p=>p[0]==='unit:u3')[1],'pick');
  const aboard=body.slice(body.indexOf('data-pick="unit:u2"'));
  assert.match(aboard.slice(0,aboard.indexOf('</button>')),/ · aboard /);
});

test('a damaged unit shows its damage; an undamaged one does not',()=>{
  const hurt={...army,id:'b1',kind:'battleship',damage:3};
  const {body}=stackPickerHtml(view,{city,coastal:true,own:[army,hurt],enemies:[],observing:false});
  assert.match(body,/battleship · awaiting orders · damage 3 of \d+<\/small>/);
  assert.match(body,/army · awaiting orders<\/small>/,'nothing added for no damage');
});

test('observing both sides, a unit seen as a contact is listed once',()=>{
  const redArmy={...army,id:'r1',owner:'red'};
  const {body}=stackPickerHtml(view,{city,coastal:false,own:[redArmy],enemies:[{id:'r1',kind:'army',owner:'red'},sub],observing:true});
  const picks=[...body.matchAll(/data-pick="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(picks,['city:c1','unit:r1','contact:u9','cancel']);
});
