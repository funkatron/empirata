// Close-zoom symbols smoke: the recorded gradient bounds are right, each symbol shows its owner's color, water
// belongs to ships under way only, painting is repeatable, and the showcase takes its timings.
// agents/unit-symbols-ooda-plan.md, S3. No time limits here: CI machines vary.
// Run after `npm run build`. EMPIRATA_SMOKE_ENGINE=chromium|webkit (default chromium).
import test,{after,before} from 'node:test';
import assert from 'node:assert/strict';
import {launchSmokeBrowser} from './browser.mjs';
import {serve} from './serve.mjs';

const SHIPS=['transport','submarine','carrier','destroyer','cruiser','battleship'];
let server,browser,page,errors;
before(async()=>{
  server=await serve();browser=await launchSmokeBrowser('chromium');
  page=await browser.newPage({viewport:{width:1194,height:834}});
  errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/unit-showcase.html`);
  await page.waitForFunction(()=>window.__unitShowcaseReady===true);
});
after(async()=>{await browser?.close();server?.close();});

test('the recorded top and height of each gradient are the shape\'s own, and no tall part lacks one',async()=>{
  const parts=await page.evaluate(async()=>{
    const {SYMBOL_PARTS}=await import('./ui/symbol-parts.js');
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');document.body.append(svg);
    const measured=Object.entries(SYMBOL_PARTS).flatMap(([kind,parts])=>parts.map((part,i)=>{
      const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',part.d);svg.append(path);
      const {y,height}=path.getBBox();
      return {name:`${kind} ${i}`,fill:part.fill,shade:part.shade,y,height};
    }));
    svg.remove();
    return measured;
  });
  assert.ok(parts.length>200,`sanity: ${parts.length} parts`);
  for(const {name,fill,shade,y,height} of parts){
    if(shade)assert.ok(Math.abs(shade[0]-y)<.01&&Math.abs(shade[1]-height)<.01,`${name}: recorded ${shade}, measured ${y}, ${height}`);
    else if(fill&&fill!=='glass')assert.ok(height<1.21,`${name} is ${height} high and has one plain color`);
  }
});

test('a symbol carries its owner\'s color',async()=>{
  const wrong=await page.evaluate(async()=>{
    const {SYMBOL_PARTS}=await import('./ui/symbol-parts.js'),{paintSymbolPicture}=await import('./ui/symbol-paint.js'),{PLAYER}=await import('./ui/palette.js');
    const strongest=rgb=>rgb.indexOf(Math.max(...rgb));
    return Object.keys(SYMBOL_PARTS).flatMap(kind=>['blue','red','green'].filter(owner=>{
      const {data}=paintSymbolPicture(kind,PLAYER[owner],'dry',128).getContext('2d').getImageData(0,0,128,128);
      const sum=[0,0,0];
      for(let i=0;i<data.length;i+=4)if(data[i+3]===255)for(let c=0;c<3;c++)sum[c]+=data[i+c];
      return strongest(sum)!==({red:0,green:1,blue:2})[owner];
    }).map(owner=>`${owner} ${kind}`));
  });
  assert.deepEqual(wrong,[]);
});

test('only ships under way have wake and smoke, and painting twice gives the same picture',async()=>{
  const kinds=await page.evaluate(async()=>{
    const {SYMBOL_PARTS}=await import('./ui/symbol-parts.js'),{paintSymbolPicture}=await import('./ui/symbol-paint.js');
    const pixels=(kind,state)=>paintSymbolPicture(kind,'#68c4f1',state,128).getContext('2d').getImageData(0,0,128,128).data.join();
    return Object.keys(SYMBOL_PARTS).map(kind=>{const open=pixels(kind,'open');return {kind,water:open!==pixels(kind,'dry'),same:open===pixels(kind,'open')};});
  });
  assert.deepEqual(kinds.filter(k=>k.water).map(k=>k.kind).sort(),[...SHIPS].sort());
  assert.deepEqual(kinds.filter(k=>!k.same),[]);
});

test('the showcase takes every timing',async()=>{
  await page.waitForFunction(()=>document.querySelector('[data-testid="timings"]').getAttribute('aria-busy')==='false',null,{timeout:120_000});
  const times=await page.locator('[data-testid="time"]').allTextContents();
  assert.equal(times.length,6);
  for(const time of times)assert.match(time,/^\d+(\.\d)? ms$/);
  assert.deepEqual(errors,[]);
});
