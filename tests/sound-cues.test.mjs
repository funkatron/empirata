import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceLabRound,gameOutcome,makeCampaignMap} from '../dist/engine/index.js';
import {CUES,MAX_CUES_PER_CHANGE,seatSoundCues,soundCues} from '../dist/ui/sound-cues.js';

const base=()=>makeCampaignMap('islands',7,'ai-vs-ai',false,{algorithm:'organic-v1',aiPolicy:{kind:'classic-dos',grade:2}});
/** `game` with these reports added after it, as the engine would add them. */
function withEvents(game,...events){
  const after=structuredClone(game);
  for(const [recipient,code] of events)after.events.push({id:after.nextEventId++,round:after.round,recipient,kind:'combat',message:code,code,args:{}});
  return after;
}

test('a player hears their own side\'s reports and nothing addressed to the other side',()=>{
  const game=base();
  assert.deepEqual(soundCues(game,withEvents(game,['blue','combat.won']),'blue'),['combatWon']);
  assert.deepEqual(soundCues(game,withEvents(game,['blue','combat.lost']),'blue'),['combatLost']);
  assert.deepEqual(soundCues(game,withEvents(game,['blue','city.captured']),'blue'),['cityCaptured']);
  assert.deepEqual(soundCues(game,withEvents(game,['blue','city.lost']),'blue'),['cityLost']);
  assert.deepEqual(soundCues(game,withEvents(game,['blue','production.completed']),'blue'),['unitBuilt']);
  for(const code of ['combat.won','combat.lost','city.captured','city.lost','production.completed'])
    assert.deepEqual(soundCues(game,withEvents(game,['red',code]),'blue'),[],code);
});

test('an observer hears a fight once, though each side gets a report of it',()=>{
  const game=base();
  assert.deepEqual(soundCues(game,withEvents(game,['blue','combat.won'],['red','combat.lost']),null),['combat']);
  assert.deepEqual(soundCues(game,withEvents(game,['red','city.captured'],['blue','city.lost']),null),['cityCaptured']);
});

test('reports from before the change make no sound',()=>{
  const earlier=withEvents(base(),['blue','combat.won'],['blue','city.captured']);
  assert.deepEqual(soundCues(earlier,earlier,'blue'),[]);
  assert.deepEqual(soundCues(earlier,withEvents(earlier,['blue','production.completed']),'blue'),['unitBuilt']);
});

test('several things at once give the most important few, each once, most important first',()=>{
  const game=base();
  const busy=withEvents(game,['blue','production.completed'],['blue','combat.won'],['blue','combat.won'],['blue','combat.lost'],['blue','city.lost'],['blue','city.captured']);
  const cues=soundCues(game,busy,'blue');
  assert.equal(cues.length,MAX_CUES_PER_CHANGE);
  assert.deepEqual(cues,['cityCaptured','cityLost','combatWon']);
  assert.ok(cues.every(cue=>CUES.includes(cue)));
});

test('the turn coming back to the player sounds the call; an observer never gets one',()=>{
  const game=base(),mine={...game,active:'blue'},theirs={...game,active:'red'};
  assert.deepEqual(soundCues(theirs,mine,'blue'),['turnStart']);
  assert.deepEqual(soundCues(mine,mine,'blue'),[]);
  assert.deepEqual(soundCues(mine,theirs,'blue'),[]);
  assert.deepEqual(soundCues(theirs,mine,null),[]);
});

test('the end of the game sounds victory or defeat once, and outranks everything else',()=>{
  const game=base();
  const over=structuredClone(game);
  over.units=over.units.filter(unit=>unit.owner!=='red');
  for(const city of over.cities)if(city.owner==='red')city.owner=null;
  assert.equal(gameOutcome(over).state,'finished');
  assert.deepEqual(soundCues(game,over,'blue'),['victory']);
  assert.deepEqual(soundCues(game,over,'red'),['defeat']);
  assert.deepEqual(soundCues(game,over,null),['victory']);
  assert.deepEqual(soundCues(over,over,'blue'),[]);
  assert.equal(soundCues(game,withEvents(over,['blue','city.captured'],['blue','combat.won'],['blue','production.completed']),'blue')[0],'victory');
});

test('a real watched game produces only known cues, and some of them',()=>{
  let game=base();const heard=new Set();
  for(let round=0;round<60;round++){const next=advanceLabRound(game);for(const cue of soundCues(game,next,null))heard.add(cue);game=next;}
  assert.ok(heard.has('unitBuilt'));
  assert.ok([...heard].every(cue=>CUES.includes(cue)));
});

const report=(id,code)=>({id,round:1,recipient:'red',kind:'combat',message:code,code,args:{}});

test('a live match seat hears only reports newer than the last update',()=>{
  const before={events:[report(4,'combat.won'),report(5,'city.captured')],yourTurn:true};
  assert.deepEqual(seatSoundCues(before,before),[]);
  assert.deepEqual(seatSoundCues(before,{events:[...before.events,report(6,'production.completed')],yourTurn:true}),['unitBuilt']);
  // The server sends the latest reports only, so older ones drop off the front.
  assert.deepEqual(seatSoundCues(before,{events:[report(5,'city.captured'),report(6,'combat.lost'),report(7,'city.lost')],yourTurn:true}),['cityLost','combatLost']);
});

test('opening or rejoining a live match is silent, and the turn arriving sounds the call',()=>{
  const now={events:[report(1,'combat.won')],yourTurn:true};
  assert.deepEqual(seatSoundCues(null,now),[]);
  assert.deepEqual(seatSoundCues({events:now.events,yourTurn:false},now),['turnStart']);
  assert.deepEqual(seatSoundCues(now,{events:now.events,yourTurn:false}),[]);
  assert.deepEqual(seatSoundCues({events:[],yourTurn:false},{events:[report(0,'city.lost')],yourTurn:true}),['cityLost','turnStart']);
});
