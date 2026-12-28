// Rev 7 layout smoke (plan step 5.1): the header and bottom bar fit every width
// without wrapping or overflow, and their controls keep fixed places across states.
// Floating panels (step 1.4) stay inside the map, above the status line, and never move each other.
// From 1024 px, Overview and Reports dock at the left (step 1.5); the map keeps its world centre and zoom.
// German (L5) runs the same checks at a few widths: its labels run 30–40% longer than English.
// Run after `npm run build`. Engines: EMPIRATA_LAYOUT_ENGINES=chromium,webkit (default both).
// Languages: EMPIRATA_LAYOUT_LOCALES=en,de (default both).
import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {serve} from './serve.mjs';
import {openLab,skipFirstVisit} from './browser.mjs';
import {catalogFor} from '../dist/i18n/catalog.js';
import {formatMessage} from '../dist/i18n/format.js';

const playwright=await import(process.env.EMPIRATA_PLAYWRIGHT_MODULE??'playwright');
const engines=(process.env.EMPIRATA_LAYOUT_ENGINES??'chromium,webkit').split(',').map(s=>s.trim()).filter(Boolean);
// Plan widths, plus both sides of the bottom bar's one-row breakpoint (820 px).
const VIEWPORTS=[[320,640],[390,844],[600,900],[819,1000],[820,1000],[834,1194],[1194,834],[1440,900]];
const TAP=44;
const locales=(process.env.EMPIRATA_LAYOUT_LOCALES??'en,de').split(',').map(s=>s.trim()).filter(Boolean);
// Other languages: the narrowest phone, the bottom bar's breakpoint, a tablet, and the docked desktop.
const LOCALE_VIEWPORTS=[[320,640],[820,1000],[834,1194],[1440,900]];
/** Interface text as the page shows it in `locale`, so assertions follow the catalog rather than pin copy. */
const say=(locale,group,key,values={})=>formatMessage(locale,catalogFor(locale)[group][key],values);
const esc=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

/** Boxes and fit facts for every visible control in the header and bottom bar. */
function measure(page){
  return page.evaluate(()=>{
    const visible=el=>{const s=getComputedStyle(el);return s.visibility!=='hidden'&&s.display!=='none'&&el.getClientRects().length>0;};
    const box=el=>{const r=el.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)};};
    const controls=[...document.querySelectorAll('.topbar button, .topbar .slot-state, .bottombar button, .panel-head button, .dock-head button')].filter(visible);
    return {
      viewport:{w:innerWidth,h:innerHeight},
      docWidth:document.documentElement.scrollWidth,
      controls:controls.map(el=>({id:el.id||el.className,row:el.closest('.bb-row')?.className??el.closest('.panel')?.id??(el.closest('.dock-head')?'dock':'topbar'),...box(el),clipped:el.scrollWidth>el.clientWidth+1})),
      // Slots compared across states: they never move, whatever fills them.
      slots:Object.fromEntries(['.brand','#gameMenu','#helpButton','.turn-slot','.bottombar','#fitWorld','#zoomOut','#zoomIn','#recenter','#undoButton','#nextUnit','#toggleSelection','#toggleReports','#toggleOverview']
        .map(sel=>[sel,box(document.querySelector(sel))])),
      cards:Object.fromEntries(['#overviewCard','#selectionCard','#reportsCard'].map(sel=>[sel,box(document.querySelector(sel))])),
      // The status line keeps its bottom edge and width in every state; only its height may grow (two lines, buttons).
      statusEdge:(()=>{const r=document.querySelector('#statusLine').getBoundingClientRect();return {left:Math.round(r.left),right:Math.round(r.right),bottom:Math.round(r.bottom)};})(),
      statusShows:['mapBusy','orderBanner','statusMessage'].filter(id=>!document.getElementById(id).hidden),
      // Panels: open ones are visible, inside the map and above the status line; the fade shows only when more is below.
      // Docked panels sit in the column left of the map instead of over it.
      docked:document.body.classList.contains('docked'),
      dock:box(document.querySelector('.dock-head')),
      panels:Object.fromEntries([...document.querySelectorAll('.panels .panel')].map(panel=>{
        const r=panel.getBoundingClientRect(),m=document.querySelector('#map').getBoundingClientRect(),s=document.querySelector('#statusLine').getBoundingClientRect();
        const h=document.querySelector('.canvas-holder').getBoundingClientRect();
        const body=panel.querySelector('.panel-body');
        const dockedHere=document.body.classList.contains('docked')&&panel.id!=='selectionCard';
        const inMap=dockedHere?r.left>=h.left&&r.right<=m.left+1&&r.top>=h.top&&r.bottom<=h.bottom:r.left>=m.left&&r.right<=m.right&&r.top>=m.top&&r.bottom<=m.bottom;
        const overlapsStatus=r.left<s.right&&r.right>s.left&&r.top<s.bottom&&r.bottom>s.top;
        return [panel.id,{shown:visible(panel),inMap,aboveStatus:!overlapsStatus,
          scrolls:body.scrollHeight>body.clientHeight+1,fadeBelow:panel.classList.contains('more-below')&&body.scrollTop+body.clientHeight<body.scrollHeight-1}];
      })),
      // Selection order buttons: icon over label, never clipped, never under the tap size.
      orderButtons:[...document.querySelectorAll('#inspector .order-grid .vb, #inspector .attack')].filter(visible).map(el=>({id:el.id||el.className,...box(el),
        // The label itself, too: an ellipsis inside the button hides text without overflowing the button.
        clipped:[el,...el.children].some(node=>node.scrollWidth>node.clientWidth+1)})),
      mapWidth:Math.round(document.querySelector('#map').getBoundingClientRect().width),
      // While targeting, docked panels stay; the dock rule still holds.
      dockKept:document.body.classList.contains('docked')&&!document.querySelector('#orderBanner').hidden,
      camera:window.empirataMapPaintProbe.camera(),
      statusInMap:(()=>{const s=document.querySelector('#statusLine').getBoundingClientRect(),m=document.querySelector('#map').getBoundingClientRect();return s.left>=m.left&&s.right<=m.right&&s.bottom<=m.bottom&&s.top>=m.top;})(),
      strip:(()=>{const el=document.querySelector('.strip');return {overflow:el.scrollWidth>el.clientWidth+1,height:Math.round(el.getBoundingClientRect().height)};})(),
    };
  });
}

