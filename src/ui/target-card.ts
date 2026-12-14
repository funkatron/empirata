import type {Coord} from '../engine/index.js';
import {gameIcon} from './icons.js';
import {coordinateChip,text} from './inspector-panel.js';
import type {UnitType} from '../engine/index.js';
import type {OddsBand} from './attack-odds.js';
import {t} from './text.js';
import type {UiKey} from '../i18n/catalog.js';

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

export type Bearing='north'|'northeast'|'east'|'southeast'|'south'|'southwest'|'west'|'northwest';
const BEARINGS:ReadonlyArray<{x:-1|0|1;y:-1|0|1;bearing:Bearing}>=[
  {x:0,y:-1,bearing:'north'},{x:1,y:-1,bearing:'northeast'},{x:1,y:0,bearing:'east'},{x:1,y:1,bearing:'southeast'},
  {x:0,y:1,bearing:'south'},{x:-1,y:1,bearing:'southwest'},{x:-1,y:0,bearing:'west'},{x:-1,y:-1,bearing:'northwest'},
];
const bearingName=(bearing:Bearing)=>t(`direction.${bearing}` as UiKey);
/** The eight bearings, clockwise from north, as the Go Direction ring lays them out, named in the interface language. */
export const DIRECTIONS:ReadonlyArray<{x:-1|0|1;y:-1|0|1;bearing:Bearing;name:string}>=BEARINGS.map(d=>({...d,name:bearingName(d.bearing)}));
function bearingOf(dx:number,dy:number):Bearing|null {
  return BEARINGS.find(d=>d.x===Math.sign(dx)&&d.y===Math.sign(dy))?.bearing??null;
}
export function directionName(dx:number,dy:number):string {
  const bearing=bearingOf(dx,dy);
  return bearing?bearingName(bearing):'';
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

const HINT:Record<OrderKind,UiKey>={
  'move-to':'targetCard.hint.moveTo',
  'patrol':'targetCard.hint.patrol',
  'go-direction':'targetCard.hint.goDirection',
  'escort':'targetCard.hint.escort',
};

export function targetCardHtml(info:TargetCardInfo):{head:string;sub:string;hint:string;confirmLabel:string} {
  const {label,target,unit,turns}=info,kind=info.kind??'move-to';
  const dot='<span class="tc-dot" aria-hidden="true">·</span>';
  const order=`<span class="tc-order">${text(label)}</span>${dot}`;
  const sub=t('targetCard.unit',{unit:`<span class="tc-unit">${gameIcon(unit.kind,unit.owner,{size:16})}${text(unit.name)}</span>`,moving:kind==='move-to',x:unit.position.x,y:unit.position.y});
  if(kind==='go-direction'){
    const bearing=bearingOf(target.x-unit.position.x,target.y-unit.position.y);
    const name=bearing?bearingName(bearing):'';
    return {head:`${order}<span class="tc-value">${name}</span>`,sub,hint:t(HINT[kind]),confirmLabel:t('targetCard.confirm.direction',{order:label,bearing:bearing??''})};
  }
  if(kind==='patrol')return {
    head:`${order}${coordinateChip(unit.position)}<span class="tc-to">${t('targetCard.to')}</span>${coordinateChip(target)}`,sub,hint:t(HINT[kind]),
    confirmLabel:t('targetCard.confirm.patrol',{order:label,fromX:unit.position.x,fromY:unit.position.y,toX:target.x,toY:target.y}),
  };
  if(kind==='escort'&&info.escorted){
    const e=info.escorted;
    return {head:`${order}<span class="tc-value tc-unit">${gameIcon(e.kind,e.owner,{size:16})}${text(e.name)}</span>`,sub,hint:t(HINT[kind]),confirmLabel:t('targetCard.confirm.escort',{order:label,unit:e.name})};
  }
  const eta=turns?`<span class="tc-eta">${t('targetCard.eta',{turns})}</span>`:'';
  return {
    head:`${order}${coordinateChip(target)}${eta}`,sub,hint:t(HINT['move-to']),
    confirmLabel:t('targetCard.confirm.moveTo',{order:label,x:target.x,y:target.y}),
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
export function attackCardHtml(info:{target:Coord;targetHtml:string;band:OddsBand;yours?:AttackCardSide;theirs?:AttackCardSide;city?:boolean;seenHits?:number}):{head:string;odds:string;sides:string;note:string;confirmLabel:string}{
  const side=(s:AttackCardSide)=>`<div class="tc-side"><span class="tc-unit">${gameIcon(s.kind,s.owner,{size:16})}${text(s.label)}</span><span>${t('attack.strength',{exact:s.known||s.strength===1,strength:s.strength,of:s.of})}</span><span class="tc-muted">${t('attack.hitsFor',{hits:s.hitsFor})}</span></div>`;
  const sides=info.yours&&info.theirs?side(info.yours)+side(info.theirs):'';
  const unknown=info.theirs&&!info.theirs.known&&info.theirs.of>1;
  const note=info.city?t('attack.note.city'):t('attack.note.unit',{damage:unknown?((info.seenHits??0)>0?'seen':'assumed'):'known',hits:info.seenHits??0});
  const band=t(`attack.band.${info.band.toLowerCase()}` as UiKey);
  return {head:`<span class="tc-order tc-attack">${t('attack.order')}</span><span class="tc-dot" aria-hidden="true">·</span><span class="tc-target">${info.targetHtml}</span>${coordinateChip(info.target)}`,
    odds:`<b>${t('attack.oddsLabel')}</b> ${text(band)}`,sides,note,confirmLabel:t('attack.confirm',{x:info.target.x,y:info.target.y,band})};
}
