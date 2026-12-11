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

/** The eight bearings, clockwise from north, as the ring shows them. */
export const BEARINGS:ReadonlyArray<{x:number;y:number;name:string;angle:number}>=[
  {x:0,y:-1,name:'North',angle:0},{x:1,y:-1,name:'Northeast',angle:45},{x:1,y:0,name:'East',angle:90},{x:1,y:1,name:'Southeast',angle:135},
  {x:0,y:1,name:'South',angle:180},{x:-1,y:1,name:'Southwest',angle:225},{x:-1,y:0,name:'West',angle:270},{x:-1,y:-1,name:'Northwest',angle:315},
];
export function bearingName(d:Coord):string{
  return BEARINGS.find(b=>b.x===Math.sign(d.x)&&b.y===Math.sign(d.y))?.name??'';
}

/** Ring button markup: 8 arrows, each naming its bearing. `chosen` presses one. */
export function directionRingHtml(chosen:Coord|null,disabled:(d:Coord)=>boolean=()=>false):string{
  return BEARINGS.map(b=>{
    const on=!!chosen&&chosen.x===b.x&&chosen.y===b.y;
    return `<button type="button" class="ring-btn" data-dir="${b.x},${b.y}" style="--a:${b.angle}deg" aria-label="${b.name}" aria-pressed="${on}"${disabled(b)?' disabled':''}><svg viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${b.angle}deg)"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button>`;
  }).join('');
}
export function parseRingDir(value:string|undefined):Coord|null{
  const m=/^(-?1|0),(-?1|0)$/.exec(value??'');
  if(!m)return null;
  const x=Number(m[1]),y=Number(m[2]);
  return x||y?{x,y}:null;
}
/** Ring button centre offsets from the unit centre, in px. */
export function ringOffset(d:Coord,radius:number):{dx:number;dy:number}{
  const len=Math.hypot(d.x,d.y)||1;
  return {dx:Math.round(d.x/len*radius),dy:Math.round(d.y/len*radius)};
}
/** Ring radius: at least clear of the unit, and on the neighbouring squares once squares are as big as a button. */
export function ringRadius(tile:number):number{
  return Math.max(62,Math.round(tile*1.05));
}

export const CARD_HINT_DEFAULT='Tap the marker again to confirm. Tap elsewhere to move the target.';

/**
 * Card text for Go Direction, Patrol and Escort (OrderDirection, OrderPatrol, OrderEscort artboards).
 * `note` says what the order does; `hint` says how to confirm.
 */
export type ModeCardInfo=
  {kind:'go-direction';direction:Coord;unit:TargetCardInfo['unit']}|
  {kind:'patrol';to:Coord;unit:TargetCardInfo['unit']}|
  {kind:'escort';target:Coord;escortee:{name:string;kind:UnitType;owner:string};unit:TargetCardInfo['unit']};
export function modeCardHtml(info:ModeCardInfo):{head:string;sub:string;note:string;hint:string;confirmLabel:string}{
  const {unit}=info;
  const sub=`<span class="tc-unit">${gameIcon(unit.kind,unit.owner,{size:16})}${text(unit.name)}</span> from ${unit.position.x}, ${unit.position.y}`;
  if(info.kind==='go-direction'){
    const name=bearingName(info.direction);
    return {head:`<span class="tc-order">Go Direction</span><span class="tc-dot" aria-hidden="true">·</span><span class="tc-bearing">${name}</span>`,sub,
      note:`Moves ${name.toLowerCase()} at full speed every turn. It stops and waits for orders when the way is blocked or the next square holds an enemy unit or city.`,
      hint:'Tap the same arrow again to confirm.',confirmLabel:`Confirm Go Direction ${name}`};
  }
  if(info.kind==='patrol'){
    return {head:`<span class="tc-order">Patrol</span><span class="tc-dot" aria-hidden="true">·</span>${coordinateChip(unit.position)}<span class="tc-to">to</span>${coordinateChip(info.to)}`,sub,
      note:'Goes back and forth between the two points. Tap the map to move the far end; the near end is where the unit stands.',
      hint:'Tap the marker again to confirm.',confirmLabel:`Confirm Patrol from ${unit.position.x}, ${unit.position.y} to ${info.to.x}, ${info.to.y}`};
  }
  const e=info.escortee;
  return {head:`<span class="tc-order">Escort</span><span class="tc-dot" aria-hidden="true">·</span><span class="tc-unit tc-escortee">${gameIcon(e.kind,e.owner,{size:16})}${text(e.name)}</span>`,sub,
    note:'Follows the chosen unit and stays beside it. Highlighted units can be escorted. If the unit is lost or boards a ship, the order ends.',
    hint:'Tap the same unit again to confirm.',confirmLabel:`Confirm Escort of ${e.name}`};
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
 * centre of the target square in holder px. `clearance` widens the kept-clear box (the Go Direction ring).
 * The result stays inside the area even when the marker is off screen.
 */
export function placeTargetCard(marker:Coord,tile:number,area:CardArea,card:{width:number;height:number},clearance=0):{left:number;top:number} {
  const minLeft=area.left+EDGE,maxLeft=area.width-EDGE-card.width;
  const minTop=EDGE,maxTop=area.height-area.bottom-EDGE-card.height;
  const half=Math.max(tile/2,12,clearance);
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
  // Nowhere fully clear (a tall card on a short map): pin to the top or bottom edge, whichever covers less of the marker box.
  const cover=(t:number)=>Math.max(0,Math.min(t+card.height,marker.y+half)-Math.max(t,marker.y-half));
  return {left:centred,top:cover(minTop)<=cover(maxTop)?minTop:Math.max(minTop,maxTop)};
}

export interface AttackCardSide {label:string;kind:UnitType;owner:string;strength:number;of:number;hitsFor:number;known:boolean}
/**
 * The Attack preview (OrderAttack artboard): target, odds band, both sides, and the rule that combat is final.
 * Enemy damage is not visible, so their strength reads "up to" when it could be lower.
 */
export function attackCardHtml(info:{target:Coord;targetHtml:string;band:string;yours?:AttackCardSide;theirs?:AttackCardSide;city?:boolean}):{head:string;odds:string;sides:string;note:string;confirmLabel:string}{
  const side=(s:AttackCardSide)=>`<div class="tc-side"><span class="tc-unit">${gameIcon(s.kind,s.owner,{size:16})}${text(s.label)}</span><span>Strength ${s.known||s.strength===1?'':'up to '}${s.strength} of ${s.of}</span><span class="tc-muted">Hits for ${s.hitsFor}</span></div>`;
  const sides=info.yours&&info.theirs?side(info.yours)+side(info.theirs):'';
  const unknown=info.theirs&&!info.theirs.known&&info.theirs.of>1;
  const note=info.city?'An army takes the city on one roll. If the roll fails, the army is lost. Combat is final once you confirm.':
    `Combat is final once you confirm. The loser is destroyed.${unknown?' The odds assume the enemy is undamaged.':''}`;
  return {head:`<span class="tc-order tc-attack">Attack</span><span class="tc-dot" aria-hidden="true">·</span><span class="tc-target">${info.targetHtml}</span>${coordinateChip(info.target)}`,
    odds:`<b>Odds:</b> ${text(info.band)}`,sides,note,confirmLabel:`Attack ${info.target.x}, ${info.target.y}. Odds ${info.band}. Final.`};
}
