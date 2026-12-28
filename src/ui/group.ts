import {STATS,isShip,unitTypeName,UNIT_TYPES,type Coord,type PlayerView,type Unit,type UnitOrder,type UnitType} from '../engine/index.js';
import {gameIcon,lineIcon,type LineIconName} from './icons.js';
import {uiLocale} from './locale.js';
import {noOrphan} from './inspector-panel.js';
import {t} from './text.js';
import type {UiKey} from '../i18n/catalog.js';

/** Group orders (manual p. 42, Group Survey): a box from the unit it started on to a second corner. */
export type GroupBox={from:Coord;to:Coord};

/** The box's squares, whichever way it was drawn. */
export function boxBounds({from,to}:GroupBox):{x0:number;y0:number;x1:number;y1:number} {
  return {x0:Math.min(from.x,to.x),y0:Math.min(from.y,to.y),x1:Math.max(from.x,to.x),y1:Math.max(from.y,to.y)};
}
/** The player's units in the box. Units aboard a ship take no orders until Unload, so they are left out. */
export function unitsInBox<U extends Pick<Unit,'position'|'aboard'>>(units:readonly U[],box:GroupBox):U[] {
  const {x0,y0,x1,y1}=boxBounds(box);
  return units.filter(u=>!u.aboard&&u.position.x>=x0&&u.position.x<=x1&&u.position.y>=y0&&u.position.y<=y1);
}
type GroupOrder={kind:UnitOrder['kind'];icon:LineIconName;label:UiKey;fits:(kind:UnitType)=>boolean};
const carries=(kind:UnitType)=>kind==='transport'||kind==='carrier';
const ORDERS:readonly GroupOrder[]=[
  {kind:'move-to',icon:'moveTo',label:'order.moveTo',fits:()=>true},
  {kind:'sentry',icon:'sentry',label:'order.sentry',fits:()=>true},
  {kind:'skip',icon:'next',label:'order.skip',fits:()=>true},
  {kind:'go-home',icon:'goHome',label:'order.goHome',fits:kind=>STATS[kind].domain!=='land'},
  {kind:'random',icon:'random',label:'order.random',fits:kind=>kind!=='fighter'},
  {kind:'load-ship',icon:'load',label:'order.load',fits:carries},
  {kind:'unload-ship',icon:'unload',label:'order.unload',fits:carries},
  {kind:'none',icon:'clear',label:'order.clear',fits:()=>true},
];
/** The Selection panel while a group is picked: what is in the box, and the orders at least one of its units can take. */
export function groupBlock(view:Pick<PlayerView,'ownUnits'>,box:GroupBox):string {
  const units=unitsInBox(view.ownUnits,box);
  const kinds=UNIT_TYPES.map(kind=>({kind,count:units.filter(u=>u.kind===kind).length})).filter(k=>k.count);
  const owner=units[0]?.owner;
  const row=(orders:readonly GroupOrder[])=>`<div class="order-grid">${orders.map(o=>`<button type="button" class="vb" data-group-order="${o.kind}"${kinds.some(k=>o.fits(k.kind))?'':' disabled'}>${lineIcon(o.icon,{size:16})}<span>${t(o.label)}</span></button>`).join('')}</div>`;
  return `<div class="grp-line"><p class="grp">${t('group.heading',{count:units.length})}</p><button type="button" id="groupCancel" class="grp-action">${lineIcon('close',{size:16})}<span>${t('group.cancel')}</span></button></div>
  <ul class="group-kinds">${kinds.map(k=>`<li>${gameIcon(k.kind,owner,{size:24})}<span>${unitTypeName(k.kind,uiLocale())}</span><b>${k.count}</b></li>`).join('')}</ul>
  <p class="hint">${noOrphan(t(units.some(u=>isShip(u.kind)&&carries(u.kind))?'group.hintShips':'group.hint'))}</p>
  <p class="grp">${t('group.orders')}</p>
  ${row(ORDERS.slice(0,4))}${row(ORDERS.slice(4))}`;
}
