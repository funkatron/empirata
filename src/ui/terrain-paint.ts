// Paints terrain fields (terrain-field.ts) into pixels: grass, beach, shallows and open sea. No canvas here.
// Everything is read at a place on the map, never at a place in the picture, so pictures join without seams.
// Plan and case numbers (C1 and so on): agents/painted-terrain-ooda-plan.md.
import {SAMPLES,type CellRect,type TerrainFields} from './terrain-field.js';

type Color=readonly [number,number,number];

/** The approved colors (docs/design/terrain). The first seven make the textures; the rest are painted here. */
export const LOOK={
  grassDark:[98,142,44],grassLight:[146,184,62],grassDry:[186,192,84],dryness:.4,grassShade:[70,116,38],
  sandDark:[216,190,130],sandLight:[234,212,156],
  shallows:[96,190,190],sea:[24,106,152],deepSea:[13,70,122],foam:[236,242,234],
} as const satisfies Record<string,Color|number>;

/** Textures for one scale, as RGB bytes. `size` is a power of two, in pixels; the texture repeats. */
export interface TextureLevel {pxPerCell:number;size:number;grass:Uint8Array;sand:Uint8Array;water:Uint8Array}
export interface TerrainTextures {
  /** From the smallest scale to the largest. */
  levels:TextureLevel[];
  /** Side of the two noise maps, a power of two. Their values lie in -0.5..0.5. */
  noiseSize:number;
  /** Bends the coast and breaks up the foam. */
  wobble:Float32Array;
  /** Large lighter and darker patches over the grass. */
  patch:Float32Array;
}

/** The noise maps repeat after this many squares, at any size. */
const NOISE_CELLS=16;
/** The patches are this much larger than the wobble, and change the grass by this much. */
const PATCH_SCALE=.37,PATCH_STRENGTH=.5;
/** How far the wobble moves the coast, in squares. */
const WOBBLE=.1;
/** Sand turns into grass between these distances from the water. */
const SAND_END=.1,GRASS_START=.2;
/** Sand this close to the water is wet: darkest at the water's edge, and dry again WET_SAND away. */
const WET_SAND=.03,WET_DARKEST=.74,WET_SLOPE=8.6;
/** The sea gets lighter between these distances from the land. */
const SHALLOWS_START=-.55,SHALLOWS_END=-.02,SHALLOWS_STRENGTH=.8;
/** Share of sea around (the `open` field) at which the water starts to darken. */
const DEEP_START=.55;
/** A thin broken line of foam just off the beach. */
const FOAM_LINE=-.035,FOAM_HALF_WIDTH=.02,FOAM_STRENGTH=.75,FOAM_BREAKS=2.2;
/** Water textures hold light and dark around this middle value. */
const WATER_MIDDLE=128;
/** A square is plain grass or plain water when no wobble could bring sand or shallows into it. */
const INLAND=.31,OFFSHORE=-.61,WIDE_OPEN=.999;

const clamp=(v:number)=>v<0?0:v>1?1:v;
const smoothstep=(from:number,to:number,v:number)=>{const t=clamp((v-from)/(to-from));return t*t*(3-2*t);};

