// Sound effects: the Settings switch and slider, and that game changes reach the audio system.
// The browser's audio is replaced by a counter, so the test asserts that sounds were scheduled, not how they sound.
import test from 'node:test';
import assert from 'node:assert/strict';
import {serve} from './serve.mjs';
import {fakeAudio,launchSmokeBrowser} from './browser.mjs';

test('Sound effects follow the Settings switch and play on game changes',async t=>{
  const server=await serve();
  let browser;
  try{
    browser=await launchSmokeBrowser('webkit');
    const context=await browser.newContext({viewport:{width:1024,height:1366}});
    await context.addInitScript(fakeAudio);
    const page=await context.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',dialog=>dialog.accept());
    const open=async()=>{
      await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
      await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
    };
    const settings=async()=>{
      if(!(await page.locator('#gameMenuDialog').isVisible()))await page.locator('#gameMenu').click();
      await page.locator('#gameTabSettings').click();
    };
    const starts=()=>page.evaluate(()=>window.soundStarts);
    const endTurn=async()=>{
      if(await page.locator('#gameMenuDialog').isVisible())await page.keyboard.press('Escape');
      const round=Number(await page.locator('#round').textContent());
      await page.locator('#nextRound').click();
      await page.waitForFunction(next=>document.querySelector('#round').textContent===String(next),round+1);
    };
    await open();
    const on=page.locator('#soundOn'),volume=page.locator('#soundVolume');

    await t.test('sound starts on and quiet, with a labelled switch and slider',async()=>{
      await settings();
      assert.equal(await on.isChecked(),true);
      assert.equal(await on.getAttribute('role'),'switch');
      const level=Number(await volume.inputValue());
      assert.ok(level>0&&level<=50,'the first-visit volume is in the lower half');
      assert.equal(await volume.isDisabled(),false);
      for(const control of [on,volume])assert.ok((await control.evaluate(node=>node.labels[0]?.textContent.trim().length??0))>0);
      const box=await volume.boundingBox();
      assert.ok(box.height>=44,'the slider is a full-size touch target');
    });

    await t.test('ending a turn schedules a sound when the turn comes back',async()=>{
      const before=await starts();
      await endTurn();
      assert.ok(await starts()>before);
    });

    await t.test('switching sound off silences the game and disables the slider without moving it',async()=>{
      await settings();
      const place=await volume.boundingBox();
      await on.uncheck();
      assert.equal(await volume.isDisabled(),true);
      assert.deepEqual(await volume.boundingBox(),place);
      const before=await starts();
      await endTurn();
      assert.equal(await starts(),before);
    });

    await t.test('the choice is kept across a reload, and switching back on plays again',async()=>{
      await open();
      await settings();
      assert.equal(await on.isChecked(),false);
      const before=await starts();
      await on.check();
      assert.ok(await starts()>before,'switching on plays a sample');
      await volume.fill('60');
      await open();
      await settings();
      assert.equal(await on.isChecked(),true);
      assert.equal(await volume.inputValue(),'60');
    });
    assert.deepEqual(errors,[]);
  }finally{
    await browser?.close();
    await new Promise(done=>server.close(done));
  }
});

test('On a touch screen, sound wakes from a tap the way Safari allows',async()=>{
  const server=await serve();
  let browser;
  try{
    browser=await launchSmokeBrowser('webkit');
    // fakeAudio behaves like Safari: asleep until resumed from the end of a tap, a click or a key press.
    const context=await browser.newContext({viewport:{width:1024,height:1366},hasTouch:true});
    await context.addInitScript(fakeAudio);
    const page=await context.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
    await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
    const starts=()=>page.evaluate(()=>window.soundStarts);
    const endTurn=async()=>{
      const round=Number(await page.locator('#round').textContent());
      await page.locator('#nextRound').tap();
      await page.waitForFunction(next=>document.querySelector('#round').textContent===String(next),round+1);
    };
    // The first-visit Game menu is closed by its own button, tapped: no key press, which would wake sound by itself.
    if(await page.locator('#gameMenuDialog').isVisible())await page.locator('#gameMenuDialog .game-dialog-dismiss').tap();
    await page.locator('#gameMenuDialog').waitFor({state:'hidden'});
    await endTurn();
    assert.ok(await starts()>0,'tapping End turn woke sound, and the returning turn was heard');
    assert.deepEqual(errors,[]);
  }finally{
    await browser?.close();
    await new Promise(done=>server.close(done));
  }
});