/** Measure once layout has settled: late portraits and report text can still resize cards just after load. */
async function settled(page){
  let last=JSON.stringify(await measure(page));
  for(let i=0;i<20;i++){
    await page.waitForTimeout(150);
    const next=await measure(page);
    if(JSON.stringify(next)===last)return next;
    last=JSON.stringify(next);
  }
  return JSON.parse(last);
}

function assertFits(m,label){
  assert.ok(m.docWidth<=m.viewport.w,`${label}: page is ${m.docWidth}px wide in a ${m.viewport.w}px viewport`);
  assert.ok(!m.strip.overflow,`${label}: status strip overflows`);
  assert.equal(m.strip.height,32,`${label}: status strip is ${m.strip.height}px tall, so it wrapped`);
  assert.ok(m.statusInMap,`${label}: status line leaves the map`);
  assert.ok(m.statusShows.length<=1,`${label}: status line shows ${m.statusShows.join(' and ')} at once`);
  assert.equal(m.docked,m.viewport.w>=1024&&(m.panels.overviewCard.shown||m.panels.reportsCard.shown||m.dockKept),`${label}: dock rule`);
  assert.equal(m.mapWidth,m.viewport.w-(m.docked?288:0),`${label}: the map does not fill the width beside the dock`);
  for(const [id,p] of Object.entries(m.panels)){
    if(!p.shown)continue;
    assert.ok(p.inMap,`${label} ${id}: panel leaves the map`);
    assert.ok(p.aboveStatus,`${label} ${id}: panel covers the status line`);
    assert.equal(p.fadeBelow,p.scrolls,`${label} ${id}: fade ${p.fadeBelow?'shown':'missing'} though content ${p.scrolls?'scrolls':'fits'}`);
  }
  for(const b of m.orderButtons){
    assert.ok(b.w>=TAP&&b.h>=TAP&&b.w>=b.h,`${label} ${b.id}: ${b.w}×${b.h} is under the tap size or narrower than tall`);
    // Order buttons keep one line. An attack button's label may wrap to two lines, which still fit the 44 px button.
    assert.ok(b.h<=48,`${label} ${b.id}: ${b.h}px tall, so its label ${b.id==='attack'?'needs more than two lines':'wrapped'}`);
    assert.ok(!b.clipped,`${label} ${b.id}: label is clipped`);
  }
  for(const c of m.controls){
    const where=`${label} ${c.id}`;
    assert.ok(c.x>=0&&c.x+c.w<=m.viewport.w,`${where}: outside the viewport horizontally (${c.x}+${c.w})`);
    assert.ok(c.y>=0&&c.y+c.h<=m.viewport.h,`${where}: outside the viewport vertically (${c.y}+${c.h})`);
    assert.ok(c.h>=TAP&&c.w>=TAP,`${where}: ${c.w}×${c.h} is under the ${TAP}px tap size`);
    assert.ok(c.w>=c.h,`${where}: narrower than tall (${c.w}×${c.h})`);
    assert.ok(c.h<=48,`${where}: ${c.h}px tall, so its label wrapped`);
    assert.ok(!c.clipped,`${where}: label is clipped`);
  }
  // Controls never wrap: every control in a row shares one line.
  const rows=Map.groupBy(m.controls,c=>c.row.includes('bb-row')&&m.viewport.w>=820?'bar':c.row);
  for(const [row,items] of rows){
    const mids=items.map(c=>c.y+c.h/2);
    assert.ok(Math.max(...mids)-Math.min(...mids)<=2,`${label}: controls in ${row} sit on more than one line`);
  }
}

