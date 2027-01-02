import type {Terrain,UnitType} from '../engine/index.js';

import {paintUnitSprite} from './unit-sprites.js';
import {MAP,MARK} from './palette.js';
import {SHORE_SIZE,shoreRimPixels,shoreWaterPixels} from './coast-shape.js';
import {CITY_PATHS,OUTLINE} from './sprite-paths.js';
import type {DrawnForm} from './symbol-form.js';

const cityPaths=(kind:'city'|'port')=>({small:new Path2D(CITY_PATHS[kind].small),large:new Path2D(CITY_PATHS[kind].large),detail:new Path2D(CITY_PATHS[kind].detail)});
const cityIcon = cityPaths('city');
const portIcon = cityPaths('port');

// Authored pixel-art sprite atlas: 8 land sprites on row 0, 8 sea on row 1.
// Decorative variants never change Empire's land/sea movement or combat rules.
const atlas=new Image();
// Every drawImage from an SVG <img> re-rasterizes its vector paths (5k+ in
// the atlas), so a full terrain rebuild took seconds. Rasterize once on load
// and stamp tiles from this bitmap canvas instead.
let atlasSource:CanvasImageSource=atlas;
let atlasReady=false;
export function isTerrainAtlasReady():boolean{return atlasReady;}
function rasterizeAtlas(image:HTMLImageElement):CanvasImageSource {
  const width=image.naturalWidth||256,height=image.naturalHeight||64;
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const c=canvas.getContext('2d');
  if(!c)return image;
  c.imageSmoothingEnabled=false;
  c.drawImage(image,0,0,width,height);
  return canvas;
}
atlas.onload=()=>{
  atlasSource=rasterizeAtlas(atlas);
  atlasReady=true;shoreCache.clear();window.dispatchEvent(new Event('empirata-terrain-ready'));
};
// Addressed from this script, not from the page: the published page sits one folder above its files.
atlas.src=new URL('../terrain-atlas.svg',import.meta.url).href;
function tileVariant(column:number,row:number):number {
  // The eight variants share matching perimeter pixels, allowing arbitrary
  // neighbors without visible seams while avoiding obvious periodic repeats.
  return ((Math.imul(column,73856093)^Math.imul(row,19349663))>>>0)&7;
}

export function drawTerrain(ctx:CanvasRenderingContext2D,terrain:Terrain|null,x:number,y:number,size:number,column:number,row:number):void {
  if(!terrain){
    ctx.fillStyle=MAP.voidTile;ctx.fillRect(x,y,size+.25,size+.25);return;
  }
  if(!atlasReady){
    ctx.fillStyle=terrain==='land'?MAP.land:MAP.sea;
    ctx.fillRect(x,y,size+.25,size+.25);return;
  }
  // Toggle only the smoothing flag; a full save/restore per tile is costly.
  const smoothing=ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(atlasSource,tileVariant(column,row)*32,terrain==='land'?0:32,32,32,x,y,size+.25,size+.25);
  ctx.imageSmoothingEnabled=smoothing;
}

// Shore overlay is assembled from neighboring *known* sea cells (geometry in coast-shape.ts).
// Coastlines are transparent overlays. Water cutouts are filled with the same
// atlas artwork as ordinary sea tiles, never a separately painted blue.
const shoreCache=new Map<number,HTMLCanvasElement>();
function shoreSprite(mask:number):HTMLCanvasElement {
  const cached=shoreCache.get(mask);
  if(cached)return cached;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=SHORE_SIZE;
  const c=canvas.getContext('2d')!;
  const water=document.createElement('canvas');
  water.width=water.height=SHORE_SIZE;
  const wc=water.getContext('2d')!;
  const pixels=shoreWaterPixels(mask);
  for(let i=0;i<pixels.length;i++)if(pixels[i])wc.fillRect(i%SHORE_SIZE,Math.floor(i/SHORE_SIZE),1,1);
  // The masked water pixels come from the exact sea atlas row.
  if(atlasReady){
    wc.globalCompositeOperation='source-in';
    wc.imageSmoothingEnabled=false;
    wc.drawImage(atlasSource,0,32,32,32,0,0,32,32);
    wc.globalCompositeOperation='source-over';
  }else{
    wc.globalCompositeOperation='source-in';
    wc.fillStyle=MAP.sea;wc.fillRect(0,0,32,32);
    wc.globalCompositeOperation='source-over';
  }
  c.drawImage(water,0,0);
  const inks={shallows:MAP.shallows,sand:MAP.sand,highlight:MAP.coastHighlight};
  for(const {x,y,w,h,ink} of shoreRimPixels(mask)){c.fillStyle=inks[ink];c.fillRect(x,y,w,h);}
  shoreCache.set(mask,canvas);
  return canvas;
}
/** Draw the shore overlay of a land cell whose known sea neighbours are `mask` (coast-shape.ts COAST bits). */
export function drawCoast(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,mask:number):void {
  if(!mask)return;
  const smoothing=ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(shoreSprite(mask),x,y,size+.25,size+.25);
  ctx.imageSmoothingEnabled=smoothing;
}

