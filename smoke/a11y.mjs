// Accessibility smoke (rev 7 plan step 5.2): axe-core finds no WCAG 2.2 A or AA violations in the
// main states of the page, and focus lands where a keyboard or screen-reader user needs it.
// Run after `npm run build`. Colour contrast over the translucent panels is checked by tests/ui-contrast.test.mjs,
// because axe cannot judge text over the map.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {serve} from './serve.mjs';
import {launchSmokeBrowser,openLab} from './browser.mjs';

const VIEWPORTS=[[390,844],[1194,834]];
const NARROW=700;
const TAP=44;
/** The Game menu's tabs (ids gameTab<Name>), Lab last: it shows only with lab tools on. */
const GAME_TABS=['Play','Saved','Settings','Lab'];
const AXE_OPTIONS={
  runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},
  rules:{'page-has-heading-one':{enabled:true},region:{enabled:true}},
};
const axeSource=await readFile(fileURLToPath(new URL('../node_modules/axe-core/axe.min.js',import.meta.url)),'utf8');

/** Fail with each violated rule, what it means and the first element it was found on. */
async function assertNoViolations(page,label){
  if(!await page.evaluate(()=>'axe' in window))await page.evaluate(axeSource);
  const violations=await page.evaluate(options=>window.axe.run(document,options).then(result=>result.violations.map(v=>({id:v.id,help:v.help,target:v.nodes[0]?.target.join(' ')}))),AXE_OPTIONS);
  assert.deepEqual(violations,[],`${label}: ${violations.map(v=>`${v.id} (${v.help}) at ${v.target}`).join('; ')}`);
}

for(const [width,height] of VIEWPORTS){
  test(`no WCAG A or AA violations at ${width} px`,async()=>{
    const server=await serve();
    const browser=await launchSmokeBrowser('chromium');
    try{
      const page=await browser.newPage({viewport:{width,height}});
      await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
      await page.waitForFunction(()=>document.querySelector('#inspector').children.length>0);
      await assertNoViolations(page,`${width} default`);

      if(width<NARROW){
        await page.getByRole('button',{name:'Reports',exact:true}).click();
        await page.locator('#reportsCard').waitFor({state:'visible'});
        await assertNoViolations(page,`${width} Reports open`);
      }

      await page.getByRole('button',{name:'Help',exact:true}).click();
      await page.locator('#helpCard').waitFor({state:'visible'});
      assert.equal(await page.evaluate(()=>document.activeElement?.id),'helpCardTitle',`${width}: opening Help moves focus to its title`);
      await assertNoViolations(page,`${width} Help open`);
      await page.getByRole('button',{name:'Close Help'}).click();
      assert.equal(await page.evaluate(()=>document.activeElement?.id),'helpButton',`${width}: closing Help returns focus to the Help button`);

      await page.locator('#gameMenu').click();
      await page.locator('#gameMenuDialog').waitFor({state:'visible'});
      await page.evaluate(()=>{for(const details of document.querySelectorAll('#gameMenuDialog details'))details.open=true;});
      for(const tab of GAME_TABS){
        if(tab==='Lab')await openLab(page);else await page.locator(`#gameTab${tab}`).click();
        await assertNoViolations(page,`${width} Game menu, ${tab} tab`);
        if(tab==='Saved'){
          await page.locator('#savedGamesList button[data-saved="menu:current"]').click();
          await assertNoViolations(page,`${width} Game menu, Saved tab with a ⋯ menu open`);
          await page.keyboard.press('Escape');
        }
      }
    }finally{
      await browser.close();
      server.close();
    }
  });
}

test('accessible names start with the visible text of their controls',async()=>{
  const server=await serve();
  const browser=await launchSmokeBrowser('chromium');
  try{
    const page=await browser.newPage({viewport:{width:1194,height:834}});
    await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
    await page.waitForFunction(()=>document.querySelector('#inspector').children.length>0);
    const names=await page.evaluate(()=>Object.fromEntries(['nextUnit','undoButton'].map(id=>{
      const button=document.getElementById(id);
      return [id,{name:button.getAttribute('aria-label'),shown:button.innerText.replace(/\s+/g,' ').trim()}];
    })));
    for(const [id,{name,shown}] of Object.entries(names))assert.ok(name.startsWith(shown),`#${id}: name "${name}" starts with the visible "${shown}"`);
  }finally{
    await browser.close();
    server.close();
  }
});

