import type {FactionId,Game,PlayerView,UnitType} from '../engine/index.js';
import {productionFigure,type MapFigure} from './production-map.js';
import {drawCargoMark,drawCity,drawCoast,drawTerrain,drawUnit} from './map-art.js';
import {coastMaskAt} from './coast-shape.js';
import {unitAlpha} from './pick-dim.js';
import {fogLayerCacheKey,observerFogOpacity,observerTerrain,terrainLayerCacheKey} from './observer-map.js';
import {MAP,MARK,PLAYER,ownerColor} from './palette.js';
import {drawOwnerMark} from './owner-mark.js';
import {drawChartFrame} from './map-frame.js';
import {CLOSE_TILE,drawnForm} from './symbol-form.js';
import {createSymbolPictures,pictureSize,type PictureSize} from './symbol-pictures.js';

/** Time in each frame for painting close symbols that are still missing. */
const SYMBOL_WORK_MS=8;

export interface RenderParams {
  view: PlayerView;
  game: Game;
  /** The side the map is drawn for; every other side's units and cities carry the opponent mark. */
  viewer: FactionId;
  tileSize: number;
  cameraX: number;
  cameraY: number;
  revealSpectatorTerrain: boolean;
  selectedUnit: string|null;
  selectedCity: string|null;
  spectatorContact: string|null;
  spectatorCity: string|null;
  /** While an order is picking a unit (Escort), the ids it can take; every other unit is drawn dimmed. */
  pickable?: ReadonlySet<string>|null;
  /** Show each of the viewer's cities as the unit it builds, with the turns left, and no units (manual p. 47). */
  productionMap?: boolean;
  postPaint: (() => void)|null;
  /** Words for the chart frame drawn around a map smaller than the view: the sheet title and the map's name. */
  frame?: {title:string;map:string};
}


