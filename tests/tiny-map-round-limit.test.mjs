import test from 'node:test';
import assert from 'node:assert/strict';
import {TINY_REGION,oceanConnectedStarts,startsHaveCompany,startImbalance,advanceLabRound,exportSave,gameOutcome,importSave,makeCampaignMap,shownRound} from '../dist/engine/index.js';

const LAYOUTS=['continents','islands','archipelago'];
const SEEDS=[1,7,11,17,4242,99991,4294967295];
const tiny=(layout,seed,mode='ai-vs-ai')=>makeCampaignMap(layout,seed,mode,false,{algorithm:'organic-v1',density:'tiny',aiPolicy:{kind:'classic-dos',grade:2}});

test('a Tiny map keeps the usual grid and puts all its land in the small middle region',()=>{
  for(const layout of LAYOUTS)for(const seed of SEEDS){
    const game=tiny(layout,seed),label=`${layout}/${seed}`;
    assert.equal(game.width,100,label);assert.equal(game.height,60,label);assert.equal(game.tiles.length,6000,label);
    const left=(100-TINY_REGION.width)/2,top=(60-TINY_REGION.height)/2;
    let land=0;
    game.tiles.forEach((tile,index)=>{
      if(tile!=='land')return;
      land++;
      const x=index%100,y=Math.floor(index/100);
      assert.ok(x>=left&&x<left+TINY_REGION.width&&y>=top&&y<top+TINY_REGION.height,`${label}: land at ${x},${y} is inside the region`);
    });
    assert.ok(land>0,label);
    assert.ok(game.cities.length>=4&&game.cities.length<=6,`${label}: ${game.cities.length} cities`);
    for(const city of game.cities)assert.equal(game.tiles[city.position.y*100+city.position.x],'land',`${label}: city on land`);
    for(const side of ['blue','red'])assert.equal(game.cities.filter(city=>city.owner===side).length,1,`${label}: ${side} starts with one city`);
    assert.equal(game.campaignMap.density,'tiny',label);
  }
});

test('a Tiny map is the same for the same seed, differs between seeds, and ignores the coastline setting',()=>{
  assert.deepEqual(tiny('islands',7).tiles,tiny('islands',7).tiles);
  assert.notDeepEqual(tiny('islands',7).tiles,tiny('islands',11).tiles);
  const ellipse=makeCampaignMap('islands',7,'ai-vs-ai',false,{algorithm:'ellipse-v1',density:'tiny'});
  assert.deepEqual(ellipse.tiles,tiny('islands',7).tiles);
  assert.equal(ellipse.campaignMap.algorithm,'organic-v1');
});

test('a Tiny game saves, loads and plays on',()=>{
  let game=tiny('continents',17);
  game.roundLimit=5;
  for(let round=0;round<3;round++)game=advanceLabRound(game);
  const loaded=importSave(exportSave(game));
  assert.equal(loaded.campaignMap.density,'tiny');
  assert.equal(loaded.roundLimit,5);
  assert.deepEqual(exportSave(advanceLabRound(loaded)),exportSave(advanceLabRound(game)),'play continues the same after loading');
});

/** A two-sided position with the given numbers of cities and units a side. */
function position({blue,red,round,roundLimit}){
  const game=tiny('continents',7);
  game.round=round;
  if(roundLimit!==undefined)game.roundLimit=roundLimit;
  const owners=[...Array(blue[0]).fill('blue'),...Array(red[0]).fill('red')];
  game.cities=game.cities.slice(0,owners.length).map((city,index)=>({...city,owner:owners[index]}));
  assert.equal(game.cities.length,owners.length,'the map has enough cities for this position');
  const unit=game.units[0];
  game.units=[...Array(blue[1]).fill('blue'),...Array(red[1]).fill('red')].map((owner,index)=>({...unit,id:`t${index}`,owner}));
  return game;
}

test('without a round limit a two-sided game never ends on rounds',()=>{
  assert.deepEqual(gameOutcome(position({blue:[1,1],red:[2,3],round:100000})),{state:'ongoing'});
});

test('the round limit ends the game only once its last round is over',()=>{
  assert.equal(gameOutcome(position({blue:[1,1],red:[2,1],round:99,roundLimit:100})).state,'ongoing');
  assert.equal(gameOutcome(position({blue:[1,1],red:[2,1],round:100,roundLimit:100})).state,'ongoing','round 100 is still played');
  assert.equal(gameOutcome(position({blue:[1,1],red:[2,1],round:101,roundLimit:100})).state,'finished');
});