test('keyboard focus shows a solid ring, and Game menu controls are full-size targets',async()=>{
  const server=await serve();
  const browser=await launchSmokeBrowser('chromium');
  try{
    const page=await browser.newPage({viewport:{width:1194,height:834}});
    await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
    await page.waitForFunction(()=>document.querySelector('#inspector').children.length>0);
    const focused=()=>page.evaluate(()=>{
      const style=getComputedStyle(document.activeElement);
      return {id:document.activeElement.id,style:style.outlineStyle,width:style.outlineWidth};
    });
    let ring=await focused();
    for(let presses=0;presses<10&&ring.id!=='gameMenu';presses++){await page.keyboard.press('Tab');ring=await focused();}
    assert.deepEqual(ring,{id:'gameMenu',style:'solid',width:'2px'},'the Game button shows a 2 px solid focus ring');

    await page.locator('#map').focus();
    const mapRing=await page.evaluate(()=>{
      const style=getComputedStyle(document.querySelector('.canvas-holder'),'::after');
      return {content:style.content,border:style.borderTopWidth,shadow:style.boxShadow!=='none'};
    });
    assert.deepEqual(mapRing,{content:'""',border:'2px',shadow:true},'the focused map shows a two-tone ring');

    await page.locator('#gameMenu').click();
    await page.locator('#gameMenuDialog').waitFor({state:'visible'});
    await page.evaluate(()=>{for(const details of document.querySelectorAll('#gameMenuDialog details'))details.open=true;});
    for(const tab of GAME_TABS){
      if(tab==='Lab')await openLab(page);else await page.locator(`#gameTab${tab}`).click();
      if(tab==='Saved')await page.locator('#savedGamesList button[data-saved="menu:current"]').click();
      const small=await page.evaluate(tap=>[...document.querySelectorAll('#gameMenuDialog :is(button,select,input:not([type=file]),summary)')]
        .filter(control=>control.getClientRects().length>0&&getComputedStyle(control).visibility!=='hidden')
        .map(control=>({name:control.id||control.textContent.trim(),height:Math.round(control.getBoundingClientRect().height)}))
        .filter(control=>control.height<tap),TAP);
      assert.deepEqual(small,[],`every control on the Game menu's ${tab} tab is at least 44 px tall`);
      if(tab==='Saved')await page.keyboard.press('Escape');
    }

    // A select or number box in an option row is drawn smaller than its target, with clear room above and below.
    await page.locator('#gameTabPlay').click();
    await page.locator('#campaignSeedSource').selectOption('custom');
    const drawn=await page.evaluate(()=>[...document.querySelectorAll('#gamePanelPlay .option-row :is(select,input[type=number])')]
      .filter(control=>control.getClientRects().length>0)
      .map(control=>{
        const style=getComputedStyle(control),height=control.getBoundingClientRect().height;
        const room=parseFloat(style.borderTopWidth),below=parseFloat(style.borderBottomWidth);
        const edges=control.getBoundingClientRect();
        return {name:control.id,target:Math.round(height),box:Math.round(height-room-below),room,below,
          clear:style.borderTopColor==='rgba(0, 0, 0, 0)'&&style.backgroundClip==='padding-box',
          left:Math.round(edges.left),right:Math.round(edges.right),select:control.tagName==='SELECT',
          arrow:style.backgroundImage!=='none'&&style.appearance==='none',arrowAt:style.backgroundPosition,endRoom:parseFloat(style.paddingRight)};
      }));
    assert.ok(drawn.length>=6,'the Play tab shows its option rows');
    for(const control of drawn){
      assert.deepEqual({target:control.target,box:control.box,room:control.room,below:control.below,clear:control.clear},
        {target:TAP,box:32,room:6,below:6,clear:true},`${control.name} is a 32 px box centred in a 44 px target`);
    }
    assert.deepEqual([...new Set(drawn.map(control=>`${control.left}-${control.right}`))].length,1,
      `the boxes of one group share their left and right edges: ${JSON.stringify(drawn.map(control=>[control.name,control.left,control.right]))}`);
    for(const control of drawn.filter(box=>box.select)){
      assert.ok(control.arrow,`${control.name} draws the interface's chevron in place of the system arrow`);
      assert.match(control.arrowAt,/100% - 12px/,`${control.name}: the chevron is 12 px in from the edge`);
      assert.ok(control.endRoom>=12+16+8,`${control.name}: its text stops clear of the chevron`);
    }
    await page.locator('#campaignDensity').focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    const boxRing=await page.evaluate(()=>({id:document.activeElement.id,shadow:getComputedStyle(document.activeElement).boxShadow}));
    assert.equal(boxRing.id,'campaignDensity');
    assert.match(boxRing.shadow,/0px 0px 0px 2px inset/,'a focused box shows a 2 px ring on its drawn edge');
  }finally{
    await browser.close();
    server.close();
  }
});

