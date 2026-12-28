// Optional real-browser checks; normal CI needs no browser download.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {serve} from './serve.mjs';

import {launchSmokeBrowser,openLab,waitForAsync} from './browser.mjs';

test('Observer speed, progress and cancellation in the browser',async t=>{
  const server=await serve();
  let browser;
  try{
    browser=await launchSmokeBrowser('webkit');
    const page=await browser.newPage({viewport:{width:1024,height:1366}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',dialog=>dialog.accept());
    await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
    await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
    const start=async()=>{
      await page.locator('#gameMenu').click();
      await page.locator('#gameMenuDialog').waitFor({state:'visible'});
      await openLab(page);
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
        // The redraw is drawn on the next animation frame after the round number changes, so let two frames
        // pass before counting: one could already be under way. Exactly one redraw is still required.
        await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
        assert.equal(await page.evaluate(()=>window.observerPaints),1,'One map redraw per completed batch');
        assert.equal(await page.locator('#advanceRounds').isEnabled(),true);
        assert.equal(await page.locator('#nextRound').isEnabled(),true);
      }
      const finalRound=await round();
      await waitForAsync(page,async expected=>{
        const engine=await import('/engine/index.js');
        return (await engine.loadLocal())?.round===expected;
      },finalRound,{what:'the saved game to reach the final round'});
      await page.reload();
      await page.waitForFunction(expected=>document.querySelector('#round').textContent===String(expected),finalRound);
      assert.equal(await page.locator('#stripBusy').isHidden(),true);
    });
    // From here a fake clock that keeps running: the checks that nothing more happens advance it with runFor,
    // not a sleep. It comes after the redraw count above, which needs real animation frames.
    await page.clock.install();
    await t.test('A 100-round manual advance can be paused between rounds',async()=>{
      await page.locator('#roundSpeed').selectOption('100');
      const before=await round();
      const paused=await page.evaluate(min=>new Promise(done=>{
        const node=document.querySelector('#stripBusyDetail');
        const observer=new MutationObserver(()=>{
          // #round stays on the pre-batch value until Pause flushes. The detail
          // numerator is the 1-based round being worked. Pause drops a round
          // that is part-way through, so it lands on the rounds already finished.
          const label=Number(document.querySelector('#round').textContent);
          const numer=Number(node.textContent.split(' of ')[0]);
          const current=label+numer-1;
          if(current>=min){
            const visible=!document.querySelector('#stripBusy').hidden;
            document.querySelector('#autoPlay').click();observer.disconnect();done({current,visible});
          }
        });observer.observe(node,{childList:true,subtree:true});document.querySelector('#advanceRounds').click();
      }),before+3);
      assert.equal(paused.visible,true);
      assert.ok(paused.current>before);
      assert.ok(paused.current<before+100);
      await page.clock.runFor(1000);assert.equal(await round(),paused.current);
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
      await page.clock.runFor(1000);assert.equal(await round(),paused);
    });
    await t.test('Starting another scenario cancels pending round work',async()=>{
      await page.locator('#roundSpeed').selectOption('100');const before=await round();
      await page.evaluate(min=>new Promise(done=>{
        const node=document.querySelector('#stripBusyDetail');
        const observer=new MutationObserver(()=>{
          if(Number(document.querySelector('#round').textContent)+Number(node.textContent.split(' of ')[0])>=min){observer.disconnect();document.querySelector('#classicGame').click();done();}
        });observer.observe(node,{childList:true,subtree:true});document.querySelector('#advanceRounds').click();
      }),before+3);
      await page.clock.runFor(1000);assert.equal(await round(),1);
      assert.equal(await page.locator('#spectatorCard').isHidden(),true);
      assert.equal(await page.locator('#stripBusy').isHidden(),true);
    });
    assert.deepEqual(errors,[]);
  }finally{
    if(browser)await browser.close();
    await new Promise(done=>server.close(done));
  }
});

