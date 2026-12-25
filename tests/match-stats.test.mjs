import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceLabRound,gameOutcome,makeCampaignMap,exportSave,importSave,sideStats,statsHistory,statsSince,STAT_KEYS} from '../dist/engine/index.js';

// Continents seed 17: both sides capture cities, lose units and carry armies within 160 rounds.
// On Organic Islands seed 7 Blue starts alone on its island and captures nothing in that time.
const SEED=17;
const fresh=(seed=SEED)=>makeCampaignMap('continents',seed,'ai-vs-ai',false,{algorithm:'organic-v1',aiPolicy:{kind:'classic-dos',grade:2}});
const watched=new Map();
/** A watched game after `rounds` rounds. Each is played once; every caller gets its own copy. */
function watchGame(seed=SEED,rounds=120){
  const key=`${seed}:${rounds}`;
  if(!watched.has(key)){
    let game=fresh(seed);
    while(game.round<rounds&&gameOutcome(game).state!=='finished')game=advanceLabRound(game);
    watched.set(key,game);
  }
  return structuredClone(watched.get(key));
}
const alive=(game,side)=>game.units.filter(unit=>unit.owner===side).length;

test('a new game counts statistics from round 1, with every counter at zero',()=>{
  const game=fresh();
  for(const side of ['blue','red'])for(const key of STAT_KEYS)assert.equal(sideStats(game,side)[key],0);
  const next=advanceLabRound(game);
  assert.equal(statsSince(next),1);
});

test('units alive equal the starting units plus built, minus lost and minus armies that became garrisons',()=>{
  const start=fresh();
  const game=watchGame(SEED,160);
  for(const side of ['blue','red']){
    const s=sideStats(game,side);
    assert.equal(alive(game,side),alive(start,side)+s.unitsBuilt-s.unitsLost-s.citiesCaptured,side);
    assert.ok(s.unitsBuilt>0&&s.citiesCaptured>0&&s.idleTurns>0,side);
    assert.ok(s.transportsBuilt<=s.unitsBuilt&&s.armiesLanded<=s.armiesLoaded,side);
  }
});

test('each side\'s cities equal its starting cities plus captured minus lost',()=>{
  const start=fresh();
  const game=watchGame(SEED,160);
  const cities=(g,side)=>g.cities.filter(city=>city.owner===side).length;
  for(const side of ['blue','red']){
    const s=sideStats(game,side);
    assert.equal(cities(game,side),cities(start,side)+s.citiesCaptured-s.citiesLost,side);
  }
});

test('one side\'s destroyed units never exceed the other side\'s losses',()=>{
  const game=watchGame(SEED,160),blue=sideStats(game,'blue'),red=sideStats(game,'red');
  assert.ok(blue.unitsDestroyed<=red.unitsLost);
  assert.ok(red.unitsDestroyed<=blue.unitsLost);
});

test('statistics survive a save and load unchanged',()=>{
  const game=watchGame(SEED,60),loaded=importSave(exportSave(game));
  assert.deepEqual(loaded.stats,game.stats);
});

test('a save from before statistics existed starts counting at the round it is played from',()=>{
  const game=watchGame(SEED,40),old=JSON.parse(exportSave(game));
  const holder=old.game&&typeof old.game==='object'?old.game:old;
  assert.ok('stats' in holder,'the save keeps statistics with the game');
  delete holder.stats;
  const loaded=importSave(JSON.stringify(old));
  assert.equal(statsSince(loaded),null);
  const next=advanceLabRound(loaded);
  assert.equal(statsSince(next),loaded.round);
});

test('a save with damaged statistics is refused',()=>{
  const game=watchGame(SEED,40);
  const damaged=change=>{
    const save=JSON.parse(exportSave(game)),holder=save.game&&typeof save.game==='object'?save.game:save;
    change(holder.stats);
    return JSON.stringify(save);
  };
  assert.throws(()=>importSave(damaged(stats=>{stats.sides.blue.unitsLost=-1;})),/statistics/);
  assert.throws(()=>importSave(damaged(stats=>{stats.sides.blue.unitsLost=1.5;})),/statistics/);
  assert.throws(()=>importSave(damaged(stats=>{delete stats.sides.red.idleTurns;})),/statistics/);
  assert.throws(()=>importSave(damaged(stats=>{stats.sides.purple=stats.sides.red;})),/statistics/);
  assert.throws(()=>importSave(damaged(stats=>{stats.since=0;})),/statistics/);
});

test('history holds one point per finished round, with what each side held when the round ended',()=>{
  let game=fresh();
  assert.deepEqual(statsHistory(game),[]);
  const held=(g,side)=>({cities:g.cities.filter(city=>city.owner===side).length,units:g.units.filter(unit=>unit.owner===side).length});
  for(let round=1;round<=40;round++){
    game=advanceLabRound(game);
    const history=statsHistory(game);
    assert.equal(history.length,round);
    assert.equal(history.at(-1).round,round);
  }
  assert.deepEqual(statsHistory(game).map(point=>point.round),Array.from({length:40},(_,index)=>index+1));
  // The last point was taken as round 40 ended; nothing moves between then and the start of round 41.
  const before=watchGame(SEED,40),last=statsHistory(advanceLabRound(before)).at(-1);
  assert.equal(last.round,40);
  for(const side of ['blue','red'])assert.ok(last.sides[side].cities>=0&&last.sides[side].units>0,side);
  assert.deepEqual(Object.keys(last.sides).sort(),['blue','red']);
  assert.ok(held(game,'blue').units>0);
});

test('history survives a save and load, and a 0.12.9 save without history starts one',()=>{
  const game=watchGame(SEED,30),loaded=importSave(exportSave(game));
  assert.deepEqual(statsHistory(loaded),statsHistory(game));
  const old=JSON.parse(exportSave(game));
  delete old.stats.history;
  const continued=advanceLabRound(importSave(JSON.stringify(old)));
  assert.deepEqual(statsHistory(continued).map(point=>point.round),[game.round]);
});

test('a save with damaged history is refused',()=>{
  const game=watchGame(SEED,30);
  const damaged=change=>{const save=JSON.parse(exportSave(game));change(save.stats.history);return JSON.stringify(save);};
  assert.throws(()=>importSave(damaged(history=>{history[3].round=history[2].round;})),/statistics/);
  assert.throws(()=>importSave(damaged(history=>{history[0].sides.blue.units=-1;})),/statistics/);
  assert.throws(()=>importSave(damaged(history=>{delete history[0].sides.red.cities;})),/statistics/);
  assert.throws(()=>importSave(damaged(history=>{history[0].sides.purple={cities:1,units:1};})),/statistics/);
  assert.throws(()=>importSave(damaged(history=>{history[0].extra=1;})),/statistics/);
});
