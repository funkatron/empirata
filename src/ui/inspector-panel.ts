import type {City,Game,PlayerView,Unit} from '../engine/index.js';
import {capacity,cityName,isCoastal,movementAllowance,requiredProductionTurns,STATS,unitName,UNIT_TYPES} from '../engine/index.js';
import {lineIcon,type LineIconName} from './icons.js';

export function text(value:unknown):string{return String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]!));}

export function knownUnitName(view:PlayerView,id:string):string {
  const unit=view.ownUnits.find(u=>u.id===id)??view.enemies.find(u=>u.id===id);
  return unit?unitName(unit):id;
}

const OWNER_LABEL:Record<string,string>={blue:'Blue',red:'Red',green:'Green'};
/** A player's name in their colour; neutral when unowned. */
export function ownerName(owner:string|null|undefined):string {
  return owner?`<b class="pl pl-${text(owner)}">${text(OWNER_LABEL[owner]??owner)}</b>`:'<b class="pl pl-neutral">Neutral</b>';
}
/** Prose with the last two words joined, so a line never ends with one word alone. */
function noOrphan(sentence:string):string {
  return sentence.replace(/ (\S+)$/,'\u00a0$1');
}

/** A control that centres the map on a square (data-center). Its hit area is 44 px; the chip looks small. */
export function coordinateChip(at:{x:number,y:number}):string {
  return `<button type="button" class="xy" data-center="${at.x},${at.y}" aria-label="Center on ${at.x}, ${at.y}" title="Center on ${at.x}, ${at.y}">${lineIcon('center',{size:16})}${at.x},\u00a0${at.y}</button>`;
}

/** Portrait banner across the panel with the name over it (rev 7 Selection). */
export function unitHeading(unit:Pick<Unit,'id'|'kind'|'owner'>):string {
  return `<div class="sel-banner"><span class="unit-portrait portrait-${unit.kind} faction-${unit.owner}" role="img" aria-label="${text(unit.owner)} ${text(STATS[unit.kind].name)}"></span>
    <h3 class="selection-title">${text(unitName(unit))}</h3></div>`;
}

export function orderStatus(view:PlayerView,unit:Unit):string {
  const order=unit.order;
  if(order.kind==='sentry')return 'Sentry';
  if(order.kind==='move-to')return `Moving to ${order.destination.x},\u00a0${order.destination.y}`;
  if(order.kind==='go-direction')return `Continuing ${order.direction.x},\u00a0${order.direction.y}`;
  if(order.kind==='patrol')return `Patrolling ${order.from.x},${order.from.y} ↔ ${order.to.x},${order.to.y}`;
  if(order.kind==='load-ship')return 'Waiting to load cargo';
  if(order.kind==='go-home')return 'Returning home';
  if(order.kind==='escort')return `Escorting ${text(knownUnitName(view,order.targetId))}`;
  if(order.kind==='skip')return 'Skipping this move';
  return 'Awaiting orders';
}

/** Readout rows: label left, value right, hairlines, no boxes. */
function readouts(rows:[string,string][]):string {
  return `<div class="kv-list">${rows.map(([label,value])=>`<div class="kv"><span>${label}</span><b>${value}</b></div>`).join('')}</div>`;
}

function orderButton(id:string,icon:LineIconName,label:string,pressable=false):string {
  return `<button type="button" id="${id}" class="vb"${pressable?' aria-pressed="false"':''}>${lineIcon(icon,{size:16})}<span>${label}</span></button>`;
}

/** Visible things a unit could attack from where it stands: enemy units, and for an army, cities it does not own. */
export function attackTargets(view:PlayerView,unit:Unit):{at:{x:number,y:number},html:string}[] {
  if(unit.aboard)return [];
  const adjacent=(p:{x:number,y:number})=>Math.max(Math.abs(p.x-unit.position.x),Math.abs(p.y-unit.position.y))===1;
  const targets:{at:{x:number,y:number},html:string}[]=[];
  for(const enemy of view.enemies)if(!enemy.stale&&adjacent(enemy.position))
    targets.push({at:enemy.position,html:`${ownerName(enemy.owner)} ${text(STATS[enemy.kind].name.toLowerCase())}`});
  if(unit.kind==='army')view.cells.forEach((cell,index)=>{
    const at={x:index%view.width,y:Math.floor(index/view.width)};
    if(cell.city&&cell.city.owner!==unit.owner&&adjacent(at)&&!targets.some(t=>t.at.x===at.x&&t.at.y===at.y))
      targets.push({at,html:`${ownerName(cell.city.owner)} city ${text(cityName(cell.city.id))}`});
  });
  return targets;
}

