// Loads the painted terrain's texture files and keeps them as plain pixels for terrain-paint.ts.
// The files are made by scripts/build-terrain-textures.mjs.
import {makeNoise,type TerrainTextures,type TextureLevel} from './terrain-paint.js';

/** Side of a texture file in pixels, for the largest level. */
const SIZE=2048;
const LARGEST_PX_PER_CELL=128,LEVELS=3;
const NOISE_SIZE=512;
type TextureName='grass'|'sand'|'water';

let loaded:TerrainTextures|null=null;
let loading:Promise<TerrainTextures|null>|null=null;

/** The textures, or null until they are loaded. */
export function terrainTextures():TerrainTextures|null {return loaded;}

/**
 * Loads the textures once, however often it is called. Sends `empirata-terrain-ready` when they are there.
 * Without them it gives null, and the map keeps its flat colors (C6); it does not try again.
 */
export function loadTerrainTextures():Promise<TerrainTextures|null> {
  loading??=load().catch((error:unknown)=>{
    // eslint-disable-next-line no-console, no-restricted-syntax -- a note for developers; players see flat colors
    console.warn('The terrain textures did not load:',error);
    return null;
  });
  return loading;
}

async function load():Promise<TerrainTextures> {
  const [grass,sand,water]=await Promise.all([readTexture('grass'),readTexture('sand'),readTexture('water')]);
  // From the smallest scale to the largest, as the painter expects.
  const levels:TextureLevel[]=Array.from({length:LEVELS},(_,i)=>{
    const halvings=LEVELS-1-i;
    return {pxPerCell:LARGEST_PX_PER_CELL>>halvings,size:SIZE>>halvings,
      grass:grass[halvings]!,sand:sand[halvings]!,water:water[halvings]!};
  });
  loaded={levels,noiseSize:NOISE_SIZE,wobble:makeNoise(5,NOISE_SIZE,32,4,.5),patch:makeNoise(6,NOISE_SIZE,5,3,.5)};
  window.dispatchEvent(new Event('empirata-terrain-ready'));
  return loaded;
}

/** The RGB bytes of a texture at full size, half size and a quarter. */
async function readTexture(name:TextureName):Promise<Uint8Array[]> {
  const image=new Image();
  // Addressed from this script, not from the page: the published page sits one folder above its files.
  image.src=new URL(`../terrain/${name}.webp`,import.meta.url).href;
  await image.decode();
  const sizes=[readPixels(image)];
  for(let i=1;i<LEVELS;i++)sizes.push(halve(sizes[i-1]!,SIZE>>(i-1)));
  return sizes;
}

function readPixels(image:HTMLImageElement):Uint8Array {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=SIZE;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw new Error('no canvas for the terrain textures');
  ctx.drawImage(image,0,0,SIZE,SIZE);
  const rgba=ctx.getImageData(0,0,SIZE,SIZE).data,rgb=new Uint8Array(SIZE*SIZE*3);
  for(let from=0,to=0;from<rgba.length;from+=4,to+=3){
    rgb[to]=rgba[from]!;rgb[to+1]=rgba[from+1]!;rgb[to+2]=rgba[from+2]!;
  }
  // Safari gives a canvas's memory back late; an empty canvas holds none.
  canvas.width=canvas.height=0;
  return rgb;
}

/** Each pixel of the result is the mean of four: the same on every browser, and it does not shimmer. */
function halve(from:Uint8Array,size:number):Uint8Array {
  const half=size/2,row=size*3,out=new Uint8Array(half*half*3);
  for(let y=0;y<half;y++)for(let x=0;x<half;x++){
    const a=y*2*row+x*6,to=(y*half+x)*3;
    for(let c=0;c<3;c++)out[to+c]=(from[a+c]!+from[a+3+c]!+from[a+row+c]!+from[a+row+3+c]!+2)>>2;
  }
  return out;
}
