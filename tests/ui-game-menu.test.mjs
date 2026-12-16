import test from 'node:test';
import assert from 'node:assert/strict';
import {currentGameNote,firstVisit,labToolsOn,moreOptionsSummary,storeLabTools,storeWelcomed} from '../dist/ui/game-menu.js';

const KEEPS=['server','device','saved','undo'];

test('the current-game note names the round and differs for each place the game is kept',()=>{
  const notes=KEEPS.map(keep=>currentGameNote(7,keep));
  for(const note of notes)assert.match(note,/\bRound 7\b/);
  assert.equal(new Set(notes).size,KEEPS.length,'one note per place');
});

test('the note says how to get back to the game',()=>{
  for(const keep of ['server','device'])assert.match(currentGameNote(3,keep),/Leave match/,`${keep}: Leave match returns to it`);
  assert.match(currentGameNote(3,'undo'),/Undo/,'a game that is not kept can still be undone');
});

const OPTIONS={human:false,grade:2,density:'standard',algorithm:'organic-v1',limit:'none',custom:false,seed:'4242'};

test('the More options summary names the seed only when it is a custom one',()=>{
  assert.ok(moreOptionsSummary({...OPTIONS,custom:true}).includes('4242'),'a custom seed is shown');
  assert.ok(!moreOptionsSummary(OPTIONS).includes('4242'),'a random seed is not a number yet');
});

test('the More options summary leaves out the computer grade against another player',()=>{
  assert.ok(moreOptionsSummary(OPTIONS).includes('2'),'grade 2 is named against the computer');
  assert.ok(!moreOptionsSummary({...OPTIONS,human:true}).includes('2'),'no grade without a computer opponent');
});

test('the More options summary changes with each folded setting',()=>{
  const base=moreOptionsSummary(OPTIONS);
  for(const change of [{density:'sparse'},{algorithm:'ellipse-v1'},{grade:1}])
    assert.notEqual(moreOptionsSummary({...OPTIONS,...change}),base,JSON.stringify(change));
});

/** A storage double: a Map, or one that throws as a browser does when storage is denied. */
function storage(denied=false){
  const map=new Map();
  const guard=fn=>(...args)=>{if(denied)throw new Error('denied');return fn(...args);};
  return {getItem:guard(key=>map.get(key)??null),setItem:guard((key,value)=>map.set(key,String(value))),removeItem:guard(key=>map.delete(key))};
}

test('lab tools are off until turned on, and the choice is remembered',()=>{
  const store=storage();
  assert.equal(labToolsOn(store),false,'off by default');
  assert.equal(storeLabTools(true,store),true);
  assert.equal(labToolsOn(store),true);
  assert.equal(storeLabTools(false,store),true);
  assert.equal(labToolsOn(store),false,'turning them off is remembered too');
});

test('lab tools count as off when storage is missing or denied, and saving reports the failure',()=>{
  assert.equal(labToolsOn(null),false);
  assert.equal(labToolsOn(storage(true)),false);
  assert.equal(storeLabTools(true,storage(true)),false);
  assert.equal(storeLabTools(true,null),false);
});

test('the Game menu opens by itself only on a first visit with no game on the device',()=>{
  const map=new Map(),store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  assert.equal(firstVisit(true,store),false,'not with a game on the device');
  assert.equal(firstVisit(false,store),true,'a first visit');
  storeWelcomed(store);
  assert.equal(firstVisit(false,store),false,'only once');
  assert.equal(firstVisit(false,null),false,'no storage counts as visited');
  assert.equal(firstVisit(false,{getItem(){throw new Error('denied');}}),false,'unreadable storage counts as visited');
  assert.doesNotThrow(()=>storeWelcomed({setItem(){throw new Error('full');}}));
});

test('the More options summary names a Tiny map and a round limit',()=>{
  const base=moreOptionsSummary(OPTIONS);
  const tiny=moreOptionsSummary({...OPTIONS,density:'tiny'});
  assert.notEqual(tiny,base,'a Tiny map reads differently');
  assert.equal(moreOptionsSummary({...OPTIONS,density:'tiny',algorithm:'ellipse-v1'}),tiny,'coastlines have no say on a Tiny map');
  const limited=moreOptionsSummary({...OPTIONS,limit:'200'});
  assert.ok(limited.includes('200')&&!base.includes('200'),'the limit is named only when set');
  assert.equal(moreOptionsSummary({...OPTIONS,human:true,limit:'200'}),moreOptionsSummary({...OPTIONS,human:true}),'no limit against another player');
});
