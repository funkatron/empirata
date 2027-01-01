// The site as published: the pages (the webpage, the game at play/) at stable addresses, every other file under a folder named after a hash of the files.
// Loads that layout in a browser, because addresses that work in dist/ can break one folder down.
import test from 'node:test';
import assert from 'node:assert/strict';
import {cpSync,mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {serve} from './serve.mjs';
import {launchSmokeBrowser} from './browser.mjs';
import {PAGES,fingerprint,publish,rewritePage} from '../scripts/publish-site.mjs';

const dist=fileURLToPath(new URL('../dist/',import.meta.url));

test('The fingerprint follows the files and ignores the pages',()=>{
  const copy=mkdtempSync(join(tmpdir(),'empirata-fingerprint-'));
  try{
    cpSync(dist,copy,{recursive:true});
    const before=fingerprint(copy);
    assert.match(before,/^[0-9a-f]{12}$/);
    assert.equal(fingerprint(dist),before,'the same files give the same fingerprint');
    writeFileSync(join(copy,'index.html'),'changed');
    assert.equal(fingerprint(copy),before,'a page is not part of the fingerprint');
    writeFileSync(join(copy,'styles.css'),readFileSync(join(copy,'styles.css'),'utf8')+'/* changed */');
    assert.notEqual(fingerprint(copy),before,'changing any other file changes it');
  }finally{rmSync(copy,{recursive:true,force:true});}
});

test('A page with no files of its own is refused, and outside addresses are left alone',()=>{
  assert.throws(()=>rewritePage('<a href="https://example.org/./x">x</a>','v/abc'));
  assert.equal(rewritePage('<link href="./a.css"><a href="https://example.org/">x</a><a href="../up">y</a>','v/abc'),
    '<link href="./v/abc/a.css"><a href="https://example.org/">x</a><a href="../up">y</a>');
});

test('Only addresses of moved files are rewritten, from the page\'s own folder',()=>{
  const moved=path=>path==='a.css'||path==='ui/site.js';
  assert.equal(rewritePage('<link href="../a.css"><a href="../">home</a><a href="./b">b</a>','v/abc','play/index.html',moved),
    '<link href="../v/abc/a.css"><a href="../">home</a><a href="./b">b</a>','a link to the webpage is not a file');
  assert.equal(rewritePage('<a href="./play/">Play</a><a href="./">home</a><script src="./ui/site.js"></script>','v/abc','index.html',moved),
    '<a href="./play/">Play</a><a href="./">home</a><script src="./v/abc/ui/site.js"></script>');
});

test('The published layout loads and plays with every file under the fingerprinted folder',async()=>{
  const output=mkdtempSync(join(tmpdir(),'empirata-site-'));
  const folder=publish(dist,output);
  const server=await serve(pathToFileURL(output+'/'));
  let browser;
  try{
    for(const page of PAGES)assert.ok(existsSync(join(output,page)),`${page} stays at the top`);
    assert.ok(!existsSync(join(output,'styles.css')),'no other file stays at the top');
    browser=await launchSmokeBrowser('webkit');
    const page=await browser.newPage({viewport:{width:1024,height:1366}});
    const errors=[],failed=[],asked=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',response=>{
      const path=new URL(response.url()).pathname;
      asked.push(path);
      if(response.status()>=400)failed.push(path);
    });
    const origin=`http://127.0.0.1:${server.address().port}`;
    await page.goto(`${origin}/play/`);
    await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
    // The terrain art is addressed from a script and the fonts from the stylesheet: both must follow the move.
    await page.waitForFunction(()=>document.fonts.status==='loaded'&&[...document.fonts].some(font=>font.status==='loaded'));
    if(await page.locator('#gameMenuDialog').isVisible())await page.keyboard.press('Escape');
    // The first tap starts the audio system, which then fetches the recordings.
    const sounds=page.waitForResponse(response=>response.url().endsWith('.mp3'));
    const round=Number(await page.locator('#round').textContent());
    await page.locator('#nextRound').click();
    await page.waitForFunction(next=>document.querySelector('#round').textContent===String(next),round+1);
    await sounds;
    assert.deepEqual(failed,[]);
    assert.deepEqual(errors,[]);
    const outside=()=>asked.filter(path=>!['/','/play/'].includes(path)&&!path.startsWith(`/${folder}/`));
    assert.deepEqual(outside(),[],'every file but the page comes from the fingerprinted folder');
    for(const kind of ['.css','.js','.svg','.woff2','.mp3'])assert.ok(asked.some(path=>path.endsWith(kind)),`a ${kind} file was loaded`);

    // The webpage at the root: its art and text load from the same folder, and Play opens the game.
    asked.length=0;
    await page.goto(`${origin}/`);
    await page.waitForLoadState('load');
    await page.waitForFunction(()=>document.documentElement.lang&&document.fonts.status==='loaded');
    assert.deepEqual(failed,[]);
    assert.deepEqual(errors,[]);
    assert.deepEqual(outside(),[]);
    for(const kind of ['site.css','site.js','hero-map.webp'])assert.ok(asked.some(path=>path.endsWith(kind)),`${kind} was loaded`);
    await page.getByRole('link',{name:'Play now'}).click();
    await page.waitForURL(`${origin}/play/`);
    await page.locator('#map').waitFor();
    // An address of the game from before v0.13.0, with a query or hash, goes on to the game.
    await page.goto(`${origin}/?from=bookmark`);
    await page.waitForURL(`${origin}/play/?from=bookmark`);

    asked.length=0;
    await page.goto(`${origin}/terrain-showcase.html`);
    await page.waitForFunction(()=>window.__terrainShowcaseReady===true);
    assert.equal(asked.filter(path=>path.startsWith(`/${folder}/terrain/`)).length,3,'the textures come from the fingerprinted folder');
    assert.deepEqual(failed,[]);
    assert.deepEqual(errors,[]);
  }finally{
    await browser?.close();
    await new Promise(done=>server.close(done));
    rmSync(output,{recursive:true,force:true});
  }
});
