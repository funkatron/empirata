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
/** How far the water reaches in from each edge, per pixel along it. */
const DEPTH=[5,5,4,4,3,3,4,4,5,5,4,4,3,3,4,4,5,5,4,4,3,3,4,4,5,5,4,4,3,3,4,4] as const;
/** A diagonal sea contact counts only when both cardinal neighbours beside it are land. */
function coves(mask:number):readonly {right:boolean,bottom:boolean}[] {
  const n=!!(mask&COAST.N),e=!!(mask&COAST.E),s=!!(mask&COAST.S),w=!!(mask&COAST.W);
  return [
    {active:!!(mask&COAST.NE)&&!n&&!e,right:true,bottom:false},
    {active:!!(mask&COAST.SE)&&!s&&!e,right:true,bottom:true},
    {active:!!(mask&COAST.SW)&&!s&&!w,right:false,bottom:true},
    {active:!!(mask&COAST.NW)&&!n&&!w,right:false,bottom:false},
  ].filter(c=>c.active);
}

/** Water pixels of the shore overlay, row by row: 1 is water. */
export function shoreWaterPixels(mask:number):Uint8Array {
  const water=new Uint8Array(SHORE_SIZE*SHORE_SIZE);
  const n=!!(mask&COAST.N),e=!!(mask&COAST.E),s=!!(mask&COAST.S),w=!!(mask&COAST.W);
  for(let y=0;y<SHORE_SIZE;y++)for(let x=0;x<SHORE_SIZE;x++){
    if((n&&y<DEPTH[x]!)||(s&&y>=SHORE_SIZE-DEPTH[x]!)||
       (w&&x<DEPTH[y]!)||(e&&x>=SHORE_SIZE-DEPTH[y]!))water[y*SHORE_SIZE+x]=1;
  }
  // A cove is a small corner triangle, never an edge spur.
  for(const {right,bottom} of coves(mask)){
    for(let yy=0;yy<5;yy++)for(let xx=0;xx<5;xx++){
      if(xx+yy>4)continue;
      water[(bottom?31-yy:yy)*SHORE_SIZE+(right?31-xx:xx)]=1;
    }
  }
  return water;
}

export type ShoreInk='shallows'|'sand'|'highlight';
export interface ShoreRect {x:number;y:number;w:number;h:number;ink:ShoreInk}

/** The beach and shallow-water edging painted over the water, in paint order. */
export function shoreRimPixels(mask:number):ShoreRect[] {
  const rects:ShoreRect[]=[];
  const edge=(horizontal:boolean,reverse:boolean)=>{
    for(let i=0;i<SHORE_SIZE;i++){
      const d=DEPTH[i]!;
      if(horizontal){
        const y=reverse?SHORE_SIZE-d:0;
        rects.push({x:i,y:reverse?y-1:d,w:1,h:1,ink:'shallows'});
        rects.push({x:i,y:reverse?y-3:d+1,w:1,h:2,ink:'sand'});
        if(i%9===0)rects.push({x:i,y:reverse?y-3:d+1,w:1,h:1,ink:'highlight'});
      }else{
        const x=reverse?SHORE_SIZE-d:0;
        rects.push({x:reverse?x-1:d,y:i,w:1,h:1,ink:'shallows'});
        rects.push({x:reverse?x-3:d+1,y:i,w:2,h:1,ink:'sand'});
        if(i%9===0)rects.push({x:reverse?x-3:d+1,y:i,w:1,h:1,ink:'highlight'});
      }
    }
  };
  if(mask&COAST.N)edge(true,false);
  if(mask&COAST.S)edge(true,true);
  if(mask&COAST.W)edge(false,false);
  if(mask&COAST.E)edge(false,true);
  // The cove's rim follows its diagonal edge.
  for(const {right,bottom} of coves(mask)){
    for(let yy=0;yy<5;yy++)for(let xx=0;xx<5;xx++){
      if(xx+yy!==5)continue;
      rects.push({x:right?31-xx:xx,y:bottom?31-yy:yy,w:1,h:1,ink:'sand'});
    }
  }
  return rects;
}
