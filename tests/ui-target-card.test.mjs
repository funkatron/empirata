import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DIRECTIONS,directionName,directionRingHtml,placeTargetCard,ringOffsets,ringRadius,targetCardHtml,turnsToReach} from '../dist/ui/target-card.js';

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/ui/main.ts',import.meta.url),'utf8');
const area={width:834,height:900,left:0,bottom:68};
const card={width:300,height:170};
const overlaps=(at,marker,tile)=>at.left<marker.x+tile/2&&at.left+card.width>marker.x-tile/2&&at.top<marker.y+tile/2&&at.top+card.height>marker.y-tile/2;
const inside=(at,a=area)=>at.left>=a.left+8&&at.left+card.width<=a.width-8&&at.top>=8&&at.top+card.height<=a.height-a.bottom-8;

test('the preview card is an overlay in the map holder with Confirm and Cancel',()=>{
  assert.match(html,/<div id="targetCard" class="target-card" role="group" aria-labelledby="targetCardHead" hidden>/);
  assert.match(html,/id="targetCard"[\s\S]*?<button id="orderConfirm" type="button" class="primary" data-icon="confirm" disabled>Confirm<\/button><button id="attackConfirm"[^>]*>Attack<\/button><button id="targetCancel" type="button" data-icon="close">Cancel<\/button>/);
  assert.match(html,/<p class="tc-hint prose" id="targetCardHint">Tap the marker again to confirm\. Tap elsewhere to move the target\.<\/p>/);
  assert.match(html,/<div id="directionRing" class="direction-ring" role="group" aria-label="Direction" hidden><\/div>/);
});

test('the card names the order, target, unit and turns',()=>{
  const out=targetCardHtml({label:'Move To',target:{x:42,y:27},unit:{name:'Blue 1st <Infantry>',kind:'army',owner:'blue',position:{x:37,y:38}},turns:1});
  assert.match(out.head,/<span class="tc-order">Move To<\/span>/);
  assert.match(out.head,/data-center="42,27"/);
  assert.match(out.head,/<span class="tc-eta">1 turn<\/span>/);
  assert.match(out.sub,/Blue 1st &lt;Infantry&gt;<\/span> from 37, 38/);
  assert.equal(out.confirmLabel,'Confirm Move To to 42, 27');
  const far=targetCardHtml({label:'Patrol',target:{x:1,y:2},unit:{name:'A',kind:'destroyer',owner:'blue',position:{x:0,y:0}},turns:4});
  assert.match(far.head,/4 turns/);
  assert.doesNotMatch(targetCardHtml({label:'Escort',target:{x:1,y:2},unit:{name:'A',kind:'destroyer',owner:'blue',position:{x:0,y:0}},turns:null}).head,/tc-eta/);
});

test('turns round up by the unit’s movement',()=>{
  assert.equal(turnsToReach(1,1),1);
  assert.equal(turnsToReach(11,1),11);
  assert.equal(turnsToReach(5,5),1);
  assert.equal(turnsToReach(6,5),2);
  assert.equal(turnsToReach(7,2),4);
  assert.equal(turnsToReach(0,2),null);
});

test('the card sits above the marker, else below, else beside, and never covers it',()=>{
  const tile=30;
  const mid=placeTargetCard({x:400,y:500},tile,area,card);
  assert.deepEqual(mid,{left:250,top:500-15-12-170});
  const top=placeTargetCard({x:400,y:60},tile,area,card);
  assert.equal(top.top,60+15+12,'below when there is no room above');
  for(const marker of [{x:10,y:10},{x:820,y:20},{x:15,y:820},{x:825,y:825},{x:400,y:400},{x:400,y:120},{x:400,y:700}]){
    const at=placeTargetCard(marker,tile,area,card);
    assert.ok(inside(at),`inside the map at ${marker.x},${marker.y}`);
    assert.ok(!overlaps(at,marker,tile),`clear of the marker at ${marker.x},${marker.y}`);
  }
});

test('short maps put the card beside the marker; the dock and status line stay clear',()=>{
  const short={width:700,height:330,left:0,bottom:68};
  const at=placeTargetCard({x:200,y:130},40,short,card);
  assert.ok(inside(at,short));
  assert.ok(!overlaps(at,{x:200,y:130},40));
  assert.ok(at.left>=200+20+12,'to the right of the marker');
  const docked={width:1194,height:700,left:340,bottom:68};
  const d=placeTargetCard({x:350,y:300},30,docked,card);
  assert.ok(d.left>=348,'never over the dock');
  const off=placeTargetCard({x:-500,y:2000},30,area,card);
  assert.ok(inside(off),'stays in view when the marker is off screen');
});

