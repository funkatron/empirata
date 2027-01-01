// Puts painted terrain on a canvas, one block of squares at a time.
import {MAP} from './palette.js';
import {LAND,SAMPLES,SEA,type CellRect,type FieldCache} from './terrain-field.js';
import {paintTerrain} from './terrain-paint.js';
import {terrainTextures} from './terrain-textures.js';

/** The low two bits of a code are the terrain. */
const TERRAIN_BITS=LAND|SEA;

/**
 * Paints the squares of `rect` with their top left corner at (dx,dy), in whole pixels of the canvas: a transform
 * on `ctx` does not count. Until the textures are loaded, land and sea are flat colors (C6).
 */
export function paintBlock(ctx:CanvasRenderingContext2D,cache:FieldCache,codes:Uint8Array,rect:CellRect,
  pxPerCell:number,dx:number,dy:number):void {
  const textures=terrainTextures(),mapWidth=(cache.fields.columns-1)/SAMPLES;
  ctx.save();
  ctx.setTransform(1,0,0,1,0,0);
  if(textures){
    const image=ctx.createImageData((rect.x1-rect.x0)*pxPerCell,(rect.y1-rect.y0)*pxPerCell);
    cache.ensure(codes,rect);
    paintTerrain(image.data,cache.fields,rect,pxPerCell,textures);
    ctx.putImageData(image,dx,dy);
  }
  // Unexplored squares keep their square edges (C10): they cover whatever was painted there.
  for(let y=rect.y0;y<rect.y1;y++)for(let x=rect.x0;x<rect.x1;x++){
    const kind=codes[y*mapWidth+x]!&TERRAIN_BITS;
    if(textures&&kind)continue;
    ctx.fillStyle=kind===LAND?MAP.land:kind===SEA?MAP.sea:MAP.voidTile;
    ctx.fillRect(dx+(x-rect.x0)*pxPerCell,dy+(y-rect.y0)*pxPerCell,pxPerCell,pxPerCell);
  }
  ctx.restore();
}
