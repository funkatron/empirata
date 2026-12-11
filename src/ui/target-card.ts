import type {Coord} from '../engine/index.js';
import {gameIcon} from './icons.js';
import {coordinateChip,text} from './inspector-panel.js';
import type {UnitType} from '../engine/index.js';

/**
 * Rev 7 targeting preview (Main artboard, plan 3.1): a small card beside the target marker with the order,
 * the target square, the unit it is for, and Confirm / Cancel. The card never covers the marker, so a second
 * tap on the marker still confirms.
 */
export type TargetCardInfo={
  label:string;
  target:Coord;
  unit:{name:string;kind:UnitType;owner:string;position:Coord};
  /** Turns to arrive, when a route is known; null leaves it out. */
  turns:number|null;
};

/** Whole turns to cover `steps` squares at `movement` squares a turn. */
export function turnsToReach(steps:number,movement:number):number|null {
  if(!Number.isFinite(steps)||steps<1||movement<1)return null;
  return Math.ceil(steps/movement);
}

export function targetCardHtml(info:TargetCardInfo):{head:string;sub:string;confirmLabel:string} {
  const {label,target,unit,turns}=info;
  const eta=turns?`<span class="tc-eta">${turns} ${turns===1?'turn':'turns'}</span>`:'';
  return {
    head:`<span class="tc-order">${text(label)}</span><span class="tc-dot" aria-hidden="true">·</span>${coordinateChip(target)}${eta}`,
    sub:`<span class="tc-unit">${gameIcon(unit.kind,unit.owner,{size:16})}${text(unit.name)}</span> from ${unit.position.x}, ${unit.position.y}`,
    confirmLabel:`Confirm ${label} to ${target.x}, ${target.y}`,
  };
}

export type CardArea={
  /** Map holder size in CSS px. */
  width:number;height:number;
  /** Space kept clear at the left (dock) and bottom (status line). */
  left:number;bottom:number;
};

const EDGE=8,GAP=12;
const clamp=(v:number,lo:number,hi:number)=>Math.min(Math.max(v,lo),Math.max(lo,hi));

/**
 * Where the card goes: above the marker when there is room, else below, else beside it. `marker` is the
 * centre of the target square in holder px. The result stays inside the area even when the marker is off screen.
 */
export function placeTargetCard(marker:Coord,tile:number,area:CardArea,card:{width:number;height:number}):{left:number;top:number} {
  const minLeft=area.left+EDGE,maxLeft=area.width-EDGE-card.width;
  const minTop=EDGE,maxTop=area.height-area.bottom-EDGE-card.height;
  const half=Math.max(tile/2,12);
  const centred=clamp(marker.x-card.width/2,minLeft,maxLeft);
  const above=marker.y-half-GAP-card.height;
  if(above>=minTop)return {left:centred,top:Math.min(above,maxTop)};
  const below=marker.y+half+GAP;
  if(below<=maxTop)return {left:centred,top:Math.max(below,minTop)};
  // No room above or below: sit beside the marker, on the side with more space.
  const right=marker.x+half+GAP,leftSide=marker.x-half-GAP-card.width;
  const top=clamp(marker.y-card.height/2,minTop,maxTop);
  if(right<=maxLeft)return {left:Math.max(right,minLeft),top};
  if(leftSide>=minLeft)return {left:Math.min(leftSide,maxLeft),top};
  return {left:centred,top};
}