test('targeting holds End turn and the status line says other commands cancel',()=>{
  assert.match(main,/disabled=endTurnBlocked\|\|!!orderMode/);
  assert.match(main,/el\('nextRound'\)\.addEventListener\('click',\(\)=>\{\n  if\(orderMode\)return;/);
  assert.match(main,/Other commands cancel the\\u00a0preview\./);
});

test('the Go Direction ring is eight separate 44 px buttons, clockwise from north',()=>{
  assert.deepEqual(DIRECTIONS.map(d=>d.name),['North','Northeast','East','Southeast','South','Southwest','West','Northwest']);
  assert.equal(directionName(3,-2),'Northeast');
  assert.equal(directionName(0,5),'South');
  assert.equal(ringRadius(24),64);
  assert.equal(ringRadius(80),100);
  for(const tile of [12,24,48,96]){
    const at=ringOffsets(ringRadius(tile));
    assert.equal(at.length,8);
    for(let i=0;i<8;i++)for(let j=i+1;j<8;j++){
      const dx=Math.abs(at[i].x-at[j].x),dy=Math.abs(at[i].y-at[j].y);
      assert.ok(dx>=44||dy>=44,`buttons ${at[i].name} and ${at[j].name} do not overlap at ${tile} px squares`);
    }
    for(const d of at)assert.ok(Math.sign(d.x)===d.dx&&Math.sign(d.y)===d.dy,`${d.name} sits on its own side`);
  }
  const ring=directionRingHtml(64,{x:1,y:-1});
  assert.equal((ring.match(/<button type="button" class="dirb/g)||[]).length,8);
  assert.match(ring,/class="dirb on" data-dir="1,-1" aria-label="Northeast" aria-pressed="true" style="left:45px;top:-45px"/);
  assert.match(ring,/class="dirb" data-dir="0,-1" aria-label="North" aria-pressed="false" style="left:0px;top:-64px"/);
  assert.equal((directionRingHtml(64,null).match(/aria-pressed="true"/g)||[]).length,0);
});

test('Go Direction, Patrol and Escort each get their own card',()=>{
  const unit={name:'Blue 3rd Destroyer',kind:'destroyer',owner:'blue',position:{x:37,y:38}};
  const dir=targetCardHtml({kind:'go-direction',label:'Go Direction',target:{x:38,y:37},unit,turns:null});
  assert.match(dir.head,/<span class="tc-order">Go Direction<\/span>.*<span class="tc-value">Northeast<\/span>/);
  assert.equal(dir.confirmLabel,'Confirm Go Direction northeast');
  assert.match(dir.hint,/^Keeps moving that way every turn\./);
  assert.match(dir.sub,/Blue 3rd Destroyer<\/span> at 37,\u00a038/);
  const patrol=targetCardHtml({kind:'patrol',label:'Patrol',target:{x:45,y:30},unit,turns:null});
  assert.match(patrol.head,/data-center="37,38".*<span class="tc-to">to<\/span>.*data-center="45,30"/);
  assert.equal(patrol.confirmLabel,'Confirm Patrol from 37, 38 to 45, 30');
  assert.match(patrol.hint,/the near end is where the unit\u00a0stands\.$/);
  const escort=targetCardHtml({kind:'escort',label:'Escort',target:{x:40,y:38},unit,turns:null,escorted:{name:'Blue <Transport> 2',kind:'transport',owner:'blue'}});
  assert.match(escort.head,/Blue &lt;Transport&gt; 2<\/span>$/);
  assert.equal(escort.confirmLabel,'Confirm Escort of Blue <Transport> 2');
  assert.match(escort.hint,/Highlighted units can be escorted\./);
  assert.match(targetCardHtml({label:'Move To',target:{x:1,y:1},unit,turns:2}).hint,/^Tap the marker again to confirm\./);
});

test('the map wires the ring, the escort halo and the patrol near end',()=>{
  assert.match(main,/el\('directionRing'\)\.addEventListener\('click'/);
  assert.match(main,/for\(const u of escortCandidates\(unit\)\)drawCandidate\(u\.position\)/);
  assert.match(main,/view\.ownUnits\.filter\(u=>u\.id!==unit\.id&&!u\.aboard\)/,'same rule as setOrder: another friendly unit that is not aboard');
  assert.match(main,/'go-direction':'Choose a direction\. Other commands\\u00a0cancel\.'/);
  assert.match(main,/'patrol':'Choose the far end\. Other commands\\u00a0cancel\.'/);
  assert.match(main,/'escort':'Choose a unit to escort\. Other commands\\u00a0cancel\.'/);
});

test('Attack odds bands agree with simulated win rates from resolveCombat',async()=>{
  const {makeCloseQuartersLab,resolveCombat}=await import('../dist/engine/index.js');
  const {unitOdds,cityOdds,winChance,attackerHitChance,oddsBand}=await import('../dist/ui/attack-odds.js');
  const base=makeCloseQuartersLab();
  const pick=(o,sea)=>base.units.find(u=>u.owner===o&&!u.aboard&&(['army','fighter'].includes(u.kind))!==sea);
  const cases=[['army','army',0],['destroyer','submarine',0],['battleship','cruiser',4],['transport','destroyer',0],['submarine','battleship',0],['cruiser','destroyer',5]];
  const N=1000;
  for(const [ak,dk,ad] of cases){
    const sea=ak!=='army',blue=pick('blue',sea),red=pick('red',sea);
    let wins=0;
    for(let s=0;s<N;s++){
      const g=structuredClone(base);
      const a=g.units.find(u=>u.id===blue.id),d=g.units.find(u=>u.id===red.id);
      a.kind=ak;a.damage=ad;d.kind=dk;d.damage=0;g.rng={seed:s*7919+13,draws:0};
      if(resolveCombat(g,a.id,d.id).units.some(u=>u.id===a.id))wins++;
    }
    const rate=wins/N,odds=unitOdds({kind:ak,damage:ad,efficiency:50},{kind:dk,damage:0,efficiency:50});
    assert.ok(Math.abs(rate-odds.win)<0.05,`${ak} vs ${dk}: simulated ${rate.toFixed(3)}, computed ${odds.win.toFixed(3)}`);
    // Away from a band edge the simulated rate falls in the same band.
    if(Math.abs(odds.win-.4)>.05&&Math.abs(odds.win-.6)>.05)assert.equal(oddsBand(rate),odds.band,`${ak} vs ${dk}: band`);
  }
  assert.equal(attackerHitChance(100),16400/32768,"163 full cycles of 200, plus 100 of the last 168");
  assert.equal(winChance(.5,1,1),.5);
  assert.equal(cityOdds(50).band,'Even');
  assert.ok(cityOdds(50).win>.5&&cityOdds(50).win<.52,'51 of every 100 remainders capture');
});

test('Attack card: target, odds, both sides, final; unknown enemy damage reads "up to"',async()=>{
  const {attackCardHtml}=await import('../dist/ui/target-card.js');
  const card=attackCardHtml({target:{x:38,y:38},targetHtml:'<b class="pl pl-red">Red</b> destroyer',band:'Unlikely',
    yours:{label:'Yours',kind:'submarine',owner:'blue',strength:2,of:2,hitsFor:3,known:true},
    theirs:{label:'Red destroyer',kind:'destroyer',owner:'red',strength:3,of:3,hitsFor:1,known:false}});
  assert.match(card.head,/tc-attack">Attack<\/span>.*Red<\/b> destroyer.*data-center="38,38"/);
  assert.equal(card.odds,'<b>Odds:</b> Unlikely');
  assert.match(card.sides,/Yours<\/span><span>Strength 2 of 2<\/span><span class="tc-muted">Hits for 3/);
  assert.match(card.sides,/Red destroyer<\/span><span>Strength up to 3 of 3<\/span>/);
  assert.equal(card.note,'Combat is final once you confirm. The loser is destroyed. The odds assume the enemy is undamaged.');
  const seen=attackCardHtml({target:{x:38,y:38},targetHtml:'Red cruiser',band:'Even',seenHits:2,
    yours:{label:'Yours',kind:'destroyer',owner:'blue',strength:3,of:3,hitsFor:1,known:true},
    theirs:{label:'Red cruiser',kind:'cruiser',owner:'red',strength:6,of:8,hitsFor:1,known:false}});
  assert.match(seen.sides,/Red cruiser<\/span><span>Strength up to 6 of 8<\/span>/);
  assert.equal(seen.note,'Combat is final once you confirm. The loser is destroyed. The odds count the 2 hits you saw it take; it may have more.');
  assert.match(attackCardHtml({target:{x:1,y:1},targetHtml:'x',band:'Even',seenHits:1,yours:seen&&{label:'Yours',kind:'army',owner:'blue',strength:1,of:1,hitsFor:1,known:true},
    theirs:{label:'Red cruiser',kind:'cruiser',owner:'red',strength:7,of:8,hitsFor:1,known:false}}).note,/the 1 hit you saw it take;/);
  const city=attackCardHtml({target:{x:1,y:2},targetHtml:'Neutral city',band:'Even',city:true});
  assert.equal(city.sides,'');
  assert.match(city.note,/If the roll fails, the army is lost/);
  assert.match(html,/<button id="attackConfirm" type="button" class="attack" data-icon="attack" hidden>Attack<\/button>/);
  assert.match(main,/an enemy beside the unit opens the Attack preview first\.\n      if\(attackTargets\(view,unit\)\.some\(t=>t\.at\.x===pos\.x&&t\.at\.y===pos\.y\)\)\{startOrderMode\('attack',unit\.id,pos\);return;\}/);
});