test('Watching computers, order destinations draw every shown unit\'s route, and only the selected unit leaves a trail',async()=>{
  const server=await serve();
  let browser;
  try{
    browser=await launchSmokeBrowser('webkit');
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
    await page.waitForFunction(()=>window.empirataMapPaintProbe);
    await page.locator('#gameMenu').click();
    await page.locator('#campaignOpponentWatch').check();
    await page.locator('#campaignMore summary').click();
    await page.locator('#campaignSeedSource').selectOption('custom');
    await page.locator('#campaignSeed').fill('4242');
    await page.locator('#startCampaign').click();
    await page.waitForSelector('body.cvc');
    await page.locator('#roundSpeed').selectOption('100');
    await page.locator('#advanceRounds').click();
    await page.waitForFunction(()=>document.querySelector('#round').textContent==='101'&&document.querySelector('#stripBusy').hidden,null,{timeout:120000});
    const toggle=page.locator('#spectatorOrderGoals');
    assert.equal(await toggle.isChecked(),true);
    // Only units with a standing order have a route; the engine says how many there are.
    await waitForAsync(page,async()=>(await (await import('/engine/index.js')).loadLocal())?.round===101,null,{what:'the saved game at round 101'});
    const expected=await page.evaluate(async()=>{
      const engine=await import('/engine/index.js');
      const game=await engine.loadLocal();
      return game.units.filter(u=>!u.aboard&&(engine.unitOrderPath(game,u)?.length??0)>1).length;
    });
    assert.ok(expected>1,`the fixture needs several routes, the engine has ${expected}`);
    const on=await page.evaluate(()=>window.empirataMapPaintProbe.pathsDrawn());
    assert.equal(on,expected);
    // Nobody leaves a trail until a unit is selected; then that unit alone does, one line for each round it moved in.
    const trails=()=>page.evaluate(()=>window.empirataMapPaintProbe.trailsDrawn());
    assert.equal(await page.evaluate(()=>window.empirataMapPaintProbe.trailRounds()),3);
    assert.equal(await trails(),0);
    const selected=await page.evaluate(async()=>{
      const engine=await import('/engine/index.js'),probe=window.empirataMapPaintProbe;
      const game=await engine.loadLocal();
      const at=p=>game.units.filter(u=>!u.aboard&&u.position.x===p.x&&u.position.y===p.y).length
        +game.cities.filter(c=>c.position.x===p.x&&c.position.y===p.y).length;
      const counts=[];
      for(const unit of game.units.filter(u=>!u.aboard&&at(u.position)===1&&(engine.unitOrderPath(game,u)?.length??0)>1)){
        probe.selectMapCell(unit.position);
        counts.push(probe.trailsDrawn());
        if(counts.at(-1)>0)break;
      }
      return counts;
    });
    assert.ok(selected.at(-1)>=1&&selected.at(-1)<=3,`a selected unit that moved leaves one to three lines, saw ${selected}`);
    await toggle.click();
    const off=await page.evaluate(()=>window.empirataMapPaintProbe.pathsDrawn());
    assert.ok(off<=1,`only a selected unit's route may stay with destinations off, saw ${off}`);
    assert.equal(await trails(),selected.at(-1),'like its route, the selected unit\'s trail does not depend on the setting');
    // Undo goes back a round another way than playing it, so the kept trails no longer fit and are dropped.
    await toggle.click();
    await page.locator('#undoButton').click();
    await page.waitForFunction(()=>document.querySelector('#round').textContent!=='101');
    assert.equal(await page.evaluate(()=>window.empirataMapPaintProbe.trailRounds()),0);
    assert.deepEqual(errors,[]);
  }finally{
    if(browser)await browser.close();
    await new Promise(done=>server.close(done));
  }
});

test('Close Quarters toggles order paths and inspects visible enemy contacts',async()=>{
  const server=await serve();
  let browser;
  try{
    browser=await launchSmokeBrowser('webkit');
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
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
