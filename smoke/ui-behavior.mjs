// Behaviour smoke: what the player can and cannot do around End turn, Undo, the keyboard and game changes.
// It replaces regexes on src/ui/main.ts (agents/brittle-ui-tests-ooda-plan.md, PR B). One viewport: none of
// this depends on width. Time is a fake clock, paused after load and moved only with clock.runFor.
// Run after `npm run build`. EMPIRATA_SMOKE_ENGINE=chromium|webkit (default chromium).
import test,{after,before} from 'node:test';
import assert from 'node:assert/strict';
import {launchSmokeBrowser,openLab} from './browser.mjs';
import {serve} from './serve.mjs';
import {advanceLabRound,exportSave,getPlayerView,makeCampaignMap,makeCloseQuartersLab,setOrder} from '../dist/engine/index.js';

const GRACE_MS=3000;
let server,browser;
before(async()=>{server=await serve();browser=await launchSmokeBrowser('chromium');});
after(async()=>{await browser?.close();server?.close();});

/** A fresh page on Close Quarters with the clock paused. Returns the page and the errors it throws. */
async function openGame(){
  const page=await browser.newPage({viewport:{width:1194,height:834}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install();
  await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  await page.clock.pauseAt(Date.now()+60_000);
  return {page,errors};
}
const round=page=>page.locator('#round').textContent();
const unitSquare=page=>page.locator('#inspector [data-center]').first().getAttribute('data-center');
const selectionTitle=page=>page.locator('#inspector .selection-title').innerText();
const undoLabel=page=>page.locator('#undoButton').getAttribute('aria-label');
async function endTurn(page){
  await page.locator('#nextRound').click();
  await page.locator('#undoEndTurn').waitFor({state:'visible'});
}
/** Let the grace period run out and the computer move: the round changes. */
async function finishTurn(page){
  const before=await round(page);
  await page.clock.runFor(GRACE_MS);
  for(let tick=0;tick<100&&await round(page)===before;tick++)await page.clock.runFor(16);
  assert.notEqual(await round(page),before,'the computer moved after the grace period');
}
async function openMenu(page){
  await page.locator('#gameMenu').click();
  await page.locator('#gameMenuDialog').waitFor({state:'visible'});
}
/** Game menu → Saved tab. */
async function openSavedGames(page){
  await openMenu(page);
  await page.locator('#gameTabSaved').click();
}
async function closeMenu(page){
  if(await page.locator('#gameMenuDialog').evaluate(d=>d.open))await page.evaluate(()=>document.querySelector('#gameMenuDialog').close());
}
/** Start a lab fixture from Game menu → Lab, as a player does. */
async function startLab(page,id){
  await openMenu(page);
  await openLab(page);
  const fixture=page.locator(`#${id}`);
  await fixture.scrollIntoViewIfNeeded();
  await fixture.click();
  await closeMenu(page);
}
/** Press a key with the map focused, as a keyboard player does. */
async function pressOnMap(page,key){
  await page.locator('#map').focus();
  await page.keyboard.press(key);
}
const selectCell=(page,x,y)=>page.evaluate(pos=>window.empirataMapPaintProbe.selectMapCell(pos),{x,y});

test('End turn becomes final after 3 s, and then Undo has nothing to undo',async()=>{
  const {page,errors}=await openGame();
  await endTurn(page);
  await page.clock.runFor(GRACE_MS-1);
  assert.equal(await round(page),'1','nothing moves during the grace period');
  assert.ok(await page.locator('#undoEndTurn').isVisible(),'Undo end turn is still offered at 2999 ms');
  await page.clock.runFor(1);
  assert.ok(await page.locator('#undoEndTurn').isHidden(),'the grace period ends at 3 s');
  for(let tick=0;tick<100&&await round(page)==='1';tick++)await page.clock.runFor(16);
  assert.equal(await round(page),'2','Red moved');
  assert.ok(await page.locator('#undoButton').isDisabled(),'earlier actions are final once Red has moved');
  assert.match(await undoLabel(page),/^Undo unavailable/);
  assert.deepEqual(errors,[]);
});

test('an undone End turn never fires',async()=>{
  const {page,errors}=await openGame();
  await endTurn(page);
  await page.locator('#undoEndTurn').click();
  await page.clock.runFor(10_000);
  assert.equal(await round(page),'1');
  assert.ok(await page.locator('#nextRound').isEnabled(),'End turn is back');
  assert.deepEqual(errors,[]);
});

test('Ctrl+Z undoes End turn',async()=>{
  const {page,errors}=await openGame();
  await endTurn(page);
  await page.locator('#map').focus();
  await page.keyboard.press('Control+z');
  assert.ok(await page.locator('#undoEndTurn').isHidden(),'Undo end turn ends the grace period');
  assert.ok(await page.locator('#nextRound').isEnabled());
  await page.clock.runFor(10_000);
  assert.equal(await round(page),'1','Red never moves');
  assert.deepEqual(errors,[]);
});

test('the turn is closed during the grace period: no moves, no order previews',async()=>{
  const {page,errors}=await openGame();
  // Close Quarters: north of the army at 9,25 is empty, charted land, so outside the grace period ArrowUp moves it.
  assert.equal(await unitSquare(page),'9,25');
  await endTurn(page);
  await pressOnMap(page,'ArrowUp');
  assert.equal(await unitSquare(page),'9,25','ArrowUp does not move the unit');
  // Move To, then a target: outside the grace period this opens the preview card at the marker.
  await page.locator('#moveToButton').click();
  assert.ok(await page.locator('#orderBanner').isHidden(),'Move To does not start targeting');
  // 11,24 is charted land two squares away, the target smoke/layout.mjs previews. The card opens on the next frame.
  await selectCell(page,11,24);
  await page.clock.runFor(100);
  assert.ok(await page.locator('#targetCard').isHidden(),'no order preview opens');
  assert.deepEqual(errors,[]);
});

test('moving onto uncharted ground clears Undo and the button says why',async()=>{
  const {page,errors}=await openGame();
  const nothing=await undoLabel(page);
  // Close Quarters: the army at 11,23 stands at the edge of what Blue has seen.
  await selectCell(page,11,23);
  await pressOnMap(page,'ArrowUp');
  assert.equal(await unitSquare(page),'11,22','the army stepped north');
  assert.ok(await page.locator('#undoButton').isDisabled(),'what the step showed cannot be taken back');
  const label=await undoLabel(page);
  assert.match(label,/^Undo unavailable: /);
  assert.notEqual(label,nothing,'the reason differs from "nothing to undo"');
  assert.deepEqual(errors,[]);
});

test('starting, loading or importing a game cancels a pending End turn and keeps the outgoing game',async()=>{
  const {page,errors}=await openGame();
  await endTurn(page);
  await finishTurn(page);
  assert.equal(await round(page),'2','a game past round 1 is worth keeping');
  const listed=async()=>{await openMenu(page);const rows=await page.locator('#savedGamesList li').allTextContents();await closeMenu(page);return rows;};
  const keptRows=rows=>rows.filter(r=>!/playing now/.test(r));

  // New game: the pending End turn goes with the old game, which is kept in Saved games.
  await endTurn(page);
  await startLab(page,'newGame');
  assert.ok(await page.locator('#undoEndTurn').isHidden(),'starting a game drops the pending End turn');
  await page.clock.runFor(10_000);
  assert.equal(await round(page),'1','Red did not move in the new game');
  assert.equal(keptRows(await listed()).filter(r=>/Round 2/.test(r)).length,1,'the round-2 game is kept');
  assert.equal(await undoLabel(page),'Undo: restore the previous game');

  // Load: the kept game comes back; the round-1 game it replaces has no slot, so it is not kept.
  await endTurn(page);
  await openSavedGames(page);
  await page.locator('#savedGamesList').getByRole('button',{name:/^Load /}).first().click();
  await closeMenu(page);
  await page.waitForFunction(()=>document.querySelector('#round').textContent==='2');
  assert.ok(await page.locator('#undoEndTurn').isHidden(),'loading drops the pending End turn');
  await page.clock.runFor(10_000);
  assert.equal(await round(page),'2','Red did not move in the loaded game');
  assert.equal(keptRows(await listed()).filter(r=>/Round 1/.test(r)).length,0,'a round-1 game without a slot is not kept');
  await page.locator('#undoButton').click();
  assert.equal(await round(page),'1','Undo restores the game that was replaced');

  // Import: the same as a new start. A fresh page, so the outgoing game is a round-2 game again.
  const imported=await openGame();
  await endTurn(imported.page);
  await finishTurn(imported.page);
  await endTurn(imported.page);
  const save=exportSave(advanceLabRound(advanceLabRound(makeCloseQuartersLab())));
  await imported.page.locator('#saveFile').setInputFiles({name:'round-3.json',mimeType:'application/json',buffer:Buffer.from(save)});
  await imported.page.waitForFunction(()=>document.querySelector('#round').textContent==='3');
  assert.ok(await imported.page.locator('#undoEndTurn').isHidden(),'importing drops the pending End turn');
  await imported.page.clock.runFor(10_000);
  assert.equal(await round(imported.page),'3','Red did not move in the imported game');
  await openMenu(imported.page);
  const rows=await imported.page.locator('#savedGamesList li').allTextContents();
  await closeMenu(imported.page);
  assert.equal(keptRows(rows).filter(r=>/Round 2/.test(r)).length,1,'the outgoing round-2 game is kept');
  await imported.page.locator('#undoButton').click();
  assert.equal(await round(imported.page),'2','Undo restores the game that was replaced');
  assert.deepEqual([...errors,...imported.errors],[]);
});

test('Saved tab: Load sits in one column, and ⋯ opens Rename, Keep copy and Delete without moving the rows',async()=>{
  const {page,errors}=await openGame();
  await endTurn(page);
  await finishTurn(page);
  await openSavedGames(page);
  const list=page.locator('#savedGamesList');
  const more=key=>list.locator(`button[data-saved="menu:${key}"]`);
  const item=action=>list.locator(`[role="menu"] [data-saved^="${action}:"]`);
  const focused=()=>page.evaluate(()=>document.activeElement?.dataset.saved??document.activeElement?.id);

  // Keep copy from the current game's menu: a kept row with Load appears.
  await more('current').click();
  assert.equal(await more('current').getAttribute('aria-expanded'),'true');
  assert.equal(await focused(),'rename:current','opening the menu focuses its first item');
  await page.keyboard.press('ArrowDown');
  assert.equal(await focused(),'copy:current');
  await page.keyboard.press('Enter');
  await list.locator('button[data-saved^="load:"]').first().waitFor();
  assert.equal(await list.locator('[role="menu"]').count(),0,'Keep copy closes the menu');
  assert.equal(await focused(),'menu:current','focus returns to the ⋯ button');
  await more('current').click();
  await item('copy').click();
  const loads=list.locator('button[data-saved^="load:"]');
  assert.equal(await loads.count(),2);

  // Load is one column: the same left edge and width in every row, and the current row's "open" cell lines up.
  const boxes=await Promise.all([0,1].map(i=>loads.nth(i).boundingBox()));
  const open=await list.locator('.saved-game-open').boundingBox();
  assert.equal(Math.round(boxes[0].x),Math.round(boxes[1].x));
  assert.equal(Math.round(boxes[0].width),Math.round(boxes[1].width));
  assert.ok(Math.abs((open.x+open.width/2)-(boxes[0].x+boxes[0].width/2))<2,'Open now is centred in the Load column');

  // Opening a menu moves no row; Escape closes it and leaves the Game menu open.
  const rowBoxes=async()=>(await list.locator('li').evaluateAll(lis=>lis.map(li=>{const r=li.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round).join();})));
  const before=await rowBoxes();
  const slot=(await loads.first().getAttribute('data-saved')).slice(5);
  await more(slot).click();
  assert.deepEqual(await rowBoxes(),before,'the menu floats over the list');
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#gameMenuDialog').evaluate(d=>d.open),'Escape closes only the ⋯ menu');
  assert.equal(await list.locator('[role="menu"]').count(),0);
  assert.equal(await focused(),`menu:${slot}`);

  // A press outside closes it too.
  await more(slot).click();
  await page.locator('#savedGamesHeading').click();
  assert.equal(await list.locator('[role="menu"]').count(),0);

  // Rename from the menu; Cancel brings focus back to ⋯.
  await more(slot).click();
  await item('rename').click();
  const field=list.locator(`form[data-rename="${slot}"] input`);
  await field.fill('Northern push');
  await field.press('Enter');
  await list.getByText('Northern push').waitFor();
  assert.equal(await focused(),`menu:${slot}`);

  // Delete asks again on the same item, then removes the row and keeps focus in the menu's tab.
  await more(slot).click();
  await item('delete').click();
  assert.equal(await item('delete').getAttribute('class'),'danger');
  assert.equal(await focused(),`delete:${slot}`);
  await item('delete').click();
  assert.equal(await list.locator(`button[data-saved="load:${slot}"]`).count(),0);
  assert.equal(await loads.count(),1);
  assert.equal(await focused(),'gameTabSaved');
  assert.deepEqual(errors,[]);
});

/** Close Quarters with the Red submarine beside the Blue destroyer damaged once; `seen` says whether Blue saw that hit. */
function damagedSubmarineSave(seen){
  const game=makeCloseQuartersLab();
  const destroyer=game.units.find(u=>u.owner==='blue'&&u.kind==='destroyer');
  const submarine=game.units.find(u=>u.owner==='red'&&u.kind==='submarine'&&
    Math.max(Math.abs(u.position.x-destroyer.position.x),Math.abs(u.position.y-destroyer.position.y))===1);
  submarine.damage=1;
  if(seen)game.knowledge.blue.seenDamage={[submarine.id]:{damage:1,round:game.round}};
  return {save:exportSave(game),destroyer:destroyer.position,submarine:submarine.position};
}
/** What the page shows about an order preview, for the message of a failed check. */
const previewState=page=>page.evaluate(()=>JSON.stringify({
  toast:document.querySelector('#toast').textContent,
  orderBanner:document.querySelector('#orderBanner').hidden?null:document.querySelector('#orderBannerTitle').textContent,
  selection:document.querySelector('#inspector .selection-title')?.textContent??null,
}));
/** Import the save, select the destroyer, and open the Attack preview on the submarine. */
async function previewAttack(page,{save,destroyer,submarine}){
  await page.locator('#saveFile').setInputFiles({name:'damaged-submarine.json',mimeType:'application/json',buffer:Buffer.from(save)});
  // The page empties the file input when it has finished reading the save. The notice alone cannot tell a
  // second import from the first, whose "imported" is still showing.
  await page.waitForFunction(()=>document.querySelector('#saveFile').value==='');
  assert.match(await page.locator('#toast').textContent(),/imported/i,'the save is imported');
  await selectCell(page,destroyer.x,destroyer.y);
  await selectCell(page,submarine.x,submarine.y);
  // The paused clock holds the frame that opens the card: step it until the card shows.
  const card=page.locator('#targetCard');
  for(let tick=0;tick<100&&await card.isHidden();tick++)await page.clock.runFor(16);
  assert.ok(await card.isVisible(),`the Attack preview opens; the page shows ${await previewState(page)}`);
  return {note:await page.locator('#targetCardNote').innerText(),sides:await page.locator('#targetCardSides').innerText()};
}

test('the Attack preview counts the hits you saw, and no more',async()=>{
  const {page,errors}=await openGame();
  const seen=await previewAttack(page,damagedSubmarineSave(true));
  assert.match(seen.note,/\b1 hit\b/,'the note names the hit Blue saw');
  assert.match(seen.sides,/Strength 1 of 2/,'the submarine counts the hit Blue saw');
  // The same damage, unseen: the card does not know about it.
  const unseen=await previewAttack(page,damagedSubmarineSave(false));
  assert.doesNotMatch(unseen.note,/\bhits?\b/,'the note claims no hits Blue did not see');
  assert.match(unseen.sides,/Strength up to 2 of 2/,'unseen damage stays hidden');
  assert.deepEqual(errors,[]);
});

test('every key in the Help keyboard table does what it says',async()=>{
  const {page,errors}=await openGame();
  await page.locator('#helpButton').click();
  const rows=await page.locator('#helpBody th[scope="row"]').allTextContents();
  await page.locator('#helpButton').click();
  const map=page.locator('#map');
  const checks={
    'Tab, N':async()=>{
      await map.focus();
      const first=await selectionTitle(page);
      await page.keyboard.press('Tab');
      const second=await selectionTitle(page);
      assert.notEqual(second,first,'Tab on the map selects the next unit');
      await map.focus();
      await page.keyboard.press('n');
      assert.notEqual(await selectionTitle(page),second,'N selects the next unit');
    },
    'Ctrl+Z':async()=>{
      const nothing=await undoLabel(page);
      await page.locator('#sentryButton').click();
      assert.notEqual(await undoLabel(page),nothing,'Sentry can be undone');
      await map.focus();
      await page.keyboard.press('Control+z');
      assert.equal(await undoLabel(page),nothing,'Ctrl+Z undid it');
    },
    'Arrows':async()=>{
      await pressOnMap(page,'ArrowUp');
      assert.equal(await unitSquare(page),'9,24','ArrowUp moves the selected army north');
      await pressOnMap(page,'Control+z');
    },
    'Esc':async()=>{
      await map.focus();
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#inspector [data-center]').count(),0,'Escape clears the selection');
    },
    'Shift+Arrows':async()=>{
      await map.focus();
      await page.keyboard.press('Shift+ArrowUp');
      assert.match(await page.locator('#mapCursorText').textContent(),/^\d+, \d+\./,'the map cursor shows where it is');
    },
    'Enter':async()=>{
      // Close Quarters: two squares north of the army at 9,25 stands another army. Escape drops any earlier cursor.
      await pressOnMap(page,'Escape');
      await selectCell(page,9,25);
      await map.focus();
      await page.keyboard.press('Shift+ArrowUp');
      await page.keyboard.press('Shift+ArrowUp');
      await page.keyboard.press('Enter');
      assert.equal(await unitSquare(page),'9,23','Enter selects what is under the cursor');
    },
    '+ / −':async()=>{
      const size=()=>page.evaluate(()=>window.empirataMapPaintProbe.camera().tileSize);
      await map.focus();
      const start=await size();
      await page.keyboard.press('+');
      const bigger=await size();
      assert.ok(bigger>start,'+ zooms in');
      await page.keyboard.press('-');
      assert.ok(await size()<bigger,'− zooms out');
    },
  };
  for(const row of rows){
    assert.ok(checks[row],`no check for Help keyboard row "${row}"`);
    await selectCell(page,9,25);
    await checks[row]();
  }
  // U is retired: Undo is Ctrl/⌘+Z (rev 7 plan 3.4).
  await selectCell(page,11,23);
  const before={at:await unitSquare(page),undo:await undoLabel(page)};
  await map.focus();
  await page.keyboard.press('u');
  assert.deepEqual({at:await unitSquare(page),undo:await undoLabel(page)},before,'U does nothing');
  assert.deepEqual(errors,[]);
});

test('Fit centres the map and frames the empty bands; zooming in removes the frame',async()=>{
  const {page,errors}=await openGame();
  const map=page.locator('#map');
  const camera=()=>page.evaluate(()=>window.empirataMapPaintProbe.camera());
  /** The colour of one canvas pixel, given in CSS pixels from the map's top-left corner. */
  const pixel=(x,y)=>map.evaluate((canvas,[px,py])=>{
    const scale=canvas.width/canvas.clientWidth;
    return Array.from(canvas.getContext('2d').getImageData(Math.round(px*scale),Math.round(py*scale),1,1).data).slice(0,3).join(',');
  },[x,y]);
  await page.locator('#fitWorld').click();
  const fitted=await camera(),box=await map.boundingBox();
  assert.ok(Math.abs(fitted.centerX-fitted.worldWidth/2)<0.01,'the map is centred across');
  assert.ok(Math.abs(fitted.centerY-fitted.worldHeight/2)<0.01,'the map is centred down');
  // The map still uses the full fit: it reaches the view's edge along the tighter direction.
  const across=fitted.worldWidth*fitted.tileSize,down=fitted.worldHeight*fitted.tileSize;
  assert.ok(Math.abs(across-box.width)<1||Math.abs(down-box.height)<1,'the frame takes no room from the map');
  // Corners of the view lie in a band unless the map fills it exactly; the band is drawn, not left empty.
  const bandBelow=(box.height-down)/2,bandBeside=(box.width-across)/2;
  assert.ok(bandBelow>4||bandBeside>4,'this view has an empty band to frame');
  const inBand=bandBelow>4?[box.width/2,bandBelow/2]:[bandBeside/2,box.height/2];
  const colours=new Set();
  for(let step=-3;step<=3;step++)colours.add(await pixel(inBand[0]+step,inBand[1]+step));
  assert.ok(colours.size>1,'the band carries the chart hatching, not one flat colour');
  // A tap on the frame is not a tap on the map: it neither zooms nor selects.
  await page.mouse.click(box.x+inBand[0],box.y+inBand[1]);
  assert.equal((await camera()).tileSize,fitted.tileSize,'tapping the frame does not zoom');
  // One step out from Fit, the frame shows all the way round and the map stays centred. Fit brings it back.
  await map.focus();
  for(let press=0;press<6;press++)await page.keyboard.press('-');
  const out=await camera();
  assert.ok(out.tileSize<fitted.tileSize,'the map can zoom out past Fit');
  assert.ok((box.width-out.worldWidth*out.tileSize)/2>=30,'a band shows on the left and right');
  assert.ok((box.height-out.worldHeight*out.tileSize)/2>=30,'a band shows above and below');
  assert.ok(Math.abs(out.centerX-out.worldWidth/2)<0.01&&Math.abs(out.centerY-out.worldHeight/2)<0.01,'still centred');
  await page.locator('#fitWorld').click();
  assert.equal((await camera()).tileSize,fitted.tileSize,'Fit returns to the full-size map');
  // Zoomed in until the map covers the view, the same spot shows map, and the camera stays on the world.
  await map.focus();
  for(let press=0;press<12;press++)await page.keyboard.press('+');
  const zoomed=await camera();
  assert.ok(zoomed.worldWidth*zoomed.tileSize>box.width&&zoomed.worldHeight*zoomed.tileSize>box.height);
  assert.ok(zoomed.centerX*zoomed.tileSize>=box.width/2-1,'no band appears on the left once the map covers the view');
  assert.deepEqual(errors,[]);
});

// Real touch input goes through the Chromium debugging protocol; other engines have no equivalent here.
const touchSkip=(process.env.EMPIRATA_SMOKE_ENGINE??'chromium')==='chromium'?false:'touch input is driven through Chromium only';
test('zoom keeps the square under the mouse pointer in place, or the centre when the pointer is off the map',async()=>{
  const {page,errors}=await openGame();
  const camera=()=>page.evaluate(()=>window.empirataMapPaintProbe.camera());
  const box=await page.locator('#map').boundingBox();
  const middle={x:box.x+box.width/2,y:box.y+box.height/2};
  /** The world point drawn at a place on the screen. */
  const worldAt=(view,point)=>({x:view.centerX+(point.x-middle.x)/view.tileSize,y:view.centerY+(point.y-middle.y)/view.tileSize});
  const assertSame=(actual,expected,label)=>{
    for(const axis of ['x','y'])assert.ok(Math.abs(actual[axis]-expected[axis])<0.01,`${label}: ${axis} moved from ${expected[axis]} to ${actual[axis]}`);
  };
  // Zoomed in on the middle of the world, so no edge of the map holds the camera.
  const start=await camera();
  await page.evaluate(pos=>window.empirataMapPaintProbe.centerOn(pos),{x:start.worldWidth/2,y:start.worldHeight/2});
  for(let i=0;i<4;i++)await page.locator('#zoomIn').click();
  await page.evaluate(pos=>window.empirataMapPaintProbe.centerOn(pos),{x:start.worldWidth/2,y:start.worldHeight/2});

  const pointer={x:middle.x+90,y:middle.y-70};
  assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id,pointer),'map','no panel covers the test point');
  await page.mouse.move(pointer.x,pointer.y);
  await page.locator('#map').focus();
  const steps=[
    ['wheel in',()=>page.mouse.wheel(0,-100),1],['wheel out',()=>page.mouse.wheel(0,100),-1],
    ['+ key',()=>page.keyboard.press('+'),1],['- key',()=>page.keyboard.press('-'),-1],
  ];
  for(const [label,act,direction] of steps){
    const before=await camera();
    await act();
    await page.waitForFunction(size=>window.empirataMapPaintProbe.camera().tileSize!==size,before.tileSize);
    const after=await camera();
    assert.equal(Math.sign(after.tileSize-before.tileSize),direction,`${label} changes the zoom`);
    assertSame(worldAt(after,pointer),worldAt(before,pointer),label);
  }

  // Off the map: the Zoom buttons, and the keys while the pointer rests on a control.
  const offMap=[['Zoom in button',()=>page.locator('#zoomIn').click()],['+ key off the map',()=>pressOnMap(page,'+')],['Zoom out button',()=>page.locator('#zoomOut').click()]];
  for(const [label,act] of offMap){
    const before=await camera();
    await act();
    const after=await camera();
    assert.notEqual(after.tileSize,before.tileSize,`${label} changes the zoom`);
    assertSame(worldAt(after,middle),worldAt(before,middle),label);
  }
  assert.deepEqual(errors,[]);
  await page.close();
});

