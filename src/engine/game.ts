import { gameOutcome } from './presentation.js';
import { cityRef, report, typeRef, unitRef, type ReportArgs, type ReportCode } from './reports.js';
import type { City, Coord, FactionId, Game, Unit, UnitOrder, UnitType } from './types.js';
import {MAX_FIGHTER_FUEL, movementAllowance, requiredProductionTurns, STATS, capacity, isShip } from './units.js';
import {MAP_HEIGHT,MAP_WIDTH, makeTestTerrain, playable, index, inMap, terrainAt, cityAt, equal, isCoastal, directions } from './world.js';
import {cleanShipName} from './unit-names.js';
import {emptyKnowledge,updateAllKnowledge} from './knowledge.js';
import {resolveCombat,resolveCityAssault} from './combat.js';
import {assignFreshDosSlot, resolveCargoOverload} from './cargo-overload.js';

export class RuleNotImplemented extends Error {
  constructor(public readonly code:string,message:string){super(message);this.name='RuleNotImplemented';}
}
function clone(g:Game):Game{return structuredClone(g);}
/** Public ops clone by default. AI turns pass mutable=true on a private clone. */
function own(game:Game,mutable=false):Game{return mutable?game:clone(game);}
function log(g:Game,recipient:FactionId|null,kind:Game['events'][number]['kind'],code:ReportCode,args?:ReportArgs):void {
  report(g,recipient,kind,code,args);
  if(g.events.length>300) g.events.shift();
}
function newUnit(g:Game,owner:FactionId,kind:UnitType,position:Coord):Unit {
  const unit:Unit={id:`u${g.nextId++}`,owner,kind,position:{...position},damage:0,spent:0,
    fuel:kind==='fighter'?MAX_FIGHTER_FUEL:null,order:{kind:'none'},aboard:null};
  assignFreshDosSlot(g.units, unit);
  return unit;
}
export function makeRulesLab():Game {
  const tiles=makeTestTerrain();
  const mkCity=(id:string,x:number,y:number,owner:FactionId|null):City=>({id,position:{x,y},owner,
    production:null,progress:0,firstCycle:true});
  const cities=[mkCity('c-blue',8,25,'blue'),mkCity('c-red',80,36,'red'),
    ...([[20,16],[24,40],[33,24],[53,11],[67,24],[69,40],[52,50],[83,20]] as [number,number][])
    .map(([x,y],i)=>mkCity(`c${i+1}`,x,y,null))];
  const g:Game={schema:1,ruleset:'interstel-2.05',mode:'rules-lab',scenario:'classic-lab',width:MAP_WIDTH,height:MAP_HEIGHT,tiles,
    players:[{id:'blue',label:'Blue',combatEfficiency:50,productionEfficiency:50},
      {id:'red',label:'Red',combatEfficiency:50,productionEfficiency:50}],
    active:'blue',round:1,cities,units:[],knowledge:{blue:undefined!,red:undefined!,green:undefined!},
    rng:{seed:20261021,draws:0},nextId:1,nextEventId:1,events:[]};
  // Lab-only starting units bypass original starting conditions intentionally.
  g.units.push(newUnit(g,'blue','army',{x:9,y:25}));
  g.units.push(newUnit(g,'blue','destroyer',{x:7,y:25}));
  g.units.push(newUnit(g,'red','army',{x:79,y:36}));
  for(const faction of ['blue','red','green'] as const) g.knowledge[faction]=emptyKnowledge(g);
  updateAllKnowledge(g);
  log(g,'blue','system','lab.loaded');
  return g;
}
export function selectProduction(game:Game,cityId:string,kind:UnitType,mutable=false):Game {
  const g=own(game,mutable);
  const city=g.cities.find(c=>c.id===cityId);
  if(!city||city.owner!==g.active) throw new Error('You can only set production in your own cities on your turn.');
  if(!STATS[kind]) throw new Error('Unknown unit type');
  if(STATS[kind].domain==='sea'&&!isCoastal(g,city.position)) throw new Error('Inland cities cannot build ships.');
  if(city.production===kind) return g;
  city.production=kind;city.progress=0;city.firstCycle=true;
  log(g,city.owner,'production','production.set',{type:typeRef(kind),city:cityRef(city.id)});
  updateAllKnowledge(g);return g;
}
/** Load any available adjacent or co-located friendly troops while respecting capacity. */
function fillShip(g:Game,ship:Unit,portOnly=false,protectedCargo:ReadonlySet<string>=new Set()):number {
  const cargoKind=ship.kind==='transport'?'army':'fighter';
  const capacityNow=capacity(ship)??0;
  let occupied=g.units.filter(u=>u.aboard===ship.id).length,loaded=0;
  for(const candidate of g.units){
    if(occupied>=capacityNow)break;
    if(candidate.owner!==ship.owner||candidate.kind!==cargoKind||candidate.aboard||
       candidate.id===ship.id||protectedCargo.has(candidate.id))continue;
    if(portOnly&&!equal(candidate.position,ship.position))continue;
    if(Math.max(Math.abs(candidate.position.x-ship.position.x),
                Math.abs(candidate.position.y-ship.position.y))>1)continue;
    // Load Ship explicitly wakes nearby sentry troops. The army/fighter finishes
    // its turn aboard rather than getting a second move during loading.
    candidate.aboard=ship.id;
    if(ship.kind==='transport')countStat(g,ship.owner,'armiesLoaded');
    candidate.position={...ship.position};
    candidate.spent=movementAllowance(candidate);
    candidate.order={kind:'none'};
    delete candidate.contactWatch;
    delete candidate.classicBoardClaim;
    if(candidate.kind==='fighter')candidate.fuel=MAX_FIGHTER_FUEL;
    occupied++;loaded++;
    log(g,ship.owner,'movement','cargo.loaded',{cargo:unitRef(candidate),ship:unitRef(ship)});
  }
  if(occupied>=capacityNow&&ship.order.kind==='load-ship')ship.order={kind:'none'};
  return loaded;
}
/**
 * Manual p. 44: an army that moves next to a loading transport is taken aboard. Only for a ship a person set to load:
 * the computer's own loading keeps its schedule.
 */
function boardLoadingTransport(g:Game,army:Unit):void {
  if(army.kind!=='army')return;
  const beside=(ship:Unit)=>Math.max(Math.abs(ship.position.x-army.position.x),Math.abs(ship.position.y-army.position.y))<=1;
  for(const ship of g.units){
    if(ship.owner!==army.owner||ship.kind!=='transport'||ship.order.kind!=='load-ship'||!ship.contactWatch||!beside(ship))continue;
    fillShip(g,ship);
    if(army.aboard)return;
  }
}
/** Station a troop transport or carrier for automatic loading until full. */
export function loadShip(game:Game,shipId:string,byComputer=false):Game {
  const g=clone(game),ship=g.units.find(u=>u.id===shipId);
  if(!ship||ship.owner!==g.active||ship.aboard||
     (ship.kind!=='transport'&&ship.kind!=='carrier'))
    throw new Error('Load Ship requires an active friendly transport or carrier.');
  ship.order={kind:'load-ship'};
  if(!byComputer)ship.contactWatch={known:[]};
  fillShip(g,ship);
  updateAllKnowledge(g);
  return g;
}
/** Name an own ship, or give it back its generated name with an empty one (manual p. 25). */
export function nameShip(game:Game,shipId:string,typed:string):Game {
  const g=clone(game),ship=g.units.find(u=>u.id===shipId);
  if(!ship||ship.owner!==g.active||!isShip(ship.kind))throw new Error('Only your own ships can be named, on your turn.');
  const name=cleanShipName(typed);
  if(name)ship.name=name;else delete ship.name;
  return g;
}
/** Wake embarked units; landing remains an individual, legal movement action. */
export function unloadShip(game:Game,shipId:string):Game {
  const g=clone(game),ship=g.units.find(u=>u.id===shipId);
  if(!ship||ship.owner!==g.active||ship.aboard||
     (ship.kind!=='transport'&&ship.kind!=='carrier'))
    throw new Error('Unload Ship requires an active friendly transport or carrier.');
  const cargo=g.units.filter(u=>u.aboard===ship.id);
  for(const unit of cargo){unit.order={kind:'none'};unit.wokenAboard=true;}
  ship.order={kind:'none'};
  log(g,ship.owner,'movement','cargo.ready',{ship:unitRef(ship),count:cargo.length});
  updateAllKnowledge(g);
  return g;
}
/** In `contactWatch.known`: the fighter was already woken for its fuel. */
const FUEL_CONTACT='fuel';
/** Manual p. 40: a fighter on Go Direction wakes "ten spaces out", with half its fuel left to fly back. */
const FIGHTER_TURN_BACK_FUEL=MAX_FIGHTER_FUEL/2;
/** What a unit's side knows to be beside it: enemy units in sight and cities it does not own, by id. */
function adjacentContacts(g:Game,unit:Unit):string[] {
  const knowledge=g.knowledge[unit.owner],fresh=new Set(knowledge.freshEnemies);
  const beside=(p:Coord)=>Math.max(Math.abs(p.x-unit.position.x),Math.abs(p.y-unit.position.y))<=1;
  const contacts=[
    ...knowledge.sightings.filter(s=>fresh.has(s.id)&&beside(s.position)).map(s=>s.id),
    ...g.cities.filter(c=>beside(c.position)&&knowledge.cities[c.id]!==undefined&&knowledge.cities[c.id]!.owner!==unit.owner).map(c=>c.id),
  ];
  if(unit.kind==='fighter'&&unit.order.kind==='go-direction'&&(unit.fuel??0)<=FIGHTER_TURN_BACK_FUEL)contacts.push(FUEL_CONTACT);
  return contacts;
}
/** Start watching for contacts under the order just given. What is already beside the unit does not stop it. */
function watchContacts(g:Game,unit:Unit):void {
  if(['none','sentry','skip'].includes(unit.order.kind))delete unit.contactWatch;
  else unit.contactWatch={known:adjacentContacts(g,unit)};
}
/**
 * Manual pp. 25-26, 40, 45: a unit on Move To or Go Direction wakes beside an enemy unit or a city, and the player may
 * then attack, go round, or let it carry on. The order stays. Only orders a person gave are watched.
 */
