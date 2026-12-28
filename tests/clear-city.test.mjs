import test from 'node:test';
import assert from 'node:assert/strict';
import {getPlayerView,makeRulesLab,orderGroup,updateAllKnowledge} from '../dist/engine/index.js';
import {selectedCityBlock,unitsInCity} from '../dist/ui/inspector-panel.js';

// Manual p. 36 (Clear Orders): on a city, every unit in the city has its orders cleared.
const get=(g,id)=>g.units.find(u=>u.id===id);
/** Blue's port with two sentries, an idle army, a loading transport with one army aboard, and a sentry outside. */
function port(){
  const g=makeRulesLab(),army=get(g,'u1'),ship=get(g,'u2'),city=g.cities.find(c=>c.owner==='blue');
  const at=(unit,id,slot,extra={})=>({...structuredClone(unit),id,dosSlot:slot,position:{...city.position},...extra});
  const sentry={order:{kind:'sentry'}};
  g.units=[at(army,'s1',0,sentry),at(army,'s2',1,sentry),at(army,'idle',2),
    at(ship,'ship',3,{kind:'transport',order:{kind:'load-ship'}}),at(army,'cargo',4,{aboard:'ship',...sentry}),
    at(army,'outside',5,{position:{x:city.position.x-1,y:city.position.y},...sentry})];
  updateAllKnowledge(g);
  return {g,city};
}
const line=html=>/<button[^>]*id="clearCityButton"[^>]*>/.exec(html)?.[0]??null;

test('Clear on a city reaches every unit standing in it, and no other',()=>{
  const {g,city}=port();
  const ids=unitsInCity(getPlayerView(g,'blue').ownUnits,city).map(u=>u.id);
  const cleared=orderGroup(g,ids,{kind:'none'}).game;
  for(const id of ['s1','s2','idle','ship'])assert.equal(get(cleared,id).order.kind,'none',id);
  assert.equal(get(cleared,'cargo').order.kind,'sentry','units aboard follow their ship');
  assert.equal(get(cleared,'outside').order.kind,'sentry');
});
test('the city panel counts its units and offers Clear while one has an order',()=>{
  const {g,city}=port(),units=unitsInCity(getPlayerView(g,'blue').ownUnits,city);
  const html=selectedCityBlock(g,city,{units});
  assert.match(html,/On orders · 3 of 4/);
  assert.doesNotMatch(line(html),/ disabled/);
  assert.match(line(selectedCityBlock(g,city,{units:units.filter(u=>u.id==='idle')})),/ disabled/);
});
test('an empty city shows no line about units',()=>{
  const {g,city}=port();
  assert.equal(line(selectedCityBlock(g,city,{units:[]})),null);
});
