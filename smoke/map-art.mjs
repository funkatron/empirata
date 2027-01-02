// Map art smoke: coast water is cut from the sea artwork, also when the terrain atlas loads after the
// first coastline is drawn. Replaces regexes on src/ui/map-art.ts (agents/test-follow-ups-ooda-plan.md, PR G).
// Run after `npm run build`. EMPIRATA_SMOKE_ENGINE=chromium|webkit (default chromium).
import test,{after,before} from 'node:test';
import assert from 'node:assert/strict';
import {launchSmokeBrowser,waitForAsync} from './browser.mjs';
import {serve} from './serve.mjs';

let server,browser;
before(async()=>{server=await serve();browser=await launchSmokeBrowser('chromium');});
after(async()=>{await browser?.close();server?.close();});

/** RGBA at (x,y) of a north coast and of a sea tile (variant 0), both drawn by the page's own map-art module. */
const sample=(page,[x,y])=>page.evaluate(async([x,y])=>{
  const {drawCoast,drawTerrain}=await import('../ui/map-art.js');
  const {COAST}=await import('../ui/coast-shape.js');
  const pixel=draw=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=33;
    const ctx=canvas.getContext('2d');draw(ctx);
    return Array.from(ctx.getImageData(x,y,1,1).data);
  };
  return {coast:pixel(ctx=>drawCoast(ctx,0,0,32,COAST.N)),sea:pixel(ctx=>drawTerrain(ctx,'sea',0,0,32,0,0))};
},[x,y]);

test('coast water is the sea artwork, also when the atlas arrives after the first coast is drawn',async()=>{
  const page=await browser.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const atlas=Promise.withResolvers();
  await page.route('**/terrain-atlas.svg',async route=>{await atlas.promise;await route.continue();});
  await page.goto(`http://127.0.0.1:${server.address().port}/play/`,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#map');
  const ready=()=>page.evaluate(async()=>(await import('../ui/map-art.js')).isTerrainAtlasReady());
  // (16,1) is water in a north coast: every column is at least 3 pixels deep.
  const point=[16,1];
  assert.equal(await ready(),false,'sanity: the atlas is held back');
  const early=await sample(page,point);
  atlas.resolve();
  await waitForAsync(page,async()=>(await import('../ui/map-art.js')).isTerrainAtlasReady(),undefined,{timeout:5000,what:'the terrain atlas'});
  const late=await sample(page,point);
  assert.equal(late.coast[3],255,'the coast pixel is opaque water');
  assert.deepEqual(late.coast,late.sea,'coast water matches the sea tile under it');
  assert.notDeepEqual(early.coast,late.coast,'the coast drawn before the atlas loaded is redrawn from it');
  assert.deepEqual(errors,[]);
  await page.close();
});

// Unit symbols (agents/unit-symbols-ooda-plan.md, C3): what two unit types share must leave enough to tell them apart.
test('no two unit types look alike, flat at 24 px or tiny at 12 px',async()=>{
  const page=await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/play/`,{waitUntil:'domcontentloaded'});
  const pairs=await page.evaluate(async()=>{
    const {drawUnit}=await import('../ui/map-art.js'),{UNIT_TYPES}=await import('../engine/index.js');
    // White fill on the dark outline: a bright pixel belongs to the unit's own shape.
    const filled=(kind,size,form)=>{
      const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
      const ctx=canvas.getContext('2d');drawUnit(ctx,kind,0,0,size,'#ffffff',form);
      const {data}=ctx.getImageData(0,0,size,size);
      return Array.from({length:size*size},(_,i)=>data[i*4]>127);
    };
    return [['flat',24],['tiny',12]].flatMap(([form,size])=>{
      const shapes=UNIT_TYPES.map(kind=>({kind,pixels:filled(kind,size,form)}));
      return shapes.flatMap((a,i)=>shapes.slice(i+1).map(b=>{
        let either=0,differ=0;
        a.pixels.forEach((on,n)=>{if(on||b.pixels[n])either++;if(on!==b.pixels[n])differ++;});
        return {form,pair:`${a.kind} and ${b.kind}`,share:differ/either};
      }));
    });
  });
  const LEAST={flat:.12,tiny:.2};
  assert.equal(pairs.length,2*28,'sanity: eight unit types');
  for(const {form,pair,share} of pairs)assert.ok(share>=LEAST[form],`${form}: ${pair} differ in ${(share*100).toFixed(1)}% of their area`);
  await page.close();
});

test('a faded unit has one opacity where its outline and fill overlap',async()=>{
  const page=await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/play/`,{waitUntil:'domcontentloaded'});
  const highest=await page.evaluate(async()=>{
    const {drawUnit}=await import('../ui/map-art.js');
    const canvas=document.createElement('canvas');canvas.width=canvas.height=48;
    const ctx=canvas.getContext('2d');ctx.globalAlpha=.48;
    return ['flat','tiny'].map(form=>{
      ctx.clearRect(0,0,48,48);drawUnit(ctx,'fighter',0,0,48,'#ffffff',form);
      return Math.max(...ctx.getImageData(0,0,48,48).data.filter((_,i)=>i%4===3));
    });
  });
  for(const alpha of highest)assert.ok(Math.abs(alpha-.48*255)<=2,`opacity ${alpha} of 255`);
  await page.close();
});

