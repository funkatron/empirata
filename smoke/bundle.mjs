import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readdirSync,readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as engine from '../dist/engine/index.js';

// The built site in dist/ is what GitHub Pages publishes, file for file.
const site=new URL('../dist/',import.meta.url);
// The game is at play/; the site root is the webpage.
const html=readFileSync(new URL('play/index.html',site),'utf8');
const webpage=readFileSync(new URL('index.html',site),'utf8');
const css=readFileSync(new URL('styles.css',site),'utf8');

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

test('The published game has the map and controls, and loads its styles and script from the site root',()=>{
  assert.match(html,/<canvas id="map"/);
  assert.match(html,/href="\.\.\/styles\.css"/);
  assert.match(html,/<script type="module" src="\.\.\/ui\/main\.js">/);
  assert.match(uiScripts(),/loadShipButton/);
  assert.match(uiScripts(),/unloadShipButton/);
});
test('The webpage at the site root leads to the game and forwards old game links there',()=>{
  assert.ok(!/<canvas id="map"/.test(webpage),'the game is not at the root');
  assert.match(webpage,/<a class="site-action site-play" href="\.\/play\/">/);
  // Seat links mailed before v0.13.0 are /#seat=…: anything with a query or hash goes on to the game, before the page draws.
  const forward=webpage.match(/<script>([^<]+)<\/script>/);
  assert.ok(forward&&webpage.indexOf(forward[0])<webpage.indexOf('<link rel="stylesheet"'),'the forward runs first');
  const go=address=>{let to=null;const location={...address,replace:url=>{to=url;}};vm.runInNewContext(forward[1],{location});return to;};
  assert.equal(go({search:'',hash:'#seat=abc'}),'play/#seat=abc');
  assert.equal(go({search:'?x=1',hash:''}),'play/?x=1');
  assert.equal(go({search:'',hash:''}),null,'the plain address shows the webpage');
});
test('The game links back to the webpage from Settings',()=>{
  assert.match(html,/<a class="menu-link start-aligned" id="siteLink" href="\.\.\/"/);
});
test('The published site ships the fonts and their licence',()=>{
  const fonts=[...css.matchAll(/url\('\.\/fonts\/([^']+\.woff2)'\)/g)].map(match=>match[1]);
  assert.equal(fonts.length,4);
  for(const font of fonts)assert.ok(existsSync(new URL(`fonts/${font}`,site)),font);
  assert.match(readFileSync(new URL('fonts/OFL.txt',site),'utf8'),/SIL Open Font License/);
});
/** Every file under `directory`, as paths relative to the site root. */
function filesUnder(directory){
  return readdirSync(new URL(directory,site),{withFileTypes:true}).flatMap(entry=>
    entry.isDirectory()?filesUnder(`${directory}${entry.name}/`):[`${directory}${entry.name}`]);
}
/** The text of every script the page's interface is made of. */
const uiScripts=()=>filesUnder('ui/').filter(file=>file.endsWith('.js')).map(file=>readFileSync(new URL(file,site),'utf8')).join('\n');
test('Everything the published site refers to is in the site, by a relative address',()=>{
  // The site lives in a subfolder on GitHub Pages, so an address starting with "/" would point outside it.
  const missing=[],absolute=[];
  const check=(from,reference)=>{
    if(/^(data:|https?:|#|mailto:)/.test(reference))return;
    if(reference.startsWith('/')){absolute.push(`${from} -> ${reference}`);return;}
    const target=new URL(reference.split(/[?#]/)[0],new URL(from,site));
    if(!existsSync(target))missing.push(`${from} -> ${reference}`);
  };
  for(const page of filesUnder('').filter(file=>file.endsWith('.html'))){
    const text=readFileSync(new URL(page,site),'utf8');
    for(const match of text.matchAll(/\b(?:src|href)="([^"]+)"/g))check(page,match[1]);
    const map=text.match(/<script type="importmap">([^<]+)<\/script>/);
    if(map)for(const target of Object.values(JSON.parse(map[1]).imports))check(page,target);
  }
  for(const sheet of filesUnder('').filter(file=>file.endsWith('.css')))
    for(const match of readFileSync(new URL(sheet,site),'utf8').matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g))check(sheet,match[1]);
  const mapped=new Set(Object.keys(JSON.parse(html.match(/<script type="importmap">([^<]+)<\/script>/)[1]).imports));
  let modules=0;
  for(const script of filesUnder('').filter(file=>file.endsWith('.js')&&!file.startsWith('vendor/'))){
    modules++;
    for(const match of readFileSync(new URL(script,site),'utf8').matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)){
      // A bare package name is resolved by the page's import map; Node built-ins belong to server-side modules.
      if(mapped.has(match[1])||match[1].startsWith('node:'))continue;
      if(!match[1].startsWith('.')){missing.push(`${script} -> ${match[1]} (not in the import map)`);continue;}
      check(script,match[1]);
    }
  }
  assert.ok(modules>20,'the scan found the application modules');
  assert.deepEqual(absolute,[]);
  assert.deepEqual(missing,[]);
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
  assert.match(uiScripts(),/function beginPinch\(/);
  const mainSource=readFileSync(new URL('../src/ui/main.ts',import.meta.url),'utf8');
  assert.match(mainSource,/pinchFrame\(/);
  assert.match(mainSource,/from '\.\/gestures\.js'/);
  for(const module of ['ui/camera.js','ui/gestures.js'])assert.ok(existsSync(new URL(module,site)),module);
  assert.match(uiScripts(),/shouldEmitTap/);
  assert.match(uiScripts(),/if\s*\(pinch\s*\|\|\s*suppressTap\)/);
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


test('The terrain atlas is published unchanged and addressed from the script that loads it',()=>{
  const source=readFileSync(new URL('../public/terrain-atlas.svg',import.meta.url),'utf8');
  assert.equal(readFileSync(new URL('terrain-atlas.svg',site),'utf8'),source);
  // From the script, not the page: the published page sits one folder above its files (scripts/publish-site.mjs).
  assert.match(uiScripts(),/atlas\.src\s*=\s*new URL\(["']\.\.\/terrain-atlas\.svg["'],\s*import\.meta\.url\)\.href/);
});


test('Every unit class has an inspector portrait in the published site',async()=>{
  const {unitHeading}=await import('../dist/ui/inspector-panel.js');
  const positions=new Set();
  for(const kind of engine.UNIT_TYPES){
    const heading=unitHeading({id:'u1',owner:'blue',kind});
    assert.ok(heading.includes(`class="unit-portrait portrait-${kind} faction-blue"`));
    const position=css.match(new RegExp(`\\.portrait-${kind}\\s*\\{\\s*background-position: ([^;]+);`))?.[1];
    assert.ok(position,`Expected a portrait atlas position for ${kind}`);
    positions.add(position);
  }
  assert.equal(positions.size,engine.UNIT_TYPES.length);
  const source=readFileSync(new URL('../public/unit-portraits.webp',import.meta.url));
  assert.ok(css.includes("url('./unit-portraits.webp')"));
  assert.ok(readFileSync(new URL('unit-portraits.webp',site)).equals(source));
});

test('City and port portraits use the correct ownership row and are published',async()=>{
  const {cityHeading}=await import('../dist/ui/inspector-panel.js');
  for(const owner of ['blue','red','green',null]){
    for(const coastal of [false,true]){
      const kind=coastal?'port':'city';
      const heading=cityHeading({id:'c1',owner},coastal,'Known city');
      assert.ok(heading.includes(`place-${kind} owner-${owner??'neutral'}`));
    }
  }
  const source=readFileSync(new URL('../public/city-port-portraits.jpg',import.meta.url));
  assert.ok(css.includes("url('./city-port-portraits.jpg')"));
  assert.ok(readFileSync(new URL('city-port-portraits.jpg',site)).equals(source));
});

test('Every recorded sound the game names is published, is an MP3 and has a credit line',()=>{
  const named=[...readFileSync(new URL('ui/sound.js',site),'utf8').matchAll(/'(sounds\/[^']+)'/g)].map(match=>match[1]);
  assert.ok(named.length>0,'the game names recordings');
  const credits=readFileSync(new URL('sounds/CREDITS.txt',site),'utf8');
  for(const address of named){
    assert.ok(existsSync(new URL(address,site)),address);
    const bytes=readFileSync(new URL(address,site));
    // An MP3 starts with a frame sync (0xFFEx) or an ID3 tag.
    assert.ok((bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0)||bytes.subarray(0,3).toString()==='ID3',`${address} is an MP3`);
    assert.ok(bytes.length<120_000,`${address} stays small`);
    assert.ok(credits.includes(address.replace('sounds/','')),`${address} is credited`);
  }
  const published=readdirSync(new URL('sounds/',site)).filter(file=>file.endsWith('.mp3')).map(file=>`sounds/${file}`);
  assert.deepEqual(published.sort(),[...named].sort(),'no unused recordings are published');
});