test('at the round limit more cities wins, then more units, and level is a draw',()=>{
  const at=(blue,red)=>gameOutcome(position({blue,red,round:11,roundLimit:10}));
  assert.deepEqual(at([1,5],[2,1]),{state:'finished',winner:'red',eliminated:[],byRoundLimit:true},'cities come before units');
  assert.deepEqual(at([2,1],[1,5]),{state:'finished',winner:'blue',eliminated:[],byRoundLimit:true});
  assert.equal(at([2,3],[2,2]).winner,'blue','units settle level cities');
  assert.equal(at([2,2],[2,2]).winner,null,'level on both is a draw');
});

test('elimination still decides a game that has a round limit',()=>{
  const before=gameOutcome(position({blue:[2,1],red:[0,0],round:3,roundLimit:100}));
  assert.equal(before.state,'finished');assert.equal(before.winner,'blue');assert.deepEqual(before.eliminated.includes('red'),true);
  assert.equal(before.byRoundLimit,undefined);
});

test('a watched game with a round limit stops advancing at the limit',()=>{
  let game=tiny('islands',7);
  game.roundLimit=4;
  for(let step=0;step<10;step++)game=advanceLabRound(game);
  assert.equal(gameOutcome(game).state,'finished');
  assert.equal(game.round,5,'play stops when round 4 is over');
  assert.equal(shownRound(game),4,'the player is shown the last round played');
});

test('a save with a round limit that is not a positive whole number is refused',()=>{
  for(const bad of [0,-3,1.5,'100',null]){
    const save=JSON.parse(exportSave(tiny('islands',7)));
    save.roundLimit=bad;
    assert.throws(()=>importSave(JSON.stringify(save)),/round limit/i,String(bad));
  }
});

test('the round shown is the engine round while a game runs or ends another way',()=>{
  const running=position({blue:[1,1],red:[2,1],round:40,roundLimit:100});
  assert.equal(shownRound(running),40);
  const eliminated=position({blue:[2,1],red:[0,0],round:150,roundLimit:100});
  assert.equal(shownRound(eliminated),150,'a game won outright shows its own round');
  assert.equal(shownRound(position({blue:[1,1],red:[2,1],round:7})),7,'no limit');
});

test('startImbalance is 0 for mirror-image starts and grows with a neutral city next to one side',()=>{
  const even=[{x:10,y:10},{x:30,y:10},{x:20,y:5},{x:20,y:15}];
  assert.equal(startImbalance(even,[0,1]),0);
  const lopsided=[{x:10,y:10},{x:30,y:10},{x:11,y:10},{x:12,y:11}];
  assert.ok(startImbalance(lopsided,[0,1])>=4,'both neutrals are next to one start');
  assert.equal(startImbalance([{x:1,y:1},{x:9,y:9}],[0,1]),0,'no neutral cities');
});

test('Tiny maps start the sides on the most even pair, with company where possible, that can reach each other by sea',()=>{
  const far=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
  for(const layout of LAYOUTS)for(const seed of SEEDS){
    const game=tiny(layout,seed),label=`${layout}/${seed}`;
    const positions=game.cities.map(c=>c.position);
    const pair=[game.cities.findIndex(c=>c.owner==='blue'),game.cities.findIndex(c=>c.owner==='red')].sort((a,b)=>a-b);
    const usable=[];
    for(let a=0;a<positions.length;a++)for(let b=a+1;b<positions.length;b++){
      const checked=oceanConnectedStarts(game.tiles,positions.slice(),[a,b],3);
      if(checked[0]===a&&checked[1]===b)usable.push({pair:[a,b],separation:far(positions[a],positions[b])});
    }
    // v0.13.20: where any pair gives each home another city on its land, only those pairs are ranked.
    const withCompany=usable.filter(u=>startsHaveCompany(game.tiles,positions,u.pair));
    const ranked=withCompany.length?withCompany:usable;
    const widest=Math.max(...ranked.map(u=>u.separation));
    const fair=ranked.filter(u=>u.separation*2>=widest).map(u=>startImbalance(positions,u.pair));
    assert.ok(usable.some(u=>u.pair[0]===pair[0]&&u.pair[1]===pair[1]),`${label}: the starts reach each other by sea`);
    assert.equal(startImbalance(positions,pair),Math.min(...fair),`${label}: no qualifying pair is more even`);
  }
});