// No text on the map canvas under 12 px (docs/ACCESSIBILITY.md). Checked from what the page draws, at every zoom
// step from Fit to fully zoomed in, so it holds however the drawing code is written.
test('every label drawn on the map is at least 12 px, from Fit to fully zoomed in',async()=>{
  const page=await browser.newPage({viewport:{width:1194,height:834}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  // Record the font in force at each text draw, on every canvas.
  await page.addInitScript(()=>{
    window.empirataDrawnText=[];
    for(const method of ['fillText','strokeText']){
      const draw=CanvasRenderingContext2D.prototype[method];
      CanvasRenderingContext2D.prototype[method]=function(text,...rest){
        window.empirataDrawnText.push({font:this.font,text:String(text)});
        return draw.call(this,text,...rest);
      };
    }
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  // A generated map has a name for the title block. Two armies in one square draw a stack count once squares
  // are wide enough.
  const stack=await page.evaluate(async()=>{
    const engine=await import('../engine/index.js');
    const game=engine.makeCampaignMap('continents',83,'user-vs-computer',false,{algorithm:'organic-v1'});
    const home=game.cities.find(city=>city.owner==='blue').position;
    const army=engine.makeRulesLab().units.find(unit=>unit.kind==='army');
    for(const id of ['stack-a','stack-b'])game.units.push({...structuredClone(army),id,owner:'blue',position:{...home}});
    await engine.saveLocally(game);
    return home;
  });
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.length>0);
  // Keep the stack in view as the map zooms in, then paint once and read what was drawn.
  const drawn=async()=>page.evaluate(at=>{
    window.empirataMapPaintProbe.centerOn(at);
    window.empirataDrawnText.length=0;
    window.empirataMapPaintProbe.paintOnce();
    return {tile:window.empirataMapPaintProbe.camera().tileSize,labels:window.empirataDrawnText.slice()};
  },stack);
  const px=font=>Number(/([0-9.]+)px/.exec(font)?.[1]);
  await page.locator('#fitWorld').click();
  const all=[];let last=-1;
  for(let step=0;step<40;step++){
    const {tile,labels}=await drawn();
    if(tile===last)break;
    last=tile;
    for(const label of labels){
      all.push(label);
      assert.ok(px(label.font)>=12,`"${label.text}" is drawn at ${label.font} with ${tile} px squares`);
    }
    await page.locator('#zoomIn').click();
  }
  assert.ok(last>=32,`sanity: zoomed in to ${last} px squares`);
  // Every kind of map text was seen: coordinate numbers, the title, the map name, and a stack count.
  assert.ok(all.some(label=>/^\d+$/.test(label.text)&&!/bold/.test(label.font)),'sanity: coordinate numbers were drawn');
  assert.ok(all.some(label=>/[A-Z]{3}/.test(label.text)&&!/83/.test(label.text)),'sanity: the title was drawn');
  assert.ok(all.some(label=>/83/.test(label.text)),'sanity: the map name, with its seed, was drawn');
  assert.ok(all.some(label=>label.text==='2'&&/bold/.test(label.font)),'sanity: the stack count was drawn');
  assert.deepEqual(errors,[]);
  await page.close();
});