function stopsForContact(g:Game,unit:Unit):boolean {
  const watch=unit.contactWatch;
  if(!watch||(unit.order.kind!=='move-to'&&unit.order.kind!=='go-direction'))return false;
  if(watch.stopped)return true;
  const contacts=adjacentContacts(g,unit),found=contacts.find(id=>!watch.known.includes(id));
  watch.known=contacts;
  if(found===undefined)return false;
  watch.stopped=true;
  const enemy=g.knowledge[unit.owner].sightings.find(s=>s.id===found);
  if(found===FUEL_CONTACT)log(g,unit.owner,'fuel','order.stoppedForFuel',{unit:unitRef(unit),fuel:unit.fuel??0});
  else if(enemy)log(g,unit.owner,'movement','order.stoppedByUnit',{unit:unitRef(unit),enemy:unitRef(enemy)});
  else log(g,unit.owner,'movement','order.stoppedByCity',{unit:unitRef(unit),city:cityRef(found)});
  return true;
}
/** The orders a group can be given at once. Each of its units takes the order if it could be given it alone. */
export const GROUP_ORDERS:readonly UnitOrder['kind'][]=['move-to','sentry','skip','none','go-home','random','load-ship','unload-ship'];
/**
 * One order to several units (manual p. 42, Group Survey). It reaches every unit it fits; `given` is how many.
 * Throws when it fits none of them.
 */
export function orderGroup(game:Game,unitIds:readonly string[],order:UnitOrder):{game:Game;given:number} {
  if(!GROUP_ORDERS.includes(order.kind))throw new Error('This order cannot be given to a group.');
  let g=clone(game),given=0;
  for(const id of new Set(unitIds)){
    try{g=setOrder(g,id,structuredClone(order),true,false);given++;}
    catch{/* The order does not fit this unit; a refused order changes nothing. */}
  }
  if(!given)throw new Error('No unit in the group can take this order.');
  return {game:g,given};
}
/** `mutable` changes `game` itself. `byComputer`: a computer side gives the order, so the rules for a person's orders do not apply. */
export function setOrder(game:Game,unitId:string,order:UnitOrder,mutable=false,byComputer=mutable):Game {
  if(order.kind==='load-ship')return loadShip(game,unitId,byComputer);
  if(order.kind==='unload-ship')return unloadShip(game,unitId);
  if(!['sentry','skip','none','random','move-to','go-direction','patrol','go-home','escort'].includes(order.kind)) throw new RuleNotImplemented('STANDING_ORDERS','This standing order is not implemented yet.');
  const g=own(game,mutable),unit=g.units.find(u=>u.id===unitId);
  if(!unit||unit.owner!==g.active) throw new Error('Unit not available to the active player.');
  // Manual p. 41: a fighter cannot Go Random (lest it run out of fuel). The computer passes mutable and keeps its own fighter orders.
  if(!byComputer&&order.kind==='random'&&unit.kind==='fighter')throw new Error('A fighter cannot go random.');
  if(order.kind==='sentry'&&unit.kind==='fighter'&&!unit.aboard&&
    cityAt(g,unit.position)?.owner!==unit.owner)
    throw new Error('Sentry requires a fighter to be based in a friendly city or aboard a carrier.');
  if(order.kind==='move-to'){
    if(!playable(g,order.destination))throw new Error('Destination must be inside the playable map.');
    if(unit.kind==='fighter'&&Math.max(Math.abs(order.destination.x-unit.position.x),Math.abs(order.destination.y-unit.position.y))>(unit.fuel??0))
      throw new Error('Move To destination exceeds remaining fighter fuel.');
    if(equal(unit.position,order.destination))unit.order={kind:'none'};
    else unit.order={kind:'move-to',destination:{...order.destination}};
    const carrier=!byComputer&&unit.kind==='fighter'&&!cityAt(g,order.destination)?
      g.units.find(u=>u.kind==='carrier'&&u.owner===unit.owner&&!u.aboard&&equal(u.position,order.destination)):undefined;
    if(carrier&&unit.order.kind==='move-to')unit.order.carrierId=carrier.id;
  }else if(order.kind==='go-direction'){
    const {x,y}=order.direction;
    if(!Number.isInteger(x)||!Number.isInteger(y)||Math.max(Math.abs(x),Math.abs(y))!==1)throw new Error('Choose one of eight compass directions.');
    unit.order={kind:'go-direction',direction:{x,y}};
  }else if(order.kind==='patrol'){
    if(!playable(g,order.to)||!playable(g,order.from)||!equal(order.from,unit.position)||equal(order.to,order.from))throw new Error('Patrol requires a different playable destination and current starting position.');
    if(unit.kind==='fighter'){
      const carrier=unit.aboard?g.units.find(u=>u.id===unit.aboard&&u.kind==='carrier'&&u.owner===unit.owner):undefined;
      if(!carrier&&cityAt(g,unit.position)?.owner!==unit.owner)
        throw new Error('Fighter patrol requires a friendly city or carrier base.');
      const distance=Math.max(Math.abs(order.to.x-order.from.x),Math.abs(order.to.y-order.from.y));
      if(distance>(carrier?6:10))throw new Error(`Fighter patrol exceeds ${carrier?6:10}-square base range.`);
      if(distance*2>(unit.fuel??0))throw new Error('Fighter patrol requires enough fuel for the return flight.');
    }
    const base=unit.kind==='fighter'&&unit.aboard?unit.aboard:undefined;
    unit.order={kind:'patrol',from:{...order.from},to:{...order.to},outbound:true,...(base?{carrierId:base}:{})};
  }else if(order.kind==='escort'){
    // DOS: the player's E key takes only an own ship as the target. The manual (p. 39) gives the order to ships.
    if(!isShip(unit.kind))throw new Error('Only a ship can escort.');
    const target=g.units.find(u=>u.id===order.targetId);
    if(!target||target.id===unit.id||target.owner!==unit.owner||target.aboard||!isShip(target.kind))
      throw new Error('Escort requires another friendly ship.');
    unit.order={kind:'escort',targetId:target.id};
  }else if(order.kind==='go-home'){
    if(!g.cities.some(city=>city.owner===unit.owner))throw new Error('No friendly home city.');
    // A person's Go Home follows the DOS routine (see goHomeTarget). The computer passes mutable.
    if(!byComputer&&!order.destination&&!goHomeTarget(g,unit))
      throw new Error(isShip(unit.kind)||unit.kind==='fighter'?'No friendly city or carrier within reach.':'Armies cannot go home.');
    if(order.destination){
      if(!playable(g,order.destination))throw new Error('Destination must be inside the playable map.');
      unit.order={kind:'go-home',destination:{...order.destination}};
    }else unit.order={kind:'go-home'};
  }else unit.order={kind:order.kind};
  if(!byComputer)watchContacts(g,unit);
  if(order.kind!=='skip')delete unit.wokenAboard;
  if(order.kind==='skip'){settleFighterLoiter(g,unit);unit.spent=movementAllowance(unit);updateAllKnowledge(g);}
  return g;
}
/** Move one army aboard an adjacent friendly troop transport. */
export function embarkArmy(game:Game,armyId:string,transportId:string,mutable=false):Game {
  const g=own(game,mutable),army=g.units.find(u=>u.id===armyId),ship=g.units.find(u=>u.id===transportId);
  if(!army||!ship||army.kind!=='army'||ship.kind!=='transport'||army.owner!==g.active||ship.owner!==g.active||
    army.aboard||ship.aboard)throw new Error('Boarding requires an active friendly army and transport.');
  if(army.spent>=movementAllowance(army))throw new Error('Army has no movement remaining.');
  if(army.order.kind==='sentry')throw new Error('Clear sentry before boarding.');
  if(Math.max(Math.abs(army.position.x-ship.position.x),Math.abs(army.position.y-ship.position.y))>1)
    throw new Error('Army must be adjacent to the transport.');
  const aboard=g.units.filter(u=>u.aboard===ship.id);
  if(aboard.length>=(capacity(ship)??0))throw new Error('Transport is full.');
  army.aboard=ship.id;army.position={...ship.position};army.spent++;army.order={kind:'none'};
  countStat(g,army.owner,'armiesLoaded');
  delete army.classicBoardClaim;
  if(ship.order.kind==='load-ship'&&aboard.length+1>=capacity(ship)!)ship.order={kind:'none'};
  log(g,army.owner,'movement','cargo.boarded',{army:unitRef(army),ship:unitRef(ship),aboard:aboard.length+1,capacity:String(capacity(ship))});
  updateAllKnowledge(g);
  return g;
}
/**
 * An army attacks from its transport (Edward, 2026-12-27; DOS `0x1F376` on a transport glyph). It leaves the ship on
 * the ship's own square and fights from there: a win puts it ashore, a captured city takes it as its garrison.
 */