test('a keyboard-only player can give a Move To order with the map cursor',async()=>{
  const server=await serve();
  const browser=await launchSmokeBrowser('chromium');
  try{
    const page=await browser.newPage({viewport:{width:1194,height:834}});
    await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
    await page.waitForFunction(()=>document.querySelector('#inspector').children.length>0);
    const readout=page.locator('#mapCursorText');
    await page.locator('#map').focus();
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowRight');
    const start=(await readout.textContent()).match(/^(\d+), (\d+)\./);
    assert.ok(start,'the readout starts with the cursor position');
    await page.keyboard.press('Enter');
    await page.getByRole('button',{name:/^Move To/}).click();
    await page.locator('#map').focus();
    // Close Quarters: step north until the cursor rests on empty land.
    for(let steps=0;steps<6&&!/^\d+, \d+\. Land\.$/.test(await readout.textContent());steps++)await page.keyboard.press('Shift+ArrowUp');
    const target=await readout.textContent();
    assert.match(target,/^\d+, \d+\. Land\.$/,'the target is empty land');
    await page.keyboard.press('Enter');
    await page.locator('#targetCard').waitFor({state:'visible'});
    await page.keyboard.press('Enter');
    await page.locator('#targetCard').waitFor({state:'hidden'});
    // A one-square Move To runs at once: the unit stands on the target, or is on its way there.
    const [,tx,ty]=target.match(/^(\d+), (\d+)\./);
    const arrived=await page.locator('#inspector').getByRole('button',{name:`Center on ${tx}, ${ty}`}).count();
    const moving=/Moving to /.test(await page.locator('#inspector').innerText());
    assert.ok(arrived>0||moving,`the unit moved to ${tx}, ${ty} or has a Move To order`);
    await page.keyboard.press('Escape');
    assert.equal(await readout.textContent(),'','Escape clears the cursor');
  }finally{
    await browser.close();
    server.close();
  }
});

// The webpage at the site root: accessible, no sideways scroll, controls big enough to tap, at phone, iPad and desktop widths.
for(const [width,height] of [[390,844],[1024,1366],[1440,900]]){
  test(`the webpage has no WCAG A or AA violations and fits at ${width} px`,async()=>{
    const server=await serve();
    const browser=await launchSmokeBrowser('chromium');
    try{
      const page=await browser.newPage({viewport:{width,height}});
      await page.goto(`http://127.0.0.1:${server.address().port}/`);
      await page.waitForFunction(()=>document.fonts.status==='loaded'&&document.documentElement.lang==='en');
      await assertNoViolations(page,`webpage ${width}`);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'no sideways scroll');
      const small=await page.locator('a:visible, button:visible').evaluateAll((nodes,tap)=>nodes
        .filter(node=>!node.closest('.site-footer'))
        .map(node=>({name:node.textContent.trim()||node.getAttribute('aria-label'),box:node.getBoundingClientRect()}))
        .filter(({box})=>box.height<tap||box.width<tap).map(({name})=>name),TAP);
      assert.deepEqual(small,[],'every control outside the footer is at least 44 px');
      assert.equal(new URL(await page.getByRole('link',{name:'Play now'}).evaluate(a=>a.href)).pathname,'/play/');
    }finally{await browser.close();await new Promise(done=>server.close(done));}
  });
}

test('the webpage switches language, and the game opens in the same language',async()=>{
  const server=await serve();
  const browser=await launchSmokeBrowser('chromium');
  try{
    const page=await browser.newPage({viewport:{width:1024,height:1366},locale:'en-US'});
    const origin=`http://127.0.0.1:${server.address().port}`;
    await page.goto(`${origin}/`);
    await page.waitForFunction(()=>document.documentElement.lang==='en');
    const swap=page.locator('#siteLanguage');
    assert.equal(await swap.getAttribute('lang'),'de','the switch is labelled in the language it offers');
    await swap.click();
    await page.waitForFunction(()=>document.documentElement.lang==='de');
    assert.equal(await page.locator('#siteLanguage').getAttribute('lang'),'en');
    assert.notEqual(await page.locator('h1').textContent(),'Explore the map. Build cities into an army. Take the world.');
    await assertNoViolations(page,'webpage de');
    await page.goto(`${origin}/play/`);
    await page.waitForFunction(()=>document.documentElement.lang==='de');
  }finally{await browser.close();await new Promise(done=>server.close(done));}
});

test('Settings › About in the game leads to the webpage',async()=>{
  const server=await serve();
  const browser=await launchSmokeBrowser('chromium');
  try{
    const page=await browser.newPage({viewport:{width:1024,height:1366}});
    const origin=`http://127.0.0.1:${server.address().port}`;
    await page.goto(`${origin}/play/`);
    await page.waitForFunction(()=>document.querySelector('#inspector').children.length>0);
    await page.locator('#gameMenu').click();
    await page.locator('#gameTabSettings').click();
    const link=page.getByRole('link',{name:'Empirata website'});
    const box=await link.boundingBox();
    assert.ok(box.height>=TAP&&box.width>=TAP,'the link is at least 44 px');
    await assertNoViolations(page,'Settings with the About link');
    await link.click();
    await page.waitForURL(`${origin}/`);
    await page.getByRole('link',{name:'Play now'}).waitFor();
  }finally{await browser.close();await new Promise(done=>server.close(done));}
});
