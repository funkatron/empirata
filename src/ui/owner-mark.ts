import {MARK,ownerColor} from './palette.js';

/**
 * Owner mark (rev 7 plan 5.2, step D; WCAG 1.4.1): a shape in the top-left corner of a square, so a unit's or
 * city's side does not rest on colour alone. Blue and neutral carry no mark; Red a triangle; Green a square.
 * Kept apart from map-art.ts, which builds Path2D objects at load, so it can be tested in Node.
 */
/** Below this tile size the mark would be a speck; the map is an overview there. */
export const OWNER_MARK_MIN_TILE=12;
/** Mark size as a share of the tile. */
const MARK_SCALE=.28;
const INSET=2;
const BORDER=2.5;

export function drawOwnerMark(ctx:CanvasRenderingContext2D,owner:string|null|undefined,x:number,y:number,tile:number):void {
  if(tile<OWNER_MARK_MIN_TILE||(owner!=='red'&&owner!=='green'))return;
  const size=tile*MARK_SCALE,left=x+INSET,top=y+INSET;
  ctx.save();
  ctx.beginPath();
  if(owner==='red'){
    ctx.moveTo(left,top);ctx.lineTo(left+size,top);ctx.lineTo(left,top+size);ctx.closePath();
  }else{
    ctx.rect(left,top,size*.75,size*.75);
  }
  // A dark border drawn under the fill keeps the shape visible where the owner colour is close to the terrain's.
  ctx.lineJoin='round';
  ctx.strokeStyle=MARK.outline;ctx.lineWidth=BORDER;
  ctx.stroke();
  ctx.fillStyle=ownerColor(owner);
  ctx.fill();
  ctx.restore();
}
