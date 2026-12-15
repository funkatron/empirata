import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canDetect,gameOutcome,getPlayerView,getPlayerViewShared,labRoundPhases,makeCampaignMap,updateAllKnowledge,
} from '../dist/engine/index.js';

const KINDS=['army','fighter','destroyer','transport','submarine','cruiser','carrier','battleship'];

function campaign(){
  return makeCampaignMap('continents',11,'ai-vs-ai',false,{aiPolicy:{kind:'classic-dos',grade:1}});
}

test('the shared view has the same cells as a fresh view through a computer vs computer game',()=>{
  let g=campaign();
  for(let round=0;round<60&&gameOutcome(g).state!=='finished';round++){
    for(const phase of labRoundPhases(g)){
      g=phase(g);
      for(const faction of ['blue','red'])
        assert.deepEqual(getPlayerViewShared(g,faction).cells,getPlayerView(g,faction).cells,`${faction}, round ${g.round}`);
    }
  }
  assert.ok(g.units.length>0,'the game produced units, so sight changed along the way');
});

test('the shared view follows knowledge edited in place: sight, terrain and city intel',()=>{
  const g=campaign();
  const k=g.knowledge.blue;
  getPlayerViewShared(g,'blue');
  const unseen=k.terrain.findIndex((t,i)=>t===null&&!k.visible.includes(i));
  k.terrain[unseen]=g.tiles[unseen];
  assert.deepEqual(getPlayerViewShared(g,'blue').cells,getPlayerView(g,'blue').cells,'terrain charted');
  k.visible=[...k.visible,unseen].sort((a,b)=>a-b);
  assert.deepEqual(getPlayerViewShared(g,'blue').cells,getPlayerView(g,'blue').cells,'square seen');
  k.visible=k.visible.filter(i=>i!==unseen);
  assert.deepEqual(getPlayerViewShared(g,'blue').cells,getPlayerView(g,'blue').cells,'square no longer seen');
  const city=g.cities.find(c=>c.owner==='red');
  const at=city.position.y*g.width+city.position.x;
  k.terrain[at]=g.tiles[at];
  k.cities[city.id]={id:city.id,owner:'red',production:null,productionKnown:false};
  assert.deepEqual(getPlayerViewShared(g,'blue').cells,getPlayerView(g,'blue').cells,'city learned');
  assert.equal(getPlayerViewShared(g,'blue').cells[at].city.owner,'red');
  k.cities[city.id].owner='blue';
  assert.equal(getPlayerViewShared(g,'blue').cells[at].city.owner,'blue','city intel changed');
});

test('ALG-012: a lone observer sights exactly the adjacent enemy kinds canDetect allows',()=>{
  for(const observer of KINDS)for(const target of KINDS){
    const g=campaign();
    const sea=g.tiles.findIndex((t,i)=>t==='sea'&&g.tiles[i+1]==='sea'&&i%g.width<g.width-2);
    const at=i=>({x:i%g.width,y:Math.floor(i/g.width)});
    const unit=(id,owner,kind,position)=>({id,owner,kind,position,damage:0,spent:0,fuel:null,order:{kind:'none'},aboard:null});
    g.cities=[];
    g.units=[unit('watcher','blue',observer,at(sea)),unit('target','red',target,at(sea+1))];
    updateAllKnowledge(g,false);
    assert.equal(g.knowledge.blue.freshEnemies.includes('target'),canDetect(observer,target),`${observer} sees ${target}`);
  }
});