async function setPanel(page,id,open){
  const toggle=page.locator(`#${id}`);
  if((await toggle.getAttribute('aria-pressed')==='true')!==open)await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'),String(open),`${id} ${open?'opens':'closes'}`);
}
/** The world tile at the map centre and the zoom stay put when the map changes width. */
function assertCamera(a,b,label){
  assert.equal(b.camera.tileSize,a.camera.tileSize,`${label}: zoom changed`);
  assert.ok(Math.abs(b.camera.centerX-a.camera.centerX)<0.01&&Math.abs(b.camera.centerY-a.camera.centerY)<0.01,
    `${label}: map centre moved from ${a.camera.centerX.toFixed(2)},${a.camera.centerY.toFixed(2)} to ${b.camera.centerX.toFixed(2)},${b.camera.centerY.toFixed(2)}`);
}
const shown=m=>Object.entries(m.panels).filter(([,p])=>p.shown).map(([id])=>id).sort();

function assertSame(a,b,label){
  for(const key of Object.keys(a))assert.deepEqual(b[key],a[key],`${label}: ${key} moved`);
}

async function startObserving(page){
  await page.locator('#gameMenu').click();
  await page.locator('#gameMenuDialog').waitFor({state:'visible'});
  await openLab(page);
  const fixture=page.locator('#aiVsAiGame');
  await fixture.scrollIntoViewIfNeeded();
  await fixture.click();
  await page.waitForFunction(()=>document.body.classList.contains('cvc'));
  if(await page.locator('#gameMenuDialog').evaluate(d=>d.open))await page.evaluate(()=>document.querySelector('#gameMenuDialog').close());
}

