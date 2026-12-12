import {MARK,ownerColor} from './palette.js';

/**
 * Opponent mark (rev 7 plan 5.2, step D; WCAG 1.4.1): a triangle in the top-left corner of a square holding an
 * opponent's unit or city, so whose side it is does not rest on colour alone. Your own side and neutral cities carry
 * no mark (Edward, 2026-12-12). Kept apart from map-art.ts, which builds Path2D objects at load, so it can be tested
 * in Node.
 */
/** Below this tile size the mark would be a speck; the map is an overview there. */
export const OWNER_MARK_MIN_TILE=12;
/** Mark size as a share of the tile. */
const MARK_SCALE=.28;
const INSET=2;
const BORDER=2.5;

/** True when `owner` is a side other than the viewer's. Neutral (null) and unknown owners are not opponents. */
export function isOpponent(owner:string|null|undefined,viewer:string):boolean {
  return (owner==='blue'||owner==='red'||owner==='green')&&owner!==viewer;
}

export function drawOwnerMark(ctx:CanvasRenderingContext2D,owner:string|null|undefined,viewer:string,x:number,y:number,tile:number):void {
  if(tile<OWNER_MARK_MIN_TILE||!isOpponent(owner,viewer))return;
  const size=tile*MARK_SCALE,left=x+INSET,top=y+INSET;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(left,top);ctx.lineTo(left+size,top);ctx.lineTo(left,top+size);ctx.closePath();
  // A dark border drawn under the fill keeps the shape visible where the owner colour is close to the terrain's.
  ctx.lineJoin='round';
  ctx.strokeStyle=MARK.outline;ctx.lineWidth=BORDER;
  ctx.stroke();
  ctx.fillStyle=ownerColor(owner);
  ctx.fill();
  ctx.restore();
}