test('one wheel step feels the same zoomed out and zoomed in',async()=>{
  const {page,errors}=await openGame();
  const tileSize=()=>page.evaluate(()=>window.empirataMapPaintProbe.camera().tileSize);
  const box=await page.locator('#map').boundingBox();
  await page.mouse.move(box.x+box.width/2+90,box.y+box.height/2-70);
  const wheel=async delta=>{
    const before=await tileSize();
    await page.mouse.wheel(0,delta);
    await page.waitForFunction(size=>window.empirataMapPaintProbe.camera().tileSize!==size,before);
    return await tileSize()/before;
  };
  const start=await tileSize();
  const far=await wheel(-100);
  assert.ok(far>1,'the wheel zooms in');
  assert.ok(Math.abs(await wheel(100)*far-1)<1e-6,'one step out undoes one step in');
  // Browsers report different distances for the same scroll, so zoom by result, not by count: too many steps reach the limit.
  while(await tileSize()<=start*2)await wheel(-100);
  assert.ok(await tileSize()>start*2,'well zoomed in');
  const near=await wheel(-100);
  assert.ok(Math.abs(near-far)<1e-6,`a step near (${near}) matches a step far (${far})`);
  assert.deepEqual(errors,[]);
  await page.close();
});

test('the Zoom buttons and the + and - keys change the zoom by the same share near and far',async()=>{
  const {page,errors}=await openGame();
  const tileSize=()=>page.evaluate(()=>window.empirataMapPaintProbe.camera().tileSize);
  const share=async act=>{const before=await tileSize();await act();return await tileSize()/before;};
  const pairs=[
    ['buttons',()=>page.locator('#zoomIn').click(),()=>page.locator('#zoomOut').click()],
    ['keys',()=>pressOnMap(page,'+'),()=>pressOnMap(page,'-')],
  ];
  const far=[];
  for(const [label,zoomIn,zoomOut] of pairs){
    const share1=await share(zoomIn);far.push(share1);
    assert.ok(share1>1,`${label} zoom in`);
    assert.ok(Math.abs(await share(zoomOut)*share1-1)<1e-6,`${label}: out undoes in`);
  }
  const start=await tileSize();
  for(let i=0;i<8;i++)await page.locator('#zoomIn').click();
  assert.ok(await tileSize()>start*2,'well zoomed in');
  for(const [i,[label,zoomIn]] of pairs.entries()){
    const near=await share(zoomIn);
    assert.ok(Math.abs(near-far[i])<1e-6,`${label}: near ${near}, far ${far[i]}`);
  }
  assert.deepEqual(errors,[]);
  await page.close();
});