for(const engine of engines)for(const locale of locales){
  const ui=(key,values)=>say(locale,'ui',key,values),nameText=key=>say(locale,'names',key);
  test(`Rev 7 shell layout in ${engine}${locale==='en'?'':` (${locale})`}`,async t=>{
    const server=await serve();
    const executablePath=engine==='chromium'?process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH:undefined;
    const browser=skipFirstVisit(await playwright[engine].launch({headless:true,...(executablePath?{executablePath}:{})}));
    try{
      for(const [width,height] of locale==='en'?VIEWPORTS:LOCALE_VIEWPORTS){
        await t.test(`${width}×${height}`,async()=>{
          const page=await browser.newPage({viewport:{width,height},locale});
          if(locale!=='en')await page.addInitScript(choice=>localStorage.setItem('empirata.locale',choice),locale);
          const errors=[];page.on('pageerror',e=>errors.push(e.message));
          await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
          await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
          await page.evaluate(()=>document.fonts.ready);
          const label=`${engine} ${locale} ${width}px`;
          assert.equal(await page.locator('html').getAttribute('lang'),locale,`${label}: the page is in ${locale}`);

          // Wide layouts open every panel on a first visit; narrow layouts start on the map.
          const narrow=width<700;
          const first=await settled(page);
          assert.deepEqual(shown(first),narrow?[]:['overviewCard','reportsCard','selectionCard'],`${label}: panels on a first visit`);
          await setPanel(page,'toggleSelection',true);
          const playing=await settled(page);
          assertFits(playing,`${label} playing`);
          assert.ok(await page.locator('#nextCount').textContent(),`${label}: Next shows its count`);

          assert.equal(playing.orderButtons.filter(b=>/Button$/.test(b.id)).length,8,`${label}: Selection shows eight order buttons in its two rows`);
          assert.ok(await page.locator('#inspector .grp-line #clearButton').isVisible(),`${label}: Clear sits on the Other orders label line`);
          // Targeting an order uses the same status line as messages and waits.
          assert.deepEqual(playing.statusShows,['statusMessage'],`${label}: a message shows at start`);
          await page.locator('#moveToButton').click();
          const targeting=await settled(page);
          assert.deepEqual(targeting.statusShows,['orderBanner'],`${label}: Move To shows in the status line`);
          assertFits(targeting,`${label} targeting`);
          assert.deepEqual(targeting.statusEdge,playing.statusEdge,`${label}: status line moved while targeting`);
          assertSame(playing.slots,targeting.slots,`${label} targeting`);
          assert.deepEqual(shown(targeting),width>=1024?['overviewCard','reportsCard']:[],`${label}: floating panels step aside while targeting; docked ones stay`);
          // Plan 3.1: a target shows the preview card beside the marker; End turn waits; nothing else moves.
          assert.ok(await page.locator('#targetCard').isHidden(),`${label}: no preview card before a target`);
          assert.ok(await page.locator('#nextRound').isDisabled(),`${label}: End turn is off while targeting`);
          await page.evaluate(()=>{
            const [x,y]=document.querySelector('#inspector [data-center]').dataset.center.split(',').map(Number);
            window.empirataMapPaintProbe.selectMapCell({x:x+2,y:y-1});
          });
          await page.locator('#targetCard').waitFor({state:'visible'});
          const previewing=await settled(page);
          assertSame(playing.slots,previewing.slots,`${label} previewing`);
          assert.deepEqual(previewing.statusEdge,playing.statusEdge,`${label}: status line moved while previewing`);
          const card=await page.evaluate(()=>{
            const r=document.querySelector('#targetCard').getBoundingClientRect(),h=document.querySelector('.canvas-holder').getBoundingClientRect(),s=document.querySelector('#statusLine').getBoundingClientRect(),m=document.querySelector('#map').getBoundingClientRect();
            return {inside:r.left>=m.left&&r.right<=h.right&&r.top>=h.top&&r.bottom<=s.top,confirm:!document.querySelector('#orderConfirm').disabled,tap:Math.min(...[...document.querySelectorAll('#targetCard .tc-row button')].filter(b=>!b.hidden).map(b=>b.getBoundingClientRect().height))};
          });
          assert.ok(card.inside,`${label}: preview card stays on the map, above the status line`);
          assert.ok(card.confirm&&card.tap>=TAP,`${label}: Confirm and Cancel are ${TAP} px targets`);
          await page.locator('#targetCancel').click();
          assert.ok(await page.locator('#targetCard').isHidden()&&await page.locator('#orderBanner').isHidden(),`${label}: the card's Cancel leaves targeting`);
          assert.ok(!(await page.locator('#nextRound').isDisabled()),`${label}: End turn returns after Cancel`);
          await page.locator('#moveToButton').click();
          await page.locator('#orderCancel').click();
          assert.ok(await page.locator('#orderBanner').isHidden(),`${label}: Cancel leaves targeting`);
          // Plan 3.2: Patrol marks the far end with a pin over the map, centred on the chosen square.
          await page.locator('#patrolButton').click();
          assert.ok(await page.locator('#patrolPin').isHidden(),`${label}: no Patrol pin before a far end`);
          const far=await page.evaluate(()=>{
            const [x,y]=document.querySelector('#inspector [data-center]').dataset.center.split(',').map(Number);
            window.empirataMapPaintProbe.selectMapCell({x:x+2,y:y-1});
            return `${x+2},${y-1}`;
          });
          await page.locator('#patrolPin').waitFor({state:'visible'});
          const pin=await page.evaluate(()=>{
            const p=document.querySelector('#patrolPin'),r=p.getBoundingClientRect(),m=document.querySelector('#map').getBoundingClientRect();
            return {at:p.dataset.at,inside:r.left>=m.left&&r.right<=m.right&&r.top>=m.top&&r.bottom<=m.bottom,taps:getComputedStyle(p).pointerEvents,hidden:p.getAttribute('aria-hidden'),icon:!!p.querySelector('svg')};
          });
          assert.equal(pin.at,far,`${label}: the pin sits on the far end`);
          assert.ok(pin.inside&&pin.icon,`${label}: the pin is on the map and shows the place icon`);
          assert.ok(pin.taps==='none'&&pin.hidden==='true',`${label}: the pin does not take taps or speak; the card names the place`);
          await page.locator('#targetCancel').click();
          assert.ok(await page.locator('#patrolPin').isHidden(),`${label}: Cancel removes the pin`);
          // Plan 3.2: Go Direction shows eight tap targets around the unit, all on the map and clear of each other and the card.
          await page.locator('#directionButton').click();
          await page.locator('#directionRing [data-dir="0,-1"]').waitFor({state:'visible'});
          await page.locator('#directionRing [data-dir="1,-1"]').click();
          await page.locator('#targetCard').waitFor({state:'visible'});
          const ringed=await settled(page);
          assertSame(playing.slots,ringed.slots,`${label} choosing a direction`);
          const ring=await page.evaluate(()=>{
            const h=document.querySelector('.canvas-holder').getBoundingClientRect(),s=document.querySelector('#statusLine').getBoundingClientRect(),c=document.querySelector('#targetCard').getBoundingClientRect();
            const bs=[...document.querySelectorAll('#directionRing .dirb')].map(b=>b.getBoundingClientRect());
            const hit=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
            return {count:bs.length,tap:Math.min(...bs.map(b=>Math.min(b.width,b.height))),
              inside:bs.every(b=>b.left>=h.left&&b.right<=h.right&&b.top>=h.top&&b.bottom<=s.top),
              apart:bs.every((a,i)=>bs.every((b,j)=>i>=j||!hit(a,b))),clear:bs.every(b=>!hit(b,c)),
              pressed:document.querySelector('#directionRing [aria-pressed="true"]')?.getAttribute('aria-label')};
          });
          assert.equal(ring.count,8,`${label}: eight directions`);
          assert.ok(ring.tap>=TAP,`${label}: direction buttons are ${TAP} px targets`);
          assert.ok(ring.inside&&ring.apart,`${label}: the ring is on the map and its buttons do not overlap`);
          assert.ok(ring.clear,`${label}: the preview card does not cover the ring`);
          assert.equal(ring.pressed,ui('direction.northeast'));
          await page.locator('#targetCancel').click();
          assert.ok(await page.locator('#directionRing .dirb').first().isHidden(),`${label}: Cancel removes the ring`);
          // Plan 4.2: End turn opens a grace period. Nothing moves; Undo end turn returns the turn.
          await page.evaluate(()=>{window.empirataEndTurnGraceMs=600000;});
          const roundBefore=await page.locator('#round').textContent();
          await page.locator('#nextRound').click();
          await page.locator('#undoEndTurn').waitFor({state:'visible'});
          const ended=await settled(page);
          assertSame(playing.slots,ended.slots,`${label} turn ended`);
          assert.deepEqual(ended.statusEdge,playing.statusEdge,`${label}: status line moved after End turn`);
          const grace=await page.evaluate(()=>({
            status:document.querySelector('#mapBusy').innerText.replace(/\s+/g,' ').trim(),
            slot:document.querySelector('#turnStatus').innerText.replace(/\s+/g,' ').trim(),
            strip:document.querySelector('#stripTurn b').textContent,
            slotShown:getComputedStyle(document.querySelector('#turnStatus')).visibility,
            endTurnShown:getComputedStyle(document.querySelector('#nextRound')).visibility,
            tap:Math.round(document.querySelector('#undoEndTurn').getBoundingClientRect().height),
            undo:document.querySelector('#undoButton').getAttribute('aria-label'),
            undoOff:document.querySelector('#undoButton').disabled,
          }));
          assert.equal(grace.status,`${ui('activity.turnEnded')} ${ui('activity.notMoved',{faction:'red'})} ${say(locale,'page','undoEndTurn.undoEndTurn')}`,`${label}: the status line offers Undo end turn`);
          assert.equal(grace.slot,ui('turn.header',{whose:ui('turn.possessive',{faction:'red'})}).replace(/\s+/g,' '),`${label}: the End turn slot shows whose turn it is`);
          assert.equal(grace.strip,nameText('faction.red'),`${label}: the status strip agrees with the header during the grace period`);
          assert.ok(grace.slotShown==='visible'&&grace.endTurnShown==='hidden',`${label}: End turn gives way to the turn state`);
          assert.ok(grace.tap>=TAP,`${label}: Undo end turn is a ${TAP} px target`);
          assert.ok(!grace.undoOff&&grace.undo===ui('undo.button.endTurn'),`${label}: Undo also undoes End turn`);
          assert.equal(await page.locator('#round').textContent(),roundBefore,`${label}: the computer has not moved`);
          await page.locator('#undoEndTurn').click();
          assert.ok(await page.locator('#undoEndTurn').isHidden(),`${label}: Undo end turn ends the grace period`);
          assert.ok(await page.locator('#nextRound').isEnabled(),`${label}: End turn is back`);
          assert.equal(await page.locator('#round').textContent(),roundBefore,`${label}: still the same round`);
          assert.equal(await page.locator('#stripTurn b').textContent(),nameText('faction.blue'),`${label}: the strip returns to Blue after Undo end turn`);
          assertSame(playing.slots,(await settled(page)).slots,`${label} after Undo end turn`);
          await page.evaluate(()=>{delete window.empirataEndTurnGraceMs;});

          // A panel opens and closes by itself. Wide: no other panel moves. Narrow: one panel at a time.
          const open=await settled(page);
          assert.deepEqual(shown(open),narrow?['selectionCard']:['overviewCard','reportsCard','selectionCard'],`${label}: panels after targeting`);
          if(narrow){
            await setPanel(page,'toggleReports',true);
            assert.equal(await page.locator('#toggleSelection').getAttribute('aria-pressed'),'false',`${label}: Reports replaces Selection`);
            const reports=await settled(page);
            assert.deepEqual(shown(reports),['reportsCard'],`${label}: one panel at a time`);
            assertSame(open.slots,reports.slots,`${label} Reports open`);
            await page.locator('#reportsCard .panel-close').click();
            assert.equal(await page.locator('#toggleReports').getAttribute('aria-pressed'),'false',`${label}: Close updates the toggle`);
            assert.deepEqual(shown(await settled(page)),[],`${label}: Close leaves the map`);
          }else if(width<1024){
            await setPanel(page,'toggleReports',false);
            const closed=await settled(page);
            assert.deepEqual(shown(closed),['overviewCard','selectionCard'],`${label}: Reports closed`);
            assertSame(open.slots,closed.slots,`${label} Reports closed`);
            for(const id of ['#selectionCard','#overviewCard'])assert.deepEqual(closed.cards[id],open.cards[id],`${label}: ${id} moved when Reports closed`);
            await setPanel(page,'toggleOverview',false);
            const reportsOnly=await settled(page);
            assert.deepEqual(reportsOnly.cards['#selectionCard'],open.cards['#selectionCard'],`${label}: Selection moved when Overview closed`);
            await setPanel(page,'toggleReports',true);
            const reportsBack=await settled(page);
            assert.equal(reportsBack.cards['#reportsCard'].y,open.cards['#reportsCard'].y,`${label}: Reports keeps its top edge`);
            await setPanel(page,'toggleOverview',true);
            assert.deepEqual((await settled(page)).cards,open.cards,`${label}: reopening restores every panel`);
          }else{
            // Docked: zoom in and centre the world so no edge clamps the camera, then check every dock change.
            assert.ok(open.docked,`${label}: Overview and Reports dock`);
            assert.equal(open.dock.x,0,`${label}: the dock starts at the left edge`);
            for(let i=0;i<8;i++)await page.locator('#zoomIn').click();
            await page.evaluate(()=>{const c=window.empirataMapPaintProbe.camera();window.empirataMapPaintProbe.centerOn({x:Math.floor(c.worldWidth/2),y:Math.floor(c.worldHeight/2)});});
            const zoomed=await settled(page);
            await setPanel(page,'toggleReports',false);
            const overviewOnly=await settled(page);
            assert.ok(overviewOnly.docked,`${label}: Overview alone keeps the dock`);
            assert.deepEqual(overviewOnly.cards['#overviewCard'],zoomed.cards['#overviewCard'],`${label}: Overview moved when Reports closed`);
            assert.deepEqual(overviewOnly.cards['#selectionCard'],zoomed.cards['#selectionCard'],`${label}: Selection moved when Reports closed`);
            assertCamera(zoomed,overviewOnly,`${label} Reports closed`);
            await setPanel(page,'toggleOverview',false);
            const undocked=await settled(page);
            assert.ok(!undocked.docked,`${label}: the dock goes when both panels close`);
            assert.deepEqual(undocked.cards['#selectionCard'],zoomed.cards['#selectionCard'],`${label}: Selection moved when the dock went`);
            assertSame(zoomed.slots,undocked.slots,`${label} undocked`);
            assertCamera(zoomed,undocked,`${label} undocked`);
            await setPanel(page,'toggleReports',true);
            const reportsDocked=await settled(page);
            assert.ok(reportsDocked.docked,`${label}: Reports alone docks`);
            assertCamera(zoomed,reportsDocked,`${label} Reports docked`);
            await setPanel(page,'toggleOverview',true);
            const redocked=await settled(page);
            assert.deepEqual(redocked.cards,zoomed.cards,`${label}: reopening restores every panel`);
            // Hide dock closes both docked panels; the toggles say so.
            await page.locator('#hideDock').click();
            const hidden=await settled(page);
            assert.ok(!hidden.docked,`${label}: Hide dock hides the dock`);
            for(const id of ['toggleOverview','toggleReports'])assert.equal(await page.locator(`#${id}`).getAttribute('aria-pressed'),'false',`${label}: Hide dock closes ${id}`);
            assertCamera(zoomed,hidden,`${label} Hide dock`);
            await setPanel(page,'toggleOverview',true);
            await setPanel(page,'toggleReports',true);
            assert.deepEqual((await settled(page)).cards,zoomed.cards,`${label}: the dock comes back as it was`);
          }

          await setPanel(page,'toggleSelection',true);
          if(width===1440){
            // The coordinate chip centres the map on the unit; Attack previews odds, then resolves combat.
            await page.locator('#inspector .xy').click();
            const unitAt=(await page.locator('#inspector .xy').getAttribute('data-center')).split(',').map(Number);
            const cam=await page.evaluate(()=>window.empirataMapPaintProbe.camera());
            assert.ok(Math.abs(cam.centerX-unitAt[0])<0.01||Math.abs(cam.centerX-cam.width/cam.tileSize/2)<0.01,`${label}: the chip centres on the unit unless the map's left edge stops it (centre ${cam.centerX})`);
            // Close Quarters puts the Red submarine beside the selected destroyer.
            const attack=page.locator('#inspector [data-attack]').first();
            assert.equal(await attack.count(),1,`${label}: Combat offers the adjacent submarine`);
            const before=await page.locator('#events').innerText();
            await attack.click();
            // Plan 3.3: Attack previews odds first; the orange Attack on the card is final.
            await page.locator('#targetCard').waitFor({state:'visible'});
            assert.match(await page.locator('#targetCardOdds').innerText(),new RegExp(`^${esc(ui('attack.oddsLabel'))} (${['likely','even','unlikely'].map(b=>esc(ui(`attack.band.${b}`))).join('|')})$`),`${label}: Attack shows the odds`);
            assert.equal(await page.locator('#events').innerText(),before,`${label}: the preview does not fight`);
            await page.locator('#attackConfirm').click();
            await page.waitForFunction(text=>document.querySelector('#events').innerText!==text,before);
            assert.match(await page.locator('#events').innerText(),new RegExp(esc(ui('reports.heading',{round:1,kind:'combat'})),'i'),`${label}: Attack resolves combat`);
            // Reports (plan 2.4): the combat report's first live name selects it, and its chip centres the map.
            const report=page.locator('#events .report').first();
            const link=report.locator('.report-link').first();
            assert.equal(await link.locator('svg').count(),1,`${label}: report names carry their sprite`);
            const name=(await link.innerText()).trim();
            await link.click();
            assert.ok((await page.locator('#inspector .selection-title').innerText()).includes(name),`${label}: tapping ${name} in Reports selects it`);
            const chip=report.locator('.xy');
            const chipAt=(await chip.getAttribute('data-center')).split(',').map(Number);
            await page.evaluate(()=>window.empirataMapPaintProbe.centerOn({x:20,y:5}));
            await chip.click();
            const after=await page.evaluate(()=>window.empirataMapPaintProbe.camera());
            assert.ok(Math.abs(after.centerX-chipAt[0])<0.01||Math.abs(after.centerX-after.width/after.tileSize/2)<0.01,`${label}: the report chip centres on ${chipAt} (centre ${after.centerX})`);
          }

          if(width===390||width===1440){
            // City production (plan 2.2): a switch that discards progress says so beside Undo, and Undo restores it.
            await page.evaluate(async()=>{
              const e=await import('/engine/index.js');
              const g=e.makeCloseQuartersLab(),port=g.cities.find(c=>c.id==='c-blue');
              port.production='army';port.progress=3;port.firstCycle=false;
              await e.saveLocally(g);
            });
            await page.reload();
            await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
            await setPanel(page,'toggleSelection',true);
            await page.keyboard.press('Escape');
            await page.evaluate(()=>window.empirataMapPaintProbe.selectMapCell({x:8,y:25}));
            const progress=()=>page.locator('#inspector .prog-line').innerText();
            assert.match(await progress(),new RegExp(`${esc(nameText('unitType.army'))}\\s+${esc(ui('production.progress',{done:3,turns:5}))}`),`${label}: the port is building an army, 3 of 5 turns`);
            assert.equal(await page.locator('#inspector [data-produce="army"]').getAttribute('aria-pressed'),'true');
            const tiles=await page.locator('#inspector .tile').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {w:r.width,h:r.height,clipped:n.scrollWidth>n.clientWidth+1};}));
            assert.equal(tiles.length,8,`${label}: eight production tiles`);
            for(const t of tiles)assert.ok(t.w>=TAP&&t.h>=TAP&&!t.clipped,`${label}: production tile ${t.w}×${t.h}${t.clipped?' clipped':''}`);
            await page.locator('#inspector [data-produce="fighter"]').click();
            assert.match(await progress(),new RegExp(`${esc(nameText('unitType.fighter'))}\\s+${esc(ui('production.progress',{done:0,turns:12}))}`),`${label}: the switch starts from zero`);
            assert.match(await page.locator('#inspector .callout').innerText(),new RegExp(esc(ui('production.discarded',{unit:nameText('unitType.army'),progress:3,turns:5}))),`${label}: the discard is named`);
            await page.locator('#productionUndo').click();
            assert.match(await progress(),new RegExp(`${esc(nameText('unitType.army'))}\\s+${esc(ui('production.progress',{done:3,turns:5}))}`),`${label}: Undo restores the army and its progress`);
            assert.equal(await page.locator('#inspector .callout').count(),0,`${label}: the callout goes with the undone switch`);
          }

          if(width===320||width===1440){
            // Cargo (plan 2.3): the carrier's eight spaces fit the panel, and Load/Unload are full-size buttons.
            await setPanel(page,'toggleSelection',true);
            await page.evaluate(()=>window.empirataMapPaintProbe.selectMapCell({x:4,y:26}));
            assert.match(await page.locator('#inspector .grp',{hasText:ui('readout.cargo')}).innerText(),new RegExp(esc(ui('cargo.heading',{count:0,open:8,state:'open'})),'i'),`${label}: the carrier's cargo label`);
            const slots=await page.locator('#inspector .slot').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect(),p=n.closest('.panel-body').getBoundingClientRect();return {w:r.width,h:r.height,inside:r.left>=p.left-0.5&&r.right<=p.right+0.5};}));
            assert.equal(slots.length,8,`${label}: eight cargo spaces`);
            for(const s of slots)assert.ok(s.h>=TAP&&s.w>=24&&s.inside,`${label}: cargo space ${s.w.toFixed(1)}×${s.h} inside the panel`);
            for(const id of ['loadShipButton','unloadShipButton']){
              const b=await page.locator(`#${id}`).boundingBox();
              assert.ok(b.width>=TAP&&b.height>=TAP,`${label}: ${id} ${b.width}×${b.height}`);
            }
          }

          // Observing fills the same slots: End turn gives way to Play and +N, Undo and Next dim in place.
          await startObserving(page);
          await setPanel(page,'toggleOverview',true);
          const observing=await settled(page);
          assertFits(observing,`${label} observing`);
          assertSame(playing.slots,observing.slots,`${label} observing`);
          assert.ok(await page.locator('#nextUnit').isDisabled(),`${label}: Next is disabled while observing`);
          assert.ok(await page.locator('#nextUnit').isVisible(),`${label}: Next keeps its slot while observing`);
          assert.match(await page.locator('#stripSide').textContent(),new RegExp(`${esc(ui('strip.observing'))}$`),`${label}: strip says Observing`);

          // Play and +N fill the End turn slot, full-size, and the header keeps its places.
          for(const id of ['autoPlay','advanceRounds']){
            const box=await page.locator(`#${id}`).boundingBox();
            const slot=await page.locator('.turn-slot').boundingBox();
            assert.ok(box.width>=TAP&&box.height>=TAP,`${label}: ${id} ${box.width}×${box.height}`);
            assert.ok(box.x>=slot.x-1&&box.x+box.width<=slot.x+slot.width+1,`${label}: ${id} sits in the End turn slot`);
          }

          // Playback progress shows in the strip with a spinner; the status line stays off the map.
          await page.locator('#roundSpeed').selectOption('100');
          await page.locator('#advanceRounds').click();
          await page.waitForFunction(()=>!document.querySelector('#stripBusy').hidden);
          const busy=await measure(page);
          const spinnerShown=await page.locator('#stripBusy .spin').isVisible();
          const statusShown=await page.locator('#statusLine').isVisible();
          await page.locator('#autoPlay').click();
          assert.ok(spinnerShown,`${label}: the strip shows a spinner while rounds run`);
          assert.ok(!statusShown,`${label}: the status line is hidden while rounds run`);
          assert.deepEqual(busy.statusShows,[],`${label}: nothing shows in the status line while rounds run`);
          assert.ok(!busy.strip.overflow&&busy.strip.height===32,`${label}: the strip holds the progress on one line`);
          assertSame(playing.slots,busy.slots,`${label} processing`);
          await page.waitForFunction(()=>document.querySelector('#stripBusy').hidden);

          if(process.env.EMPIRATA_SCREENSHOT_DIR)await page.screenshot({path:resolve(process.env.EMPIRATA_SCREENSHOT_DIR,`layout-${engine}-${width}.png`)});
          assert.deepEqual(errors,[],`${label}: page errors`);
          await page.close();
        });
      }
    }finally{
      await browser.close();
      server.close();
    }
  });
}

