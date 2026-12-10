import type {City,Game,PlayerView,Unit,UnitType} from '../engine/index.js';
import {capacity,cityName,isCoastal,movementAllowance,requiredProductionTurns,STATS,unitName,UNIT_TYPES} from '../engine/index.js';
import {gameIcon,lineIcon,type LineIconName} from './icons.js';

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

/** Undamaged hold of each ship that carries units, and the cargo it takes. */
const HOLD={transport:{spaces:6,perHit:2,cargo:'army',plural:'armies'},carrier:{spaces:8,perHit:1,cargo:'fighter',plural:'fighters'}} as const;

/** Cargo slots (full, empty, closed by damage), cargo names that select, and Load/Unload. */
function cargoGroup(ship:Unit,cargo:Unit[],open:number):string {
  const hold=HOLD[ship.kind as keyof typeof HOLD];
  const lost=hold.spaces-open,full=open>0&&cargo.length>=open;
  const state=full?' · Full':open===0?' · Closed':'';
  const slots=Array.from({length:hold.spaces},(_,i)=>{
    const u=cargo[i];
    if(u)return `<div class="slot full" aria-hidden="true">${gameIcon(u.kind,u.owner,{size:24})}</div>`;
    return `<div class="slot${i>=open?' lost':''}" aria-hidden="true"></div>`;
  }).join('');
  const one=hold.cargo==='army'?'army':'fighter';
  const label=`${cargo.length} ${cargo.length===1?one:hold.plural} aboard${full?'; full':''}${lost?`; ${lost} ${lost===1?'space':'spaces'} out of use until repaired`:''}`;
  const closes=hold.perHit===1?'one space':'two spaces';
  const what=hold.cargo==='army'?'armies':'fighters';
  return `<p class="grp">Cargo · ${cargo.length} of ${open}${state}</p>
  <div class="slots" style="--slots:${hold.spaces}" role="img" aria-label="${label}">${slots}</div>
  <p class="hint">${noOrphan(`Holds ${hold.spaces} ${hold.plural} when undamaged. Each hit of damage closes ${closes} (striped). Docked in a friendly port, it repairs one hit per turn.`)}</p>
  ${cargo.length?`<ul class="cargo">${cargo.map(u=>`<li><button type="button" class="cargoButton nm" data-cargo="${text(u.id)}" aria-label="Select ${text(unitName(u))}">${gameIcon(u.kind,u.owner,{size:16})}<span>${text(unitName(u))}</span></button></li>`).join('')}</ul>`:''}
  <div class="order-grid cargo-orders">${orderButton('loadShipButton','load','Load')}${orderButton('unloadShipButton','unload','Unload')}</div>
  <p class="hint">${noOrphan(`Load waits here and takes aboard ${what} beside the ${ship.kind} until it is full. Unload wakes every ${one} aboard so you can ${hold.cargo==='army'?'land':'launch'} each one with its own order.`)}</p>`;
}

export function selectedUnitBlock(view:PlayerView,unit:Unit):string {
  const allowance=movementAllowance(unit),stats=STATS[unit.kind],possible=capacity(unit);
  const cargo=view.ownUnits.filter(u=>u.aboard===unit.id);
  const rows:[string,string][]=[['Moves left',`${Math.max(0,allowance-unit.spent)} of ${allowance}`],['Damage',`${unit.damage} of ${stats.hitPoints}`]];
  if(unit.kind==='fighter')rows.push(['Fuel',`${unit.fuel} of 20`]);
  const targets=attackTargets(view,unit);
  return `${unitHeading(unit)}
  <div class="meta"><span>${ownerName(unit.owner)} · ${text(stats.name)} · ${noOrphan(orderStatus(view,unit))}</span>${coordinateChip(unit.position)}</div>
  ${readouts(rows)}
  ${possible!==null?cargoGroup(unit,cargo,possible):''}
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
    <h3 class="selection-title">${text(cityName(city.id))}</h3></div>${description?`
    <div class="meta">${text(description)}</div>`:''}`;
}

/** What a switch of production threw away, read from the undo entry it made. */
export type DiscardedProduction={kind:UnitType;progress:number;turns:number};

function cityKind(coastal:boolean):string{return coastal?'Port city':'Inland city';}

/** The unit a city is building, how far along it is, and a progress bar; or that nothing is chosen. */
function producing(city:City):string {
  if(!city.production)return `<p class="grp">Producing</p><div class="prog"><div class="prog-line"><b>Nothing yet</b><span>Choose\u00a0below</span></div></div>`;
  const turns=requiredProductionTurns(city.production,city.firstCycle),name=STATS[city.production].name;
  const done=Math.min(city.progress,turns);
  return `<p class="grp">Producing</p><div class="prog"><div class="prog-line">${gameIcon(city.production,city.owner,{size:24})}<b>${text(name)}</b><span>${done} of ${turns}\u00a0turns</span></div>
  <div class="pbar" role="progressbar" aria-label="${text(name)} progress" aria-valuemin="0" aria-valuemax="${turns}" aria-valuenow="${done}"><i style="width:${Math.round(100*done/turns)}%"></i></div></div>`;
}

export function selectedCityBlock(game:Game,city:City,options:{discarded?:DiscardedProduction|null;undoAvailable?:boolean}={}):string {
  const coastal=isCoastal(game,city.position);
  const undoAvailable=options.undoAvailable??true;
  const discarded=options.discarded;
  const tiles=UNIT_TYPES.map(kind=>{
    const name=STATS[kind].name;
    if(STATS[kind].domain==='sea'&&!coastal)
      return `<button type="button" class="tile" data-produce="${kind}" disabled aria-label="${text(name)}: coastal cities only">${gameIcon(kind,city.owner,{size:28})}<span>${text(name)}</span><small>Coastal only</small></button>`;
    const current=city.production===kind;
    // Switching restarts at zero on the first (setup) cycle.
    const note=current?`${Math.max(0,requiredProductionTurns(kind,city.firstCycle)-city.progress)} left`:`${requiredProductionTurns(kind,true)} turns`;
    return `<button type="button" class="tile${current?' cur':''}" data-produce="${kind}" aria-pressed="${current}">${gameIcon(kind,city.owner,{size:28})}<span>${text(name)}</span><small>${note}</small></button>`;
  }).join('');
  const hint=!coastal?'Inland cities build armies and fighters. Ships need a coastal city.'
    :undoAvailable?'Switching starts the new unit from zero and discards its progress. Undo brings it back until you end the turn or fight.'
    :'Switching starts the new unit from zero and discards its progress.';
  return `${cityHeading(city,coastal,'')}
  <div class="meta"><span>${ownerName(city.owner)} · ${cityKind(coastal)}</span>${coordinateChip(city.position)}</div>
  ${producing(city)}
  ${discarded?`<div class="callout" role="status"><span>${text(STATS[discarded.kind].name)} progress discarded (${discarded.progress}\u00a0of\u00a0${discarded.turns}\u00a0turns).</span><button type="button" id="productionUndo"${undoAvailable?'':' disabled'}>${lineIcon('undo',{size:16})}Undo</button></div>`:''}
  <p class="grp">Change production</p>
  <div class="pgrid" role="group" aria-label="Production">${tiles}</div>
  <p class="hint">${noOrphan(hint)}</p>`;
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
  const coastal=isCoastal(game,city.position);
  return `${cityHeading(city,coastal,'')}
    <div class="meta">${ownerName(city.owner)} · ${cityKind(coastal)} · ${city.position.x},\u00a0${city.position.y}</div>
    ${producing(city)}`;
}