function assaultFromTransport(g:Game,army:Unit,city:City|null,enemy:Unit|undefined):Game {
  army.aboard=null;army.order={kind:'none'};delete army.wokenAboard;
  const after=city?resolveCityAssault(g,army.id,city.id,true):resolveCombat(g,army.id,enemy!.id,true);
  if(city?city.owner===army.owner:after.units.some(u=>u.id===army.id))countStat(after,army.owner,'armiesLanded');
  return after;
}
/** Release an army from a transport into an adjacent legal land square, or attack what holds that square. */
function disembarkArmyRules(game:Game,armyId:string,to:Coord,mutable=false):Game {
  const g=own(game,mutable),army=g.units.find(u=>u.id===armyId);
  if(!army||army.owner!==g.active||army.kind!=='army'||!army.aboard)
    throw new Error('Select an embarked friendly army.');
  const ship=g.units.find(u=>u.id===army.aboard);
  if(!ship||ship.kind!=='transport'||ship.owner!==g.active)throw new Error('Transport unavailable.');
  if(army.spent>=movementAllowance(army))throw new Error('Army has no movement remaining.');
  if(!playable(g,to)||Math.max(Math.abs(to.x-ship.position.x),Math.abs(to.y-ship.position.y))!==1)
    throw new Error('Landing must be adjacent to the transport.');
  const city=cityAt(g,to);
  if(terrainAt(g,to)!=='land'&&!city)throw new Error('An army must disembark onto land.');
  if(city&&city.owner!==army.owner)return assaultFromTransport(g,army,city,undefined);
  const enemy=g.units.find(u=>!u.aboard&&u.owner!==army.owner&&equal(u.position,to));
  if(enemy)return assaultFromTransport(g,army,null,enemy);
  if(!city&&g.units.some(u=>!u.aboard&&equal(u.position,to)))throw new Error('Landing square occupied.');
  army.aboard=null;army.position={...to};army.spent++;army.order={kind:'none'};delete army.wokenAboard;
  countStat(g,army.owner,'armiesLanded');
  log(g,army.owner,'movement','cargo.landed',{army:unitRef(army),ship:unitRef(ship)});
  updateAllKnowledge(g);
  return g;
}
/** Embark a friendly fighter on a carrier; original exact refuel timing remains provisional. */
export function boardFighter(game:Game,fighterId:string,carrierId:string,mutable=false):Game {
  const g=own(game,mutable),fighter=g.units.find(u=>u.id===fighterId),ship=g.units.find(u=>u.id===carrierId);
  if(!fighter||!ship||fighter.kind!=='fighter'||ship.kind!=='carrier'||fighter.owner!==g.active||
     ship.owner!==g.active||fighter.aboard||ship.aboard)
    throw new Error('Boarding requires a friendly active fighter and carrier.');
  if(fighter.order.kind==='sentry')throw new Error('Clear sentry before boarding.');
  if(fighter.spent>=movementAllowance(fighter))throw new Error('Fighter has no movement remaining.');
  if(Math.max(Math.abs(fighter.position.x-ship.position.x),Math.abs(fighter.position.y-ship.position.y))>1)
    throw new Error('Fighter must be adjacent to its carrier.');
  if(g.units.filter(u=>u.aboard===ship.id).length>=(capacity(ship)??0))
    throw new Error('Carrier is full.');
  fighter.position={...ship.position};fighter.aboard=ship.id;fighter.spent++;fighter.fuel=MAX_FIGHTER_FUEL;
  fighter.order={kind:'none'};
  if(ship.order.kind==='load-ship'&&g.units.filter(u=>u.aboard===ship.id).length>=capacity(ship)!)ship.order={kind:'none'};
  log(g,fighter.owner,'movement','fighter.landedAboard',{fighter:unitRef(fighter),ship:unitRef(ship)});
  updateAllKnowledge(g);return g;
}
/** Launch a fighter from a carrier into an adjacent legal square. */
function launchFighterRules(game:Game,fighterId:string,to:Coord,mutable=false):Game {
  const g=own(game,mutable),fighter=g.units.find(u=>u.id===fighterId);
  if(!fighter||fighter.owner!==g.active||fighter.kind!=='fighter'||!fighter.aboard)
    throw new Error('Select an embarked friendly fighter.');
  const carrier=g.units.find(u=>u.id===fighter.aboard);
  if(!carrier||carrier.kind!=='carrier'||carrier.owner!==g.active)
    throw new Error('Carrier unavailable.');
  if(fighter.spent>=movementAllowance(fighter))throw new Error('Fighter has no movement remaining.');
  if(!playable(g,to)||Math.max(Math.abs(to.x-carrier.position.x),Math.abs(to.y-carrier.position.y))!==1)
    throw new Error('Launch square must be adjacent to the carrier.');
  const launchCity=cityAt(g,to);
  if(launchCity?.owner!==fighter.owner&&g.units.some(u=>!u.aboard&&equal(u.position,to)))
    throw new Error('Launch square must be free of hostile or occupied contacts.');
  if(launchCity&&launchCity.owner!==fighter.owner){
    fighter.aboard=null;fighter.position={...to};
    loseFighterOverForeignCity(g,fighter,launchCity.id);
    updateAllKnowledge(g);
    return g;
  }
  fighter.aboard=null;fighter.position={...to};fighter.spent++;delete fighter.wokenAboard;
  fighter.fuel=(fighter.fuel??MAX_FIGHTER_FUEL)-1;
  const arrival=cityAt(g,to);
  if(arrival?.owner===fighter.owner)fighter.fuel=MAX_FIGHTER_FUEL;
  if(fighter.fuel<=0){
    g.units=g.units.filter(u=>u.id!==fighter.id);
    countLostUnit(g,fighter.owner,fighter.kind);
    log(g,fighter.owner,'fuel','fighter.noFuelAtLaunch',{fighter:unitRef(fighter)});
  }else log(g,fighter.owner,'movement','fighter.launched',{fighter:unitRef(fighter),carrier:unitRef(carrier)});
  updateAllKnowledge(g);return g;
}
/** ALG-013: docking occurs on a movement-phase stay or arrival, not at turn start. */
function dockShip(g:Game,unit:Unit):void {
  if(STATS[unit.kind].domain!=='sea')return;
  const city=cityAt(g,unit.position);
  if(city?.owner!==unit.owner||!isCoastal(g,city.position))return;
  if(unit.damage>0){
    unit.damage--;
    log(g,unit.owner,'repair','repair.done',{unit:unitRef(unit)});
  }
  unit.spent=movementAllowance(unit);
}
/** Explicit stay action: consume remaining movement and apply one dock repair tick. */
function loseFighterOverForeignCity(g:Game, unit:Unit, cityId:string):void {
  g.units=g.units.filter(u=>u.id!==unit.id);
  countLostUnit(g,unit.owner,unit.kind);
  log(g,unit.owner,'combat','fighter.lostOverCity',{unit:unitRef(unit),city:cityRef(cityId)});
}
export function stayUnit(game:Game,id:string,mutable=false):Game {
  const g=own(game,mutable),unit=g.units.find(u=>u.id===id);
  if(!unit||unit.owner!==g.active||unit.aboard)throw new Error('Active unembarked unit required.');
  if(unit.spent>=movementAllowance(unit))throw new Error('No movement remaining this turn.');
  const stayingCity=cityAt(g,unit.position);
  if(unit.kind==='fighter'&&stayingCity&&stayingCity.owner!==unit.owner){
    loseFighterOverForeignCity(g,unit,stayingCity.id);
    updateAllKnowledge(g);
    return g;
  }
  dockShip(g,unit);
  unit.spent=movementAllowance(unit);
  updateAllKnowledge(g);
  return g;
}
function moveUnitRules(game:Game,id:string,to:Coord,protectedCargo:ReadonlySet<string>=new Set(),mutable=false):Game {
  const g=own(game,mutable),unit=g.units.find(u=>u.id===id);
  if(!unit||unit.owner!==g.active) throw new Error('That unit cannot be moved this turn.');
  if(unit.aboard) throw new Error(unit.kind==='army'?
    'Embarked armies must disembark with disembarkArmy, not moveUnit.':
    'Embarked fighters must launch with launchFighter, not moveUnit.');
  if(unit.order.kind==='sentry'||unit.order.kind==='load-ship') throw new Error('Clear sentry or loading orders before moving.');
  if(unit.spent>=movementAllowance(unit)) throw new Error('No movement remaining this turn.');
  if(!playable(g,to)) throw new Error('The outer map border is impassable.');
  const dx=Math.abs(to.x-unit.position.x),dy=Math.abs(to.y-unit.position.y);
  if(Math.max(dx,dy)!==1) throw new Error('Manual movement must be one adjacent square.');
  const terrain=terrainAt(g,to);
  const domain=STATS[unit.kind].domain;
  const city=cityAt(g,to);
  const occupants=g.units.filter(u=>!u.aboard&&equal(u.position,to));
  // A city holds any number of its owner's units (manual p. 26; DOS `12C2:099C`), so a unit entering its own
  // port goes ashore: a docked ship cannot refuse it, and takes it aboard only by Load Ship or on leaving.
  const enteringOwnCity=city?.owner===unit.owner;
  const boarding=enteringOwnCity?undefined:occupants.find(u=>u.owner===unit.owner&&u.kind==='transport');
  if(unit.kind==='army'&&boarding)return embarkArmy(g,id,boarding.id,mutable);
  const friendlyCarrier=enteringOwnCity?undefined:occupants.find(u=>u.owner===unit.owner&&u.kind==='carrier');
  if(unit.kind==='fighter'&&friendlyCarrier)return boardFighter(g,id,friendlyCarrier.id,mutable);
  const enemy=occupants.find(u=>u.owner!==unit.owner);
  // Original rules allow armies to engage hostile ships in adjacent water, but
  // the victorious army does not advance onto the sea square. Heavy warships
  // likewise bombard coastal armies without moving onto land.
  const coastalAttack=enemy&&(
    (unit.kind==='army'&&terrain==='sea') ||
    ((unit.kind==='cruiser'||unit.kind==='battleship')&&terrain==='land'&&enemy.kind==='army')
  );
  if((domain==='land'&&terrain!=='land'&&!city&&!coastalAttack)||
     (domain==='sea'&&terrain!=='sea'&&!city&&!coastalAttack)) {
    throw new Error(`${STATS[unit.kind].name} cannot cross this terrain.`);
  }
  if(domain==='sea'&&city&&!isCoastal(g,city.position)) throw new Error('A ship cannot enter an inland city.');
  if(city&&city.owner!==unit.owner) {
    if(unit.kind==='army')return resolveCityAssault(g,id,city.id,mutable);
    if(unit.kind==='fighter'){
      unit.position={...to};
      loseFighterOverForeignCity(g,unit,city.id);
      updateAllKnowledge(g);
      return g;
    }
    throw new Error('Only armies may capture a neutral or enemy city.');
  }
  if(enemy)return resolveCombat(g,id,enemy.id,mutable);
  if(occupants.some(u=>u.owner===unit.owner)&&!city)
    throw new Error('Only friendly city ports may host multiple units on one square; use embarkArmy, boardFighter, or a port.');
  // ALG-011: overload destroys surplus cargo instead of blocking ship movement.
  for(const cargoId of resolveCargoOverload(g,unit))
    log(g,unit.owner,'movement','cargo.lostOverCapacity',{cargo:unitRef({id:cargoId,owner:unit.owner,kind:unit.kind==='carrier'?'fighter':'army'}),ship:unitRef(unit)});
  // Ships leaving a friendly port pick up eligible co-located troops automatically.
  const departurePort=cityAt(g,unit.position);
  if((unit.kind==='transport'||unit.kind==='carrier')&&departurePort?.owner===unit.owner)
    fillShip(g,unit,true,protectedCargo);
  unit.position={...to}; unit.spent++;
  // ALG-013 dock repair is an explicit docking action; simply passing through
  // a friendly canal city must not consume a naval interceptor's remaining moves.
  if(city?.owner===unit.owner&&unit.damage>0)dockShip(g,unit);
  // Embarked units physically travel with the ship, but spend no movement themselves.
  for(const cargo of g.units.filter(u=>u.aboard===unit.id)){cargo.position={...to};delete cargo.wokenAboard;}
  // Fighters sent to this carrier follow it.
  if(unit.kind==='carrier')for(const fighter of g.units)
    if(fighter.order.kind==='move-to'&&fighter.order.carrierId===unit.id)fighter.order.destination={...to};
  if((unit.kind==='transport'||unit.kind==='carrier')&&city?.owner===unit.owner){
    for(const cargo of g.units.filter(u=>u.aboard===unit.id)){
      cargo.aboard=null;cargo.position={...to};
      if(cargo.kind==='fighter')cargo.fuel=MAX_FIGHTER_FUEL;
      log(g,cargo.owner,'movement','cargo.unloadedInPort',{cargo:unitRef(cargo),city:cityRef(city.id)});
    }
  }
  if(unit.order.kind!=='none'&&unit.order.kind!=='skip')unit.order={kind:'none'};
  delete unit.contactWatch;
  if(unit.kind==='fighter') {
    unit.fuel=(unit.fuel??MAX_FIGHTER_FUEL)-1;
    if(city?.owner===unit.owner) unit.fuel=MAX_FIGHTER_FUEL; // Timing to be verified.
    else if(unit.fuel<=0){
      g.units=g.units.filter(u=>u.id!==unit.id);
      countLostUnit(g,unit.owner,unit.kind);
      log(g,unit.owner,'fuel','fighter.crashed',{unit:unitRef(unit)});
    }
  }
  boardLoadingTransport(g,unit);
  updateAllKnowledge(g);
  return g;
}
/** Whether an own ship on `pos` takes this unit: a fighter lands on a carrier, an army boards a transport (manual p. 42). */
function boardsShipAt(game:Game,unit:Unit,pos:Coord):boolean {
  const ship=unit.kind==='fighter'?'carrier':unit.kind==='army'?'transport':null;
  return ship!==null&&game.units.some(u=>u.owner===unit.owner&&u.kind===ship&&!u.aboard&&equal(u.position,pos));
}
/** Units on a Move To to the same square queue: one behind the other, they do not close the route for each other. */
const queuesWith=(other:Unit,destination:Coord):boolean=>other.order.kind==='move-to'&&equal(other.order.destination,destination);
/** The route a unit's order will follow, for drawing its line: `straightRoute` for a person's, `routeStep`'s for a computer's. */
export function knowledgeRoutePath(game:Game,unit:Unit,destination:Coord,byPerson=personSteers(game,unit)):Coord[]|null {
  const plan=byPerson?straightRoute:planRoutePath;
  return plan(game,unit,destination,false)??plan(game,unit,destination,true);
}
/**
 * A test for whether a square may be entered on the way to `destination`, by what the unit's side remembers of the
 * map. The same rules as `routeStep`: unexplored squares count as open, and no fight or assault is planned.
 */