test('many small trackpad scrolls zoom as far as one scroll of the same distance',async()=>{
  const {page,errors}=await openGame();
  const zoomAfter=events=>page.evaluate(list=>{
    const map=document.querySelector('#map'),box=map.getBoundingClientRect(),size=()=>window.empirataMapPaintProbe.camera().tileSize;
    const before=size();
    // A trackpad reports three wheel units for each pixel.
    for(const deltaY of list)map.dispatchEvent(new WheelEvent('wheel',{deltaY,wheelDeltaY:-3*deltaY,clientX:box.left+box.width/2,clientY:box.top+box.height/2,bubbles:true,cancelable:true}));
    return size()/before;
  },events);
  const small=await zoomAfter(Array(20).fill(-2));
  const back=await zoomAfter([40]);
  assert.ok(small>1,'scrolling away zooms in');
  assert.ok(Math.abs(small*back-1)<1e-6,`twenty small scrolls (${small}) match one long one (${1/back})`);
  assert.deepEqual(errors,[]);
  await page.close();
});

test('one finger drags the map; a short touch is still a tap',{skip:touchSkip},async()=>{
  const context=await browser.newContext({viewport:{width:1194,height:834},hasTouch:true});
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  const camera=()=>page.evaluate(()=>window.empirataMapPaintProbe.camera());
  const map=page.locator('#map');
  await map.focus();
  for(let press=0;press<8;press++)await page.keyboard.press('+');
  const box=await map.boundingBox(),start=await camera();
  assert.ok(start.worldWidth*start.tileSize>box.width*1.5,'the map is larger than the view, so there is room to drag');
  const cdp=await context.newCDPSession(page);
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:box.x+x,y:box.y+y,id:1}]});
  // Drag right by 120 px: the map follows the finger, so the view's centre moves left by that much.
  const y=box.height*0.75;
  await touch('touchStart',300,y);
  for(let step=1;step<=6;step++)await touch('touchMove',300+step*20,y);
  await touch('touchEnd',0,0);
  const dragged=await camera();
  assert.ok(Math.abs((start.centerX-dragged.centerX)*start.tileSize-120)<2,'the map moved with the finger');
  assert.ok(Math.abs(dragged.centerY-start.centerY)<0.01,'and only along the drag');
  assert.equal(dragged.tileSize,start.tileSize,'a drag does not zoom');
  // A touch that does not move is a tap, not a drag: the map stays put.
  await touch('touchStart',300,y);
  await touch('touchEnd',0,0);
  const tapped=await camera();
  assert.equal(tapped.centerX,dragged.centerX);assert.equal(tapped.centerY,dragged.centerY);
  assert.deepEqual(errors,[]);
  await context.close();
});

