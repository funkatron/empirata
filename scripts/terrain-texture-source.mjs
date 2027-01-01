// The painted terrain's textures, worked out from noise: grass, sand and water, each a tile that repeats.
// Run through scripts/build-terrain-textures.mjs, which saves them as pictures. The game loads the pictures,
// because working these out takes more than a second. The colors are LOOK in src/ui/terrain-paint.ts.
import {LOOK,makeNoise} from '../dist/ui/terrain-paint.js';

/** Side of a texture in pixels: 16 squares of the map at 128 pixels per square. */
export const TEXTURE_SIZE=2048;
const SIZE=TEXTURE_SIZE;

const clamp=v=>v<0?0:v>1?1:v;
const smoothstep=(from,to,v)=>{const t=clamp((v-from)/(to-from));return t*t*(3-2*t);};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const scale=(color,light)=>color.map(v=>v*light);
/** Noise values lie in -0.5..0.5; the thresholds below are written for 0..1. */
const unit=v=>v+.5;
/** A noise map read at any place, over its edges too. */
const wrapped=noise=>(x,y)=>noise[((y+SIZE)%SIZE)*SIZE+(x+SIZE)%SIZE];

function picture(colorAt){
  const pixels=new Uint8ClampedArray(SIZE*SIZE*4);
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
    const i=y*SIZE+x;
    pixels.set(colorAt(i,x,y),i*4);pixels[i*4+3]=255;
  }
  return pixels;
}

/** RGBA pixels of each texture, by the name of its file. */
export function terrainTextureSource(){
  const noise=(seed,base,octaves,gain)=>makeNoise(seed,SIZE,base,octaves,gain);
  const broad=noise(1,10,5,.5),grain=noise(2,256,4,.8),patches=noise(3,14,5,.55);
  const relief=wrapped(noise(4,24,5,.55)),waves=wrapped(noise(7,40,4,.6));
  return {
    grass:picture((i,x,y)=>{
      let color=mix(LOOK.grassDark,LOOK.grassLight,smoothstep(.3,.7,unit(broad[i])));
      color=mix(color,LOOK.grassDry,smoothstep(.56,.74,unit(patches[i]))*LOOK.dryness);
      color=mix(color,LOOK.grassShade,smoothstep(.56,.72,1-unit(patches[i]))*.55);
      // Lit from the top left: a slope that falls away from the light is darker.
      return scale(color,1+(relief(x-2,y-2)-relief(x+2,y+2))*1.5+grain[i]*.62);
    }),
    sand:picture((i,x,y)=>
      scale(mix(LOOK.sandDark,LOOK.sandLight,unit(broad[i])),1+(relief(x-1,y-1)-relief(x+1,y+1))*.9+grain[i]*.26)),
    // Light and dark around the middle value 128, which the painter adds to the color of the sea.
    water:picture((i,x,y)=>{
      const light=(waves(x,y-3)-waves(x+1,y+3))*64+broad[i]*24;
      return [128+light*.7,128+light,128+light];
    }),
  };
}
