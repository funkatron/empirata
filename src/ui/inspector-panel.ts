import type {City,Game,PlayerView,Unit,UnitType} from '../engine/index.js';
import {capacity,cityName,FLIGHT_PATH_RANGE,factionName,isCoastal,isShip,localUnitName,movementAllowance,requiredProductionTurns,STATS,unitTypeName,UNIT_TYPES} from '../engine/index.js';
import {uiLocale} from './locale.js';
import {t} from './text.js';
import {gameIcon,lineIcon,type LineIconName} from './icons.js';
import type {UiKey} from '../i18n/catalog.js';

export function text(value:unknown):string{return String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]!));}

export function knownUnitName(view:PlayerView,id:string):string {
  const unit=view.ownUnits.find(u=>u.id===id)??view.enemies.find(u=>u.id===id);
  return unit?localUnitName(unit,uiLocale()):id;
}

const FACTIONS=new Set(['blue','red','green']);
/** A player's name in their colour; neutral when unowned. */
export function ownerName(owner:string|null|undefined):string {
  if(!owner)return `<b class="pl pl-neutral">${t('owner.neutral')}</b>`;
  const name=FACTIONS.has(owner)?factionName(owner as Unit['owner'],uiLocale()):owner;
  return `<b class="pl pl-${text(owner)}">${text(name)}</b>`;
}
/** A unit type's name in the interface language. */
export function typeName(kind:UnitType):string {return unitTypeName(kind,uiLocale());}
/** "Red fighter": a player's name in colour, then the unit type. */
export function ownedUnitHtml(owner:string|null|undefined,kind:UnitType):string {
  return t('unit.withOwner',{owner:ownerName(owner),kind});
}
/** Prose with the last two words joined, so a line never ends with one word alone. */
export function noOrphan(sentence:string):string {
  return sentence.replace(/ (\S+)$/,'\u00a0$1');
}

/** A control that centres the map on a square (data-center). Its hit area is 44 px; the chip looks small. */
export function coordinateChip(at:{x:number,y:number}):string {
  return `<button type="button" class="xy" data-center="${at.x},${at.y}" aria-label="${t('coordinate.center',{x:at.x,y:at.y})}" title="${t('coordinate.center',{x:at.x,y:at.y})}">${lineIcon('center',{size:16})}${at.x},\u00a0${at.y}</button>`;
}

/** Portrait banner across the panel with the name over it (rev 7 Selection). */
export function unitHeading(unit:Pick<Unit,'id'|'kind'|'owner'>):string {
  return `<div class="sel-banner"><span class="unit-portrait portrait-${unit.kind} faction-${unit.owner}" role="img" aria-label="${text(unit.owner)} ${text(typeName(unit.kind))}"></span>
    <h3 class="selection-title">${text(localUnitName(unit,uiLocale()))}</h3></div>`;
}

/**
 * A unit's standing order, as a phrase. Observers see Skip as "Wait", and a unit waiting to load
 * as awaiting orders, as the observer panel always has. `inline` is the form used mid-line
 * (the stack picker), which English writes in lower case.
 */
export function orderStatus(view:PlayerView,unit:Unit,reader:'player'|'observer'='player',position:'start'|'inline'='start'):string {
  const order=unit.order;
  const say=(key:string,values:Readonly<Record<string,string|number>>={})=>t(`order.${position==='start'?'status':'inline'}.${key}` as UiKey,values);
  if(order.kind==='sentry')return say('sentry');
  if(order.kind==='move-to')return say('moveTo',{x:order.destination.x,y:order.destination.y});
  if(order.kind==='go-direction')return say('goDirection',{x:order.direction.x,y:order.direction.y});
  if(order.kind==='patrol')return say('patrol',{fromX:order.from.x,fromY:order.from.y,toX:order.to.x,toY:order.to.y});
  if(order.kind==='load-ship'&&reader==='player')return say('loadShip');
  if(order.kind==='go-home')return say('goHome');
  if(order.kind==='escort')return say('escort',{unit:text(knownUnitName(view,order.targetId))});
  if(order.kind==='random')return say('random');
  if(order.kind==='skip')return say(reader==='player'?'skip':'wait');
  return say('none');
}