test('Move To takes a finger that slides a little, and still works after a finger whose end was never reported',{skip:touchSkip},async()=>{
  const context=await browser.newContext({viewport:{width:1194,height:834},hasTouch:true});
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  const box=await page.locator('#map').boundingBox();
  const cdp=await context.newCDPSession(page);
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]});
  const x=box.x+box.width/2-90,y=box.y+box.height/2+60;
  assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,[x,y]),'map','sanity: the finger lands on the map');
  const aim=async slide=>{
    await touch('touchStart',x,y);
    if(slide)await touch('touchMove',x+slide,y+slide);
    await touch('touchEnd');
  };
  await page.getByRole('button',{name:'Move To'}).click();
  await aim(5);
  await page.locator('#orderConfirm').waitFor({state:'visible'});
  await page.locator('#targetCancel').click();

  // The system can take a finger over without telling the page that it lifted.
  await page.evaluate(([x,y])=>{
    const map=document.querySelector('#map');
    map.setPointerCapture=()=>{};
    map.dispatchEvent(new PointerEvent('pointerdown',{pointerId:77,pointerType:'touch',isPrimary:true,clientX:x+40,clientY:y,bubbles:true}));
    delete map.setPointerCapture;
  },[x,y]);
  await page.getByRole('button',{name:'Move To'}).click();
  await aim(0);
  await page.locator('#orderConfirm').waitFor({state:'visible'});
  assert.deepEqual(errors,[]);
  await context.close();
});

