import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceLabRound,exportSave,getPlayerView,importSave,makeCampaignMap,sideStats,unitTallies,UNIT_TYPES,warFacts} from '../dist/engine/index.js';
import {exploredPercent,warReportHtml,warReportRow} from '../dist/ui/war-report.js';

// Manual p. 51 (War Report, figure 15).
const report=(g,side)=>warReportHtml(getPlayerView(g,side),warFacts(g,side));
let played;
/** A watched campaign in which both sides have lost and destroyed units. Each caller gets a copy. */
function game(){
  if(!played){
    played=makeCampaignMap('continents',17,'ai-vs-ai',false,{algorithm:'organic-v1',aiPolicy:{kind:'classic-dos',grade:2}});
    while(played.round<140)played=advanceLabRound(played);
  }
  return structuredClone(played);
}
const sum=tally=>Object.values(tally).reduce((a,b)=>a+b,0);

test('losses and kills by type add up to the match totals',()=>{
  const g=game();
  for(const side of ['blue','red']){
    const tallies=unitTallies(g,side),totals=sideStats(g,side);
    assert.ok(totals.unitsLost>0,side);
    assert.equal(sum(tallies.lost),totals.unitsLost,side);
    assert.equal(sum(tallies.destroyed),totals.unitsDestroyed,side);
    assert.equal(tallies.since,1,side);
  }
});
test('counts by type survive a save; damaged ones are refused',()=>{
  const g=game();
  assert.deepEqual(importSave(exportSave(g)).stats,g.stats);
  for(const damage of [s=>{s.byType.sides.blue.lost.army=-1;},s=>{s.byType.sides.blue.lost.tank=1;},s=>{s.byType.since=0;},s=>{delete s.byType.sides.red.lost;}]){
    const save=game();damage(save.stats);
    assert.throws(()=>importSave(exportSave(save)),/statistics/);
  }
});
test('a save from before counts by type says from which round it counts',()=>{
  const g=game();delete g.stats.byType;
  const loaded=importSave(exportSave(g));
  assert.equal(unitTallies(loaded,'blue').since,loaded.round);
  const html=report(loaded,'blue');
  assert.match(html,new RegExp(`since round ${loaded.round}`));
  assert.doesNotMatch(report(game(),'blue'),/since round/);
});
test('each row counts the cities building a type, the turns to the first, and the units in service',()=>{
  const g=game(),view=getPlayerView(g,'blue'),war=warFacts(g,'blue');
  const rows=UNIT_TYPES.map(kind=>warReportRow(view,war,kind));
  assert.equal(rows.reduce((n,row)=>n+row.building,0),view.ownCities.filter(c=>c.production).length);
  assert.equal(rows.reduce((n,row)=>n+row.serving,0),view.ownUnits.length);
  const idle={...view,ownCities:[]};
  assert.equal(warReportRow(idle,war,'army').soonest,null);
  const city={...view.ownCities[0],production:'army',progress:2,firstCycle:true};
  const later={...city,progress:0};
  assert.equal(warReportRow({...view,ownCities:[city,later]},war,'army').soonest,4,'an army takes 6 turns at first');
});
test('the report holds nothing about the other side: only how many cities the world has',()=>{
  const g=game(),before=report(g,'blue');
  assert.match(before,new RegExp(`of ${g.cities.length}<`));
  const hidden=game();
  hidden.units=hidden.units.filter(u=>u.owner!=='red');
  hidden.stats.byType.sides.red={lost:{},destroyed:{}};
  assert.equal(report(hidden,'blue'),before);
});
test('explored is rounded down, so 100% means every square',()=>{
  const cells=Array.from({length:1000},(_,i)=>({terrain:i?'sea':null}));
  assert.equal(exploredPercent({cells}),99);
  assert.equal(exploredPercent({cells:cells.slice(1)}),100);
});
