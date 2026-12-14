import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import vm from 'node:vm';
import * as engine from '../dist/engine/index.js';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('Inspection and cargo controls render stable names while retaining type and identity',async()=>{
  const {selectedUnitBlock,spectatorUnitBlock}=await import('../dist/ui/inspector-panel.js');
  const game=engine.makeCloseQuartersLab(),view=engine.getPlayerView(game,'blue');
  for(const unit of view.ownUnits){
    for(const block of [u=>selectedUnitBlock(view,u),u=>spectatorUnitBlock(view,u)]){
      const rendered=block(unit);
      assert.ok(rendered.includes(engine.unitName(unit)));
      assert.ok(rendered.includes(engine.STATS[unit.kind].name));
      assert.ok(!rendered.includes(`#${unit.id}`));
    }
  }
  const ship=view.ownUnits.find(u=>u.kind==='transport'),cargo=view.ownUnits.find(u=>u.kind==='army');
  cargo.aboard=ship.id;
  const rendered=selectedUnitBlock(view,ship);
  assert.ok(rendered.includes(`data-cargo="${cargo.id}"`),'Buttons keep the real order target ID');
  assert.ok(rendered.includes(`Select ${engine.unitName(cargo)}`));
});

test('Standalone browser build contains the map, styles and controls',()=>{
  assert.match(html,/<canvas id="map"/);
  assert.match(html,/<style>/);
  assert.doesNotMatch(html,/src="\.\/ui\/main\.js"/);
  assert.doesNotMatch(html,/href="\.\/styles\.css"/);
  assert.match(html,/loadShipButton/);
  assert.match(html,/unloadShipButton/);
});
test('Standalone browser build embeds the fonts and their licence',()=>{
  assert.equal(html.match(/data:font\/woff2;base64,/g)?.length,4);
  assert.doesNotMatch(html,/\.\/fonts\//);
  assert.match(html,/SIL Open Font License/);
});
test('Bundled application JavaScript is syntactically valid and self-contained',()=>{
  const match=html.match(/<script>\s*([\s\S]*?)<\/script>/);
  assert.ok(match,'Expected embedded bundle script');
  assert.doesNotThrow(()=>new Script(match[1],{filename:'empirata-standalone.js'}));
  assert.match(match[1],/__modules\["engine\/game\.js"\]/);
  assert.match(match[1],/__modules\["ui\/main\.js"\]/);
  assert.match(match[1],/__load\('ui\/main\.js'\)/);
});

test('AI spectator controls support dual intelligence and scorecards',()=>{
  assert.match(html,/id="spectatorSide"/);
  assert.match(html,/<option value="both"[^>]*>Blue \+ Red intelligence<\/option>/);
  assert.match(html,/id="spectatorNow"/);
  assert.match(html,/id="spectatorBlue"/);
  assert.match(html,/id="spectatorRed"/);
  assert.match(html,/id="autoPlay"/);
  assert.match(html,/id="advanceRounds"/);
  assert.match(html,/id="roundSpeed"/);
  for(const speed of [1,10,50,100])assert.match(html,new RegExp(`<option value="${speed}"[^>]*>${speed} rounds?<\\/option>`));
  assert.match(html,/id="statusLine"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(html,/id="mapBusy"[^>]*hidden/);
  const mainSource=readFileSync(new URL('../src/ui/main.ts',import.meta.url),'utf8');
  assert.match(mainSource,/mergeSpectatorPlayerViews/);
  assert.match(mainSource,/spectatorMode\s*===\s*['"]both['"]/);
  assert.match(html,/spectatorBlue/);
  assert.match(html,/spectatorRed/);
});

test('Touch map supports pinch gestures without dispatching accidental taps',()=>{
  assert.match(html,/function beginPinch\(/);
  const mainSource=readFileSync(new URL('../src/ui/main.ts',import.meta.url),'utf8');
  assert.match(mainSource,/pinchFrame\(/);
  assert.match(mainSource,/from '\.\/gestures\.js'/);
  assert.match(html,/__modules\["ui\/camera\.js"\]/);
  assert.match(html,/__modules\["ui\/gestures\.js"\]/);
  assert.match(html,/shouldEmitTap/);
  assert.match(html,/if\s*\(pinch\s*\|\|\s*suppressTap\)/);
  assert.match(html,/id="fitWorld"/);
});

test('Endgame modal opens once, stays dismissed during inspection, and resets on load',async()=>{
  const {endgameModal}=await import('../dist/ui/endgame.js');
  class Control extends EventTarget{
    textContent='';focusCount=0;
    focus(){this.focusCount++;}
    click(){this.dispatchEvent(new Event('click'));}
  }
  class Dialog extends Control{
    open=false;opens=0;
    showModal(){this.open=true;this.opens++;}
    close(){this.open=false;this.dispatchEvent(new Event('close'));}
  }
  const dialog=new Dialog(),title=new Control(),detail=new Control(),inspect=new Control(),map=new Control();
  const modal=endgameModal(dialog,title,detail,inspect,map);
  modal.update(false,'','');assert.equal(dialog.open,false);
  for(const heading of ['You won','You lost','RED wins','Draw']){
    modal.reset();modal.update(true,heading,'Finished in round 12.');
    assert.equal(dialog.open,true);assert.equal(title.textContent,heading);assert.equal(detail.textContent,'Finished in round 12.');
    assert.ok(inspect.focusCount>0);
    inspect.click();assert.equal(dialog.open,false);assert.ok(map.focusCount>0);
    const opens=dialog.opens;modal.update(true,heading,'Finished in round 12.');
    assert.equal(dialog.opens,opens,'Inspection refresh must not reopen the modal');
    modal.show();assert.equal(dialog.open,true,'Result can be reopened');
    dialog.close(); // Native Escape dismissal also uses the close event.
    modal.update(true,heading,'Finished in round 12.');assert.equal(dialog.open,false);
  }
  modal.reset();modal.update(true,'BLUE wins','Imported finished game');assert.equal(dialog.open,true);
  modal.update(false,'','');assert.equal(dialog.open,false);
});

test('Endgame dialog has accessible labels and reuses save and restart actions',()=>{
  assert.match(html,/<dialog id="endgameDialog"[^>]*aria-labelledby="endgameTitle"[^>]*aria-describedby="endgameDetail"/);
  for(const id of ['endgameInspect','endgameExport','endgameNewGame','resultReview'])assert.ok(html.includes(`id="${id}"`));
  const source=readFileSync(new URL('../dist/ui/main.js',import.meta.url),'utf8');
  assert.match(source,/el\('endgameExport'\).*el\('exportSave'\)\.click\(\)/);
  assert.match(source,/el\('endgameNewGame'\).*el\('resultNewGame'\)\.click\(\)/);
});


test('Standalone Pages bundle embeds the terrain atlas rather than requesting an absent file',()=>{
  const source=readFileSync(new URL('../public/terrain-atlas.svg',import.meta.url),'utf8');
  const embedded=html.match(/atlas\.src\s*=\s*["'](data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+))["']/);
  assert.ok(embedded,'Standalone bundle must embed its terrain atlas as a data URL');
  assert.equal(Buffer.from(embedded[2],'base64').toString('utf8'),source,'Embedded atlas must match the authored source asset');
  assert.doesNotMatch(html,/atlas\.src\s*=\s*["']\.\/terrain-atlas\.svg["']/);
});


test('Every unit class has an inspector portrait in the offline Pages bundle',async()=>{
  const {unitHeading}=await import('../dist/ui/inspector-panel.js');
  const positions=new Set();
  for(const kind of engine.UNIT_TYPES){
    const heading=unitHeading({id:'u1',owner:'blue',kind});
    assert.ok(heading.includes(`class="unit-portrait portrait-${kind} faction-blue"`));
    const position=html.match(new RegExp(`\\.portrait-${kind}\\s*\\{\\s*background-position: ([^;]+);`))?.[1];
    assert.ok(position,`Expected a portrait atlas position for ${kind}`);
    positions.add(position);
  }
  assert.equal(positions.size,engine.UNIT_TYPES.length);
  const source=readFileSync(new URL('../public/unit-portraits.webp',import.meta.url));
  assert.ok(html.includes('data:image/webp;base64,'+source.toString('base64')));
  assert.ok(!html.includes("url('./unit-portraits.webp')"));
});

test('City and port portraits use the correct ownership row in the offline inspector',async()=>{
  const {cityHeading}=await import('../dist/ui/inspector-panel.js');
  for(const owner of ['blue','red','green',null]){
    for(const coastal of [false,true]){
      const kind=coastal?'port':'city';
      const heading=cityHeading({id:'c1',owner},coastal,'Known city');
      assert.ok(heading.includes(`place-${kind} owner-${owner??'neutral'}`));
    }
  }
  const source=readFileSync(new URL('../public/city-port-portraits.jpg',import.meta.url));
  assert.ok(html.includes('data:image/jpeg;base64,'+source.toString('base64')));
  assert.ok(!html.includes("url('./city-port-portraits.jpg')"));
});