export function selectedUnitBlock(view:PlayerView,unit:Unit):string {
  const allowance=movementAllowance(unit),stats=STATS[unit.kind],possible=capacity(unit);
  const cargo=view.ownUnits.filter(u=>u.aboard===unit.id);
  const rows:[string,string][]=[['Moves left',`${Math.max(0,allowance-unit.spent)} of ${allowance}`],['Damage',`${unit.damage} of ${stats.hitPoints}`]];
  if(unit.kind==='fighter')rows.push(['Fuel',`${unit.fuel} of 20`]);
  if(possible!==null)rows.push(['Cargo',`${cargo.length} of ${possible}`]);
  const targets=attackTargets(view,unit);
  return `${unitHeading(unit)}
  <div class="meta"><span>${ownerName(unit.owner)} · ${text(stats.name)} · ${noOrphan(orderStatus(view,unit))}</span>${coordinateChip(unit.position)}</div>
  ${readouts(rows)}
  ${(unit.kind==='transport'||unit.kind==='carrier')?`<p class="grp">Cargo</p>
  <div class="actions"><button id="loadShipButton">Load Ship</button><button id="unloadShipButton">Unload Ship</button></div>${cargo.length?`<div class="actions">${cargo.map(u=>`<button class="cargoButton" data-cargo="${text(u.id)}">Select ${text(unitName(u))}</button>`).join('')}</div>`:''}`:''}
  ${unit.aboard?`<p class="hint">${noOrphan('Embarked: tap an adjacent legal square to launch or disembark, if movement remains.')}</p>`:''}
  <p class="grp">Orders</p>
  <div class="order-grid">${orderButton('moveToButton','moveTo','Move To',true)}${orderButton('sentryButton','sentry','Sentry')}${orderButton('skipButton','next','Skip move')}${orderButton('homeButton','goHome','Go Home')}</div>
  <p class="grp">Other orders</p>
  <div class="order-grid">${orderButton('directionButton','direction','Direction',true)}${orderButton('patrolButton','patrol','Patrol',true)}${orderButton('escortButton','escort','Escort',true)}${orderButton('clearButton','clear','Clear')}</div>
  ${targets.length?`<hr class="sel-rule"/><p class="grp grp-combat">Combat</p>
  ${targets.map(t=>`<button type="button" class="attack" data-attack="${t.at.x},${t.at.y}">${lineIcon('attack',{size:16})}<span>Attack ${t.html} ·\u00a0${t.at.x},\u00a0${t.at.y}</span></button>`).join('')}
  <p class="hint">${noOrphan('Combat is final and cannot be undone.')}</p>`:''}`;
}

export function cityHeading(city:Pick<City,'id'|'owner'>,coastal:boolean,description:string):string {
  const owner=city.owner??'neutral';
  const kind=coastal?'port':'city';
  return `<div class="sel-banner"><span class="unit-portrait place-portrait place-${kind} owner-${owner}" role="img" aria-label="${text(owner)} ${kind}"></span>
    <h3 class="selection-title">${text(cityName(city.id))}</h3></div>
    <div class="meta">${text(description)}</div>`;
}

export function selectedCityBlock(game:Game,city:City):string {
  const coastal=isCoastal(game,city.position);
  const choices=UNIT_TYPES.filter(kind=>coastal||STATS[kind].domain!=='sea');
  const turns=city.production?requiredProductionTurns(city.production,city.firstCycle):null;
  return `${cityHeading(city,coastal,`${coastal?'Coastal port':'Inland'} · ${city.position.x}, ${city.position.y}`)}
  <label class="subtle" for="productionSelect">Production</label>
  <select id="productionSelect"><option value="">Choose a unit…</option>${choices.map(kind=>`<option value="${kind}" ${city.production===kind?'selected':''}>${STATS[kind].name} · ${city.firstCycle?STATS[kind].first:STATS[kind].repeat} turns</option>`).join('')}</select>
  <div class="data"><div class="datum"><small>Factory progress</small><strong>${city.progress} / ${turns??'—'}</strong></div>
  <div class="datum"><small>Production phase</small><strong>${city.firstCycle?'Setup':'Repeat'}</strong></div></div>
  <p class="stat-note">Changing production discards unfinished work.</p>`;
}

function spectatorOrderLine(view:PlayerView,unit:Unit):string {
  const order=unit.order;
  if(order.kind==='move-to')return `Moving to ${order.destination.x}, ${order.destination.y}`;
  if(order.kind==='go-direction')return `Continuing ${order.direction.x}, ${order.direction.y}`;
  if(order.kind==='patrol')return `Patrolling ${order.from.x},${order.from.y} ↔ ${order.to.x},${order.to.y}`;
  if(order.kind==='go-home')return 'Returning home';
  if(order.kind==='escort')return `Escorting ${text(knownUnitName(view,order.targetId))}`;
  if(order.kind==='sentry')return 'Sentry';
  if(order.kind==='skip')return 'Wait';
  return 'Awaiting orders';
}

export function spectatorUnitBlock(view:PlayerView,unit:Unit):string {
  const stats=STATS[unit.kind],allowance=movementAllowance(unit);
  const cargo=view.ownUnits.filter(u=>u.aboard===unit.id);
  const rows:[string,string][]=[['Moves left',`${Math.max(0,allowance-unit.spent)} of ${allowance}`],['Damage',`${unit.damage} of ${stats.hitPoints}`]];
  if(unit.kind==='fighter')rows.push(['Fuel',`${unit.fuel} of 20`]);
  if(capacity(unit)!==null)rows.push(['Cargo',`${cargo.length} of ${capacity(unit)}`]);
  return `${unitHeading(unit)}
    <div class="meta">${ownerName(unit.owner)} · ${text(stats.name)} · ${noOrphan(spectatorOrderLine(view,unit))} · ${unit.position.x},\u00a0${unit.position.y}</div>
    ${readouts(rows)}`;
}

export function spectatorCityBlock(game:Game,city:City):string {
  const turns=city.production?requiredProductionTurns(city.production,city.firstCycle):null;
  return `${cityHeading(city,isCoastal(game,city.position),`${city.owner??'Neutral'} · ${city.position.x}, ${city.position.y}`)}
    <div class="data"><div class="datum"><small>Production</small><strong>${text(city.production??'None')}</strong></div>
    <div class="datum"><small>Progress</small><strong>${city.progress} / ${turns??'—'}</strong></div></div>`;
}

