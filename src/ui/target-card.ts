import type {Coord} from '../engine/index.js';
import {gameIcon} from './icons.js';
import {coordinateChip,text} from './inspector-panel.js';
import type {UnitType} from '../engine/index.js';

/**
 * Rev 7 targeting preview (Main artboard, plan 3.1): a small card beside the target marker with the order,
 * the target square, the unit it is for, and Confirm / Cancel. The card never covers the marker, so a second
 * tap on the marker still confirms.
 */
export type OrderKind='move-to'|'patrol'|'go-direction'|'escort';
export type TargetCardInfo={
  /** Which order is being previewed; Move To when left out. */
  kind?:OrderKind;
  label:string;
  target:Coord;
  unit:{name:string;kind:UnitType;owner:string;position:Coord};
  /** Turns to arrive, when a route is known; null leaves it out. */
  turns:number|null;
  /** Escort only: the unit to follow. */
  escorted?:{name:string;kind:UnitType;owner:string};
};

/** The eight bearings, clockwise from north, as the Go Direction ring lays them out. */
export const DIRECTIONS:ReadonlyArray<{x:-1|0|1;y:-1|0|1;name:string}>=[
  {x:0,y:-1,name:'North'},{x:1,y:-1,name:'Northeast'},{x:1,y:0,name:'East'},{x:1,y:1,name:'Southeast'},
  {x:0,y:1,name:'South'},{x:-1,y:1,name:'Southwest'},{x:-1,y:0,name:'West'},{x:-1,y:-1,name:'Northwest'},
];
export function directionName(dx:number,dy:number):string {
  return DIRECTIONS.find(d=>d.x===Math.sign(dx)&&d.y===Math.sign(dy))?.name??'';
}
/** Ring radius in CSS px: 44 px buttons need 64 px to stay apart; larger squares push the ring out to the neighbours. */
export function ringRadius(tile:number):number {
  return Math.max(64,Math.round(tile*1.25));
}
/** Button centres relative to the unit's centre. Diagonals sit on the same circle. */
export function ringOffsets(radius:number):Array<{x:number;y:number;dx:number;dy:number;name:string}> {
  const diagonal=Math.round(radius*Math.SQRT1_2);
  return DIRECTIONS.map(d=>({dx:d.x,dy:d.y,name:d.name,x:d.x*(d.x&&d.y?diagonal:radius),y:d.y*(d.x&&d.y?diagonal:radius)}));
}
const ARROW='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m6 11 6-6 6 6"/></svg>';
/** The eight ring buttons. `selected` is the chosen bearing, if any. */
export function directionRingHtml(radius:number,selected:{x:number;y:number}|null):string {
  return ringOffsets(radius).map((d,i)=>{
    const on=!!selected&&selected.x===d.dx&&selected.y===d.dy;
    return `<button type="button" class="dirb${on?' on':''}" data-dir="${d.dx},${d.dy}" aria-label="${d.name}" aria-pressed="${on}" style="left:${d.x}px;top:${d.y}px"><span style="transform:rotate(${i*45}deg)">${ARROW}</span></button>`;
  }).join('');
}

/** Whole turns to cover `steps` squares at `movement` squares a turn. */
export function turnsToReach(steps:number,movement:number):number|null {
  if(!Number.isFinite(steps)||steps<1||movement<1)return null;
  return Math.ceil(steps/movement);
}

const HINT:Record<OrderKind,string>={
  'move-to':'Tap the marker again to confirm. Tap elsewhere to move the\u00a0target.',
  'patrol':'Goes back and forth between the two points. Tap the map to move the far end; the near end is where the unit\u00a0stands.',
  'go-direction':'Keeps moving that way every turn. It stops and waits for orders when it cannot go\u00a0on.',
  'escort':'Follows the chosen unit. Highlighted units can be escorted. The order ends if that unit is lost or boards a\u00a0ship.',
};

export function targetCardHtml(info:TargetCardInfo):{head:string;sub:string;hint:string;confirmLabel:string} {
  const {label,target,unit,turns}=info,kind=info.kind??'move-to';
  const dot='<span class="tc-dot" aria-hidden="true">·</span>';
  const order=`<span class="tc-order">${text(label)}</span>${dot}`;
  const sub=`<span class="tc-unit">${gameIcon(unit.kind,unit.owner,{size:16})}${text(unit.name)}</span> ${kind==='move-to'?'from':'at'} ${unit.position.x},\u00a0${unit.position.y}`;
  if(kind==='go-direction'){
    const name=directionName(target.x-unit.position.x,target.y-unit.position.y);
    return {head:`${order}<span class="tc-value">${name}</span>`,sub,hint:HINT[kind],confirmLabel:`Confirm ${label} ${name.toLowerCase()}`};
  }
  if(kind==='patrol')return {
    head:`${order}${coordinateChip(unit.position)}<span class="tc-to">to</span>${coordinateChip(target)}`,sub,hint:HINT[kind],
    confirmLabel:`Confirm ${label} from ${unit.position.x}, ${unit.position.y} to ${target.x}, ${target.y}`,
  };
  if(kind==='escort'&&info.escorted){
    const e=info.escorted;
    return {head:`${order}<span class="tc-value tc-unit">${gameIcon(e.kind,e.owner,{size:16})}${text(e.name)}</span>`,sub,hint:HINT[kind],confirmLabel:`Confirm ${label} of ${e.name}`};
  }
  const eta=turns?`<span class="tc-eta">${turns}\u00a0${turns===1?'turn':'turns'}</span>`:'';
  return {
    head:`${order}${coordinateChip(target)}${eta}`,sub,hint:HINT['move-to'],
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

export interface AttackCardSide {label:string;kind:UnitType;owner:string;strength:number;of:number;hitsFor:number;known:boolean}
/**
 * The Attack preview (OrderAttack artboard): target, odds band, both sides, and the rule that combat is final.
 * Enemy damage is hidden except for hits the player saw (`seenHits`), so their strength reads "up to" when it
 * could be lower, and the odds count only what was seen.
 */
export function attackCardHtml(info:{target:Coord;targetHtml:string;band:string;yours?:AttackCardSide;theirs?:AttackCardSide;city?:boolean;seenHits?:number}):{head:string;odds:string;sides:string;note:string;confirmLabel:string}{
  const side=(s:AttackCardSide)=>`<div class="tc-side"><span class="tc-unit">${gameIcon(s.kind,s.owner,{size:16})}${text(s.label)}</span><span>Strength ${s.known||s.strength===1?'':'up to '}${s.strength} of ${s.of}</span><span class="tc-muted">Hits for ${s.hitsFor}</span></div>`;
  const sides=info.yours&&info.theirs?side(info.yours)+side(info.theirs):'';
  const unknown=info.theirs&&!info.theirs.known&&info.theirs.of>1;
  const note=info.city?'An army takes the city on one roll. If the roll fails, the army is lost. Combat is final once you confirm.':
    `Combat is final once you confirm. The loser is destroyed.${unknown?(info.seenHits??0)>0
      ?` The odds count the ${info.seenHits} ${info.seenHits===1?'hit':'hits'} you saw it take; it may have more.`
      :' The odds assume the enemy is undamaged.':''}`;
  return {head:`<span class="tc-order tc-attack">Attack</span><span class="tc-dot" aria-hidden="true">·</span><span class="tc-target">${info.targetHtml}</span>${coordinateChip(info.target)}`,
    odds:`<b>Odds:</b> ${text(info.band)}`,sides,note,confirmLabel:`Attack ${info.target.x}, ${info.target.y}. Odds ${info.band}. Final.`};
}