export function createRenderer(canvas:HTMLCanvasElement,ctx:CanvasRenderingContext2D) {
  let tilesRevision=0;
  let knowledgeLayerGeneration=0;
  /** Terrain is cached at a fixed resolution: the atlas's native 32 px per tile.
   * Layer size no longer grows with zoom (100×60 → 3200×1920 ≈ 6.1 MP, inside
   * iPad canvas limits) and zooming never rebuilds it. */
  const LAYER_TILE=32;
  let terrainLayer:HTMLCanvasElement|null=null;
  let terrainLayerKey='';
  let terrainCodes:Uint8Array|null=null;
  let terrainCodesRevision=-1;
  /** Fog is one pixel per map cell, scaled up with smoothing off. */
  let fogLayer:HTMLCanvasElement|null=null;
  let fogLayerKey='';
  let paintRaf:number|null=null;
  let lastParams:RenderParams|null=null;
  let gestureTimer:ReturnType<typeof setTimeout>|null=null;
  const pictures=createSymbolPictures();
  const mapPaintStats={terrainRebuilds:0,lastEnsureMs:0,lastPaintMs:0,lastRebuild:false,fullRebuilds:0,lastStampedCells:0,symbolPictures:0,pendingSymbols:0};

  /** Draw the part of a whole-map layer that falls inside the viewport. */
  function blitWorldLayer(
    layer:HTMLCanvasElement,layerTile:number,p:RenderParams,viewW:number,viewH:number,
  ):void{
    const t=p.tileSize;
    const x0=Math.max(0,p.cameraX/t),y0=Math.max(0,p.cameraY/t);
    const x1=Math.min(p.game.width,(p.cameraX+viewW)/t),y1=Math.min(p.game.height,(p.cameraY+viewH)/t);
    if(x1<=x0||y1<=y0)return;
    const smoothing=ctx.imageSmoothingEnabled;
    // Crisp when enlarging; filtered when shrinking (fit-to-world) to avoid shimmer.
    const devicePerTile=t*Math.abs(ctx.getTransform().a||1);
    ctx.imageSmoothingEnabled=devicePerTile<layerTile;
    ctx.drawImage(layer,x0*layerTile,y0*layerTile,(x1-x0)*layerTile,(y1-y0)*layerTile,
      x0*t-p.cameraX,y0*t-p.cameraY,(x1-x0)*t,(y1-y0)*t);
    ctx.imageSmoothingEnabled=smoothing;
  }

  const TERRAIN_CODE={land:1,sea:2} as const;
  function terrainCodesFor(p:RenderParams):Uint8Array{
    const codes=new Uint8Array(p.game.width*p.game.height);
    for(let i=0;i<codes.length;i++){
      const terrain=observerTerrain(p.game,p.view,i,p.revealSpectatorTerrain);
      codes[i]=terrain?TERRAIN_CODE[terrain]:0;
    }
    return codes;
  }

  function stampTerrainCell(layer:CanvasRenderingContext2D,codes:Uint8Array,width:number,height:number,x:number,y:number):void{
    const code=(cx:number,cy:number)=>cx>=0&&cx<width&&cy>=0&&cy<height?codes[cy*width+cx]!:0;
    const c=code(x,y);
    const terrain=c===1?'land':c===2?'sea':null;
    const px=x*LAYER_TILE,py=y*LAYER_TILE;
    layer.fillStyle=MAP.void;layer.fillRect(px,py,LAYER_TILE,LAYER_TILE);
    drawTerrain(layer,terrain,px,py,LAYER_TILE,x,y);
    if(terrain==='land')drawCoast(layer,px,py,LAYER_TILE,coastMaskAt(codes,width,height,x,y));
  }

  function ensureTerrainLayer(p:RenderParams):HTMLCanvasElement {
    const key=terrainLayerCacheKey(tilesRevision,LAYER_TILE,p.revealSpectatorTerrain,knowledgeLayerGeneration);
    if(terrainLayer&&terrainLayerKey===key){
      mapPaintStats.lastEnsureMs=0;mapPaintStats.lastRebuild=false;mapPaintStats.lastStampedCells=0;return terrainLayer;
    }
    const started=performance.now();
    const W=p.game.width,H=p.game.height;
    const width=W*LAYER_TILE,height=H*LAYER_TILE;
    const codes=terrainCodesFor(p);
    if(!terrainLayer)terrainLayer=document.createElement('canvas');
    const full=!terrainCodes||terrainCodes.length!==codes.length||terrainCodesRevision!==tilesRevision||
      terrainLayer.width!==width||terrainLayer.height!==height;
    if(terrainLayer.width!==width)terrainLayer.width=width;
    if(terrainLayer.height!==height)terrainLayer.height=height;
    const layer=terrainLayer.getContext('2d')!;
    layer.setTransform(1,0,0,1,0,0);
    let stamped=0;
    if(full){
      for(let y=0;y<H;y++)for(let x=0;x<W;x++)stampTerrainCell(layer,codes,W,H,x,y);
      stamped=W*H;mapPaintStats.fullRebuilds++;
    }else{
      // Re-stamp changed cells and their neighbours (coast shapes depend on neighbours).
      const dirty=new Uint8Array(codes.length);
      for(let i=0;i<codes.length;i++){
        if(codes[i]===terrainCodes![i])continue;
        const x=i%W,y=(i-x)/W;
        for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
          const nx=x+dx,ny=y+dy;
          if(nx>=0&&nx<W&&ny>=0&&ny<H)dirty[ny*W+nx]=1;
        }
      }
      for(let i=0;i<dirty.length;i++)if(dirty[i]){const x=i%W;stampTerrainCell(layer,codes,W,H,x,(i-x)/W);stamped++;}
    }
    terrainCodes=codes;terrainCodesRevision=tilesRevision;terrainLayerKey=key;
    mapPaintStats.terrainRebuilds++;mapPaintStats.lastRebuild=true;mapPaintStats.lastStampedCells=stamped;
    mapPaintStats.lastEnsureMs=performance.now()-started;
    return terrainLayer;
  }

  function ensureFogLayer(p:RenderParams):HTMLCanvasElement{
    const key=fogLayerCacheKey(tilesRevision,1,p.revealSpectatorTerrain,knowledgeLayerGeneration);
    if(fogLayer&&fogLayerKey===key)return fogLayer;
    const W=p.game.width,H=p.game.height;
    if(!fogLayer)fogLayer=document.createElement('canvas');
    if(fogLayer.width!==W)fogLayer.width=W;
    if(fogLayer.height!==H)fogLayer.height=H;
    const layer=fogLayer.getContext('2d')!;
    const image=layer.createImageData(W,H);
    for(let i=0;i<W*H;i++){
      const fog=observerFogOpacity(p.game,p.view,i,p.revealSpectatorTerrain);
      if(fog===0)continue;
      image.data[i*4]=3;image.data[i*4+1]=13;image.data[i*4+2]=22;image.data[i*4+3]=Math.round(fog*255);
    }
    layer.putImageData(image,0,0);
    fogLayerKey=key;return fogLayer;
  }

  /** Cell grid as one path over the visible cells. */
  function strokeGrid(p:RenderParams,viewW:number,viewH:number,sx:number,ex:number,sy:number,ey:number):void{
    if(p.tileSize<9||ex<=sx||ey<=sy)return;
    const t=p.tileSize;
    ctx.beginPath();
    for(let x=sx;x<=ex;x++){const px=Math.round(x*t-p.cameraX)+.5;ctx.moveTo(px,Math.max(0,sy*t-p.cameraY));ctx.lineTo(px,Math.min(viewH,ey*t-p.cameraY));}
    for(let y=sy;y<=ey;y++){const py=Math.round(y*t-p.cameraY)+.5;ctx.moveTo(Math.max(0,sx*t-p.cameraX),py);ctx.lineTo(Math.min(viewW,ex*t-p.cameraX),py);}
    ctx.strokeStyle=MAP.grid;ctx.lineWidth=1;ctx.stroke();
  }

  /** The size of close symbols in squares of `tile` points, or null while the squares are too small for them. */
  function closeSize(tile:number):PictureSize|null{
    return tile>=CLOSE_TILE?pictureSize(tile*Math.abs(ctx.getTransform().a||1)):null;
  }
  /**
   * The close symbols of one square, or null until all of them are painted: a square never mixes the two looks.
   * A unit in a city stands in front of it, with the city dimmed.
   */
  function closeSymbols(size:PictureSize,city:{kind:'city'|'port';ink:string}|null,unit:{kind:UnitType;ink:string}|null){
    const cityPicture=city&&pictures.get(city.kind,city.ink,unit?'behind':'open',size);
    const unitPicture=unit&&pictures.get(unit.kind,unit.ink,city?'garrison':'open',size);
    return city&&!cityPicture||unit&&!unitPicture?null:{city:cityPicture,unit:unitPicture};
  }

  function requestPaint():void{
    if(paintRaf!==null)return;
    paintRaf=requestAnimationFrame(()=>{paintRaf=null;if(lastParams)paintFrameWith(lastParams);});
  }

  function paintFrameWith(p:RenderParams):void {
    const paintStarted=performance.now();
    const w=canvas.clientWidth,h=canvas.clientHeight;
    ctx.clearRect(0,0,w,h);ctx.fillStyle=MAP.void;ctx.fillRect(0,0,w,h);
    drawChartFrame(ctx,{viewWidth:w,viewHeight:h,worldWidth:p.game.width,worldHeight:p.game.height,tileSize:p.tileSize,cameraX:p.cameraX,cameraY:p.cameraY},p.frame);
    const sx=Math.max(0,Math.floor(p.cameraX/p.tileSize)),ex=Math.min(p.game.width,Math.ceil((p.cameraX+w)/p.tileSize));
    const sy=Math.max(0,Math.floor(p.cameraY/p.tileSize)),ey=Math.min(p.game.height,Math.ceil((p.cameraY+h)/p.tileSize));
    const loadedShips=new Set(p.view.ownUnits.flatMap(u=>u.aboard?[u.aboard]:[]));
    const displayUnits:MapFigure[]=p.productionMap?p.view.ownCities.flatMap(city=>productionFigure(city)??[]):
      [...p.view.enemies.map(e=>({id:e.id,kind:e.kind,position:e.position,owner:e.owner,stale:e.stale})),
        ...p.view.ownUnits.filter(u=>!u.aboard).map(u=>({id:u.id,kind:u.kind,position:u.position,owner:u.owner,stale:false}))];
    const unitsByCell=new Map<number,MapFigure[]>();
    for(const unit of displayUnits){
      const index=unit.position.y*p.view.width+unit.position.x;
      const stack=unitsByCell.get(index)??[];
      stack.push(unit);unitsByCell.set(index,stack);
    }
    const neighbors=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]] as const;
    const cellAt=(x:number,y:number)=>x>=0&&x<p.view.width&&y>=0&&y<p.view.height?p.view.cells[y*p.view.width+x]:undefined;
    const revealMap=p.game.scenario==='ai-vs-ai'&&p.revealSpectatorTerrain;
    const displayTerrain=(x:number,y:number)=>x>=0&&x<p.view.width&&y>=0&&y<p.view.height?
      observerTerrain(p.game,p.view,y*p.view.width+x,p.revealSpectatorTerrain):null;
    const concealedCityCells=new Set(revealMap?p.game.cities.filter(c=>
      !cellAt(c.position.x,c.position.y)?.city).map(c=>c.position.y*p.view.width+c.position.x):[]);
    blitWorldLayer(ensureTerrainLayer(p),LAYER_TILE,p,w,h);
    strokeGrid(p,w,h,sx,ex,sy,ey);
    pictures.beginFrame();
    const symbolSize=closeSize(p.tileSize);
    for(let y=sy;y<ey;y++)for(let x=sx;x<ex;x++){
      const i=y*p.view.width+x,c=p.view.cells[i]!;
      const px=x*p.tileSize-p.cameraX,py=y*p.tileSize-p.cameraY;
      const stack=unitsByCell.get(i);
      const u=stack&&(stack.find(unit=>unit.id===p.selectedUnit||unit.id===p.spectatorContact)??stack.filter(unit=>!unit.stale).at(-1)??stack[stack.length-1]!);
      const concealedCity=concealedCityCells.has(i),hasCity=concealedCity||!!c.city;
      if(!u&&!hasCity)continue;
      const coastal=hasCity&&neighbors.some(([dx,dy])=>displayTerrain(x+dx,y+dy)==='sea');
      const symbols=symbolSize&&closeSymbols(symbolSize,
        hasCity?{kind:coastal?'port':'city',ink:ownerColor(c.city?.owner)}:null,u?{kind:u.kind,ink:ownerColor(u.owner)}:null);
      if(symbols?.city)ctx.drawImage(symbols.city,px,py,p.tileSize,p.tileSize);
      else if(concealedCity){
        drawCity(ctx,coastal,px+p.tileSize*.13,py+p.tileSize*.13,p.tileSize*.74,PLAYER.neutral);
      }
      if(c.city){
        if(!symbols){
          const size=p.tileSize*(stack?.44:.74);
          const offset=p.tileSize*(stack?.04:.13);
          drawCity(ctx,coastal,px+offset,py+offset,size,ownerColor(c.city.owner));
        }
        drawOwnerMark(ctx,c.city.owner,p.viewer,px,py,p.tileSize);
        if(c.city.id===p.selectedCity||c.city.id===p.spectatorCity){
          ctx.strokeStyle=MARK.selectedCity;ctx.lineWidth=2;ctx.strokeRect(px+2,py+2,Math.max(1,p.tileSize-4),Math.max(1,p.tileSize-4));
        }
      }
      if(!stack||!u)continue;
      ctx.globalAlpha=unitAlpha(u,p.selectedUnit,p.pickable);
      const inCity=symbols?hasCity:!!c.city;
      const drawn=p.tileSize*(inCity?.66:1);
      const offset=inCity?p.tileSize*.28:0;
      const loaded=!u.stale&&loadedShips.has(u.id);
      if(symbols?.unit){
        ctx.drawImage(symbols.unit,px,py,p.tileSize,p.tileSize);
        if(loaded)drawCargoMark(ctx,px+offset,py+offset,drawn);
      }else drawUnit(ctx,u.kind,px+offset,py+offset,drawn,ownerColor(u.owner),drawnForm(p.tileSize,drawn),loaded);
      drawOwnerMark(ctx,u.owner,p.viewer,px,py,p.tileSize);
      ctx.globalAlpha=1;
      const count=stack.filter(unit=>!unit.stale).length;
      const label=u.label??(count>1?String(count):null);
      if(label!==null&&p.tileSize>=20){
        ctx.font=`bold ${Math.max(12,p.tileSize*.3)}px ui-monospace, monospace`;
        ctx.textAlign='right';ctx.textBaseline='top';
        ctx.strokeStyle=MARK.outline;ctx.lineWidth=2.5;ctx.lineJoin='round';
        ctx.fillStyle=MARK.stackCount;
        ctx.strokeText(label,px+p.tileSize-2,py+2);
        ctx.fillText(label,px+p.tileSize-2,py+2);
      }
      if(u.id===p.selectedUnit||u.id===p.spectatorContact){ctx.strokeStyle=MARK.selected;ctx.lineWidth=2.3;ctx.strokeRect(px+1,py+1,Math.max(1,p.tileSize-2),Math.max(1,p.tileSize-2));}
    }
    blitWorldLayer(ensureFogLayer(p),1,p,w,h);
    p.postPaint?.();
    mapPaintStats.lastPaintMs=performance.now()-paintStarted;
    if(pictures.work(SYMBOL_WORK_MS))requestPaint();
    mapPaintStats.symbolPictures=pictures.count;mapPaintStats.pendingSymbols=pictures.pending;
  }


  return {
    invalidateMapLayer():void{tilesRevision++;knowledgeLayerGeneration++;terrainLayerKey='';fogLayerKey='';},
    invalidateKnowledgeLayer(scenario:string|undefined,reveal:boolean):void{
      knowledgeLayerGeneration++;fogLayerKey='';
      if(!(scenario==='ai-vs-ai'&&reveal))terrainLayerKey='';
    },
    schedulePaint(p:RenderParams):void{
      lastParams=p;
      requestPaint();
    },
    /** A unit on the dark square of the attack replay, where a ship has no wake. Call it from `postPaint`. */
    drawReplayUnit(kind:UnitType,x:number,y:number,size:number,ink:string):void{
      const symbolSize=closeSize(size),picture=symbolSize&&pictures.get(kind,ink,'dry',symbolSize);
      if(picture)ctx.drawImage(picture,x,y,size,size);
      else drawUnit(ctx,kind,x,y,size,ink,drawnForm(size,size));
    },
    paint(p:RenderParams):void{
      lastParams=p;
      if(paintRaf!==null){cancelAnimationFrame(paintRaf);paintRaf=null;}
      paintFrameWith(p);
    },
    /** Layers are zoom-independent now; kept so gesture callers need no change. */
    beginZoomGesture(_currentTileSize:number):void{
      if(gestureTimer!==null)clearTimeout(gestureTimer);
      gestureTimer=setTimeout(()=>{gestureTimer=null;},150);
    },
    commitZoomGesture():void{if(gestureTimer!==null){clearTimeout(gestureTimer);gestureTimer=null;}},
    get mapPaintStats(){return {...mapPaintStats};},
    resetPaintStats():void{
      mapPaintStats.terrainRebuilds=0;mapPaintStats.lastEnsureMs=0;mapPaintStats.lastPaintMs=0;mapPaintStats.lastRebuild=false;
      mapPaintStats.fullRebuilds=0;mapPaintStats.lastStampedCells=0;
    },
  };
}

export type Renderer=ReturnType<typeof createRenderer>;