/** Small repeatable generator (mulberry32): the same seed gives the same map on every device. */
function randomFrom(seed:number):()=>number {
  let state=seed;
  return ()=>{
    state=(state+0x6D2B79F5)|0;
    let t=Math.imul(state^state>>>15,1|state);
    t=t+Math.imul(t^t>>>7,61|t)^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}

/** Value noise in -0.5..0.5 that repeats at its edges: `base` bumps a side, then `octaves` finer layers. */
export function makeNoise(seed:number,size:number,base:number,octaves:number,gain:number):Float32Array {
  const out=new Float32Array(size*size),cell=new Int32Array(size),blend=new Float32Array(size);
  let strength=1,total=0;
  for(let octave=0,bumps=base;octave<octaves&&bumps<=size;octave++,bumps*=2,strength*=gain){
    const random=randomFrom(seed+octave*101),grid=Float32Array.from({length:bumps*bumps},random);
    for(let x=0;x<size;x++){
      const at=x*bumps/size;
      cell[x]=Math.floor(at);blend[x]=smoothstep(0,1,at-cell[x]!);
    }
    for(let y=0;y<size;y++){
      const top=cell[y]!*bumps,bottom=(cell[y]!+1)%bumps*bumps,down=blend[y]!;
      for(let x=0;x<size;x++){
        const left=cell[x]!,right=(left+1)%bumps,across=blend[x]!;
        const upper=grid[top+left]!+(grid[top+right]!-grid[top+left]!)*across;
        const lower=grid[bottom+left]!+(grid[bottom+right]!-grid[bottom+left]!)*across;
        out[y*size+x]!+=strength*(upper+(lower-upper)*down);
      }
    }
    total+=strength;
  }
  for(let i=0;i<out.length;i++)out[i]=out[i]!/total-.5;
  return out;
}

/** What a square shows: `coast` is the full path, and the others are shorter ways to the same pixels (C15). */
type SquareClass='inland'|'deep'|'offshore'|'coast';

function classOf(fields:TerrainFields,x:number,y:number):SquareClass {
  const first=((y-fields.y0)*fields.columns+x-fields.x0)*SAMPLES;
  let nearest=1,farthest=-1,leastOpen=1;
  for(let j=0;j<=SAMPLES;j++)for(let i=0;i<=SAMPLES;i++){
    const at=first+j*fields.columns+i,shore=fields.shore[at]!,open=fields.open[at]!;
    if(shore<nearest)nearest=shore;
    if(shore>farthest)farthest=shore;
    if(open<leastOpen)leastOpen=open;
  }
  if(nearest>=INLAND)return 'inland';
  if(farthest<=OFFSHORE)return leastOpen>=WIDE_OPEN?'deep':'offshore';
  return 'coast';
}

interface Job {
  out:Uint8ClampedArray;outWidth:number;rect:CellRect;pxPerCell:number;
  fields:TerrainFields;textures:TerrainTextures;level:TextureLevel;
}
/** Index in `out` of the first pixel of a row of a square. */
const rowStart=({outWidth,rect,pxPerCell}:Job,cellX:number,mapY:number)=>
  ((mapY-rect.y0*pxPerCell)*outWidth+(cellX-rect.x0)*pxPerCell)*4;

/** Plain grass: no coast near. */
function paintInland(job:Job,cellX:number,cellY:number):void {
  const {out,pxPerCell,level,textures:{patch,noiseSize}}=job;
  const {grass,size}=level,mask=size-1,texels=level.pxPerCell/pxPerCell;
  const patchStep=noiseSize/(NOISE_CELLS*pxPerCell)*PATCH_SCALE,noiseMask=noiseSize-1;
  const x0=cellX*pxPerCell,y0=cellY*pxPerCell;
  for(let y=y0;y<y0+pxPerCell;y++){
    const textureRow=(Math.floor(y*texels)&mask)*size,patchRow=(Math.floor(y*patchStep)&noiseMask)*noiseSize;
    let to=rowStart(job,cellX,y);
    for(let x=x0;x<x0+pxPerCell;x++,to+=4){
      const from=(textureRow+(Math.floor(x*texels)&mask))*3;
      const light=1+patch[patchRow+(Math.floor(x*patchStep)&noiseMask)]!*PATCH_STRENGTH;
      out[to]=grass[from]!*light;out[to+1]=grass[from+1]!*light;out[to+2]=grass[from+2]!*light;out[to+3]=255;
    }
  }
}

/** Water with no shallows. Deep water has one color; otherwise the color follows the `open` field. */
function paintOffshore(job:Job,cellX:number,cellY:number,allDeep:boolean):void {
  const {out,pxPerCell,level,fields}=job,{open,columns}=fields;
  const {water,size}=level,mask=size-1,texels=level.pxPerCell/pxPerCell,step=SAMPLES/pxPerCell;
  const [seaR,seaG,seaB]=LOOK.sea,[deepR,deepG,deepB]=LOOK.deepSea;
  const x0=cellX*pxPerCell,y0=cellY*pxPerCell,corner=((cellY-fields.y0)*columns+cellX-fields.x0)*SAMPLES;
  for(let y=y0;y<y0+pxPerCell;y++){
    const textureRow=(Math.floor(y*texels)&mask)*size;
    const v=(y-y0+.5)*step,sampleY=Math.floor(v),down=v-sampleY;
    let to=rowStart(job,cellX,y);
    for(let x=x0;x<x0+pxPerCell;x++,to+=4){
      const from=(textureRow+(Math.floor(x*texels)&mask))*3;
      let depth=1;
      if(!allDeep){
        const u=(x-x0+.5)*step,sampleX=Math.floor(u),across=u-sampleX,at=corner+sampleY*columns+sampleX;
        depth=smoothstep(DEEP_START,1,(open[at]!*(1-across)+open[at+1]!*across)*(1-down)+
          (open[at+columns]!*(1-across)+open[at+columns+1]!*across)*down);
      }
      out[to]=seaR+(deepR-seaR)*depth+water[from]!-WATER_MIDDLE;
      out[to+1]=seaG+(deepG-seaG)*depth+water[from+1]!-WATER_MIDDLE;
      out[to+2]=seaB+(deepB-seaB)*depth+water[from+2]!-WATER_MIDDLE;
      out[to+3]=255;
    }
  }
}

/** The full path: everything a square can show. */
function paintCoast(job:Job,cellX:number,cellY:number):void {
  const {out,pxPerCell,level,fields,textures:{wobble,patch,noiseSize}}=job,{shore,open,columns}=fields;
  const {size}=level,mask=size-1,texels=level.pxPerCell/pxPerCell,step=SAMPLES/pxPerCell;
  const noiseStep=noiseSize/(NOISE_CELLS*pxPerCell),patchStep=noiseStep*PATCH_SCALE,noiseMask=noiseSize-1;
  const [seaR,seaG,seaB]=LOOK.sea,[deepR,deepG,deepB]=LOOK.deepSea;
  const [shallowR,shallowG,shallowB]=LOOK.shallows,[foamR,foamG,foamB]=LOOK.foam;
  const x0=cellX*pxPerCell,y0=cellY*pxPerCell,corner=((cellY-fields.y0)*columns+cellX-fields.x0)*SAMPLES;
  // Above the largest textures, four texels are mixed for each pixel; otherwise one is read.
  const enlarged=texels<1,texel=new Float32Array(3);
  const readTexel=(texture:Uint8Array,mapX:number,mapY:number)=>{
    const u=mapX*texels,v=mapY*texels,left=Math.floor(u),top=Math.floor(v);
    const row=(top&mask)*size,a=(row+(left&mask))*3;
    if(!enlarged){for(let c=0;c<3;c++)texel[c]=texture[a+c]!;return;}
    const across=u-left,down=v-top,nextRow=((top+1)&mask)*size,next=(left+1)&mask;
    const b=(row+next)*3,d=(nextRow+(left&mask))*3,e=(nextRow+next)*3;
    for(let c=0;c<3;c++)texel[c]=(texture[a+c]!*(1-across)+texture[b+c]!*across)*(1-down)+
      (texture[d+c]!*(1-across)+texture[e+c]!*across)*down;
  };
  for(let y=y0;y<y0+pxPerCell;y++){
    const v=(y-y0+.5)*step,sampleY=Math.floor(v),down=v-sampleY;
    const noiseV=y*noiseStep,noiseTop=Math.floor(noiseV),noiseDown=noiseV-noiseTop;
    const noiseRow=(noiseTop&noiseMask)*noiseSize,noiseNextRow=((noiseTop+1)&noiseMask)*noiseSize;
    const patchRow=(Math.floor(y*patchStep)&noiseMask)*noiseSize;
    let to=rowStart(job,cellX,y);
    for(let x=x0;x<x0+pxPerCell;x++,to+=4){
      const u=(x-x0+.5)*step,sampleX=Math.floor(u),across=u-sampleX,at=corner+sampleY*columns+sampleX;
      const topLeft=(1-across)*(1-down),topRight=across*(1-down),bottomLeft=(1-across)*down,bottomRight=across*down;
      const noiseU=x*noiseStep,noiseLeft=Math.floor(noiseU),noiseAcross=noiseU-noiseLeft;
      const i=noiseLeft&noiseMask,j=(noiseLeft+1)&noiseMask;
      const bend=(wobble[noiseRow+i]!*(1-noiseAcross)+wobble[noiseRow+j]!*noiseAcross)*(1-noiseDown)+
        (wobble[noiseNextRow+i]!*(1-noiseAcross)+wobble[noiseNextRow+j]!*noiseAcross)*noiseDown;
      const distance=shore[at]!*topLeft+shore[at+1]!*topRight+shore[at+columns]!*bottomLeft+
        shore[at+columns+1]!*bottomRight+bend*WOBBLE;
      let r=0,g=0,b=0;
      if(distance>0){
        const green=smoothstep(SAND_END,GRASS_START,distance+bend*WOBBLE);
        if(green<1){
          const light=(1-green)*(distance<WET_SAND?WET_DARKEST+distance*WET_SLOPE:1);
          readTexel(level.sand,x,y);
          r=texel[0]!*light;g=texel[1]!*light;b=texel[2]!*light;
        }
        if(green>0){
          const light=green*(1+patch[patchRow+(Math.floor(x*patchStep)&noiseMask)]!*PATCH_STRENGTH);
          readTexel(level.grass,x,y);
          r+=texel[0]!*light;g+=texel[1]!*light;b+=texel[2]!*light;
        }
      }else{
        const depth=smoothstep(DEEP_START,1,open[at]!*topLeft+open[at+1]!*topRight+open[at+columns]!*bottomLeft+
          open[at+columns+1]!*bottomRight);
        const near=smoothstep(SHALLOWS_START,SHALLOWS_END,distance)*SHALLOWS_STRENGTH;
        r=seaR+(deepR-seaR)*depth;g=seaG+(deepG-seaG)*depth;b=seaB+(deepB-seaB)*depth;
        readTexel(level.water,x,y);
        r+=(shallowR-r)*near+texel[0]!-WATER_MIDDLE;
        g+=(shallowG-g)*near+texel[1]!-WATER_MIDDLE;
        b+=(shallowB-b)*near+texel[2]!-WATER_MIDDLE;
        const foam=clamp(1-Math.abs(distance-FOAM_LINE)/FOAM_HALF_WIDTH)*clamp(.5+bend*FOAM_BREAKS)*FOAM_STRENGTH;
        r+=(foamR-r)*foam;g+=(foamG-g)*foam;b+=(foamB-b)*foam;
      }
      out[to]=r;out[to+1]=g;out[to+2]=b;out[to+3]=255;
    }
  }
}

/**
 * Paints the squares of `rect` into `out` (RGBA, row by row). `fields` must cover `rect`, and may cover more.
 * `pxPerCell` is a power of two, which keeps every place on the map exact, so that blocks join (C4).
 * `plain` turns the short paths off, to check them against the full one (C15).
 */
export function paintTerrain(out:Uint8ClampedArray,fields:TerrainFields,rect:CellRect,pxPerCell:number,
  textures:TerrainTextures,options:{plain?:boolean}={}):void {
  const levels=textures.levels,level=levels.find(l=>l.pxPerCell>=pxPerCell)??levels[levels.length-1];
  if(!level)return;
  const job:Job={out,outWidth:(rect.x1-rect.x0)*pxPerCell,rect,pxPerCell,fields,textures,level};
  const short=!options.plain&&level.pxPerCell>=pxPerCell;
  for(let y=rect.y0;y<rect.y1;y++)for(let x=rect.x0;x<rect.x1;x++){
    const square=short?classOf(fields,x,y):'coast';
    if(square==='inland')paintInland(job,x,y);
    else if(square==='coast')paintCoast(job,x,y);
    else paintOffshore(job,x,y,square==='deep');
  }
}
