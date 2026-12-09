import type {Terrain,UnitType} from '../engine/index.js';

import {paintUnitSprite} from './unit-sprites.js';
import {MAP,MARK} from './palette.js';

const cityIcon = {
  small: new Path2D('M1 21V12H7V8H9V4H15V8H17V12H23V21Z'),
  large: new Path2D('M1 21V12H5V10H8V8H9V4H10V3H14V4H15V8H16V10H19V12H23V21Z'),
  detail: new Path2D('M10.8 5.3H13.2V7.7H10.8Z M4 14H6V19H4Z M9 13H11V19H9Z M13 13H15V19H13Z M18 14H20V19H18Z'),
};
const portIcon = {
  small: new Path2D('M1 20H3L6 12H4V7H7L10 3H23V6L12 9V12H10L13 20H16V23H1Z M6 20H10L8 14Z'),
  large: new Path2D('M1 20H3L6 12H4V7H7L10 3H23V5L21 5.8V11H19V9H20V6L11.5 9.1V12H10L13.5 20H17V22.5H1Z M6 20H10.8L8.1 13.2Z'),
  detail: new Path2D('M5.5 8.1H8.3V10H5.5Z M10.4 4.8H17.3L10 7Z'),
};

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
atlas.src='./terrain-atlas.svg';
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

// Shore overlay is assembled from neighboring *known* sea cells.
// Drawn in a 32-pixel offscreen grid to retain hard pixel edges at every zoom.
// Coastlines are transparent overlays. Water cutouts are filled with the same
// atlas artwork as ordinary sea tiles, never a separately painted blue.
const shoreCache=new Map<number,HTMLCanvasElement>();
function shoreSprite(mask:number):HTMLCanvasElement {
  const cached=shoreCache.get(mask);
  if(cached)return cached;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=32;
  const c=canvas.getContext('2d')!;
  const n=!!(mask&1),e=!!(mask&2),s=!!(mask&4),w=!!(mask&8);
  const ne=!!(mask&16),se=!!(mask&32),sw=!!(mask&64),nw=!!(mask&128);
  const shallows=MAP.shallows,sand=MAP.sand,highlight=MAP.coastHighlight;
  const depth=[5,5,4,4,3,3,4,4,5,5,4,4,3,3,4,4,5,5,4,4,3,3,4,4,5,5,4,4,3,3,4,4];
  // A single mask describes water, including diagonal-only coves.
  const water=document.createElement('canvas');
  water.width=water.height=32;
  const wc=water.getContext('2d')!;
  const mark=(x:number,y:number)=>wc.fillRect(x,y,1,1);
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){
    if((n&&y<depth[x]!)||(s&&y>=32-depth[x]!)||
       (w&&x<depth[y]!)||(e&&x>=32-depth[y]!))mark(x,y);
  }
  // Diagonal sea contacts carve a small inward cove only when both
  // cardinal neighbors are land. They do not create full edge spurs.
  for(const [active,right,bottom] of [
    [ne&&!n&&!e,true,false],[se&&!s&&!e,true,true],
    [sw&&!s&&!w,false,true],[nw&&!n&&!w,false,false],
  ] as const){
    if(!active)continue;
    for(let yy=0;yy<5;yy++)for(let xx=0;xx<5;xx++){
      if(xx+yy>4)continue;
      mark(right?31-xx:xx,bottom?31-yy:yy);
    }
  }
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
  // Beach and shallow-water edging stay transparent away from the coast.
  const edge=(horizontal:boolean,reverse:boolean)=>{
    for(let i=0;i<32;i++){
      const d=depth[i]!;
      if(horizontal){
        const y=reverse?32-d:0;
        c.fillStyle=shallows;c.fillRect(i,reverse?y-1:d,1,1);
        c.fillStyle=sand;c.fillRect(i,reverse?y-3:d+1,1,2);
        if(i%9===0){c.fillStyle=highlight;c.fillRect(i,reverse?y-3:d+1,1,1);}
      }else{
        const x=reverse?32-d:0;
        c.fillStyle=shallows;c.fillRect(reverse?x-1:d,i,1,1);
        c.fillStyle=sand;c.fillRect(reverse?x-3:d+1,i,2,1);
        if(i%9===0){c.fillStyle=highlight;c.fillRect(reverse?x-3:d+1,i,1,1);}
      }
    }
  };
  if(n)edge(true,false);
  if(s)edge(true,true);
  if(w)edge(false,false);
  if(e)edge(false,true);
  // Shoreline highlights follow the diagonally carved corners as well.
  for(const [active,right,bottom] of [
    [ne&&!n&&!e,true,false],[se&&!s&&!e,true,true],
    [sw&&!s&&!w,false,true],[nw&&!n&&!w,false,false],
  ] as const){
    if(!active)continue;
    for(let yy=0;yy<5;yy++)for(let xx=0;xx<5;xx++){
      if(xx+yy!==5)continue;
      c.fillStyle=sand;
      c.fillRect(right?31-xx:xx,bottom?31-yy:yy,1,1);
    }
  }
  shoreCache.set(mask,canvas);
  return canvas;
}
export function drawCoast(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,
  north:boolean,east:boolean,south:boolean,west:boolean,
  northEast=false,southEast=false,southWest=false,northWest=false):void {
  const mask=(north?1:0)|(east?2:0)|(south?4:0)|(west?8:0)|
    (northEast?16:0)|(southEast?32:0)|(southWest?64:0)|(northWest?128:0);
  if(!mask)return;
  const smoothing=ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(shoreSprite(mask),x,y,size+.25,size+.25);
  ctx.imageSmoothingEnabled=smoothing;
}

function drawSymbol(ctx:CanvasRenderingContext2D,kind:UnitType,x:number,y:number,size:number,ink:string,loaded=false):void {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(size/24,size/24);
  paintUnitSprite(ctx,kind,ink,size);
  if(loaded){
    ctx.fillStyle=MARK.outline;
    ctx.fillRect(1,1,7,6);
    ctx.fillStyle=MARK.cargo;
    ctx.fillRect(2,2,2,4);
    ctx.fillRect(5,2,2,4);
  }
  ctx.restore();
}

let staleLayer:CanvasRenderingContext2D|undefined;

export function drawUnit(ctx:CanvasRenderingContext2D,kind:UnitType,x:number,y:number,size:number,ink:string,loaded=false):void {
  if(ctx.globalAlpha===1){
    drawSymbol(ctx,kind,x,y,size,ink,loaded);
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
  drawSymbol(layer,kind,x,y,size,ink,loaded);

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
  ctx.lineWidth=small ? 2 : 1.5;
  ctx.stroke(profile);
  ctx.fillStyle=ink;
  ctx.fill(profile,'evenodd');
  if(!small){
    ctx.fillStyle=MARK.detail;
    ctx.fill(icon.detail);
  }
  ctx.restore();
}
