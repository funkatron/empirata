import test from 'node:test';
import assert from 'node:assert/strict';
import {getPlayerView,getWorldView,makeCloseQuartersLab} from '../dist/engine/index.js';
import {applyCommand,createSession,viewSession} from '../dist/multiplayer/multiplayer-match-session.js';
import {seatSoundCues} from '../dist/ui/sound-cues.js';

// Manual pp. 52-53 (View): once a game is finished, the player can look at the whole world.
/** Close Quarters past its round limit: finished, with both sides still on the map. */
function endedByRoundLimit(){
  const g=makeCloseQuartersLab();
  g.roundLimit=1;g.round=2;
  return g;
}
test('the whole world is refused while the game runs',()=>{
  assert.throws(()=>getWorldView(makeCloseQuartersLab(),'blue'),/only once the game is finished/);
});
test('the whole world shows all terrain, every city with its production, and every unit',()=>{
  const g=endedByRoundLimit(),view=getWorldView(g,'blue');
  assert.deepEqual(view.cells.map(c=>c.terrain),g.tiles);
  assert.ok(view.cells.every(c=>c.visible));
  assert.equal(view.cells.filter(c=>c.city).length,g.cities.length);
  const others=g.units.filter(u=>u.owner!=='blue'&&!u.aboard).map(u=>u.id).sort();
  assert.ok(others.length>0);
  assert.deepEqual(view.enemies.map(u=>u.id).sort(),others);
  assert.ok(view.enemies.every(u=>!u.stale));
  assert.deepEqual(view.ownUnits,getPlayerView(g,'blue').ownUnits);
});
test('the view shares nothing with the game',()=>{
  const g=endedByRoundLimit(),view=getWorldView(g,'blue');
  view.enemies[0].position.x=-1;
  assert.ok(g.units.every(u=>u.position.x>=0));
});

const request=opponent=>({layout:'islands',algorithm:'organic-v1',density:'sparse',seed:11,opponent,grade:1,email:null});
test('a live match sends the finished game to its seats once it is over, and not before',()=>{
  const {session}=createSession('m',request('computer'),{blue:'b',red:null});
  assert.equal('final' in viewSession(session,'b'),false);
  session.game.classicResignPending={computer:'red',human:'blue',round:1};
  assert.equal('final' in viewSession(session,'b'),false,'an offer to resign is not the end');
  const result=applyCommand(session,'b',{commandId:'c1',revision:0,command:{op:'respondResign',accept:true}});
  assert.ok(result.ok);
  assert.equal(result.seat.yourTurn,false);
  assert.deepEqual(result.seat.final.tiles,session.game.tiles);
  assert.ok(result.seat.final.cities.every(c=>c.owner!=='red'));
});
test('both people in a match get the finished game, and no seat link in it',()=>{
  const {session}=createSession('m',request('human'),{blue:'blue-link',red:'red-link'});
  session.game.units=session.game.units.filter(u=>u.owner!=='red');
  for(const city of session.game.cities)if(city.owner==='red')city.owner='blue';
  for(const link of ['blue-link','red-link']){
    const seat=viewSession(session,link);
    assert.ok(seat.final,link);
    assert.doesNotMatch(JSON.stringify(seat),/-link/);
  }
});
test('the end of a live match sounds once, by its result',()=>{
  const seat=(result,yourTurn=false)=>({events:[],yourTurn,result});
  assert.deepEqual(seatSoundCues(seat(null,true),seat('won')),['victory']);
  assert.deepEqual(seatSoundCues(seat(null),seat('lost')),['defeat']);
  assert.deepEqual(seatSoundCues(seat('won'),seat('won')),[]);
  assert.deepEqual(seatSoundCues(null,seat('won')),[]);
});
