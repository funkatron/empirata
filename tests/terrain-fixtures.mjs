// Small maps for the painted-terrain tests. Codes: 0 unknown, 1 land, 2 sea.

/** Repeatable numbers in 0..1, so a failing map can be made again from its seed. */
export function seededRandom(seed){
  let state=seed>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
/** Codes from rows of text: '#' land, '.' sea, '?' unknown. */
export function mapFromRows(rows){
  const width=rows[0].length,height=rows.length;
  return {width,height,codes:Uint8Array.from(rows.join(''),c=>c==='#'?1:c==='.'?2:0)};
}
/** A map with blobs of land, sea and unknown squares, and single squares scattered over them. */
export function randomMap(seed,width=24,height=16){
  const random=seededRandom(seed),codes=new Uint8Array(width*height).fill(2);
  for(let blob=0;blob<9;blob++){
    const code=blob%3===2?0:1,cx=random()*width,cy=random()*height,radius=1+random()*4;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(Math.hypot(x-cx,y-cy)<radius)codes[y*width+x]=code;
  }
  for(let i=0;i<codes.length;i++)if(random()<.08)codes[i]=Math.floor(random()*3);
  return {width,height,codes};
}
export const wholeMap=({width,height})=>({x0:0,y0:0,x1:width,y1:height});
/** A rectangle of squares inside the map, at least one square each way. */
export function randomRect(random,{width,height}){
  const x0=Math.floor(random()*width),y0=Math.floor(random()*height);
  return {x0,y0,x1:x0+1+Math.floor(random()*(width-x0)),y1:y0+1+Math.floor(random()*(height-y0))};
}
