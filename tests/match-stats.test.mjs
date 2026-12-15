import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceLabRound,gameOutcome,makeCampaignMap,exportSave,importSave,sideStats,statsSince,STAT_KEYS} from '../dist/engine/index.js';

const fresh=(seed=7)=>makeCampaignMap('islands',seed,'ai-vs-ai',false,{aiPolicy:{kind:'classic-dos',grade:2}});
function watchGame(seed=7,rounds=120){
  let game=fresh(seed);
  while(game.round<rounds&&gameOutcome(game).state!=='finished')game=advanceLabRound(game);
  return game;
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
  const game=watchGame(7,160);
  for(const side of ['blue','red']){
    const s=sideStats(game,side);
    assert.equal(alive(game,side),alive(start,side)+s.unitsBuilt-s.unitsLost-s.citiesCaptured,side);
    assert.ok(s.unitsBuilt>0&&s.citiesCaptured>0&&s.idleTurns>0,side);
    assert.ok(s.transportsBuilt<=s.unitsBuilt&&s.armiesLanded<=s.armiesLoaded,side);
  }
});

test('each side\'s cities equal its starting cities plus captured minus lost',()=>{
  const start=fresh();
  const game=watchGame(7,160);
  const cities=(g,side)=>g.cities.filter(city=>city.owner===side).length;
  for(const side of ['blue','red']){
    const s=sideStats(game,side);
    assert.equal(cities(game,side),cities(start,side)+s.citiesCaptured-s.citiesLost,side);
  }
});

test('one side\'s destroyed units never exceed the other side\'s losses',()=>{
  const game=watchGame(7,160),blue=sideStats(game,'blue'),red=sideStats(game,'red');
  assert.ok(blue.unitsDestroyed<=red.unitsLost);
  assert.ok(red.unitsDestroyed<=blue.unitsLost);
});

test('statistics survive a save and load unchanged',()=>{
  const game=watchGame(7,60),loaded=importSave(exportSave(game));
  assert.deepEqual(loaded.stats,game.stats);
});

test('a save from before statistics existed starts counting at the round it is played from',()=>{
  const game=watchGame(7,40),old=JSON.parse(exportSave(game));
  const holder=old.game&&typeof old.game==='object'?old.game:old;
  assert.ok('stats' in holder,'the save keeps statistics with the game');
  delete holder.stats;
  const loaded=importSave(JSON.stringify(old));
  assert.equal(statsSince(loaded),null);
  const next=advanceLabRound(loaded);
  assert.equal(statsSince(next),loaded.round);
});

test('a save with damaged statistics is refused',()=>{
  const game=watchGame(7,40);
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