test('tapping a hidden unit on the production map selects it and brings the units back',async()=>{
  const page=await browser.newPage({viewport:{width:1194,height:834}});
  await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  const title=page.locator('#inspector .selection-title').first();
  const unit=await title.innerText();
  // Center puts the selected unit in the middle of the map, as far as the map's edges allow.
  await page.locator('#recenter').click();
  const at=await page.evaluate(()=>{
    const match=document.querySelector('#inspector').innerText.match(/(\d+),\s*(\d+)/);
    const camera=window.empirataMapPaintProbe.camera(),map=document.querySelector('#map').getBoundingClientRect();
    return {x:map.x+map.width/2+(Number(match[1])+.5-camera.centerX)*camera.tileSize,y:map.y+map.height/2+(Number(match[2])+.5-camera.centerY)*camera.tileSize};
  });
  await page.getByLabel('Show production map').check();
  await page.mouse.click(at.x,at.y);
  assert.equal(await page.getByLabel('Show production map').isChecked(),false,'the units are back on the map');
  assert.equal(await title.innerText(),unit);
  await page.close();
});

test('a unit that cannot attack now is not offered it, and a tap on the city says why',async()=>{
  const page=await browser.newPage({viewport:{width:1194,height:834}});
  await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  // Close Quarters: the Blue army at 9,25 stands beside the neutral city Oakridge at 10,24.
  const tap=(x,y)=>page.evaluate(at=>window.empirataMapPaintProbe.selectMapCell(at),{x,y});
  const attack=page.locator('#inspector').getByRole('button',{name:/^Attack .*Oakridge/});
  const army=page.locator('#inspector .meta').filter({hasText:'Army'});
  for(let taps=0;taps<3&&!await army.count();taps++)await tap(9,25);
  await attack.waitFor({state:'visible'});
  await page.getByRole('button',{name:'Sentry'}).click();
  await attack.waitFor({state:'detached'});
  await tap(10,24);
  assert.match(await page.locator('#toast').textContent(),/on sentry or loading/);
  assert.ok(await page.locator('#targetCard').isHidden(),'no attack preview opens');
  await page.close();
});