/** Readout rows: label left, value right, hairlines, no boxes. */
function readouts(rows:[UiKey,string][]):string {
  return `<div class="kv-list">${rows.map(([label,value])=>`<div class="kv"><span>${t(label)}</span><b>${value}</b></div>`).join('')}</div>`;
}

/** An order button. `unavailable` disables it and names it with the reason, which starts with the visible label. */
function orderButton(id:string,icon:LineIconName,label:UiKey,pressable=false,unavailable?:UiKey):string {
  const state=unavailable?` disabled aria-label="${t(unavailable)}"`:pressable?' aria-pressed="false"':'';
  return `<button type="button" id="${id}" class="vb"${state}>${lineIcon(icon,{size:16})}<span>${t(label)}</span></button>`;
}

/** Why a unit cannot step or attack right now, whatever lies beside it; null when it can. The engine refuses the same (`moveUnit`, `disembarkArmy`). */
export function heldBack(unit:Unit):'notice.noMovesLeft'|'notice.clearFirst'|null {
  if(!unit.aboard&&(unit.order.kind==='sentry'||unit.order.kind==='load-ship'))return 'notice.clearFirst';
  return unit.spent>=movementAllowance(unit)?'notice.noMovesLeft':null;
}
/**
 * Visible things a unit can attack now from where it stands, by the engine's rules: enemy units, and for an army, cities it does not own.
 * An army aboard a transport attacks what stands on land beside the ship.
 */
export function attackTargets(view:PlayerView,unit:Unit):{at:{x:number,y:number},html:string}[] {
  if(heldBack(unit)||unit.aboard&&unit.kind!=='army')return [];
  const adjacent=(p:{x:number,y:number})=>Math.max(Math.abs(p.x-unit.position.x),Math.abs(p.y-unit.position.y))===1;
  const targets:{at:{x:number,y:number},html:string}[]=[];
  const sea=(x:number,y:number)=>x>=0&&x<view.width&&y>=0&&y<view.height&&view.cells[y*view.width+x]?.terrain==='sea';
  const coastal=(p:{x:number,y:number})=>[-1,0,1].some(dy=>[-1,0,1].some(dx=>sea(p.x+dx,p.y+dy)));
  // The engine's rules for a fight on the enemy's square (`legalAttack`): only armies attack into a city, armies cannot
  // reach submarines nor submarines fighters, and on land only cruisers and battleships hit, armies on the coast alone.
  const allowed=(enemy:{kind:UnitType,position:{x:number,y:number}})=>{
    const cell=view.cells[enemy.position.y*view.width+enemy.position.x];
    if(cell?.city&&cell.city.owner!==unit.owner)return unit.kind==='army';
    if(unit.kind==='army'&&enemy.kind==='submarine'||unit.kind==='submarine'&&enemy.kind==='fighter')return false;
    if(unit.aboard)return cell?.terrain==='land';
    if(!isShip(unit.kind)||cell?.terrain==='sea')return true;
    return (unit.kind==='cruiser'||unit.kind==='battleship')&&enemy.kind==='army'&&coastal(enemy.position);
  };
  for(const enemy of view.enemies)if(!enemy.stale&&adjacent(enemy.position)&&allowed(enemy))
    targets.push({at:enemy.position,html:ownedUnitHtml(enemy.owner,enemy.kind)});
  if(unit.kind==='army')view.cells.forEach((cell,index)=>{
    const at={x:index%view.width,y:Math.floor(index/view.width)};
    if(cell.city&&cell.city.owner!==unit.owner&&adjacent(at)&&!targets.some(t=>t.at.x===at.x&&t.at.y===at.y))
      targets.push({at,html:t('attack.target.city',{owner:ownerName(cell.city.owner),city:text(cityName(cell.city.id))})});
  });
  return targets;
}

/** Undamaged hold of each ship that carries units, and the cargo it takes. */
const HOLD={transport:{spaces:6,perHit:2,cargo:'army'},carrier:{spaces:8,perHit:1,cargo:'fighter'}} as const;