function routeSquareTest(game:Game,unit:Unit,destination:Coord,queueing:boolean):(k:number)=>boolean {
  const knowledge=game.knowledge[unit.owner],domain=STATS[unit.kind].domain,goal=index(game,destination);
  const fresh=new Set(knowledge.freshEnemies);
  const enemies=new Set(knowledge.sightings.filter(s=>fresh.has(s.id)).map(s=>index(game,s.position)));
  const friends=new Set(game.units.filter(u=>!u.aboard&&u.owner===unit.owner&&u.id!==unit.id&&!(queueing&&queuesWith(u,destination))).map(u=>index(game,u.position)));
  const cityOwners=new Map(game.cities.flatMap(c=>{
    const known=knowledge.cities[c.id];
    return known?[[index(game,c.position),known.owner] as const]:[];
  }));
  const boards=boardsShipAt(game,unit,destination);
  return k=>{
    const pos={x:k%game.width,y:Math.floor(k/game.width)};
    if(!playable(game,pos)||enemies.has(k))return false;
    const boarding=k===goal&&boards,ownCity=cityOwners.get(k)===unit.owner;
    if(friends.has(k)&&!boarding&&!ownCity)return false;
    const terrain=knowledge.terrain[k]??null;
    if(terrain===null)return true;
    if(cityOwners.has(k)&&!ownCity)return false;
    if(ownCity)return domain!=='sea'||directions.some(d=>knowledge.terrain[index(game,{x:pos.x+d.x,y:pos.y+d.y})]==='sea');
    return domain==='air'||terrain===domain||boarding;
  };
}
/**
 * A person's route: the fewest steps, and among those the fewest diagonal ones, so it never swings out and back.
 * Where that still leaves a choice it takes the square nearest the destination, which puts the diagonal part first
 * and leaves one bend on open ground. The choice depends only on the square the unit is on, so a unit that plans
 * again at every step keeps to the line that was drawn. The original's own choice among equal routes is not traced.
 */
