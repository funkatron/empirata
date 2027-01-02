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

// ---- On the map (S4). The renderer itself, at exact sizes; then the game.

/**
 * Opens a page with `window.draw(options)`: the renderer on a canvas of its own, over a stretch of a real map.
 * Squares: a city with a transport, a cruiser, a dimmed or faded cruiser, and an army on land.
 */
async function openRenderer(){
  const map=await browser.newPage({viewport:{width:900,height:700}});
  const failures=[];map.on('pageerror',e=>failures.push(e.message));
  await map.goto(`http://127.0.0.1:${server.address().port}/play/`);
  await map.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  await map.evaluate(async()=>{
    const E=await import('../engine/index.js'),{createRenderer}=await import('../ui/render.js'),{isTerrainAtlasReady}=await import('../ui/map-art.js');
    const frame=()=>new Promise(done=>requestAnimationFrame(done));
    while(!isTerrainAtlasReady())await frame();
    const game=E.makeCampaignMap('continents',83,'user-vs-computer',false,{algorithm:'organic-v1'});
    const army=E.makeRulesLab().units.find(unit=>unit.kind==='army'),base={...army,owner:'blue',damage:0};
    const port=game.cities.find(city=>E.isCoastal(game,city.position));port.owner='blue';
    const {x,y}=port.position,terrainAt=(x,y)=>{const t=game.tiles[y*game.width+x];return t?.terrain??t;};
    const around=[];for(let dy=-2;dy<=2;dy++)for(let dx=-3;dx<=3;dx++)if(dx||dy)around.push({x:x+dx,y:y+dy});
    const sea=around.find(p=>terrainAt(p.x,p.y)==='sea'),land=around.find(p=>terrainAt(p.x,p.y)==='land'&&!game.cities.some(c=>c.position.x===p.x&&c.position.y===p.y));
    game.units=[{...base,id:'docked',kind:'transport',position:{x,y}},{...base,id:'cruiser',kind:'cruiser',position:sea},{...base,id:'tank',position:land}];
    // Chart the map as the blue side sees it; views with fewer units keep this chart.
    E.updateAllKnowledge(game);
    window.place={port:{x,y},sea,land};
    window.frames=async n=>{for(let i=0;i<n;i++)await frame();};
    /** Renders until nothing is waiting (or for one frame) and keeps the renderer for the next call. */
    window.draw=async({tile,ratio=1,units=game.units.map(u=>u.id),pickable=null,postPaint=null,pan=0,fresh=true,settle=true})=>{
      if(fresh){
        const canvas=document.createElement('canvas');canvas.style.cssText='position:fixed;inset:0;z-index:99;width:800px;height:600px';
        canvas.width=800*ratio;canvas.height=600*ratio;document.body.append(canvas);
        window.canvas?.remove();window.canvas=canvas;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.scale(ratio,ratio);
        window.renderer=createRenderer(canvas,ctx);
      }
      const shown={...game,units:game.units.filter(u=>units.includes(u.id))},view=E.getPlayerView(shown,'blue');
      window.view={tile,ratio,cameraX:(x+.5)*tile-400+pan,cameraY:(y+.5)*tile-300};
      window.renderer.paint({view,game:shown,viewer:'blue',tileSize:tile,cameraX:window.view.cameraX,cameraY:window.view.cameraY,
        revealSpectatorTerrain:false,selectedUnit:null,selectedCity:null,spectatorContact:null,spectatorCity:null,pickable,postPaint});
      if(settle){while(window.renderer.mapPaintStats.pendingSymbols)await frame();await window.frames(2);}
      return window.renderer.mapPaintStats;
    };
    window.square=({x,y})=>{const {tile,ratio,cameraX,cameraY}=window.view,size=Math.floor(tile*ratio);
      return Array.from(window.canvas.getContext('2d').getImageData(Math.round((x*tile-cameraX)*ratio),Math.round((y*tile-cameraY)*ratio),size,size).data);};
  });
  return {map,failures};
}

test('C5: close symbols begin at 96 points, and a pan paints no new ones',async()=>{
  const {map,failures}=await openRenderer();
  const below=await map.evaluate(()=>window.draw({tile:95.9}));
  assert.deepEqual([below.symbolPictures,below.pendingSymbols],[0,0]);
  const at=await map.evaluate(()=>window.draw({tile:96,fresh:false}));
  assert.ok(at.symbolPictures>=4,`the port, the transport in it, the cruiser and the army: ${at.symbolPictures} pictures`);
  const before=await map.evaluate(()=>{window.painted=0;const make=document.createElement.bind(document);
    document.createElement=(...args)=>{if(args[0]==='canvas')window.painted++;return make(...args);};
    return window.draw({tile:96,fresh:false,pan:48}).then(()=>window.painted);});
  assert.equal(before,0,'no canvas is made for a symbol during the pan');
  assert.deepEqual(failures,[]);
  await map.close();
});

