import test from 'node:test';
import assert from 'node:assert/strict';
import * as engine from '../dist/engine/index.js';
import {attackTargets,coordinateChip,ownerName,selectedUnitBlock,spectatorUnitBlock} from '../dist/ui/inspector-panel.js';

// Close Quarters: u1 army at 9,25 beside Red army u3 (10,25) and neutral Oakridge (10,24);
// u2 destroyer at 7,25 beside Red submarine u6 (6,25); u9 carrier at 4,26 with nothing beside it.
const game=engine.makeCloseQuartersLab();
const view=engine.getPlayerView(game,'blue');
const own=id=>view.ownUnits.find(u=>u.id===id);
const orderIds=['moveToButton','sentryButton','skipButton','homeButton','directionButton','patrolButton','escortButton','randomButton','clearButton'];

test('Selection (unit) shows a portrait banner, a meta line with a coordinate chip, and readouts without boxes',()=>{
  const html=selectedUnitBlock(view,own('u2'));
  assert.match(html,/<div class="sel-banner"><span class="unit-portrait portrait-destroyer faction-blue"[^>]*><\/span>\s*<h3 class="selection-title">BNS Spruance \(DD-2\)<\/h3><\/div>/);
  assert.match(html,/<div class="meta"><span><b class="pl pl-blue">Blue<\/b> · Destroyer · Awaiting orders<\/span><button type="button" class="xy" data-center="7,25" aria-label="Center on 7, 25"/);
  assert.match(html,/<div class="kv"><span>Moves left<\/span><b>3 of 3<\/b><\/div><div class="kv"><span>Damage<\/span><b>0 of 3<\/b><\/div>/);
  assert.ok(!html.includes('class="datum"'),'values are readouts, not boxes');
});

test('Order grids keep their order buttons, icon over label, four to a row, with Clear beside the second label',()=>{
  const html=selectedUnitBlock(view,own('u1'));
  const grids=[...html.matchAll(/<div class="order-grid">([\s\S]*?)<\/div>/g)].map(m=>m[1]);
  assert.equal(grids.length,2);
  const ids=grids.flatMap(grid=>[...grid.matchAll(/id="(\w+)"/g)].map(m=>m[1]));
  assert.deepEqual(ids,orderIds.filter(id=>id!=='clearButton'));
  // Four columns (styles.css .order-grid), one row each. Clear sits at the end of the Other orders label line.
  assert.deepEqual(grids.map(grid=>(grid.match(/<button /g)??[]).length),[4,4]);
  assert.match(html,/id="directionButton" class="vb" aria-pressed="false"><svg[^>]*>[\s\S]*?<\/svg><span>Direction<\/span>/);
  assert.match(html,/<p class="grp">Orders<\/p>[\s\S]*<div class="grp-line"><p class="grp">Other orders<\/p><button type="button" id="clearButton" class="grp-action"><svg[^>]*>[\s\S]*?<\/svg><span>Clear<\/span><\/button><\/div>/);
});

test('Combat sits apart with one Attack per visible target beside the unit',()=>{
  const army=selectedUnitBlock(view,own('u1'));
  assert.match(army,/<hr class="sel-rule"\/><p class="grp grp-combat">Combat<\/p>/);
  const attacks=[...army.matchAll(/data-attack="(\d+,\d+)"/g)].map(m=>m[1]);
  assert.deepEqual(attacks.sort(),['10,24','10,25'],'the Red army and the neutral city');
  assert.match(army,/Attack <b class="pl pl-red">Red<\/b> army · 10, 25/);
  assert.match(army,/Attack <b class="pl pl-neutral">Neutral<\/b> city Oakridge · 10, 24/);
  assert.match(army,/<p class="hint">Combat is final and cannot be undone.<\/p>/);
  // Only armies attack cities: the destroyer is offered the submarine alone.
  assert.deepEqual(attackTargets(view,own('u2')).map(t=>`${t.at.x},${t.at.y}`),['6,25']);
  // Nothing beside the carrier: no Combat group at all.
  const carrier=selectedUnitBlock(view,own('u9'));
  assert.ok(!carrier.includes('grp-combat')&&!carrier.includes('data-attack'));
});
test('An army aboard a transport can attack what stands on land beside it, while it has a move left',()=>{
  // The Red army (10,25) and neutral Oakridge (10,24) are on land; the Red submarine is at sea.
  const army=extra=>({...own('u1'),aboard:'ship',...extra});
  const targets=unit=>attackTargets(view,unit).map(t=>`${t.at.x},${t.at.y}`).sort();
  assert.deepEqual(targets(army({})),['10,24','10,25']);
  assert.deepEqual(targets(army({spent:1})),[]);
  assert.deepEqual(targets(army({position:{x:7,y:25}})),[],'a ship is out of reach');
});