function straightRoute(game:Game,unit:Unit,destination:Coord,queueing:boolean):Coord[]|null {
  const goal=index(game,destination),start=index(game,unit.position);
  if(start===goal)return [{...unit.position}];
  const enters=routeSquareTest(game,unit,destination,queueing);
  if(!enters(goal))return null;
  const at=(k:number):Coord=>({x:k%game.width,y:Math.floor(k/game.width)});
  const slant=(d:Coord)=>d.x&&d.y?1:0;
  // Steps and diagonal steps from each square to the destination, worked out from the destination back.
  const cells=game.width*game.height;
  const steps=new Int32Array(cells).fill(-1),slants=new Int32Array(cells),queue=[goal];
  steps[goal]=0;
  for(let head=0;head<queue.length;head++){
    const here=queue[head]!;
    if(steps[start]!==-1&&steps[here]!>=steps[start]!)break;
    const to=at(here);
    for(const d of directions){
      const from={x:to.x+d.x,y:to.y+d.y};
      if(!playable(game,from))continue;
      const k=index(game,from),turned=slants[here]!+slant(d);
      if(steps[k]===-1){
        if(k!==start&&!enters(k))continue;
        steps[k]=steps[here]!+1;slants[k]=turned;queue.push(k);
      }else if(steps[k]===steps[here]!+1&&turned<slants[k]!)slants[k]=turned;
    }
  }
  if(steps[start]===-1)return null;
  const path:Coord[]=[{...unit.position}];
  for(let k=start;k!==goal;){
    const here=at(k);
    let best:Coord|null=null,away=Infinity;
    for(const d of directions){
      const next={x:here.x+d.x,y:here.y+d.y};
      if(!playable(game,next))continue;
      const n=index(game,next);
      if(steps[n]!==steps[k]!-1||slants[n]!+slant(d)!==slants[k])continue;
      const distance=(next.x-destination.x)**2+(next.y-destination.y)**2;
      if(distance<away){best=next;away=distance;}
    }
    if(!best)return null;
    path.push(best);k=index(game,best);
  }
  return path;
}
/** The next square of a standing order's route: `straightRoute`'s for a person's order, `routeStep`'s for a computer's. */
function orderStep(game:Game,unit:Unit,destination:Coord,queueing=false):Coord|null {
  if(!personSteers(game,unit))return routeStep(game,unit,destination,queueing);
  return straightRoute(game,unit,destination,queueing)?.[1]??null;
}
/** The whole route `routeStep` plans (same rules, same order). */
function planRoutePath(game:Game,unit:Unit,destination:Coord,queueing:boolean):Coord[]|null {
  const knowledge=game.knowledge[unit.owner];
  const goal=index(game,destination),start=index(game,unit.position);
  if(start===goal)return [{...unit.position}];
  const visited=new Set<number>([start]),queue=[start],parent=new Map<number,number>();
  const fresh=new Set(knowledge.freshEnemies);
  const visibleEnemies=new Set(knowledge.sightings
    .filter(s=>fresh.has(s.id)).map(s=>index(game,s.position)));
  const friendly=new Set(game.units.filter(u=>!u.aboard&&u.owner===unit.owner&&u.id!==unit.id&&!(queueing&&queuesWith(u,destination))).map(u=>index(game,u.position)));
  const cities=new Map(game.cities.filter(c=>knowledge.cities[c.id]!==undefined).map(c=>[index(game,c.position),c]));
  const domain=STATS[unit.kind].domain;
  for(let head=0;head<queue.length;head++){
    const here=queue[head]!;if(here===goal)break;
    const x=here%game.width,y=Math.floor(here/game.width);
    for(const direction of directions){
      const pos={x:x+direction.x,y:y+direction.y};
      if(!playable(game,pos))continue;
      const k=index(game,pos);
      const shipLanding=k===goal&&boardsShipAt(game,unit,pos);
      if(visited.has(k)||visibleEnemies.has(k)||(friendly.has(k)&&!shipLanding&&!game.cities.some(city=>knowledge.cities[city.id]?.owner===unit.owner&&equal(city.position,pos))))continue;
      const terrain=knowledge.terrain[k];
      const city=knowledge.terrain[k]!==null?cities.get(k):undefined;
      if(city&&(!knowledge.cities[city.id]||knowledge.cities[city.id]!.owner!==unit.owner))continue;
      if(terrain!==null){
        if(domain==='land'&&terrain!=='land'&&!city&&!shipLanding)continue;
        if(domain==='sea'&&terrain!=='sea'&&!city)continue;
        if(domain==='sea'&&city&&!directions.some(d=>knowledge.terrain[index(game,{x:pos.x+d.x,y:pos.y+d.y})]==='sea'))continue;
      }
      visited.add(k);parent.set(k,here);queue.push(k);
    }
  }
  if(!visited.has(goal))return null;
  const path:Coord[]=[];
  let cursor=goal;
  while(true){
    path.push({x:cursor%game.width,y:Math.floor(cursor/game.width)});
    if(cursor===start)break;
    const previous=parent.get(cursor);
    if(previous===undefined)return null;
    cursor=previous;
  }
  path.reverse();
  return path;
}
/** Route through the player's remembered map, not the real hidden terrain.
 * Unknown cells are considered for exploration and validated one step at a time.
 * No automated combat, assault or cargo loading is permitted.
 * `queueing` leaves out own units bound for the same square, to tell a queue from a route that does not exist.
 */
function routeStep(game:Game,unit:Unit,destination:Coord,queueing=false):Coord|null {
  const knowledge=game.knowledge[unit.owner];
  const goal=index(game,destination),start=index(game,unit.position);
  // One entry per square instead of sets and a map; squares are visited in the same order.
  const cells=game.width*game.height;
  const visited=new Uint8Array(cells),parent=new Int32Array(cells).fill(-1),queue=[start];
  visited[start]=1;
  const fresh=new Set(knowledge.freshEnemies);
  const visibleEnemies=new Uint8Array(cells);
  for(const s of knowledge.sightings)if(fresh.has(s.id))visibleEnemies[index(game,s.position)]=1;
  const friendly=new Uint8Array(cells);
  for(const u of game.units)if(!u.aboard&&u.owner===unit.owner&&u.id!==unit.id&&!(queueing&&queuesWith(u,destination)))friendly[index(game,u.position)]=1;
  const cities=new Map(game.cities.filter(c=>knowledge.cities[c.id]!==undefined).map(c=>[index(game,c.position),c]));
  // Squares holding a city this side knows as its own, where a friendly unit does not block the way.
  const ownCityAt=new Uint8Array(cells);
  for(const city of game.cities)if(knowledge.cities[city.id]?.owner===unit.owner&&inMap(game,city.position))ownCityAt[index(game,city.position)]=1;
  const domain=STATS[unit.kind].domain;
  for(let head=0;head<queue.length;head++){
    const here=queue[head]!;if(here===goal)break;
    const x=here%game.width,y=Math.floor(here/game.width);
    for(const direction of directions){
      const pos={x:x+direction.x,y:y+direction.y};
      if(!playable(game,pos))continue;
      const k=index(game,pos);
      const shipLanding=k===goal&&boardsShipAt(game,unit,pos);
      if(visited[k]||visibleEnemies[k]||(friendly[k]&&!shipLanding&&!ownCityAt[k]))continue;
      const terrain=knowledge.terrain[k];
      const city=knowledge.terrain[k]!==null?cities.get(k):undefined;
      // Only use ownership learned from this player's knowledge.
      if(city&&(!knowledge.cities[city.id]||knowledge.cities[city.id]!.owner!==unit.owner))continue;
      if(terrain!==null){
        if(domain==='land'&&terrain!=='land'&&!city&&!shipLanding)continue;
        if(domain==='sea'&&terrain!=='sea'&&!city)continue;
        if(domain==='sea'&&city&&!directions.some(d=>knowledge.terrain[index(game,{x:pos.x+d.x,y:pos.y+d.y})]==='sea'))continue;
      }
      visited[k]=1;parent[k]=here;queue.push(k);
    }
  }
  if(!visited[goal])return null;
  let cursor=goal;
  while(parent[cursor]!==start){const previous=parent[cursor]!;if(previous===-1)return null;cursor=previous;}
  return {x:cursor%game.width,y:Math.floor(cursor/game.width)};
}
/**
 * Where a person's Go Home sends a unit, as the DOS routine at 0x11FBE picks it.
 * Armies have no Go Home. A fighter takes the nearest own city or carrier within
 * its full fuel range (a city wins a tie). A ship takes the nearest own port it
 * can reach by sea. The square the unit is on never counts.
 */
export function goHomeTarget(game:Game,unit:Unit):Coord|null {
  const domain=STATS[unit.kind].domain;
  if(domain==='land'||unit.aboard)return null;
  const distance=(p:Coord)=>Math.max(Math.abs(p.x-unit.position.x),Math.abs(p.y-unit.position.y));
  const away=(p:Coord)=>!equal(p,unit.position);
  const cities=game.cities.filter(c=>c.owner===unit.owner&&away(c.position)).map(c=>c.position);
  if(domain==='air'){
    const carriers=game.units.filter(u=>u.owner===unit.owner&&u.kind==='carrier'&&!u.aboard&&away(u.position)).map(u=>u.position);
    return [...cities,...carriers].filter(p=>distance(p)<=MAX_FIGHTER_FUEL).sort((a,b)=>distance(a)-distance(b))[0]??null;
  }
  return cities.filter(p=>isCoastal(game,p)).sort((a,b)=>distance(a)-distance(b))
    .find(p=>routeStep(game,unit,p)!==null)??null;
}
/**
 * Where an escorted ship is heading, from its standing order (a unit vector per
 * axis), or null when it has no course.
 */