// Selection's blocks keep the panel rhythm: 12 px apart, a group label 16 px below what precedes it and 8 px above
// the controls it names, a hint 8 px under what it explains, Attack buttons 8 px apart. Clear's small button has a
// full-size target that reaches no other control. The opening lab selects an army beside two targets.
for(const engine of engines){
  test(`Selection spaces its blocks in ${engine}`,async()=>{
    const server=await serve();
    const executablePath=engine==='chromium'?process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH:undefined;
    const browser=skipFirstVisit(await playwright[engine].launch({headless:true,...(executablePath?{executablePath}:{})}));
    try{
      const page=await browser.newPage({viewport:{width:1440,height:1000}});
      await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
      await page.waitForFunction(()=>document.querySelector('#inspector .order-grid'));
      const blocks=await page.evaluate(()=>[...document.querySelector('#inspector').children]
        .filter(block=>block.getClientRects().length>0)
        .map(block=>{
          const box=block.getBoundingClientRect();
          const label=block.classList.contains('grp')||block.classList.contains('grp-line');
          return {kind:label?'label':block.classList.contains('hint')?'hint':block.classList.contains('attack')?'attack':'block',top:box.top,bottom:box.bottom};
        }));
      assert.ok(blocks.filter(block=>block.kind==='label').length>=3&&blocks.some(block=>block.kind==='hint'),
        'the panel shows its order groups, Combat and a hint');
      for(let i=1;i<blocks.length;i++){
        const above=blocks[i-1],block=blocks[i],gap=Math.round(block.top-above.bottom);
        const want=block.kind==='label'?16:block.kind==='hint'||above.kind==='label'||(block.kind==='attack'&&above.kind==='attack')?8:12;
        assert.equal(gap,want,`block ${i} (${block.kind}) sits ${want} px under block ${i-1} (${above.kind})`);
      }
      const clear=await page.evaluate(()=>{
        const button=document.querySelector('#clearButton'),box=button.getBoundingClientRect();
        const reach=getComputedStyle(button,'::after'),px=side=>-parseFloat(reach[side]);
        const target={top:box.top-px('top'),bottom:box.bottom+px('bottom'),left:box.left-px('left'),right:box.right+px('right')};
        const others=[...document.querySelectorAll('#inspector button')].filter(other=>other!==button).map(other=>other.getBoundingClientRect());
        return {height:target.bottom-target.top,
          touches:others.some(o=>o.left<target.right&&o.right>target.left&&o.top<target.bottom&&o.bottom>target.top),
          rows:[...document.querySelectorAll('#inspector .order-grid')].map(grid=>new Set([...grid.children].map(b=>Math.round(b.getBoundingClientRect().top))).size)};
      });
      assert.ok(clear.height>=TAP,`Clear's target is ${clear.height} px tall`);
      assert.equal(clear.touches,false,'Clear\'s target overlaps no other button');
      assert.deepEqual(clear.rows,[1,1],'each order group is one row');

      // On a wide, short screen the readouts sit side by side: each value nearer its own label than the next one's.
      const short=await browser.newPage({viewport:{width:1194,height:834}});
      await short.goto(`http://127.0.0.1:${server.address().port}/play/`);
      await short.waitForFunction(()=>document.querySelector('#inspector .kv-list'));
      const pairs=await short.evaluate(()=>[...document.querySelectorAll('#inspector .kv')].map(pair=>{
        const label=pair.querySelector('span').getBoundingClientRect(),value=pair.querySelector('b').getBoundingClientRect();
        return {top:Math.round(label.top),labelLeft:label.left,labelRight:label.right,valueLeft:value.left,valueRight:value.right};
      }));
      assert.ok(pairs.length>=2&&pairs[0].top===pairs[1].top,'two readouts share a line');
      const own=pairs[0].valueLeft-pairs[0].labelRight,next=pairs[1].labelLeft-pairs[0].valueRight;
      assert.ok(own>0&&next>=3*own,`a value is ${own} px from its label and ${next} px from the next label`);
    }finally{
      await browser.close();
      server.close();
    }
  });
}