test('An attack is offered exactly when the engine carries it out',()=>{
  const base=engine.makeCloseQuartersLab();
  const orders=[{kind:'none'},{kind:'sentry'},{kind:'load-ship'},{kind:'move-to',destination:{x:5,y:5}}];
  let offered=0,refused=0;
  for(const kind of engine.UNIT_TYPES)for(const enemyKind of engine.UNIT_TYPES)for(const terrain of ['land','sea'])for(const spent of ['none','all'])for(const order of orders){
    // Armies stand on land and ships at sea; a fighter can be over either.
    if(engine.STATS[enemyKind].domain===(terrain==='land'?'sea':'land'))continue;
    // One Blue unit beside one Red unit, on open squares away from every city.
    const g=structuredClone(base);
    g.cities=g.cities.filter(city=>city.owner);
    const at={x:20,y:25},to={x:21,y:25};
    g.cities.forEach((city,i)=>{city.position={x:2+i*3,y:2};});
    g.units=[['mine','blue',kind,at],['theirs','red',enemyKind,to]].map(([id,owner,type,position])=>
      ({id,owner,kind:type,position,damage:0,spent:0,fuel:type==='fighter'?20:null,order:{kind:'none'},aboard:null}));
    g.tiles[to.y*g.width+to.x]=terrain;
    g.tiles[at.y*g.width+at.x]=engine.STATS[kind].domain==='sea'?'sea':'land';
    const mine=g.units[0];
    mine.order=order;
    if(spent==='all')mine.spent=engine.movementAllowance(mine);
    engine.updateAllKnowledge(g);
    const now=engine.getPlayerView(g,'blue');
    if(!now.enemies.some(enemy=>!enemy.stale))continue;
    let legal=true;
    try{engine.moveUnit(g,'mine',to);}catch{legal=false;}
    const shown=attackTargets(now,now.ownUnits.find(u=>u.id==='mine')).length>0;
    assert.equal(shown,legal,`${kind} against ${enemyKind} on ${terrain}, moves used: ${spent}, order ${order.kind}`);
    if(legal)offered++;else refused++;
  }
  assert.ok(offered>20&&refused>20,`both answers were tried (${offered} offered, ${refused} refused)`);
});
test('An army with no moves left is not offered the city beside it',()=>{
  const spent=selectedUnitBlock(view,{...own('u1'),spent:1});
  assert.ok(!spent.includes('grp-combat')&&!spent.includes('data-attack'));
  assert.deepEqual(attackTargets(view,{...own('u1'),order:{kind:'sentry'}}),[]);
});

test('Panels carry no explanatory notes; the spectator view has values and no controls',()=>{
  assert.ok(!selectedUnitBlock(view,own('u2')).includes('Tap a neighbouring square'));
  const spectator=spectatorUnitBlock(view,own('u2'));
  assert.ok(!/<button/.test(spectator),'spectators get no controls');
  assert.match(spectator,/<div class="kv"><span>Moves left<\/span>/);
});

test('Coordinate chips and owner names',()=>{
  assert.match(coordinateChip({x:3,y:41}),/^<button type="button" class="xy" data-center="3,41" aria-label="Center on 3, 41" title="Center on 3, 41"><svg[\s\S]*<\/svg>3, 41<\/button>$/);
  assert.equal(ownerName('red'),'<b class="pl pl-red">Red</b>');
  assert.equal(ownerName(null),'<b class="pl pl-neutral">Neutral</b>');
});

// Close Quarters home port: c-blue (Port Victoria) at 8,25 is coastal. An inland copy sits at 10,23.
import {selectedCityBlock,spectatorCityBlock} from '../dist/ui/inspector-panel.js';
const port=()=>({...game.cities.find(c=>c.id==='c-blue'),production:'army',progress:3,firstCycle:false});