/** Cargo slots (full, empty, closed by damage), cargo names that select, and Load/Unload. */
function cargoGroup(ship:Unit,cargo:Unit[],open:number):string {
  const hold=HOLD[ship.kind as keyof typeof HOLD];
  const lost=hold.spaces-open,full=open>0&&cargo.length>=open;
  const state=full?'full':open===0?'closed':'open';
  const slots=Array.from({length:hold.spaces},(_,i)=>{
    const u=cargo[i];
    if(u)return `<div class="slot full" aria-hidden="true">${gameIcon(u.kind,u.owner,{size:24})}</div>`;
    return `<div class="slot${i>=open?' lost':''}" aria-hidden="true"></div>`;
  }).join('');
  const label=t('cargo.slots',{cargo:hold.cargo,count:cargo.length,full,lost});
  return `<p class="grp">${t('cargo.heading',{count:cargo.length,open,state})}</p>
  <div class="slots" style="--slots:${hold.spaces}" role="img" aria-label="${label}">${slots}</div>
  <p class="hint">${noOrphan(t('cargo.hold',{cargo:hold.cargo,spaces:hold.spaces,perHit:hold.perHit}))}</p>
  ${cargo.length>open?`<p class="hint">${noOrphan(t('cargo.overloaded',{over:cargo.length-open}))}</p>`:''}
  ${cargo.length?`<ul class="cargo">${cargo.map(u=>`<li><button type="button" class="cargoButton nm" data-cargo="${text(u.id)}" aria-label="${t('cargo.select',{unit:text(localUnitName(u,uiLocale()))})}">${gameIcon(u.kind,u.owner,{size:16})}<span>${text(localUnitName(u,uiLocale()))}</span></button></li>`).join('')}</ul>`:''}
  <div class="order-grid cargo-orders">${orderButton('loadShipButton','load','order.load')}${orderButton('unloadShipButton','unload','order.unload')}</div>
  <p class="hint">${noOrphan(t('cargo.loadHint',{cargo:hold.cargo}))}</p>`;
}

/** Moves left, damage and (for a fighter) fuel. */
function unitReadouts(unit:Unit):[UiKey,string][] {
  const allowance=movementAllowance(unit);
  const of=(value:number,total:number)=>t('readout.ofTotal',{value,total});
  const rows:[UiKey,string][]=[['readout.movesLeft',of(Math.max(0,allowance-unit.spent),allowance)],['readout.damage',of(unit.damage,STATS[unit.kind].hitPoints)]];
  if(unit.kind==='fighter')rows.push(['readout.fuel',of(unit.fuel??0,20)]);
  return rows;
}