function escortHeading(target:Unit):Coord|null {
  const o=target.order;
  const goal=o.kind==='move-to'?o.destination:o.kind==='patrol'?(o.outbound?o.to:o.from):
    o.kind==='go-direction'?{x:target.position.x+o.direction.x,y:target.position.y+o.direction.y}:null;
  if(!goal)return null;
  const h={x:Math.sign(goal.x-target.position.x),y:Math.sign(goal.y-target.position.y)};
  return h.x||h.y?h:null;
}
/**
 * The squares a person's escort heads for, nearest to the escort first; it takes
 * the first one `routeStep` can reach. The manual (p. 39) has an escort follow
 * within two squares behind the ship: squares one or two away from the target,
 * not ahead of its course. None when the escort already holds such a square
 * (it stays and does not stack).
 */
export function escortSquares(game:Game,unit:Unit,target:Unit):Coord[] {
  const heading=escortHeading(target);
  const from=(p:Coord,q:Coord)=>Math.max(Math.abs(p.x-q.x),Math.abs(p.y-q.y));
  const station=(p:Coord)=>{
    const d=from(p,target.position);
    if(d<1||d>2)return false;
    return !heading||(p.x-target.position.x)*heading.x+(p.y-target.position.y)*heading.y<0;
  };
  if(station(unit.position))return [];
  const squares:Coord[]=[];
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
    const p={x:target.position.x+dx,y:target.position.y+dy};
    if(playable(game,p)&&station(p))squares.push(p);
  }
  return squares.sort((a,b)=>from(a,unit.position)-from(b,unit.position)||from(b,target.position)-from(a,target.position));
}
/**
 * Manual p. 41: a unit on Go Random wakes when it is beside an enemy unit or a
 * city that is not its own.
 */
function randomWakes(game:Game,unit:Unit):boolean {
  const near=(p:Coord)=>Math.max(Math.abs(p.x-unit.position.x),Math.abs(p.y-unit.position.y))<=1;
  return game.units.some(u=>!u.aboard&&u.owner!==unit.owner&&near(u.position))||
    game.cities.some(c=>c.owner!==unit.owner&&near(c.position));
}
/**
 * One Go Random step for a person's army or ship. The heading is the DOS wander
 * roll (`0x4836`); the sweep tries it, then turns one point at a time the unit's
 * way, and takes the first square the DOS move check (`12C2:099C`) allows. Enemy
 * units are left out of that check, so a hidden enemy is not revealed; the
 * contact check stops the unit instead.
 */
function randomStep(game:Game,unit:Unit):{step:Coord|null;rng:Game['rng']} {
  const roll=classicWanderHeadingRoll(game);
  const own={...game,units:game.units.filter(u=>u.owner===unit.owner)};
  const bias=classicRandomRotationBias(unit);
  for(let attempt=0;attempt<directions.length;attempt++){
    const d=directions[(roll.directionIndex+attempt*bias+directions.length*8)%directions.length]!;
    const step={x:unit.position.x+d.x,y:unit.position.y+d.y};
    if(classicMoveCheck(own,unit,step))return {step,rng:roll.game.rng};
  }
  return {step:null,rng:roll.game.rng};
}
/** Execute passive standing orders, never attacking or assaulting cities automatically. */
/**
 * Whether the classic executor moves `faction`'s units (a computer side under
 * the classic policy). Any other side's orders are stepped by `routeStep`.
 * A live match's human Red seat is the exception the caller knows about.
 */
export function classicComputerMoves(game:Game,faction:FactionId):boolean {
  return isClassicDosPolicy(resolveAiPolicy(game))&&computerSide(game,faction);
}
/** Whether a computer plays `faction`, whichever policy it has. A live match's human Red seat counts as one here. */
function computerSide(game:Game,faction:FactionId):boolean {
  if(game.scenario==='ai-vs-ai') return true;
  if(faction!=='red') return false;
  return game.scenario==='user-vs-computer'||game.scenario==='ai-invasion'||game.scenario==='close-quarters';
}
/** Whether a person gave this unit its order: any side no computer plays, and a match's human Red seat (`contactWatch`). */
function personSteers(game:Game,unit:Unit):boolean {
  return !!unit.contactWatch||!computerSide(game,unit.owner);
}
/**
 * Classic computer movement belongs to the executor, including its defer wave. An order a person gave (it has a
 * `contactWatch`) is stepped here, also for a live match's human Red seat.
 */
function classicComputerSteps(game:Game,unit:Unit):boolean {
  return !unit.contactWatch&&classicComputerMoves(game,game.active);
}
/**
 * Runs the active side's standing orders on `game` itself: the caller passes a copy it owns. `only` limits it to
 * those units; `pressOn` keeps fighters from stopping, for a last run after which they would burn their moves in the air.
 */
