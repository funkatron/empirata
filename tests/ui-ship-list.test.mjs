import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRulesLab,getPlayerView} from '../dist/engine/index.js';
import {shipListHtml} from '../dist/ui/ship-list.js';
import {productionFigure} from '../dist/ui/production-map.js';

// Manual p. 50 (Ship Report) and p. 47 (Production Map).
const game=makeRulesLab(),view=getPlayerView(game,'blue');
const ship=(id,kind,damage,position)=>({...view.ownUnits.find(u=>u.kind==='destroyer'),id,kind,damage,position});

test('the ship list has every ship with type, damage and place, the most damaged first, and no other unit',()=>{
  const html=shipListHtml({ownUnits:[...view.ownUnits,ship('u8','battleship',2,{x:4,y:4}),ship('u9','transport',1,{x:5,y:6})]});
  assert.match(html,/Your ships · 3/);
  assert.deepEqual([...html.matchAll(/data-ship="(\w+)"/g)].map(m=>m[1]),['u9','u8','u2']);
  assert.match(html,/Transport · damage 1\u00a0of\u00a03/);
  assert.match(html,/data-center="5,6"/);
});
test('without ships the list says so',()=>{
  assert.match(shipListHtml({ownUnits:view.ownUnits.filter(u=>u.kind==='army')}),/Your ships · 0[\s\S]*No ships/);
});
test('the production map shows a city as its unit with the turns left, first or repeat; an idle city has no figure',()=>{
  const city={...game.cities.find(c=>c.owner==='blue'),production:'fighter',progress:3,firstCycle:true};
  assert.equal(productionFigure(city).kind,'fighter');
  assert.equal(productionFigure(city).label,'9');
  assert.equal(productionFigure({...city,firstCycle:false}).label,'7');
  assert.equal(productionFigure({...city,production:null}),null);
});
