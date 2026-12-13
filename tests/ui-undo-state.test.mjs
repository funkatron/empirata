import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRulesLab,updateAllKnowledge,moveUnit,setOrder} from '../dist/engine/index.js';
import {undoButtonLabel,undoClearedBy} from '../dist/ui/undo-state.js';

/** A Blue army step with no fight, from a game where Blue knows the whole map or only what it sees. */
function step(chartAll){
  const game=makeRulesLab();updateAllKnowledge(game);
  if(chartAll)game.knowledge.blue.terrain=game.tiles.slice();
  const army=game.units.find(u=>u.owner==='blue'&&u.kind==='army'&&!u.aboard);
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){
    const before=structuredClone(game);
    try{
      const after=moveUnit(before,army.id,{x:army.position.x+dx,y:army.position.y+dy});
      if(after.rng.draws===game.rng.draws)return {before:game,after};
    }catch{/* blocked: try another way */}
  }
  assert.fail('the army can step somewhere without fighting');
}

test('an order or a step inside charted map keeps Undo',()=>{
  const game=makeRulesLab();updateAllKnowledge(game);
  const army=game.units.find(u=>u.owner==='blue'&&u.kind==='army');
  assert.equal(undoClearedBy(game,setOrder(game,army.id,{kind:'sentry'}),game.rng.draws),null);
  const {before,after}=step(true);
  assert.equal(undoClearedBy(before,after,before.rng.draws),null);
});

test('a step onto uncharted map clears Undo as a reveal',()=>{
  const {before,after}=step(false);
  assert.equal(undoClearedBy(before,after,before.rng.draws),'reveal');
});

test('a random draw clears Undo as combat, even when it also revealed something',()=>{
  const {before,after}=step(false);
  const fought=structuredClone(after);fought.rng.draws++;
  assert.equal(undoClearedBy(before,fought,before.rng.draws),'combat');
});

test('the Undo button names the next undo, or says why there is none',()=>{
  const label=o=>undoButtonLabel({graceActive:false,nextLabel:null,stackDepth:0,cleared:null,...o});
  assert.equal(label({graceActive:true,nextLabel:'move',stackDepth:2}),'Undo end turn','End turn comes first');
  assert.equal(label({nextLabel:'move',stackDepth:1}),'Undo move');
  assert.equal(label({nextLabel:'new game'}),'Undo: restore the previous game');
  const unavailable=['reveal','combat',null].map(cleared=>label({cleared}));
  for(const text of unavailable)assert.match(text,/^Undo unavailable: /);
  assert.equal(new Set(unavailable).size,3,'each reason reads differently');
});
