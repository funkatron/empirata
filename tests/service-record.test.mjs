import test from 'node:test';
import assert from 'node:assert/strict';
import {exportSave,importSave,makeCampaignMap,makeCloseQuartersLab} from '../dist/engine/index.js';
import {readRecord,RECORD_KEY,serviceRecordHtml,standing,warFor,withWar} from '../dist/ui/service-record.js';

// Manual p. 37 (Commanders) and p. 39 (a resumed game's new result overwrites the old one).
const campaign=(mode='user-vs-computer')=>makeCampaignMap('islands',11,mode,false,{algorithm:'organic-v1',density:'standard',aiPolicy:{kind:'classic-dos',grade:2}});
/** Give Blue and Red this many cities each and leave `neutral` more unowned; the rest of the map's cities go away. */
function holding(blue,red,neutral){
  const g=campaign(),owners=[...Array(blue).fill('blue'),...Array(red).fill('red'),...Array(neutral).fill(null)];
  g.cities=g.cities.slice(0,owners.length).map((city,i)=>({...city,owner:owners[i]}));
  return g;
}
test('a game counts once a side holds more cities than are neutral; the side with more cities wins',()=>{
  assert.equal(standing(holding(3,2,3),'blue'),null,'as many as are neutral is not more');
  assert.equal(standing(holding(4,2,3),'blue'),'won');
  assert.equal(standing(holding(4,2,3),'red'),'lost');
  assert.equal(standing(holding(2,4,3),'blue'),'lost');
  assert.equal(standing(holding(4,4,3),'blue'),null,'level');
});
test('a finished game has its result, however few cities were taken',()=>{
  const g=holding(1,0,8);g.units=g.units.filter(u=>u.owner==='blue');
  assert.equal(standing(g,'blue'),'won');
  const draw=holding(1,1,8);draw.roundLimit=1;draw.round=2;draw.units=[];
  assert.equal(standing(draw,'blue'),'draw');
});
test('only campaigns a person plays count',()=>{
  const won=holding(4,2,3);
  assert.deepEqual(warFor({...won,playId:'p1'},'blue'),{id:'p1:blue',opponent:'grade2',result:'won'});
  assert.equal(warFor({...won,scenario:'ai-vs-ai'},'blue'),null);
  const lab=makeCloseQuartersLab();lab.roundLimit=1;lab.round=2;
  assert.equal(warFor(lab,'blue'),null);
});
test('a resumed game replaces its earlier result; a full record drops the oldest war',()=>{
  const war=(id,result)=>({id,opponent:'grade1',result});
  assert.deepEqual(withWar([war('a','lost'),war('b','won')],war('a','won')),[war('b','won'),war('a','won')]);
  assert.deepEqual(withWar([war('a','lost'),war('b','won')],war('c','won'),2).map(w=>w.id),['b','c']);
});
test('a damaged or missing record reads as empty, and damaged wars are left out',()=>{
  const stored=text=>({getItem:key=>key===RECORD_KEY?text:null});
  assert.deepEqual(readRecord(stored(null)),[]);
  assert.deepEqual(readRecord(stored('{')),[]);
  assert.deepEqual(readRecord(stored('{"id":1}')),[]);
  const good={id:'a',opponent:'human',result:'draw'};
  assert.deepEqual(readRecord(stored(JSON.stringify([good,null,{id:'b',opponent:'cat',result:'won'}]))),[good]);
  assert.deepEqual(readRecord(null),[]);
});
test('the table has a row for each opponent met, and a total when there are several',()=>{
  const wars=[{id:'a',opponent:'grade1',result:'won'},{id:'b',opponent:'grade1',result:'lost'}];
  const numbers=html=>[...html.matchAll(/<tr><th scope="row">([^<]+)<\/th>((?:<td>\d+<\/td>)+)/g)].map(m=>[m[1],m[2].match(/\d+/g).map(Number)]);
  assert.deepEqual(numbers(serviceRecordHtml(wars)),[['Computer grade 1',[2,1,1,0]]]);
  assert.deepEqual(numbers(serviceRecordHtml([...wars,{id:'c',opponent:'human',result:'draw'}])).at(-1),['All',[3,1,1,1]]);
  assert.match(serviceRecordHtml([]),/No campaigns decided yet/);
});
test('a campaign keeps its id in a save; a damaged one is refused',()=>{
  const g={...campaign(),playId:'p1'};
  assert.equal(importSave(exportSave(g)).playId,'p1');
  assert.throws(()=>importSave(exportSave({...g,playId:7})),/Invalid game id/);
});
