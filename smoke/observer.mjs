// Optional real-browser checks; normal CI needs no browser download.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

import {launchSmokeBrowser} from './browser.mjs';

test('Observer speed, progress and cancellation in the browser',async t=>{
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
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  let browser;
  try{
    browser=await launchSmokeBrowser('webkit');
    const page=await browser.newPage({viewport:{width:1024,height:1366}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',dialog=>dialog.accept());
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
    const start=async()=>{
      await page.locator('#gameMenu').click();
      await page.locator('#gameMenuDialog').waitFor({state:'visible'});
      // Lab fixtures live in a closed <details>. Playwright will not click a
      // button whose box is hidden, which is what timed out CI browser-smoke.
      const testMenu=page.locator('#testScenariosMenu');
      if(!(await testMenu.evaluate(el=>el.open)))await page.locator('#testScenariosMenu > summary').click();
      const fixture=page.locator('#aiVsAiGame');
      await fixture.scrollIntoViewIfNeeded();
      await fixture.click();
      await page.waitForFunction(()=>document.querySelector('#round').textContent==='1');
    };
    const round=async()=>Number((await page.locator('#round').textContent()));
    await start();
    await t.test('Play reads Pause while it runs; +N follows the speed choice',async()=>{
      const play=page.locator('#autoPlay');
      assert.deepEqual([await play.getAttribute('aria-pressed'),await play.getAttribute('aria-label')],['false','Play']);
      await play.click();
      assert.deepEqual([await play.getAttribute('aria-pressed'),await play.getAttribute('aria-label')],['true','Pause']);
      await play.click();
      assert.deepEqual([await play.getAttribute('aria-pressed'),await play.getAttribute('aria-label')],['false','Play']);
      await page.locator('#roundSpeed').selectOption('10');
      assert.equal(await page.locator('#advanceRoundsLabel').textContent(),'+10');
      assert.equal(await page.locator('#advanceRounds').getAttribute('aria-label'),'Advance 10 rounds');
      await page.locator('#roundSpeed').selectOption('1');
      assert.equal(await page.locator('#advanceRoundsLabel').textContent(),'+1');
      assert.equal(await page.locator('#advanceRounds').getAttribute('aria-label'),'Advance 1 round');
      await start();
    });
    await t.test('All four options advance exactly the selected count and clear progress',async()=>{
      assert.equal(await page.locator('#roundSpeed').inputValue(),'1');
      assert.deepEqual(await page.locator('#roundSpeed option').evaluateAll(nodes=>nodes.map(n=>n.value)),['1','10','50','100']);
      for(const count of [1,10,50,100]){
        const before=await round();
        await page.evaluate(()=>{window.observerPaints=0;const ctx=document.querySelector('#map').getContext('2d');if(!window.observerPaintHook){window.observerPaintHook=true;const clear=ctx.clearRect.bind(ctx);ctx.clearRect=(...args)=>{window.observerPaints++;return clear(...args);};}});
        await page.locator('#roundSpeed').selectOption(String(count));
        await page.locator('#advanceRounds').click();
        if(count===100){
          assert.equal(await page.locator('#stripBusy').isVisible(),true);
          assert.equal(await page.locator('#nextRound').isDisabled(),true);
          if(process.env.EMPIRATA_SCREENSHOT_DIR){
            await mkdir(process.env.EMPIRATA_SCREENSHOT_DIR,{recursive:true});
            await page.screenshot({path:resolve(process.env.EMPIRATA_SCREENSHOT_DIR,'observer-progress-portrait.png')});
          }
        }
        // The last batch (rounds 62–162) takes 17–30 s in WebKit depending on the CI runner, so wait
        // longer than Playwright's 30 s default; a real hang still fails within the step's time limit.
        await page.waitForFunction(expected=>document.querySelector('#round').textContent===String(expected)&&document.querySelector('#stripBusy').hidden,before+count,{timeout:120000});
        assert.equal(await page.evaluate(()=>window.observerPaints),1,'One map redraw per completed batch');
        assert.equal(await page.locator('#advanceRounds').isEnabled(),true);
        assert.equal(await page.locator('#nextRound').isEnabled(),true);
      }
      const finalRound=await round();
      await page.waitForFunction(async expected=>{
        const engine=await import('/engine/index.js');
        return (await engine.loadLocal())?.round===expected;
      },finalRound);
      await page.reload();
      await page.waitForFunction(expected=>document.querySelector('#round').textContent===String(expected),finalRound);
      assert.equal(await page.locator('#stripBusy').isHidden(),true);
    });
    await t.test('A 100-round manual advance can be paused between rounds',async()=>{
      await page.locator('#roundSpeed').selectOption('100');
      const before=await round();
      const paused=await page.evaluate(min=>new Promise(done=>{
        const node=document.querySelector('#stripBusyDetail');
        const observer=new MutationObserver(()=>{
          // #round stays on the pre-batch value until Pause flushes. The detail
          // numerator is the 1-based round being worked. Between rounds it
          // already names the next round, before that round has started.
          const label=Number(document.querySelector('#round').textContent);
          const detail=node.textContent;
          const numer=Number(detail.split(' of ')[0]);
          const inPhase=detail.includes('·');
          let current=label+numer;
          if(!inPhase)current=label+numer-1;
          if(current>=min){
            const visible=!document.querySelector('#stripBusy').hidden;
            document.querySelector('#autoPlay').click();observer.disconnect();done({current,visible});
          }
        });observer.observe(node,{childList:true,subtree:true});document.querySelector('#advanceRounds').click();
      }),before+3);
      assert.equal(paused.visible,true);
      assert.ok(paused.current>before);
      assert.ok(paused.current<before+100);
      await page.waitForTimeout(200);assert.equal(await round(),paused.current);
      assert.equal(await page.locator('#stripBusy').isHidden(),true);
    });
    await t.test('Playback uses a changed speed on its next advance and stops cleanly',async()=>{
      const before=await round();
      await page.locator('#roundSpeed').selectOption('1');
      const paused=await page.evaluate(base=>new Promise(done=>{
        const node=document.querySelector('#round');let changed=false;
        const observer=new MutationObserver(()=>{
          const current=Number(node.textContent);
          if(current===base+1&&!changed){
            changed=true;const select=document.querySelector('#roundSpeed');select.value='10';select.dispatchEvent(new Event('change'));
          }
          if(current>=base+11){document.querySelector('#autoPlay').click();observer.disconnect();done(current);}
        });observer.observe(node,{childList:true,subtree:true});document.querySelector('#autoPlay').click();
      }),before);
      assert.equal(paused,before+11);
      await page.waitForTimeout(850);assert.equal(await round(),paused);
    });
    await t.test('Starting another scenario cancels pending round work',async()=>{
      await page.locator('#roundSpeed').selectOption('100');const before=await round();
      await page.evaluate(min=>new Promise(done=>{
        const node=document.querySelector('#stripBusyDetail');
        const observer=new MutationObserver(()=>{
          if(Number(document.querySelector('#round').textContent)+Number(node.textContent.split(' of ')[0])>=min){observer.disconnect();document.querySelector('#classicGame').click();done();}
        });observer.observe(node,{childList:true,subtree:true});document.querySelector('#advanceRounds').click();
      }),before+3);
      await page.waitForTimeout(850);assert.equal(await round(),1);
      assert.equal(await page.locator('#spectatorCard').isHidden(),true);
      assert.equal(await page.locator('#stripBusy').isHidden(),true);
    });
    assert.deepEqual(errors,[]);
  }finally{
    if(browser)await browser.close();
    await new Promise(done=>server.close(done));
  }
});

test('Close Quarters toggles order paths and inspects visible enemy contacts',async()=>{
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
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  let browser;
  try{
    browser=await launchSmokeBrowser('webkit');
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.waitForFunction(()=>document.querySelector('#moveToButton')&&window.empirataMapPaintProbe);
    assert.equal(await page.locator('#labOrderGoals').isChecked(),true);
    assert.equal(await page.locator('#spectatorCard').isHidden(),true);
    assert.equal(await page.locator('#spectatorOrderGoals').isChecked(),true);
    await page.locator('#moveToButton').click();
    await page.evaluate(()=>window.empirataMapPaintProbe.selectMapCell({x:12,y:25}));
    await page.locator('#orderConfirm').click();
    await page.waitForFunction(()=>window.empirataMapPaintProbe.selectionPathLength()>1);
    const on=await page.evaluate(()=>window.empirataMapPaintProbe.countPathStrokes());
    await page.locator('#labOrderGoals').click();
    assert.equal(await page.locator('#labOrderGoals').isChecked(),false);
    const off=await page.evaluate(()=>window.empirataMapPaintProbe.countPathStrokes());
    assert.ok(on>off,`expected the route to add strokes (${on} on, ${off} off)`);
    // The selected army is out of attack range of this detected submarine.
    await page.evaluate(()=>window.empirataMapPaintProbe.selectMapCell({x:6,y:25}));
    assert.equal(await page.locator('#inspector .portrait-submarine').count(),1);
    assert.match(await page.locator('#inspector').innerText(),/Visible enemy contact/);
    assert.equal(await page.locator('#inspector .datum, #inspector button').count(),0);
    await page.evaluate(()=>window.empirataMapPaintProbe.selectMapCell({x:7,y:25}));
    assert.equal(await page.locator('#inspector .portrait-destroyer').count(),1);
    const reports=await page.locator('#events').innerText();
    // Plan 3.3: the first tap on an enemy beside the unit previews the attack; the second tap fights.
    await page.evaluate(()=>window.empirataMapPaintProbe.selectMapCell({x:6,y:25}));
    await page.locator('#targetCard').waitFor({state:'visible'});
    assert.match(await page.locator('#targetCardOdds').innerText(),/^Odds: (Likely|Even|Unlikely)$/);
    assert.equal(await page.locator('#events').innerText(),reports);
    await page.evaluate(()=>window.empirataMapPaintProbe.selectMapCell({x:6,y:25}));
    const combatReports=await page.locator('#events').innerText();
    assert.notEqual(combatReports,reports);
    assert.match(combatReports,/ROUND 1 · COMBAT/i);

    assert.deepEqual(errors,[]);
  }finally{
    if(browser)await browser.close();
    await new Promise(done=>server.close(done));
  }
});