test('two fingers spreading zoom the map in, and lifting them taps nothing',{skip:touchSkip},async()=>{
  const context=await browser.newContext({viewport:{width:1194,height:834},hasTouch:true});
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  // Touch moves reach the page with the next frame, so let two frames pass before reading the camera.
  const camera=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(window.empirataMapPaintProbe.camera())))));
  const map=page.locator('#map');
  await map.focus();
  for(let press=0;press<6;press++)await page.keyboard.press('+');
  // Read the title without waiting, so a tap that clears the selection fails the comparison at once.
  const title=async()=>{const heading=page.locator('#inspector .selection-title');return await heading.count()?heading.first().innerText():'';};
  const box=await map.boundingBox(),start=await camera(),selected=await title();
  assert.ok(selected,'sanity: a unit is selected');
  const cdp=await context.newCDPSession(page);
  const cx=box.x+box.width/2,cy=box.y+box.height/2;
  // Both fingers start 40 px either side of the map's centre, which is clear of the floating panels.
  const fingers=(type,half)=>cdp.send('Input.dispatchTouchEvent',{type,
    touchPoints:type==='touchEnd'?[]:[{x:cx-half,y:cy,id:1},{x:cx+half,y:cy,id:2}]});
  for(const x of [cx-40,cx+40])assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,[x,cy]),'map','sanity: the finger lands on the map');
  // Two fingers 80 px apart spread to 240 px apart.
  await fingers('touchStart',40);
  for(let half=50;half<=120;half+=10)await fingers('touchMove',half);
  const spread=await camera();
  assert.ok(spread.tileSize>start.tileSize*1.5,`squares grew from ${start.tileSize} to ${spread.tileSize} px`);
  await fingers('touchEnd',0);
  const lifted=await camera();
  assert.equal(lifted.tileSize,spread.tileSize,'the zoom stays when the fingers lift');
  assert.equal(await title(),selected,'lifting the fingers selected nothing else');
  assert.ok(await page.locator('#targetCard').isHidden()&&await page.locator('#stackDialog').isHidden(),'and opened nothing');
  // Pinching in, from 80 px apart to 20 px, makes the squares smaller again.
  await fingers('touchStart',40);
  for(let half=35;half>=10;half-=5)await fingers('touchMove',half);
  const pinched=await camera();
  await fingers('touchEnd',0);
  assert.ok(pinched.tileSize<lifted.tileSize,`pinching in zooms out (${lifted.tileSize} to ${pinched.tileSize} px)`);
  assert.deepEqual(errors,[]);
  await context.close();
});