/** Two bars in the upper left corner of a unit that is drawn at (x,y): it has units aboard. */
export function drawCargoMark(ctx:CanvasRenderingContext2D,x:number,y:number,size:number):void {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(size/24,size/24);
  ctx.fillStyle=MARK.outline;
  ctx.fillRect(1,1,7,6);
  ctx.fillStyle=MARK.cargo;
  ctx.fillRect(2,2,2,4);
  ctx.fillRect(5,2,2,4);
  ctx.restore();
}

function drawSymbol(ctx:CanvasRenderingContext2D,kind:UnitType,x:number,y:number,size:number,ink:string,form:DrawnForm,loaded=false):void {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(size/24,size/24);
  paintUnitSprite(ctx,kind,ink,form);
  ctx.restore();
  if(loaded)drawCargoMark(ctx,x,y,size);
}

let staleLayer:CanvasRenderingContext2D|undefined;

export function drawUnit(ctx:CanvasRenderingContext2D,kind:UnitType,x:number,y:number,size:number,ink:string,form:DrawnForm,loaded=false):void {
  if(ctx.globalAlpha===1){
    drawSymbol(ctx,kind,x,y,size,ink,form,loaded);
    return;
  }

  // Composite faded contacts once so the overlapping outline and fill have
  // the same opacity. Rasterize the layer on the map's device pixel grid.
  const {a:scaleX,d:scaleY,e:offsetX,f:offsetY}=ctx.getTransform();
  const padding=size/24;
  const left=Math.floor((x-padding)*scaleX+offsetX),top=Math.floor((y-padding)*scaleY+offsetY);
  const width=Math.ceil((x+size+padding)*scaleX+offsetX)-left;
  const height=Math.ceil((y+size+padding)*scaleY+offsetY)-top;
  staleLayer??=document.createElement('canvas').getContext('2d')!;
  const layer=staleLayer;
  layer.resetTransform();
  if(layer.canvas.width!==width)layer.canvas.width=width;
  if(layer.canvas.height!==height)layer.canvas.height=height;
  layer.clearRect(0,0,width,height);
  layer.setTransform(scaleX,0,0,scaleY,offsetX-left,offsetY-top);
  drawSymbol(layer,kind,x,y,size,ink,form,loaded);

  ctx.save();
  ctx.resetTransform();
  ctx.drawImage(layer.canvas,left,top);
  ctx.restore();
}

export function drawCity(ctx:CanvasRenderingContext2D,coastal:boolean,x:number,y:number,size:number,ink:string):void {
  const icon = coastal ? portIcon : cityIcon;
  const small = size < 16;
  const profile = small ? icon.small : icon.large;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(size/24,size/24);
  ctx.lineJoin='round';
  ctx.strokeStyle=MARK.outline;
  ctx.lineWidth=small ? OUTLINE.small : OUTLINE.city;
  ctx.stroke(profile);
  ctx.fillStyle=ink;
  ctx.fill(profile,'evenodd');
  if(!small){
    ctx.fillStyle=MARK.detail;
    ctx.fill(icon.detail);
  }
  ctx.restore();
}
