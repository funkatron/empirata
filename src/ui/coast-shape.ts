// Coastline geometry, without any drawing: which neighbours of a land cell are known sea,
// and which pixels of its 32-pixel shore overlay are water or rim. map-art.ts paints these.

/** Neighbour bits of a coast mask. */
export const COAST={N:1,E:2,S:4,W:8,NE:16,SE:32,SW:64,NW:128} as const;

/** Terrain code of known sea in the renderer's terrain codes (0 unknown, 1 land). */
const SEA=2;
const NEIGHBOURS:readonly [number,number,number][]=[
  [0,-1,COAST.N],[1,0,COAST.E],[0,1,COAST.S],[-1,0,COAST.W],
  [1,-1,COAST.NE],[1,1,COAST.SE],[-1,1,COAST.SW],[-1,-1,COAST.NW],
];

/** The coast mask of cell (x,y): one bit per neighbour on the map that is known sea. */
export function coastMaskAt(codes:Uint8Array,width:number,height:number,x:number,y:number):number {
  let mask=0;
  for(const [dx,dy,bit] of NEIGHBOURS){
    const nx=x+dx,ny=y+dy;
    if(nx>=0&&nx<width&&ny>=0&&ny<height&&codes[ny*width+nx]===SEA)mask|=bit;
  }
  return mask;
}

/** Shore overlays are drawn on a 32-pixel grid to keep hard pixel edges at every zoom. */
export const SHORE_SIZE=32;
const S=SHORE_SIZE;
/**
 * How far the water reaches in from a sea side, per pixel along it: one gentle wave per tile,
 * 5 px at the tile ends and 3 px mid-edge. Both ends are equal, so neighbouring tiles join,
 * and it reads the same from either end, so mirrored coasts are mirrored pixels.
 */
const DEPTH:readonly number[]=Array.from({length:S},(_,t)=>Math.round(4+Math.cos(2*Math.PI*(t+.5)/S)));
const SHALLOWEST=Math.min(...DEPTH);
/** Radius of a rounded land corner (two sea sides meeting): the arc spans half the tile. */
export const CORNER_RADIUS=16;
/** Radius of a cove, where sea touches only a corner: the shore depth at the tile ends, so it meets both shores. */
const COVE_RADIUS=DEPTH[0]!+.5;

type Corner={right:boolean,bottom:boolean};
const CORNERS:readonly (Corner&{diagonal:number,v:number,h:number})[]=[
  {right:true,bottom:false,diagonal:COAST.NE,v:COAST.N,h:COAST.E},
  {right:true,bottom:true,diagonal:COAST.SE,v:COAST.S,h:COAST.E},
  {right:false,bottom:true,diagonal:COAST.SW,v:COAST.S,h:COAST.W},
  {right:false,bottom:false,diagonal:COAST.NW,v:COAST.N,h:COAST.W},
];
/** Distance from a pixel centre to the given tile corner point, in the corner's own frame. */
function cornerFrame(x:number,y:number,{right,bottom}:Corner):[number,number] {
  return [right?S-x-.5:x+.5,bottom?S-y-.5:y+.5];
}

/** Water pixels of the shore overlay, row by row: 1 is water. */
export function shoreWaterPixels(mask:number):Uint8Array {
  const water=new Uint8Array(S*S);
  if(!mask)return water;
  const n=!!(mask&COAST.N),e=!!(mask&COAST.E),s=!!(mask&COAST.S),w=!!(mask&COAST.W);
  // A land corner between two sea sides is rounded; a sea diagonal between two land sides is a cove.
  const rounded=CORNERS.filter(c=>(mask&c.v)&&(mask&c.h));
  const coves=CORNERS.filter(c=>(mask&c.diagonal)&&!(mask&c.v)&&!(mask&c.h));
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    let wet=false;
    const round=rounded.find(c=>(c.right?x>=S-CORNER_RADIUS:x<CORNER_RADIUS)&&(c.bottom?y>=S-CORNER_RADIUS:y<CORNER_RADIUS));
    if(round){
      const [cx,cy]=cornerFrame(x,y,round);
      wet=Math.hypot(CORNER_RADIUS-cx,CORNER_RADIUS-cy)>CORNER_RADIUS-SHALLOWEST;
    }else{
      wet=(n&&y<DEPTH[x]!)||(s&&y>=S-DEPTH[x]!)||(w&&x<DEPTH[y]!)||(e&&x>=S-DEPTH[y]!);
    }
    if(!wet)wet=coves.some(c=>Math.hypot(...cornerFrame(x,y,c))<COVE_RADIUS);
    if(wet)water[y*S+x]=1;
  }
  return water;
}

export type ShoreInk='shallows'|'sand'|'highlight';
export interface ShoreRect {x:number;y:number;w:number;h:number;ink:ShoreInk}

/** Sand reaches this many 4-neighbour steps into the land from the water. */
const SAND_WIDTH=2;

/**
 * The beach and shallow-water edging painted over the water, one pixel per rect.
 * It follows the water outline, so it stays continuous round every curve: shallows on the
 * water's edge pixels, sand on the land within two steps of water, and a sparse highlight
 * on the sand next to the water. Off-tile pixels count as their nearest on-tile pixel, so a
 * straight shore carries on into the next tile.
 */
export function shoreRimPixels(mask:number):ShoreRect[] {
  const water=shoreWaterPixels(mask),rects:ShoreRect[]=[];
  const at=(x:number,y:number)=>water[Math.min(S-1,Math.max(0,y))*S+Math.min(S-1,Math.max(0,x))];
  const within=(x:number,y:number,wet:number,steps:number)=>{
    for(let dy=-steps;dy<=steps;dy++)for(let dx=-steps;dx<=steps;dx++)
      if(Math.abs(dx)+Math.abs(dy)<=steps&&at(x+dx,y+dy)===wet)return true;
    return false;
  };
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    let ink:ShoreInk|undefined;
    if(water[y*S+x]){if(within(x,y,0,1))ink='shallows';}
    else if(within(x,y,1,SAND_WIDTH))ink=within(x,y,1,1)&&(x*7+y*3)%9===0?'highlight':'sand';
    if(ink)rects.push({x,y,w:1,h:1,ink});
  }
  return rects;
}
