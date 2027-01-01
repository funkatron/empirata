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

// That the webpage leads to the game, and the game back to it, is checked in a browser:
// smoke/published-site.mjs and smoke/page-structure.mjs.
test('The webpage forwards old game links to the game, before the page draws',()=>{
  // Seat links mailed before v0.13.0 are /#seat=…: anything with a query or hash goes on to the game, before the page draws.
  const forward=webpage.match(/<script>([^<]+)<\/script>/);
  assert.ok(forward&&webpage.indexOf(forward[0])<webpage.indexOf('<link rel="stylesheet"'),'the forward runs first');
  const go=address=>{let to=null;const location={...address,replace:url=>{to=url;}};vm.runInNewContext(forward[1],{location});return to;};
  assert.equal(go({search:'',hash:'#seat=abc'}),'play/#seat=abc');
  assert.equal(go({search:'?x=1',hash:''}),'play/?x=1');
  assert.equal(go({search:'',hash:''}),null,'the plain address shows the webpage');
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
// The Observe choices, scorecards and status line are checked in a browser: smoke/ui-behavior.mjs,
// smoke/observer.mjs and smoke/page-structure.mjs.
// Pinch zoom is checked with real touches in smoke/ui-behavior.mjs, and its arithmetic in tests/ui-gestures.test.mjs.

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

// The result dialog's name, description and buttons are checked in a browser: smoke/page-structure.mjs.

test('The terrain atlas is published unchanged',()=>{
  const source=readFileSync(new URL('../public/terrain-atlas.svg',import.meta.url),'utf8');
  assert.equal(readFileSync(new URL('terrain-atlas.svg',site),'utf8'),source);
  // That the page finds it, one folder above its files, is checked in a browser: smoke/published-site.mjs.
});

test('The terrain textures are published unchanged',()=>{
  for(const name of ['grass','sand','water']){
    const source=readFileSync(new URL(`../public/terrain/${name}.webp`,import.meta.url));
    assert.ok(readFileSync(new URL(`terrain/${name}.webp`,site)).equals(source),name);
  }
  // That a page finds them, one folder above its files, is checked in a browser: smoke/published-site.mjs.
});

test('The portrait sheets are published unchanged',()=>{
  // That each unit type and each city or port shows its own picture from them is checked in a browser:
  // smoke/page-structure.mjs.
  const sheets=readdirSync(new URL('../public/',import.meta.url)).filter(name=>/portraits.*\.(webp|jpg)$/.test(name));
  assert.ok(sheets.length>=2,`sanity: found ${sheets.length} portrait sheets`);
  for(const sheet of sheets)
    assert.ok(readFileSync(new URL(sheet,site)).equals(readFileSync(new URL(`../public/${sheet}`,import.meta.url))),sheet);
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