test('Selection (city) shows what it builds with a progress bar, and a production grid of tiles',()=>{
  const html=selectedCityBlock(game,port());
  assert.match(html,/<h3 class="selection-title">Port Victoria<\/h3>/);
  assert.match(html,/<div class="meta"><span><b class="pl pl-blue">Blue<\/b> · Port city<\/span><button type="button" class="xy" data-center="8,25"/);
  assert.match(html,/<p class="grp">Producing<\/p><div class="prog"><div class="prog-line"><svg[\s\S]*?<\/svg><b>Army<\/b><span>3 of 5 turns<\/span><\/div>/);
  assert.match(html,/role="progressbar" aria-label="Army progress" aria-valuemin="0" aria-valuemax="5" aria-valuenow="3"><i style="width:60%"><\/i>/);
  const tiles=[...html.matchAll(/<button type="button" class="tile[^"]*" data-produce="(\w+)"([^>]*)>[\s\S]*?<small>([^<]+)<\/small><\/button>/g)].map(m=>({kind:m[1],attrs:m[2],note:m[3]}));
  assert.deepEqual(tiles.map(t=>t.kind),engine.UNIT_TYPES);
  assert.deepEqual(tiles.find(t=>t.kind==='army'),{kind:'army',attrs:' aria-pressed="true"',note:'2 left'});
  assert.equal(tiles.find(t=>t.kind==='fighter').note,`${engine.requiredProductionTurns('fighter',true)} turns`,'a switch restarts on the first cycle');
  assert.ok(tiles.every(t=>!t.attrs.includes('disabled')),'a port builds everything');
  assert.match(html,/Undo brings it back until you end the turn or fight\./);
  assert.ok(!html.includes('class="callout"'),'no callout without a discarded switch');
});

test('Inland cities disable ships with a reason; nothing chosen says so',()=>{
  const inland={id:'inland-test',position:{x:10,y:23},owner:'blue',production:null,progress:0,firstCycle:true};
  assert.equal(engine.isCoastal(game,inland.position),false,'fixture square is inland');
  const html=selectedCityBlock(game,inland);
  assert.match(html,/· Inland city<\/span>/);
  assert.match(html,/<b>Nothing yet<\/b>/);
  assert.ok(!html.includes('role="progressbar"'));
  for(const kind of engine.UNIT_TYPES){
    const sea=engine.STATS[kind].domain==='sea';
    const tile=html.match(new RegExp(`<button type="button" class="tile" data-produce="${kind}"([^>]*)>[\\s\\S]*?<small>([^<]+)</small>`));
    assert.ok(tile,kind);
    assert.equal(tile[1].includes(`disabled aria-label="${engine.STATS[kind].name}: coastal cities only"`),sea,kind);
    if(sea)assert.equal(tile[2],'Coastal only');
  }
  assert.match(html,/Ships need a coastal city\./);
});

test('A switch that discarded progress is named beside Undo',()=>{
  const city={...port(),production:'fighter',progress:0,firstCycle:true};
  const html=selectedCityBlock(game,city,{discarded:{kind:'army',progress:3,turns:5}});
  assert.match(html,/<div class="callout" role="status"><span>Army progress discarded \(3 of 5 turns\)\.<\/span><button type="button" id="productionUndo"><svg/);
  const live=selectedCityBlock(game,city,{discarded:{kind:'army',progress:3,turns:5},undoAvailable:false});
  assert.match(live,/id="productionUndo" disabled>/);
  assert.ok(!live.includes('Undo brings it back'),'no Undo promise where Undo is unavailable');
});

test('Spectators see what a city builds and no production controls',()=>{
  const html=spectatorCityBlock(game,port());
  assert.match(html,/<b>Army<\/b><span>3 of 5 turns<\/span>/);
  assert.ok(!/<button/.test(html));
});

test('Cargo shows every space of the hold: full, empty, and closed by damage',()=>{
  // A transport with one hit holds 4 of its 6 armies; give it 3 aboard.
  const ship={...own('u9'),id:'t1',kind:'transport',damage:1,aboard:undefined};
  const armies=['a1','a2','a3'].map(id=>({...own('u1'),id,aboard:'t1'}));
  const html=selectedUnitBlock({...view,ownUnits:[...view.ownUnits,ship,...armies]},ship);
  assert.match(html,/<p class="grp">Cargo · 3 of 4<\/p>/);
  assert.match(html,/<div class="slots" style="--slots:6" role="img" aria-label="3 armies aboard; 2 spaces out of use until repaired">/);
  assert.equal((html.match(/class="slot full"/g)??[]).length,3);
  assert.equal((html.match(/class="slot"/g)??[]).length,1);
  assert.equal((html.match(/class="slot lost"/g)??[]).length,2);
  assert.match(html,/Each hit of damage closes two spaces \(striped\)/);
  // Cargo names are links that select the unit; Load and Unload are order buttons.
  assert.equal((html.match(/<button type="button" class="cargoButton nm" data-cargo="a\d" aria-label="Select [^"]+"><svg/g)??[]).length,3);
  assert.match(html,/id="loadShipButton" class="vb"><svg[\s\S]*?<span>Load<\/span>[\s\S]*id="unloadShipButton" class="vb"><svg[\s\S]*?<span>Unload<\/span>/);
  assert.match(html,/so you can land each one/);
  assert.ok(!/<span>Cargo<\/span>/.test(html),'cargo count is in the group label, not a readout');
  // Full when every open space is taken.
  const four=[...armies,{...own('u1'),id:'a4',aboard:'t1'}];
  assert.match(selectedUnitBlock({...view,ownUnits:[...view.ownUnits,ship,...four]},ship),/Cargo · 4 of 4 · Full<\/p>[\s\S]*aria-label="4 armies aboard; full; 2 spaces/);
});

test('An undamaged carrier with nothing aboard shows eight empty spaces and no cargo list',()=>{
  const html=selectedUnitBlock(view,own('u9'));
  assert.match(html,/<p class="grp">Cargo · 0 of 8<\/p>/);
  assert.equal((html.match(/class="slot"/g)??[]).length,8);
  assert.ok(!html.includes('class="slot lost"')&&!html.includes('<ul class="cargo">'));
  assert.match(html,/closes one space[\s\S]*so you can launch each one/);
});