test('observing both sides shows what either side knows; observing one side shows only its own',async()=>{
  const {page,errors}=await openGame();
  await startLab(page,'aiVsAiGame');
  await page.waitForFunction(()=>document.body.classList.contains('cvc'));
  // At a clean start neither side has found the other's home city.
  const homes=await page.evaluate(async()=>{
    const engine=await import('../engine/index.js');
    const game=engine.makeAiVsAiLab(),out={};
    for(const side of ['blue','red']){
      const city=game.cities.find(c=>c.owner===side),other=side==='blue'?'red':'blue';
      const seen=engine.getPlayerView(game,other).cells[city.position.y*game.width+city.position.x];
      out[side]={at:city.position,name:engine.cityName(city.id),knownToOther:!!seen?.city};
    }
    return out;
  });
  assert.ok(!homes.blue.knownToOther&&!homes.red.knownToOther,'sanity: each home city is unknown to the other side');
  const titleAfterTap=async at=>{
    await page.keyboard.press('Escape');
    await page.evaluate(pos=>window.empirataMapPaintProbe.selectMapCell(pos),at);
    const title=page.locator('#inspector .selection-title');
    return await title.count()?title.first().innerText():'';
  };
  const observe=page.getByLabel('Observe',{exact:true});
  assert.equal(await observe.inputValue(),'both','observing starts with both sides');
  assert.deepEqual(await observe.locator('option').evaluateAll(options=>options.map(option=>option.value)),['both','blue','red']);
  // The scorecards count each side's cities and units, and the view line says whose view it is.
  for(const id of ['spectatorBlue','spectatorRed'])assert.match(await page.locator(`#${id}`).innerText(),/\b1\b/,`${id} counts its one city`);
  const viewing=await page.locator('#spectatorNow').innerText();
  assert.ok(viewing.trim(),'the view line says what is shown');
  assert.equal(await titleAfterTap(homes.blue.at),homes.blue.name,'both: Blue\'s home city can be inspected');
  assert.equal(await titleAfterTap(homes.red.at),homes.red.name,'both: Red\'s home city can be inspected');
  await observe.selectOption('blue');
  assert.notEqual(await page.locator('#spectatorNow').innerText(),viewing,'the view line changes with the choice');
  assert.equal(await titleAfterTap(homes.blue.at),homes.blue.name,'Blue only: its own city shows');
  assert.notEqual(await titleAfterTap(homes.red.at),homes.red.name,'Blue only: Red\'s city is not known');
  await observe.selectOption('red');
  assert.equal(await titleAfterTap(homes.red.at),homes.red.name,'Red only: its own city shows');
  assert.notEqual(await titleAfterTap(homes.blue.at),homes.blue.name,'Red only: Blue\'s city is not known');
  assert.deepEqual(errors,[]);
});

test('observer controls show only while observing',async()=>{
  const {page,errors}=await openGame();
  assert.ok(await page.locator('#observerActions').isHidden(),'a player game has no Play or +N');
  await startLab(page,'aiVsAiGame');
  await page.waitForFunction(()=>document.body.classList.contains('cvc'));
  assert.ok(await page.locator('#observerActions').isVisible(),'observing shows Play and +N');
  await startLab(page,'newGame');
  assert.ok(await page.locator('#observerActions').isHidden(),'back in a player game they go');
  assert.deepEqual(errors,[]);
});

test('the status-line spinner turns, with Reduce Motion too',async()=>{
  for(const reducedMotion of ['no-preference','reduce']){
    // No fake clock here: CSS animations run on the real document timeline.
    const page=await browser.newPage({viewport:{width:1194,height:834},reducedMotion});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
    await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
    await page.evaluate(()=>{window.empirataEndTurnGraceMs=600000;});
    await endTurn(page);
    const spinner=page.locator('#mapBusy .spin');
    assert.ok(await spinner.isVisible(),`${reducedMotion}: the spinner shows while the turn is pending`);
    assert.equal(await spinner.evaluate(s=>s.getAnimations().filter(a=>a.playState==='running').length),1,`${reducedMotion}: its animation runs`);
    const first=await spinner.evaluate(s=>getComputedStyle(s).transform);
    await page.waitForFunction(([selector,start])=>getComputedStyle(document.querySelector(selector)).transform!==start,['#mapBusy .spin',first]);
    await page.locator('#undoEndTurn').click();
    assert.deepEqual(errors,[]);
    await page.close();
  }
});

test('a map tap that selects a unit opens a closed Selection panel, on a phone and on a tablet',async()=>{
  for(const viewport of [{width:390,height:844},{width:1194,height:834}]){
    const {page,errors}=await openGame();
    await page.setViewportSize(viewport);
    const toggle=page.locator('#toggleSelection');
    if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click();
    const [x,y]=(await unitSquare(page)).split(',').map(Number);
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-pressed'),'false',`${viewport.width}: Selection closed`);
    await page.evaluate(pos=>window.empirataMapPaintProbe.selectMapCell(pos),{x,y});
    assert.equal(await toggle.getAttribute('aria-pressed'),'true',`${viewport.width}: the tap opened Selection`);
    assert.ok(await page.locator('#selectionCard').isVisible(),`${viewport.width}: Selection shows`);
    assert.deepEqual(errors,[]);
    await page.close();
  }
});

