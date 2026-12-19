import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
// Exercise the built UI's actual playback coordinator with deterministic timers.
const source=await readFile(new URL('../dist/ui/main.js',import.meta.url),'utf8');
// The slice calls t() for its labels; give it the real catalog lookup.
const {t}=await import('../dist/ui/text.js');
function observer(count,finish=Infinity){
 const nodes=new Map(),timers=new Map();let id=0,paints=0;const saves=[];
 const el=key=>{if(!nodes.has(key))nodes.set(key,{textContent:'',hidden:true,disabled:false});return nodes.get(key);};
 // One mocked step-free round keeps coordinator assertions stable; in the browser
 // the UI takes real labRoundSteps in time slices.
 const c=vm.createContext({t,game:{scenario:'ai-vs-ai',round:1,nextEventId:0},liveMatch:null,observer:'blue',spectatorMode:'blue',
 gameOutcome:g=>({state:g.round>=finish?'finished':'ongoing'}),shownRound:g=>g.round,el,document:{getElementById:el},getPlayerView:()=>({ownUnits:[],events:[]}),
 mergeSpectatorPlayerViews:(blue,red)=>({ownUnits:[...blue.ownUnits,...red.ownUnits],events:[...blue.events,...red.events]}),
 advanceLabRound:g=>({...g,round:g.round+1}),
 labRoundSteps:function*(g){return {...g,round:g.round+1};},setMoveTracer:()=>null,performance:{now:()=>0},
 soundCues:()=>[],playCues:()=>{},
 refresh:()=>{paints++;},saveLocally:g=>{saves.push(g.round);return Promise.resolve();},
 setTimeout:fn=>{timers.set(++id,fn);return id;},clearTimeout:key=>timers.delete(key)});
 vm.runInContext(source.slice(source.indexOf('let playback ='),source.indexOf('function resize()')),c);
 vm.runInContext(`roundsPerAdvance=${count}`,c);
 return {run:s=>vm.runInContext(s,c),step:()=>{const next=timers.entries().next().value;assert.ok(next,'expected a pending playback timer');const [key,fn]=next;timers.delete(key);fn();},el,saves,paints:()=>paints,round:()=>c.game.round};
}
for(const count of [1,10,50,100])test(`Observer ${count}-round batch redraws and saves once at completion`,()=>{
 const o=observer(count);o.run('startRoundPlayback(false)');
 for(let i=0;i<count;i++){assert.equal(o.paints(),0);assert.deepEqual(o.saves,[]);o.step();}
 assert.equal(o.round(),count+1);assert.equal(o.paints(),1);assert.deepEqual(o.saves,[count+1]);assert.equal(o.el('stripBusy').hidden,true);
});
test('Pause flushes a partial batch and cancels pending advancement',()=>{
 const o=observer(100);o.run('startRoundPlayback(false)');for(let i=0;i<3;i++)o.step();
 assert.equal(o.paints(),0);assert.equal(o.el('stripBusyDetail').textContent,'4 of 100');
 o.run('pausePlayback()');assert.equal(o.paints(),1);assert.deepEqual(o.saves,[4]);assert.equal(o.round(),4);
 o.run('pausePlayback()');assert.equal(o.paints(),1);
});
test('Both-intelligence mode batches redraw at batch completion',()=>{
 const o=observer(10);o.run("spectatorMode='both'");o.run('startRoundPlayback(false)');
 for(let i=0;i<10;i++){assert.equal(o.paints(),0);o.step();}
 assert.equal(o.round(),11);assert.equal(o.paints(),1);assert.deepEqual(o.saves,[11]);
});
test('Repeated playback honors the next selected batch size',()=>{
 const o=observer(1);o.run('startRoundPlayback(true)');o.step();assert.equal(o.paints(),1);
 o.run('roundsPerAdvance=10');for(let i=0;i<10;i++)o.step();assert.equal(o.round(),12);assert.equal(o.paints(),2);assert.deepEqual(o.saves,[2,12]);o.run('pausePlayback()');
});

test('Game over stops a batch early and saves the final completed position',()=>{
 const o=observer(100,4);o.run('startRoundPlayback(true)');o.step();o.step();o.step();
 assert.equal(o.round(),4);assert.deepEqual(o.saves,[4]);assert.equal(o.paints(),1);
 assert.equal(o.el('advanceRounds').disabled,true);assert.equal(o.el('nextRound').disabled,true);
 assert.equal(o.el('stripBusy').hidden,true);
});