function executeStandingOrders(game:Game,only?:ReadonlySet<string>,pressOn=false):Game {
  let g=game;
  const ordered=g.units.filter(u=>u.owner===g.active&&(!only||only.has(u.id))&&['move-to','go-direction','patrol','go-home','escort','random'].includes(u.order.kind)).map(u=>u.id);
  for(const id of ordered){
    for(let attempt=0;attempt<10;attempt++){
      const unit=g.units.find(u=>u.id===id);
      if(!unit||unit.spent>=movementAllowance(unit))break;
      const order=unit.order;
      if(order.kind!=='move-to'&&order.kind!=='go-direction'&&order.kind!=='patrol'&&order.kind!=='go-home'&&order.kind!=='escort'&&order.kind!=='random')break;
      if(!(pressOn&&unit.kind==='fighter')&&stopsForContact(g,unit))break;
      const watch=unit.contactWatch;
      let step:Coord|null=null;
      let nextOrder:UnitOrder=structuredClone(order);
      if(order.kind==='go-direction'){
        step={x:unit.position.x+order.direction.x,y:unit.position.y+order.direction.y};
      }else if(order.kind==='go-home'){
        // A pinned city is DOS order 8. The classic executor takes that one step
        // and docks in port. Standing orders still sail an unpinned go-home.
        if(order.destination)break;
        if(!classicComputerSteps(g,unit)){
          const home=goHomeTarget(g,unit);
          if(!home){unit.order={kind:'none'};log(g,unit.owner,'movement','order.noRoute',{unit:unitRef(unit)});break;}
          step=orderStep(g,unit,home);
        }else{
        const homes=g.cities.filter(city=>city.owner===unit.owner)
          .sort((a,b)=>Math.max(Math.abs(a.position.x-unit.position.x),Math.abs(a.position.y-unit.position.y))-
            Math.max(Math.abs(b.position.x-unit.position.x),Math.abs(b.position.y-unit.position.y)));
        if(homes.some(city=>equal(unit.position,city.position))){unit.order={kind:'none'};break;}
        for(const home of homes){step=routeStep(g,unit,home.position);if(step)break;}
        }
      }else if(order.kind==='random'){
        // The classic computer steps its own order 2 in the executor.
        if(classicComputerSteps(g,unit))break;
        if(unit.aboard){unit.order={kind:'none'};break;}
        if(randomWakes(g,unit)){unit.order={kind:'none'};log(g,unit.owner,'movement','order.contact',{unit:unitRef(unit)});break;}
        const pick=randomStep(g,unit);
        g.rng=pick.rng;
        if(!pick.step)break;
        step=pick.step;
      }else if(order.kind==='escort'){
        // DOS order 0xC on a computer ship is stepped by the classic executor.
        // Standing orders would spend the whole move allowance first.
        if(classicComputerSteps(g,unit))break;
        const target=g.units.find(other=>other.id===order.targetId&&other.owner===unit.owner&&!other.aboard);
        if(!target){unit.order={kind:'none'};log(g,unit.owner,'movement','order.escortUnavailable',{unit:unitRef(unit)});break;}
        const candidates=escortSquares(g,unit,target);
        if(!candidates.length)break; // stay beside the escorted unit; do not stack
        for(const p of candidates){step=orderStep(g,unit,p);if(step)break;}
      }else{
        if(order.kind!=='move-to'&&order.kind!=='patrol')break;
        if(order.kind==='patrol'&&order.carrierId){
          // Manual p. 46: the route keeps its shape as the carrier moves.
          const carrier=g.units.find(u=>u.id===order.carrierId&&u.kind==='carrier'&&u.owner===unit.owner&&!u.aboard);
          if(!carrier){unit.order={kind:'none'};log(g,unit.owner,'movement','order.noRoute',{unit:unitRef(unit)});break;}
          const to={x:Math.min(g.width-2,Math.max(1,carrier.position.x+order.to.x-order.from.x)),
            y:Math.min(g.height-2,Math.max(1,carrier.position.y+order.to.y-order.from.y))};
          if(equal(to,carrier.position)){unit.order={kind:'none'};log(g,unit.owner,'movement','order.noRoute',{unit:unitRef(unit)});break;}
          unit.order=nextOrder={...order,from:{...carrier.position},to};
          // Back aboard: the next leg flies out again.
          if(unit.aboard&&!order.outbound){unit.order={...unit.order,outbound:true};continue;}
        }
        if(order.kind==='move-to'&&order.carrierId){
          // The carrier is gone, or too far for the fuel left: the fighter waits for its player instead of flying on.
          const carrier=g.units.find(u=>u.id===order.carrierId&&u.owner===unit.owner);
          const away=Math.max(Math.abs(order.destination.x-unit.position.x),Math.abs(order.destination.y-unit.position.y));
          if(!carrier||away>(unit.fuel??0)){unit.order={kind:'none'};log(g,unit.owner,'movement','order.noRoute',{unit:unitRef(unit)});break;}
        }
        // A carrier patrol's route was just moved with the carrier.
        const route=order.kind==='patrol'&&unit.order.kind==='patrol'?unit.order:order;
        let destination=route.kind==='move-to'?route.destination:(route.outbound?route.to:route.from);
        if(equal(unit.position,destination)){
          if(route.kind==='move-to'){unit.order={kind:'none'};break;}
          nextOrder={...route,outbound:!route.outbound};
          destination=route.outbound?route.from:route.to;
        }
        step=orderStep(g,unit,destination);
        if(!step&&order.kind==='move-to'&&unit.contactWatch){
          // Only units bound for the same square are in the way (a group on its way to one ship, say): close up, and
          // wait behind the next one. Manual p. 46: once round the obstacle, the unit goes on to its target.
          step=orderStep(g,unit,destination,true);
          const ahead=step;
          if(ahead&&g.units.some(u=>!u.aboard&&u.owner===unit.owner&&equal(u.position,ahead)&&queuesWith(u,destination)))break;
        }
      }
      if(!step||!playable(g,step)){
        unit.order={kind:'none'};
        log(g,unit.owner,'movement','order.noRoute',{unit:unitRef(unit)});
        break;
      }
      // Inspection of actual next-step occupancy is a movement collision check,
      // not an AI navigation hint. Never resolve a hostile contact automatically.
      const hostile=g.units.some(u=>!u.aboard&&u.owner!==unit.owner&&equal(u.position,step));
      const city=cityAt(g,step);
      if(hostile||(city&&city.owner!==unit.owner)){
        unit.order={kind:'none'};
        log(g,unit.owner,'movement','order.contact',{unit:unitRef(unit)});
        break;
      }
      try{
        // `g` is this function's own copy, so the step changes it in place. A refused step throws before it
        // changes anything (tests/standing-orders-in-place.test.mjs), which the catch below relies on.
        const moved=unit.aboard&&unit.kind==='fighter'?launchFighter(g,id,step,true):moveUnit(g,id,step,undefined,true);
        const newUnit=moved.units.find(u=>u.id===id);
        if(newUnit){
          if(nextOrder.kind==='move-to'&&equal(newUnit.position,nextOrder.destination))newUnit.order={kind:'none'};
          else if(nextOrder.kind==='go-home'&&newUnit.aboard)newUnit.order={kind:'none'};
          // An army that reached a transport, or passed one that was loading.
          else if(newUnit.kind==='army'&&newUnit.aboard)newUnit.order={kind:'none'};
          // Manual p. 41: a wandering army boards a transport, and its wandering ends there.
          else if(nextOrder.kind==='random'&&newUnit.aboard)newUnit.order={kind:'none'};
          else if(nextOrder.kind==='go-home'&&g.cities.some(city=>city.owner===newUnit.owner&&equal(city.position,newUnit.position)))newUnit.order={kind:'none'};
          else{newUnit.order=nextOrder;if(watch)newUnit.contactWatch=watch;}
        }
        g=moved;
      }catch{
        unit.order={kind:'none'};
        log(g,unit.owner,'movement','order.interrupted',{unit:unitRef(unit)});
        break;
      }
    }
    const done=g.units.find(u=>u.id===id);
    if(done?.order.kind==='none')delete done.contactWatch;
  }
  return g;
}
export function runMoveToOrders(game:Game):Game {return executeStandingOrders(clone(game));}
export const DOS_UNIT_SLOT_LIMIT = 1000;
/** Manual p. 40: the longest flight path, a fighter's full fuel. */
export const FLIGHT_PATH_RANGE = MAX_FIGHTER_FUEL;
/**
 * Set or clear (`targetId` null) a city's flight path (manual p. 40). Both
 * cities must be the active player's, and at most 20 squares apart.
 */
export function setFlightPath(game:Game,cityId:string,targetId:string|null):Game {
  const g=clone(game),city=g.cities.find(c=>c.id===cityId);
  if(!city||city.owner!==g.active)throw new Error('Flight paths start in one of your cities.');
  if(targetId===null){delete city.flightPath;return g;}
  const target=g.cities.find(c=>c.id===targetId);
  if(!target||target.owner!==g.active||target.id===city.id)throw new Error('A flight path goes to another of your cities.');
  if(Math.max(Math.abs(target.position.x-city.position.x),Math.abs(target.position.y-city.position.y))>FLIGHT_PATH_RANGE)
    throw new Error('A flight path cannot exceed a fighter\'s 20-square fuel supply.');
  city.flightPath=target.id;
  return g;
}
/** Send idle fighters on along their city's flight path; drop paths to or from lost cities. */
function followFlightPaths(g:Game):void {
  for(const city of g.cities){
    if(city.flightPath===undefined)continue;
    const target=g.cities.find(c=>c.id===city.flightPath);
    if(!target||target.owner!==city.owner||city.owner===null){delete city.flightPath;continue;}
    if(city.owner!==g.active)continue;
    for(const unit of g.units)
      if(unit.owner===g.active&&unit.kind==='fighter'&&!unit.aboard&&unit.order.kind==='none'&&equal(unit.position,city.position)){
        unit.order={kind:'move-to',destination:{...target.position}};
        watchContacts(g,unit);
      }
  }
}
function beginTurn(g:Game):void {
  for(const unit of g.units.filter(u=>u.owner===g.active)){
    unit.spent=0;
    if(unit.kind==='fighter'&&unit.aboard)unit.fuel=MAX_FIGHTER_FUEL;
    if(unit.order.kind==='skip')unit.order={kind:'none'};

  }
  let productionBlockedBySlots=false;
  for(const city of g.cities.filter(c=>c.owner===g.active&&c.production!==null)){
    const kind=city.production!;
    const required=requiredProductionTurns(kind,city.firstCycle,g.players.find(p=>p.id===g.active)!.productionEfficiency);
    city.progress++;
    if(city.progress>=required){
      // ALG-007: embarked cargo occupies a full unit slot as well.
      if(g.units.length>=DOS_UNIT_SLOT_LIMIT){
        productionBlockedBySlots=true;
        continue;
      }
      city.progress=0; city.firstCycle=false;
      const unit=newUnit(g,g.active,kind,city.position);
      g.units.push(unit);
      countStat(g,g.active,'unitsBuilt');
      if(kind==='transport')countStat(g,g.active,'transportsBuilt');
      log(g,g.active,'production','production.completed',{city:cityRef(city.id),type:typeRef(kind),unit:unitRef(unit)});
    }
  }
  if(productionBlockedBySlots)
    log(g,g.active,'production','production.overpopulated');
  // A ship on Load Ship continues accepting friendly adjacent units at each turn
  // start. It wakes automatically when full.
  for(const ship of g.units.filter(u=>u.owner===g.active&&u.order.kind==='load-ship'))
    fillShip(g,ship);
  updateAllKnowledge(g);
}
/**
 * Burn unused move points as loiter fuel for one airborne fighter.
 * A deferred computer stay burns the fuel and leaves the move points in place,
 * because DOS clears `19D4` at `14F2` and the computer path does not store that index.
 */
export function applyFighterLoiterFuel(g:Game,unit:Unit,keepMovement=false):void {
  if(unit.kind!=='fighter'||unit.aboard||cityAt(g,unit.position)?.owner===unit.owner)return;
  const remaining=Math.max(0,movementAllowance(unit)-unit.spent);
  if(remaining<=0)return;
  unit.fuel=(unit.fuel??MAX_FIGHTER_FUEL)-remaining;
  if(!keepMovement) unit.spent=movementAllowance(unit);
  if(unit.fuel<=0){g.units=g.units.filter(u=>u.id!==unit.id);countLostUnit(g,unit.owner,unit.kind);log(g,unit.owner,'fuel','fighter.crashedAirborne',{unit:unitRef(unit)});}
}
/** Settle unused airborne movement before the owner's turn ends (human turns). */
function settleFighterLoiter(g:Game,unit:Unit):void {
  applyFighterLoiterFuel(g,unit);
}
/**
 * Human direction defaults to stay. A sea unit that ends the phase on an owned
 * coastal city with move points left takes the dock tick once. A ship that
 * already docked this phase has spent its allowance, so it is not ticked again.
 */
function repairIdleDockedShips(g:Game):void {
  for(const unit of g.units){
    if(unit.owner!==g.active||unit.aboard)continue;
    if(STATS[unit.kind].domain!=='sea')continue;
    if(unit.spent>=movementAllowance(unit))continue;
    dockShip(g,unit);
  }
}
/**
 * Units that stopped beside a contact and got no other order carry on when their player ends the turn. A ship or army
 * that meets something new on the way stops again, for the player's next turn.
 */