test('Next (button and N key) opens a closed Selection panel, on a phone and on a tablet',async()=>{
  for(const viewport of [{width:390,height:844},{width:1194,height:834}]){
    const {page,errors}=await openGame();
    await page.setViewportSize(viewport);
    const toggle=page.locator('#toggleSelection');
    for(const [how,press] of [['button',()=>page.locator('#nextUnit').click()],['N key',async()=>{await page.evaluate(()=>document.activeElement.blur());await page.keyboard.press('n');}]]){
      if(await toggle.getAttribute('aria-pressed')==='true')await toggle.click();
      assert.equal(await toggle.getAttribute('aria-pressed'),'false',`${viewport.width}: Selection closed before ${how}`);
      await press();
      assert.equal(await toggle.getAttribute('aria-pressed'),'true',`${viewport.width}: ${how} opened Selection`);
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
});

test('a finished game shows the whole world, what you knew, or what Red knew',async()=>{
  const {page,errors}=await openGame();
  const finished=makeCloseQuartersLab();
  finished.roundLimit=1;finished.round=2;
  const red=finished.units.filter(u=>u.owner==='red'&&!u.aboard).length,blue=finished.units.filter(u=>u.owner==='blue').length;
  await page.locator('#saveFile').setInputFiles({name:'finished.json',mimeType:'application/json',buffer:Buffer.from(exportSave(finished))});
  await page.locator('#endgameDialog').waitFor({state:'visible'});
  await page.locator('#endgameInspect').click();
  const map=page.getByLabel('Map shows');
  assert.equal(await map.inputValue(),'world');
  assert.equal(await page.locator('#threatCount').textContent(),String(red),'every Red unit is in sight');
  const explored=async()=>{
    await page.getByRole('button',{name:'War report'}).click();
    const text=await page.locator('#warReportBody .kv').nth(1).locator('b').textContent();
    await page.keyboard.press('Escape');
    return text;
  };
  const shownWithWorld=await explored();
  assert.notEqual(shownWithWorld,'100%','the war report counts what you explored, not what the end reveals');
  await map.selectOption({label:'What you knew'});
  assert.equal(await explored(),shownWithWorld);
  await map.selectOption({label:'What Red knew'});
  assert.equal(await page.locator('#unitCount').textContent(),String(red),'Red\'s own units are counted as in Red\'s game');
  await map.selectOption({label:'What you knew'});
  assert.equal(await page.locator('#unitCount').textContent(),String(blue));
  assert.deepEqual(errors,[]);
  await page.close();
});

test('the war report opens from Overview, sums up your side, and closes with Escape',async()=>{
  const {page,errors}=await openGame();
  const report=page.getByRole('dialog',{name:'War report'});
  await page.getByRole('button',{name:'War report'}).click();
  await report.waitFor({state:'visible'});
  const own=await page.locator('#unitCount').textContent();
  const serving=await report.locator('tbody tr').evaluateAll(rows=>rows.reduce((n,row)=>n+Number(row.children[3].textContent),0));
  assert.equal(String(serving),own);
  await page.keyboard.press('Escape');
  await report.waitFor({state:'hidden'});
  assert.deepEqual(errors,[]);
  await page.close();
});

test('leaving a campaign you lead adds a win to the service record; looking at a finished game adds nothing',async()=>{
  const {page,errors}=await openGame();
  const load=game=>page.locator('#saveFile').setInputFiles({name:'game.json',mimeType:'application/json',buffer:Buffer.from(exportSave(game))});
  const record=page.locator('#serviceRecord');
  const leading=makeCampaignMap('islands',11,'user-vs-computer',false,{algorithm:'organic-v1',density:'standard',aiPolicy:{kind:'classic-dos',grade:2}});
  for(const city of leading.cities)if(!city.owner)city.owner='blue';
  await load({...leading,playId:'looked-at',roundLimit:1,round:2});
  await page.locator('#endgameDialog').waitFor({state:'visible'});
  await page.locator('#endgameInspect').click();
  await load({...leading,playId:'left'});
  await page.locator('#gameResult').waitFor({state:'hidden'});
  await openSavedGames(page);
  assert.equal(await record.locator('tbody tr').count(),0,'a finished game that was only loaded was not played here');
  await closeMenu(page);
  await startLab(page,'classicGame');
  await openSavedGames(page);
  assert.deepEqual((await record.locator('tbody tr').innerText()).split(/\t|\n/).map(s=>s.trim()).filter(Boolean),['Computer grade 2','1','1','0','0']);
  assert.deepEqual(errors,[]);
  await page.close();
});

test('the map draws the routes of your own units, and an enemy\'s only once the game is over',async()=>{
  const {page,errors}=await openGame();
  const load=game=>page.locator('#saveFile').setInputFiles({name:'game.json',mimeType:'application/json',buffer:Buffer.from(exportSave(game))});
  const routes=()=>page.evaluate(()=>window.empirataMapPaintProbe.pathsDrawn());
  const start=makeCloseQuartersLab(),seen=getPlayerView(start,'blue').enemies.find(u=>u.kind==='army');
  const away={x:seen.position.x+4,y:seen.position.y};
  const enemyMoves={...setOrder({...start,active:'red'},seen.id,{kind:'move-to',destination:away}),active:'blue'};
  await load(enemyMoves);
  await page.waitForFunction(id=>document.querySelector('#threatCount').textContent!=='0'&&document.querySelector('#toast').textContent.includes('imported'),seen.id);
  assert.equal(await routes(),0,'an enemy\'s orders are not yours to see');
  const own=start.units.find(u=>u.owner==='blue'&&u.kind==='army');
  await load(setOrder(enemyMoves,own.id,{kind:'move-to',destination:{x:own.position.x,y:own.position.y-3}}));
  await page.waitForFunction(()=>window.empirataMapPaintProbe.pathsDrawn()>0);
  assert.equal(await routes(),1,'your own unit\'s route');
  await load({...enemyMoves,roundLimit:1,round:2});
  await page.locator('#endgameDialog').waitFor({state:'visible'});
  assert.equal(await routes(),1,'the finished world shows every order');
  assert.deepEqual(errors,[]);
  await page.close();
});