/** Why a unit on orders waits for the player, with Continue where the game can run the order at once. */
function stoppedNotice(unit:Unit,canContinue:boolean):string {
  if(!unit.contactWatch?.stopped)return '';
  const forFuel=unit.contactWatch.known.length===1&&unit.contactWatch.known[0]==='fuel';
  const button=canContinue?`<button type="button" id="continueButton" class="grp-action">${lineIcon('next',{size:16})}<span>${t('order.continue')}</span></button>`:'';
  return `<div class="grp-line"><p class="grp">${t('inspector.stoppedLabel')}</p>${button}</div>
  <p class="hint">${noOrphan(t(forFuel?'inspector.stoppedForFuel':'inspector.stopped'))}</p>`;
}
/** `canContinue` is false in a live match, where an order only runs from the next turn. */
export function selectedUnitBlock(view:PlayerView,unit:Unit,canContinue=true):string {
  const possible=capacity(unit);
  const cargo=view.ownUnits.filter(u=>u.aboard===unit.id);
  const rows=unitReadouts(unit);
  const targets=attackTargets(view,unit);
  return `${unitHeading(unit)}
  <div class="meta"><span>${ownerName(unit.owner)} · ${text(typeName(unit.kind))} · ${noOrphan(orderStatus(view,unit))}</span>${coordinateChip(unit.position)}</div>
  ${readouts(rows)}
  ${stoppedNotice(unit,canContinue)}
  ${possible!==null?cargoGroup(unit,cargo,possible):''}
  ${unit.aboard?`<p class="hint">${noOrphan(t('inspector.embarked'))}</p>`:''}
  <div class="grp-line"><p class="grp">${t('inspector.orders')}</p>${unit.aboard?'':`<button type="button" id="groupButton" class="grp-action" aria-label="${t('group.button.label')}">${lineIcon('group',{size:16})}<span>${t('group.button')}</span></button>`}</div>
  <div class="order-grid">${orderButton('moveToButton','moveTo','order.moveTo',true)}${orderButton('sentryButton','sentry','order.sentry')}${orderButton('skipButton','next','order.skip')}${orderButton('homeButton','goHome','order.goHome',false,STATS[unit.kind].domain==='land'?'order.goHomeNotArmies':undefined)}</div>
  <div class="grp-line"><p class="grp">${t('inspector.otherOrders')}</p>${isShip(unit.kind)?`<button type="button" id="nameShipButton" class="grp-action" aria-label="${t('ship.name.label')}">${lineIcon('rename',{size:16})}<span>${t('ship.name')}</span></button>`:''}<button type="button" id="clearButton" class="grp-action">${lineIcon('clear',{size:16})}<span>${t('order.clear')}</span></button></div>
  <div class="order-grid">${orderButton('directionButton','direction','order.direction',true)}${orderButton('patrolButton','patrol','order.patrol',true)}${orderButton('escortButton','escort','order.escort',true,isShip(unit.kind)?undefined:'order.escortShipsOnly')}${orderButton('randomButton','random','order.random',false,unit.kind==='fighter'?'order.randomNotFighters':undefined)}</div>
  ${targets.length?`<hr class="sel-rule"/><p class="grp grp-combat">${t('inspector.combat')}</p>
  ${targets.map(target=>`<button type="button" class="attack" data-attack="${target.at.x},${target.at.y}">${lineIcon('attack',{size:16})}<span>${t('attack.button',{target:target.html,x:target.at.x,y:target.at.y})}</span></button>`).join('')}
  <p class="hint">${noOrphan(t('inspector.combatFinal'))}</p>`:''}`;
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

function cityKind(coastal:boolean):string{return t(coastal?'city.port':'city.inland');}

/** The unit a city is building, how far along it is, and a progress bar; or that nothing is chosen. */
function producing(city:City):string {
  if(!city.production)return `<p class="grp">${t('production.producing')}</p><div class="prog"><div class="prog-line"><b>${t('production.nothing')}</b><span>${t('production.chooseBelow')}</span></div></div>`;
  const turns=requiredProductionTurns(city.production,city.firstCycle),name=typeName(city.production);
  const done=Math.min(city.progress,turns);
  return `<p class="grp">${t('production.producing')}</p><div class="prog"><div class="prog-line">${gameIcon(city.production,city.owner,{size:24})}<b>${text(name)}</b><span>${t('production.progress',{done,turns})}</span></div>
  <div class="pbar" role="progressbar" aria-label="${t('production.progressLabel',{unit:text(name)})}" aria-valuemin="0" aria-valuemax="${turns}" aria-valuenow="${done}"><i style="width:${Math.round(100*done/turns)}%"></i></div></div>`;
}

/** Units standing in a city. Those aboard a ship are the ship's: clearing them would take back an Unload. */
export function unitsInCity<U extends Pick<Unit,'position'|'aboard'>>(units:readonly U[],city:Pick<City,'position'>):U[] {
  return units.filter(u=>!u.aboard&&u.position.x===city.position.x&&u.position.y===city.position.y);
}
/** Manual p. 36: Clear on a city clears the orders of all units in it. */
function cityUnitsLine(units:readonly Unit[]):string {
  if(!units.length)return '';
  const ordered=units.filter(u=>u.order.kind!=='none').length;
  return `<div class="grp-line"><p class="grp">${t('city.units',{count:units.length,ordered})}</p><button type="button" id="clearCityButton" class="grp-action" aria-label="${t('city.clearOrders.label')}"${ordered?'':' disabled'}>${lineIcon('clear',{size:16})}<span>${t('city.clearOrders')}</span></button></div>`;
}

export function selectedCityBlock(game:Game,city:City,options:{discarded?:DiscardedProduction|null;undoAvailable?:boolean;units?:readonly Unit[]}={}):string {
  const coastal=isCoastal(game,city.position);
  const undoAvailable=options.undoAvailable??true;
  const discarded=options.discarded;
  const tiles=UNIT_TYPES.map(kind=>{
    const name=typeName(kind);
    if(STATS[kind].domain==='sea'&&!coastal)
      return `<button type="button" class="tile" data-produce="${kind}" disabled aria-label="${t('production.coastalOnly.label',{unit:text(name)})}">${gameIcon(kind,city.owner,{size:28})}<span>${text(name)}</span><small>${t('production.coastalOnly')}</small></button>`;
    const current=city.production===kind;
    // Switching restarts at zero on the first (setup) cycle.
    const note=current?t('production.turnsLeft',{turns:Math.max(0,requiredProductionTurns(kind,city.firstCycle)-city.progress)}):t('production.turns',{turns:requiredProductionTurns(kind,true)});
    return `<button type="button" class="tile${current?' cur':''}" data-produce="${kind}" aria-pressed="${current}">${gameIcon(kind,city.owner,{size:28})}<span>${text(name)}</span><small>${note}</small></button>`;
  }).join('');
  const hint=t(!coastal?'production.hint.inland':undoAvailable?'production.hint.switchUndo':'production.hint.switch');
  return `${cityHeading(city,coastal,'')}
  <div class="meta"><span>${ownerName(city.owner)} · ${cityKind(coastal)}</span>${coordinateChip(city.position)}</div>
  ${producing(city)}
  ${discarded?`<div class="callout" role="status"><span>${t('production.discarded',{unit:text(typeName(discarded.kind)),progress:discarded.progress,turns:discarded.turns})}</span><button type="button" id="productionUndo"${undoAvailable?'':' disabled'}>${lineIcon('undo',{size:16})}${t('production.undo')}</button></div>`:''}
  <p class="grp">${t('production.change')}</p>
  <div class="pgrid" role="group" aria-label="${t('production.label')}">${tiles}</div>
  <p class="hint">${noOrphan(hint)}</p>
  ${cityUnitsLine(options.units??[])}
  ${flightPathField(game,city)}`;
}

/** Manual p. 40: choose the own city that fighters here fly on to. */
function flightPathField(game:Game,city:City):string {
  const distance=(c:City)=>Math.max(Math.abs(c.position.x-city.position.x),Math.abs(c.position.y-city.position.y));
  const targets=game.cities.filter(c=>c.owner===city.owner&&c.id!==city.id&&distance(c)<=FLIGHT_PATH_RANGE)
    .sort((a,b)=>distance(a)-distance(b)||cityName(a.id).localeCompare(cityName(b.id)));
  const option=(value:string,label:string,selected:boolean)=>`<option value="${text(value)}"${selected?' selected':''}>${text(label)}</option>`;
  const options=[option('',t('flightPath.none'),!city.flightPath),
    ...targets.map(c=>option(c.id,t('flightPath.option',{city:cityName(c.id),distance:distance(c)}),city.flightPath===c.id))].join('');
  return `<p class="grp"><label for="flightPath">${t('flightPath.label')}</label></p>
  <select id="flightPath" class="flight-path" aria-describedby="flightPathHint">${options}</select>
  <p class="hint" id="flightPathHint">${noOrphan(t('flightPath.hint'))}</p>`;
}

export function spectatorUnitBlock(view:PlayerView,unit:Unit):string {
  const cargo=view.ownUnits.filter(u=>u.aboard===unit.id);
  const rows=unitReadouts(unit);
  if(capacity(unit)!==null)rows.push(['readout.cargo',t('readout.ofTotal',{value:cargo.length,total:capacity(unit)!})]);
  return `${unitHeading(unit)}
    <div class="meta">${ownerName(unit.owner)} · ${text(typeName(unit.kind))} · ${noOrphan(orderStatus(view,unit,'observer'))} · ${unit.position.x},\u00a0${unit.position.y}</div>
    ${readouts(rows)}`;
}

export function spectatorCityBlock(game:Game,city:City):string {
  const coastal=isCoastal(game,city.position);
  return `${cityHeading(city,coastal,'')}
    <div class="meta">${ownerName(city.owner)} · ${cityKind(coastal)} · ${city.position.x},\u00a0${city.position.y}</div>
    ${producing(city)}`;
}
