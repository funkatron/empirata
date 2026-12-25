import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceLabRound,exportSave,gameOutcome,labRoundPhases,labRoundSteps,makeAiVsAiLab,makeCampaignMap,playAiOpponent,playAiOpponentSteps,
} from '../dist/engine/index.js';

function classic(){
  return makeCampaignMap('continents',11,'ai-vs-ai',false,{algorithm:'organic-v1',aiPolicy:{kind:'classic-dos',grade:1}});
}
/** One round the old way: each phase in one piece, stopping once the game is finished. */
function byPhases(game){
  let g=game;
  for(const phase of labRoundPhases(g)){
    g=phase(g);
    if(gameOutcome(g).state==='finished')break;
  }
  return g;
}
function drain(steps){
  let count=0;
  for(;;){
    const step=steps.next();
    if(step.done)return {game:step.value,count};
    count++;
  }
}

test('a round taken in steps equals the round taken phase by phase, for 80 rounds',()=>{
  let stepped=classic(),whole=classic();
  for(let round=0;round<80&&gameOutcome(whole).state!=='finished';round++){
    stepped=drain(labRoundSteps(stepped)).game;
    whole=byPhases(whole);
    assert.equal(exportSave(stepped),exportSave(whole),`round ${whole.round}`);
  }
  assert.ok(whole.round>40,'the games ran long enough to build armies');
});

test('steps dropped part-way leave the game unchanged, and the round replays identically',()=>{
  let g=classic();
  for(let round=0;round<30;round++)g=byPhases(g);
  const before=exportSave(g);
  const expected=exportSave(byPhases(g));
  for(const taken of [1,5,20,60]){
    const steps=labRoundSteps(g);
    for(let i=0;i<taken;i++)if(steps.next().done)break;
    assert.equal(exportSave(g),before,`unchanged after ${taken} steps`);
  }
  assert.equal(exportSave(drain(labRoundSteps(g)).game),expected);
});

test('a classic computer turn yields once per unit it activates, and matches playAiOpponent',()=>{
  let g=classic();
  for(let round=0;round<90;round++)g=byPhases(g);
  const own=g.units.filter(u=>u.owner==='blue'&&(!u.aboard||u.kind==='army')).length;
  assert.ok(own>=5,`blue has units to move (${own})`);
  const {game,count}=drain(playAiOpponentSteps(g,'blue'));
  assert.ok(count>=own,`${count} steps for ${own} units`);
  assert.equal(exportSave(game),exportSave(playAiOpponent(g,'blue')));
});

test('the steps report phases in order: Blue, production, Red, closing',()=>{
  let g=classic();
  for(let round=0;round<10;round++)g=byPhases(g);
  const seen=[];
  for(const phase of {[Symbol.iterator]:()=>labRoundSteps(g)})if(seen.at(-1)!==phase)seen.push(phase);
  assert.deepEqual(seen,[0,1,2,3]);
});

test('the modern policy also runs in steps with the same result',()=>{
  const g=makeAiVsAiLab();
  assert.equal(exportSave(drain(labRoundSteps(g)).game),exportSave(byPhases(g)));
});

function human(){
  return makeCampaignMap('continents',11,'user-vs-computer',false,{algorithm:'organic-v1',aiPolicy:{kind:'classic-dos',grade:1}});
}

test('a round against the computer taken in steps equals advanceLabRound, for 60 rounds',()=>{
  let stepped=human(),whole=human(),steps=0;
  for(let round=0;round<60&&gameOutcome(whole).state!=='finished';round++){
    const taken=drain(labRoundSteps(stepped));
    stepped=taken.game;steps+=taken.count;
    whole=advanceLabRound(whole);
    assert.equal(exportSave(stepped),exportSave(whole),`round ${whole.round}`);
  }
  assert.ok(whole.units.some(u=>u.owner==='red'),'the computer built units');
  assert.ok(steps>60*3,`the computer's turns were split into steps (${steps})`);
});

test('steps of a round against the computer leave the game unchanged until they finish',()=>{
  let g=human();
  for(let round=0;round<40;round++)g=advanceLabRound(g);
  const before=exportSave(g);
  const steps=labRoundSteps(g);
  for(let i=0;i<3;i++)assert.equal(steps.next().done,false);
  assert.equal(exportSave(g),before);
});

test('round steps refuse a blocking resignation offer, as advanceLabRound does',()=>{
  const g={...human(),classicResignPending:{computer:'red',human:'blue',round:1}};
  assert.throws(()=>advanceLabRound(g),/resignation offer/);
  assert.throws(()=>labRoundSteps(g).next(),/resignation offer/);
});

test('round steps refuse a game that is not on a blue turn',()=>{
  const g=classic();
  assert.throws(()=>labRoundSteps({...g,active:'red'}).next(),/blue player/);
});
