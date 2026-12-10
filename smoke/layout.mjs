// Rev 7 layout smoke (plan step 5.1): the header and bottom bar fit every width
// without wrapping or overflow, and their controls keep fixed places across states.
// Run after `npm run build`. Engines: EMPIRATA_LAYOUT_ENGINES=chromium,webkit (default both).
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const playwright=await import(process.env.EMPIRATA_PLAYWRIGHT_MODULE??'playwright');
const engines=(process.env.EMPIRATA_LAYOUT_ENGINES??'chromium,webkit').split(',').map(s=>s.trim()).filter(Boolean);
// Plan widths, plus both sides of the bottom bar's one-row breakpoint (820 px).
const VIEWPORTS=[[320,640],[390,844],[600,900],[819,1000],[820,1000],[834,1194],[1194,834],[1440,900]];
const TAP=44;

function serve(){
  const root=fileURLToPath(new URL('../dist/',import.meta.url));
  const server=createServer(async(req,res)=>{
    try{
      const route=new URL(req.url??'/','http://localhost').pathname;
      const path=resolve(root,`.${route==='/'?'/index.html':route}`);
      if(!path.startsWith(root.endsWith(sep)?root:root+sep))throw new Error('Invalid path');
      res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html'})[extname(path)]??'application/octet-stream');
      res.end(await readFile(path));
    }catch{res.writeHead(404);res.end();}
  });
  return new Promise(done=>server.listen(0,'127.0.0.1',()=>done(server)));
}

/** Boxes and fit facts for every visible control in the header and bottom bar. */
function measure(page){
  return page.evaluate(()=>{
    const visible=el=>{const s=getComputedStyle(el);return s.visibility!=='hidden'&&s.display!=='none'&&el.getClientRects().length>0;};
    const box=el=>{const r=el.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)};};
    const controls=[...document.querySelectorAll('.topbar button, .topbar .slot-state, .bottombar button')].filter(visible);
    return {
      viewport:{w:innerWidth,h:innerHeight},
      docWidth:document.documentElement.scrollWidth,
      controls:controls.map(el=>({id:el.id||el.className,row:el.closest('.bb-row')?.className??'topbar',...box(el),clipped:el.scrollWidth>el.clientWidth+1})),
      // Slots compared across states: they never move, whatever fills them.
      slots:Object.fromEntries(['.brand','#gameMenu','#helpButton','.turn-slot','.bottombar','#fitWorld','#zoomOut','#zoomIn','#recenter','#undoButton','#nextUnit','#toggleSelection','#toggleReports','#toggleOverview']
        .map(sel=>[sel,box(document.querySelector(sel))])),
      cards:Object.fromEntries(['#overviewCard','#selectionCard','#reportsCard'].map(sel=>[sel,box(document.querySelector(sel))])),
      // The status line keeps its bottom edge and width in every state; only its height may grow (two lines, buttons).
      statusEdge:(()=>{const r=document.querySelector('#statusLine').getBoundingClientRect();return {left:Math.round(r.left),right:Math.round(r.right),bottom:Math.round(r.bottom)};})(),
      statusShows:['mapBusy','orderBanner','statusMessage'].filter(id=>!document.getElementById(id).hidden),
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

function assertSame(a,b,label){
  for(const key of Object.keys(a))assert.deepEqual(b[key],a[key],`${label}: ${key} moved`);
}

async function startObserving(page){
  await page.locator('#gameMenu').click();
  await page.locator('#gameMenuDialog').waitFor({state:'visible'});
  const menu=page.locator('#testScenariosMenu');
  if(!(await menu.evaluate(el=>el.open)))await page.locator('#testScenariosMenu > summary').click();
  const fixture=page.locator('#aiVsAiGame');
  await fixture.scrollIntoViewIfNeeded();
  await fixture.click();
  await page.waitForFunction(()=>document.body.classList.contains('cvc'));
  if(await page.locator('#gameMenuDialog').evaluate(d=>d.open))await page.evaluate(()=>document.querySelector('#gameMenuDialog').close());
}

for(const engine of engines){
  test(`Rev 7 shell layout in ${engine}`,async t=>{
    const server=await serve();
    const executablePath=engine==='chromium'?process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH:undefined;
    const browser=await playwright[engine].launch({headless:true,...(executablePath?{executablePath}:{})});
    try{
      for(const [width,height] of VIEWPORTS){
        await t.test(`${width}×${height}`,async()=>{
          const page=await browser.newPage({viewport:{width,height}});
          const errors=[];page.on('pageerror',e=>errors.push(e.message));
          await page.goto(`http://127.0.0.1:${server.address().port}`);
          await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
          await page.evaluate(()=>document.fonts.ready);
          const label=`${engine} ${width}px`;

          const playing=await settled(page);
          assertFits(playing,`${label} playing`);
          assert.ok(await page.locator('#nextCount').textContent(),`${label}: Next shows its count`);

          // Targeting an order uses the same status line as messages and waits.
          assert.deepEqual(playing.statusShows,['statusMessage'],`${label}: a message shows at start`);
          await page.locator('#moveToButton').click();
          const targeting=await settled(page);
          assert.deepEqual(targeting.statusShows,['orderBanner'],`${label}: Move To shows in the status line`);
          assertFits(targeting,`${label} targeting`);
          assert.deepEqual(targeting.statusEdge,playing.statusEdge,`${label}: status line moved while targeting`);
          assertSame(playing.slots,targeting.slots,`${label} targeting`);
          await page.locator('#orderCancel').click();
          assert.ok(await page.locator('#orderBanner').isHidden(),`${label}: Cancel leaves targeting`);

          // A panel toggle changes only its own state: no bar control or other panel moves.
          // (Clicking Move To may have scrolled the sidebar, so measure again first.)
          const open=await settled(page);
          await page.locator('#toggleReports').click();
          assert.equal(await page.locator('#toggleReports').getAttribute('aria-pressed'),'false');
          const closed=await settled(page);
          assertSame(open.slots,closed.slots,`${label} Reports closed`);
          assertSame(open.cards,closed.cards,`${label} Reports closed`);
          await page.locator('#toggleReports').click();
          assert.equal(await page.locator('#toggleReports').getAttribute('aria-pressed'),'true');

          // Observing fills the same slots: End turn shows Observing, Undo and Next dim in place.
          await startObserving(page);
          const observing=await settled(page);
          assertFits(observing,`${label} observing`);
          assertSame(playing.slots,observing.slots,`${label} observing`);
          assert.ok(await page.locator('#nextUnit').isDisabled(),`${label}: Next is disabled while observing`);
          assert.ok(await page.locator('#nextUnit').isVisible(),`${label}: Next keeps its slot while observing`);
          assert.match(await page.locator('#stripSide').textContent(),/Observing$/,`${label}: strip says Observing`);

          // Processing shows a spinner, words and a progress bar in the same place.
          await page.locator('#roundSpeed').selectOption('100');
          await page.locator('#advanceRounds').click();
          await page.waitForFunction(()=>!document.querySelector('#mapBusy').hidden);
          const busy=await measure(page);
          const meterShown=await page.locator('#mapBusyMeter').isVisible();
          await page.locator('#autoPlay').click();
          assert.ok(meterShown,`${label}: a known amount of work shows a progress bar`);
          assert.deepEqual(busy.statusShows,['mapBusy'],`${label}: processing shows in the status line`);
          assert.deepEqual(busy.statusEdge,playing.statusEdge,`${label}: status line moved while processing`);
          assertSame(playing.slots,busy.slots,`${label} processing`);
          await page.waitForFunction(()=>document.querySelector('#mapBusy').hidden);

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