function resumeStoppedUnits(g:Game):Game {
  const stopped=g.units.filter(u=>u.owner===g.active&&u.contactWatch?.stopped);
  if(!stopped.length)return g;
  for(const unit of stopped)delete unit.contactWatch!.stopped;
  return executeStandingOrders(g,new Set(stopped.map(u=>u.id)),true);
}
export function endTurn(game:Game):Game {
  const g=resumeStoppedUnits(clone(game)),currentIndex=g.players.findIndex(p=>p.id===g.active);
  repairIdleDockedShips(g);
  ensureStats(g);
  for(const unit of g.units)if(unit.owner===g.active&&!unit.aboard&&unit.spent===0&&unit.order.kind==='none')countStat(g,g.active,'idleTurns');
  for(const unit of g.units.filter(u=>u.owner===g.active))settleFighterLoiter(g,unit);
  updateAllKnowledge(g);
  if(currentIndex<0)throw new Error('Invalid active player');
  const next=(currentIndex+1)%g.players.length;
  if(next===0){recordRound(g);g.round++;}
  g.active=g.players[next]!.id;
  beginTurn(g);
  followFlightPaths(g);
  return executeStandingOrders(g);
}


export {
  aiLocalArmyReserve,
  chooseAiTransportObjective,
  planAiBeachPickup,
  planAiConvoyStaging,
  planAiCoastalSentryStep,
  planAiFighterStep,
  planAiGroundScoutStep,
  planAiGroundStep,
  planAiInvasionStep,
  planAiLandingSquares,
  planAiLandingWave,
  planAiNavalScoutStep,
  planAiNavalTransportIntercept,
  planAiReconLandingSquare,
  planAiTransportAssembly,
  planAiTransportExploreStep,
  updateAiTransportMission,
} from './ai/modern-planners.js';
import { createModernAiExecutor } from './ai/modern-executor.js';
import { createClassicAiExecutor } from './ai/classic-executor.js';
import { classicMoveCheck } from './ai/classic-move-check.js';
import { classicRandomRotationBias, classicWanderHeadingRoll } from './ai/classic-order-tick.js';
import { hasBlockingClassicResign } from './ai/classic-resign.js';
import { countLostUnit,countStat, ensureStats, recordRound } from './stats.js';
import { isClassicDosPolicy, resolveAiPolicy } from './ai/policy.js';

/**
 * A listener told of each square a unit steps to (computer-vs-computer route trails). It is not part of the game:
 * nothing is saved and no rule reads it, so play is the same with or without one.
 */
export type MoveTracer = (unitId: string, from: Coord, to: Coord) => void;
let moveTracer: MoveTracer | null = null;
/** Set the step listener, or clear it with null. Returns the one it replaced. */
export function setMoveTracer(tracer: MoveTracer | null): MoveTracer | null {
  const before = moveTracer;
  moveTracer = tracer;
  return before;
}
function traced(game: Game, id: string, step: () => Game): Game {
  const tracer = moveTracer;
  if (!tracer) return step();
  const start = game.units.find(u => u.id === id)?.position;
  const from = start && { ...start };
  const g = step();
  const after = g.units.find(u => u.id === id);
  if (from && after && !equal(after.position, from)) tracer(id, from, { ...after.position });
  return g;
}
export function moveUnit(game:Game,id:string,to:Coord,protectedCargo:ReadonlySet<string>=new Set(),mutable=false):Game {
  return traced(game,id,()=>moveUnitRules(game,id,to,protectedCargo,mutable));
}
export function disembarkArmy(game:Game,armyId:string,to:Coord,mutable=false):Game {
  return traced(game,armyId,()=>disembarkArmyRules(game,armyId,to,mutable));
}
export function launchFighter(game:Game,fighterId:string,to:Coord,mutable=false):Game {
  return traced(game,fighterId,()=>launchFighterRules(game,fighterId,to,mutable));
}
const modernAi = createModernAiExecutor({
  moveUnit,
  selectProduction,
  embarkArmy,
  disembarkArmy,
  setOrder,
  launchFighter,
  routeStep,
  log,
});

const classicAi = createClassicAiExecutor({
  moveUnit,
  stayUnit,
  disembarkArmy,
  setOrder,
  selectProduction,
  routeStep,
  applyFighterLoiterFuel(g, unitId, keepMovement) {
    const unit = g.units.find(u => u.id === unitId);
    if (unit) applyFighterLoiterFuel(g, unit, keepMovement);
  },
  log,
});

export function playAiOpponent(game: Game, faction: FactionId): Game {
  const policy = resolveAiPolicy(game);
  if (isClassicDosPolicy(policy)) return classicAi.playAiOpponent(game, faction);
  return modernAi.playAiOpponent(game, faction);
}

/**
 * A computer turn as resumable steps (see the classic executor). The modern
 * policy runs as one step. Draining the steps equals `playAiOpponent`.
 */
export function* playAiOpponentSteps(game: Game, faction: FactionId): Generator<void, Game> {
  const policy = resolveAiPolicy(game);
  if (isClassicDosPolicy(policy)) return yield* classicAi.playAiOpponentSteps(game, faction);
  return modernAi.playAiOpponent(game, faction);
}

/** @deprecated use playAiOpponent — kept during refactor boundary */
export function playRedOpponent(game:Game):Game {
  if(game.active!=='red')throw new Error('Red AI must act during the red faction turn.');
  return playAiOpponent(game,'red');
}
export function playBlueOpponent(game:Game):Game {
  if(game.active!=='blue')throw new Error('Blue AI requires Blue turn.');
  return playAiOpponent(game,'blue');
}

/** Advance one blue-player round, allowing a rules-bound Red opponent to act. */
export function advanceLabRound(game:Game):Game {
  if(gameOutcome(game).state==='finished')return game;
  if(hasBlockingClassicResign(game))throw new Error('Resolve the computer resignation offer before advancing.');
  if(game.mode!=='rules-lab'||game.active!=='blue')throw new Error('Lab round advance requires blue player.');
  let g=game;
  for(const phase of labRoundPhases(game))g=phase(g);
  return g;
}
function* phaseSteps(phase:number,steps:Generator<void,Game>):Generator<number,Game> {
  for(;;){
    const step=steps.next();
    if(step.done)return step.value;
    yield phase;
  }
}
/**
 * One lab round as resumable steps, for a page that must keep drawing while
 * the computer moves. It yields the phase index (as in `labRoundPhases`)
 * between unit activations and between phases, and returns the game after the
 * round. A computer vs computer round stops early once the game is finished;
 * a round with a human equals `advanceLabRound`. The input game is never
 * changed: dropping the steps part-way and starting again gives the same round.
 */
export function* labRoundSteps(game:Game):Generator<number,Game> {
  if(gameOutcome(game).state==='finished')return game;
  if(game.mode!=='rules-lab'||game.active!=='blue')throw new Error('Lab round advance requires blue player.');
  if(game.scenario!=='ai-vs-ai'){
    // A game with a human: the same three phases as `labRoundPhases`, in the same order as `advanceLabRound`.
    if(hasBlockingClassicResign(game))throw new Error('Resolve the computer resignation offer before advancing.');
    yield 0;
    let state=endTurn(game);
    yield 1;
    if((state.scenario==='close-quarters'||state.scenario==='ai-invasion'||state.scenario==='user-vs-computer')&&state.active==='red')
      state=yield* phaseSteps(1,playAiOpponentSteps(state,'red'));
    yield 2;
    while(state.active!=='blue')state=endTurn(state);
    return state;
  }
  const finished=(state:Game)=>gameOutcome(state).state==='finished';
  let g=yield* phaseSteps(0,playAiOpponentSteps(game,'blue'));
  if(finished(g))return g;
  yield 1;
  g=endTurn(g);
  if(finished(g))return g;
  yield 2;
  if(g.active==='red')g=yield* phaseSteps(2,playAiOpponentSteps(g,'red'));
  if(finished(g))return g;
  yield 3;
  while(g.active!=='blue')g=endTurn(g);
  return g;
}
/**
 * Deterministic phase list for one lab round. UI playback yields between phases
 * so painting and Pause can run without changing decisions or RNG draws.
 */
export function labRoundPhases(game:Game):Array<(state:Game)=>Game> {
  if(gameOutcome(game).state==='finished')return [];
  if(game.mode!=='rules-lab'||game.active!=='blue')throw new Error('Lab round advance requires blue player.');
  if(game.scenario==='ai-vs-ai'){
    return [
      state=>playBlueOpponent(state),
      state=>endTurn(state),
      state=>state.active==='red'?playRedOpponent(state):state,
      state=>{let g=state;while(g.active!=='blue')g=endTurn(g);return g;},
    ];
  }
  return [
    state=>endTurn(state),
    state=>(state.scenario==='close-quarters'||state.scenario==='ai-invasion'||state.scenario==='user-vs-computer')&&state.active==='red'?playRedOpponent(state):state,
    state=>{let g=state;while(g.active!=='blue')g=endTurn(g);return g;},
  ];
}