test('C6: a square changes from flat to close at once, never to a mix of the two',async()=>{
  const {map,failures}=await openRenderer();
  const looks=await map.evaluate(async()=>{
    // A clock that leaps makes the renderer paint exactly one picture in each frame.
    let now=0;performance.now=()=>now+=1000;
    const seen=new Set(),pictures=[];
    await window.draw({tile:96,settle:false});pictures.push(window.renderer.mapPaintStats.symbolPictures);seen.add(window.square(window.place.port).join());
    while(window.renderer.mapPaintStats.pendingSymbols){await window.frames(1);seen.add(window.square(window.place.port).join());}
    await window.frames(3);seen.add(window.square(window.place.port).join());
    return {looks:seen.size,first:pictures[0]};
  });
  assert.deepEqual(looks,{looks:2,first:1});
  assert.deepEqual(failures,[]);
  await map.close();
});

test('C8: a unit dimmed while another is picked fades as one picture',async()=>{
  const {map,failures}=await openRenderer();
  const worst=await map.evaluate(async()=>{
    const look=async options=>{await window.draw({tile:96,...options});return window.square(window.place.sea);};
    const water=await look({units:['docked','tank']}),full=await look({}),dimmed=await look({pickable:new Set()});
    const changed=full.filter((v,i)=>v!==water[i]).length;
    return {changed,off:Math.max(...dimmed.map((v,i)=>Math.abs(v-(.55*water[i]+.45*full[i]))))};
  });
  assert.ok(worst.changed>1000,`sanity: the cruiser shows, ${worst.changed} values`);
  assert.ok(worst.off<=3,`off by ${worst.off} of 255`);
  assert.deepEqual(failures,[]);
  await map.close();
});

test('C7: in the attack replay a ship is a close symbol without wake or smoke',async()=>{
  const {map,failures}=await openRenderer();
  const off=await map.evaluate(async()=>{
    const {paintSymbolPicture}=await import('../ui/symbol-paint.js'),ink='#68c4f1',night='#0b1b25';
    // A whole square of the canvas, as main.ts paintReplay covers it.
    const replay=()=>{const ctx=window.canvas.getContext('2d');ctx.fillStyle=night;ctx.fillRect(200,200,128,128);window.renderer.drawReplayUnit('cruiser',200,200,128,ink);};
    await window.draw({tile:128,postPaint:replay});
    const shown=window.canvas.getContext('2d').getImageData(200,200,128,128).data;
    const expected=document.createElement('canvas');expected.width=expected.height=128;
    const ctx=expected.getContext('2d');ctx.fillStyle=night;ctx.fillRect(0,0,128,128);ctx.drawImage(paintSymbolPicture('cruiser',ink,'dry',128),0,0);
    const wanted=ctx.getImageData(0,0,128,128).data;
    return Math.max(...shown.map((v,i)=>Math.abs(v-wanted[i])));
  });
  assert.ok(off<=1,`off by ${off} of 255`);
  assert.deepEqual(failures,[]);
  await map.close();
});

test('C12: a symbol stays inside its own square',async()=>{
  const {map,failures}=await openRenderer();
  const outside=await map.evaluate(async()=>{
    const whole=()=>{const {data}=window.canvas.getContext('2d').getImageData(0,0,800,600);return data;};
    await window.draw({tile:100,units:['docked','tank']});const without=whole();
    await window.draw({tile:100});const withIt=whole(),{cameraX,cameraY}=window.view,{x,y}=window.place.sea,left=x*100-cameraX,top=y*100-cameraY;
    let count=0;
    for(let i=0;i<without.length;i+=4){
      const px=i/4%800,py=Math.floor(i/4/800);
      if(px>=left-1&&px<left+101&&py>=top-1&&py<top+101)continue;
      if([0,1,2].some(c=>without[i+c]!==withIt[i+c]))count++;
    }
    return count;
  });
  assert.equal(outside,0);
  assert.deepEqual(failures,[]);
  await map.close();
});

for(const [name,options] of [['an iPad',{viewport:{width:1194,height:834}}],['a phone',{viewport:{width:390,height:844},deviceScaleFactor:3}]])
  test(`in the game on ${name}, zooming in and out past 96 points always settles`,async()=>{
    const game=await browser.newPage(options),failures=[];game.on('pageerror',e=>failures.push(e.message));
    await game.goto(`http://127.0.0.1:${server.address().port}/play/`);
    await game.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
    const home=await game.evaluate(async()=>{
      const E=await import('../engine/index.js'),campaign=E.makeCampaignMap('continents',83,'user-vs-computer',false,{algorithm:'organic-v1'});
      await E.saveLocally(campaign);
      return campaign.cities.find(city=>city.owner==='blue').position;
    });
    await game.reload();
    await game.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
    for(const close of await game.locator('.panel-close').all())if(await close.isVisible())await close.click();
    const tile=()=>game.evaluate(()=>window.empirataMapPaintProbe.camera().tileSize),stats=()=>game.evaluate(()=>window.empirataMapPaintProbe.stats());
    for(let n=0;n<60&&await tile()<96;n++)await game.locator('#zoomIn').click();
    assert.ok(await tile()>=96,'sanity: zoomed in');
    await game.evaluate(at=>window.empirataMapPaintProbe.centerOn(at),home);
    for(let n=0;n<5;n++){await game.locator('#zoomOut').click();await game.locator('#zoomIn').click();}
    await game.waitForFunction(()=>{const {symbolPictures,pendingSymbols}=window.empirataMapPaintProbe.stats();return symbolPictures>0&&pendingSymbols===0;});
    assert.ok((await stats()).symbolPictures>0);
    assert.deepEqual(failures,[]);
    await game.close();
  });
