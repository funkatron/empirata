import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeRulesLab,knowledgeRevealed,updateAllKnowledge,moveUnit,selectProduction,setOrder} from '../dist/engine/index.js';

const main=readFileSync(new URL('../src/ui/main.ts',import.meta.url),'utf8');
const blank=()=>({terrain:[null,'land','sea',null],visible:[1,2],sightings:[],freshEnemies:[],cities:{}});
const sight=(id,x,y,kind='army')=>({id,kind,owner:'red',position:{x,y},observedRound:1});

test('nothing new: same knowledge, lost sight, and the faction’s own cities',()=>{
  const k=blank();
  assert.equal(knowledgeRevealed(k,structuredClone(k),'blue'),false);
  assert.equal(knowledgeRevealed(k,{...blank(),visible:[1]},'blue'),false,'losing sight shows nothing');
  const own=(production)=>({...blank(),cities:{c1:{id:'c1',owner:'blue',production,productionKnown:true}}});
  assert.equal(knowledgeRevealed(own('army'),own('fighter'),'blue'),false,'changing production in an own city is not a reveal');
  assert.equal(knowledgeRevealed(blank(),own('army'),'blue'),false);
});

test('new terrain, cities and enemy sightings count as a reveal',()=>{
  const charted={...blank(),terrain:['sea','land','sea',null]};
  assert.equal(knowledgeRevealed(blank(),charted,'blue'),true,'terrain charted for the first time');
  const city=(owner,production=null,productionKnown=false)=>({...blank(),cities:{c9:{id:'c9',owner,production,productionKnown}}});
  assert.equal(knowledgeRevealed(blank(),city(null),'blue'),true,'a city seen for the first time');
  assert.equal(knowledgeRevealed(city(null),city('red'),'blue'),true,'a city seen with a new owner');
  assert.equal(knowledgeRevealed(city('red'),city('red','army',true),'blue'),true,'enemy production learned');
  assert.equal(knowledgeRevealed(city('red'),city('red'),'blue'),false);
  const seen=(sightings,fresh=sightings.map(s=>s.id))=>({...blank(),sightings,freshEnemies:fresh});
  assert.equal(knowledgeRevealed(blank(),seen([sight('e1',3,3)]),'blue'),true,'an enemy sighted for the first time');
  assert.equal(knowledgeRevealed(seen([sight('e1',3,3)]),seen([sight('e1',4,3)]),'blue'),true,'an enemy seen in a new place');
  assert.equal(knowledgeRevealed(seen([sight('e1',3,3)],[]),seen([sight('e1',3,3)]),'blue'),true,'a stale report confirmed');
  assert.equal(knowledgeRevealed(seen([sight('e1',3,3)],[]),blank(),'blue'),true,'a stale report disproved');
  assert.equal(knowledgeRevealed(seen([sight('e1',3,3)]),seen([sight('e1',3,3)],[]),'blue'),false,'an enemy going out of sight shows nothing');
  assert.equal(knowledgeRevealed(seen([sight('e1',3,3)]),seen([sight('e1',3,3)]),'blue'),false);
});

test('in a real game, a move onto uncharted map reveals and a move inside charted map does not',()=>{
  const game=makeRulesLab();updateAllKnowledge(game);
  const blue=game.units.find(u=>u.owner==='blue'&&u.kind==='army'&&!u.aboard);
  const k=()=>game.knowledge.blue;
  const idx=p=>p.y*game.width+p.x;
  // Chart everything first: then a plain move cannot show new terrain.
  const charted=structuredClone(game);
  charted.knowledge.blue.terrain=charted.tiles.slice();
  const stay=structuredClone(charted);
  const ordered=setOrder(charted,blue.id,{kind:'sentry'});
  assert.equal(knowledgeRevealed(stay.knowledge.blue,ordered.knowledge.blue,'blue'),false,'an order shows nothing');
  const city=charted.cities.find(c=>c.owner==='blue');
  const produced=selectProduction(charted,city.id,city.production==='fighter'?'army':'fighter');
  assert.equal(knowledgeRevealed(stay.knowledge.blue,produced.knowledge.blue,'blue'),false,'a production change shows nothing');
  // Hide one square next to where the army can step, then step: the square is charted again, which is a reveal.
  const steps=[{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:-1},{x:1,y:1},{x:-1,y:-1},{x:1,y:-1},{x:-1,y:1}];
  let moved=null,from=null;
  for(const d of steps){
    const to={x:blue.position.x+d.x,y:blue.position.y+d.y};
    const trial=structuredClone(charted);
    const far={x:to.x+d.x,y:to.y+d.y};
    if(far.x<0||far.y<0||far.x>=game.width||far.y>=game.height)continue;
    trial.knowledge.blue.terrain[idx(far)]=null;
    try{const after=moveUnit(trial,blue.id,to);if(after.rng.draws===trial.rng.draws){moved=after;from=trial;break;}}catch{/* blocked: try another way */}
  }
  assert.ok(moved,'the army can step somewhere without fighting');
  assert.equal(knowledgeRevealed(from.knowledge.blue,moved.knowledge.blue,'blue'),true,'the step charted a hidden square');
  assert.ok(k().terrain.length>0);
});

test('dispatch drops Undo after a reveal and says why on the button',()=>{
  assert.match(main,/else if\(knowledgeRevealed\(snapshot\.knowledge\[mover\],game\.knowledge\[mover\],mover\)\)\{undoStack=\[\];undoCleared='reveal';\}/);
  assert.match(main,/const mover=snapshot\.active;/);
  assert.match(main,/Undo unavailable\$\{why\}/);
  assert.match(main,/': the last action showed something new'/);
});
