import { cityRef, report, unitRef, type ReportArgs, type ReportCode } from './reports.js';
/**
 * Historical outcome ADJUDICATION, not a combat RNG implementation.
 * The Interstel manual establishes what happens after each hit or city conquest,
 * but not the exact hit-order algorithm / city-attack probability. The caller
 * supplies an externally verified (or intentionally scripted TEST) result.
 * These functions must not be wired to an ordinary game's automatic combat flow
 * until the probability resolver has been validated against the original.
 */
import type { Coord, FactionId, FightRecord, Game, Unit } from './types.js';
import {STATS, movementAllowance} from './units.js';
import {resolveCargoOverload} from './cargo-overload.js';
import {playable, terrainAt, cityAt, equal, isCoastal} from './world.js';
import {knownDamageNow, updateAllKnowledge} from './knowledge.js';
import { countStat } from './stats.js';
import {classicClearCityTally} from './ai/classic-tally.js';
import {isClassicDosPolicy, resolveAiPolicy} from './ai/policy.js';

export type HitBy = 'attacker' | 'defender';
export type CombatRecord = {attackerId:string; defenderId:string; hits:HitBy[]};
export type CaptureRecord = {armyId:string; cityId:string; outcome:'captured'|'repelled'};
function oneStep(a:Coord,b:Coord):boolean {
  return Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))===1;
}
function log(g:Game, owner:FactionId, code:ReportCode, args:ReportArgs, fight?:FightRecord):void {
  report(g,owner,'combat',code,args);
  if(fight)g.events.at(-1)!.fight=fight;
  if(g.events.length>300)g.events.shift();
}
function ready(g:Game, unitId:string, type?:string):Unit {
  const unit=g.units.find(u=>u.id===unitId);
  if(!unit||unit.owner!==g.active||unit.aboard)throw new Error('An active, unembarked friendly unit is required.');
  if(type&&unit.kind!==type)throw new Error(`A ${type} is required.`);
  if(unit.order.kind==='sentry')throw new Error('Clear sentry before manually attacking.');
  if(unit.spent>=movementAllowance(unit))throw new Error('No movement remains.');
  return unit;
}
/**
 * Remove a unit and everything aboard it. Each removed unit counts as lost for its owner, and as destroyed
 * for `creditTo` when a side brought that about. `counted` false is for a unit that is not a loss (the army
 * that becomes a captured city's garrison).
 */
function removeUnitAndCargo(g:Game, id:string, creditTo:FactionId|null=null, counted=true):void {
  const doomed=new Set([id]);
  for(let changed=true;changed;){
    changed=false;
    for(const unit of g.units)if(unit.aboard&&doomed.has(unit.aboard)&&!doomed.has(unit.id)){
      doomed.add(unit.id);changed=true;
    }
  }
  if(counted)for(const unit of g.units)if(doomed.has(unit.id)){
    countStat(g,unit.owner,'unitsLost');
    if(creditTo&&creditTo!==unit.owner)countStat(g,creditTo,'unitsDestroyed');
  }
  g.units=g.units.filter(u=>!doomed.has(u.id));
}
function legalAttack(g:Game,attacker:Unit,defender:Unit):{advances:boolean} {
  if(attacker.owner===defender.owner||attacker.id===defender.id)throw new Error('Cannot attack a friendly unit.');
  if(defender.aboard)throw new Error('Embarked units cannot be targeted separately.');
  if(!oneStep(attacker.position,defender.position))throw new Error('Combat requires an adjacent target.');
  const city=cityAt(g,defender.position);
  if(city&&city.owner!==attacker.owner)throw new Error('A hostile city requires an army capture attempt, not unit combat.');
  if(attacker.kind==='army'&&defender.kind==='submarine')throw new Error('Armies cannot attack submarines.');
  if((attacker.kind==='destroyer'||attacker.kind==='transport'||attacker.kind==='submarine')&&defender.kind==='army'){
    throw new Error('That naval unit cannot attack armies.');
  }
  if(attacker.kind==='submarine'&&defender.kind==='fighter')throw new Error('Submarines cannot initiate fighter attacks.');
  const terrain=terrainAt(g,defender.position);
  if(attacker.kind==='army'&&terrain==='sea'&&!city)return {advances:false}; // Coastal attack, army cannot enter water
  if(STATS[attacker.kind].domain==='sea'&&terrain==='land'&&!city){
    if((attacker.kind!=='cruiser'&&attacker.kind!=='battleship')||defender.kind!=='army'||!isCoastal(g,defender.position)){
      throw new Error('Only cruisers and battleships can bombard coastal armies.');
    }
    return {advances:false};
  }
  if(STATS[attacker.kind].domain==='sea'&&city&&!isCoastal(g,city.position))throw new Error('A ship cannot enter an inland city.');
  if(!playable(g,defender.position))throw new Error('The border is impassable.');
  return {advances:true};
}
/**
 * The losing side saw the hits its unit landed on the winner. Adds them to what it already knew of that unit
 * (after any repair it could have made since), so the figure never exceeds the winner's real damage.
 */
function recordSeenDamage(g:Game,viewer:FactionId,unit:Unit,hits:number):void{
  const k=g.knowledge[viewer];
  if(!k||hits<=0)return;
  const seen=k.seenDamage??={};
  seen[unit.id]={damage:Math.min(unit.damage,knownDamageNow(seen[unit.id],unit.kind,g.round)+hits),round:g.round};
}
/** Replays a supplied FINISHED hit sequence; does not make chance decisions. */
export function adjudicateCombat(game:Game, record:CombatRecord,mutable=false):Game {
  if(!record.hits.length||record.hits.length>1000)throw new Error('Supply a bounded, nonempty hit sequence.');
  const g=mutable?game:structuredClone(game);
  const attacker=ready(g,record.attackerId), defender=g.units.find(u=>u.id===record.defenderId);
  if(!defender)throw new Error('Target does not exist.');
  const {advances}=legalAttack(g,attacker,defender);
  let defeated:Unit|null=null;
  const fight:FightRecord={from:{...attacker.position},at:{...defender.position},
    attacker:{owner:attacker.owner,kind:attacker.kind,damage:attacker.damage},
    defender:{owner:defender.owner,kind:defender.kind,damage:defender.damage},
    hits:record.hits.map(by=>by==='attacker'?'a':'d').join(''),attackerWon:false};
  const damageBefore=new Map([[attacker.id,attacker.damage],[defender.id,defender.damage]]);
  for(let i=0;i<record.hits.length;i++){
    const by=record.hits[i];
    if(by!=='attacker'&&by!=='defender')throw new Error('Invalid hit source.');
    const target=by==='attacker'?defender:attacker;
    const source=by==='attacker'?attacker:defender;
    target.damage+=STATS[source.kind].hitDamage;
    if(target.damage>=STATS[target.kind].hitPoints){
      if(i!==record.hits.length-1)throw new Error('A hit sequence cannot continue after a unit is destroyed.');
      defeated=target;
      break;
    }
  }
  if(!defeated)throw new Error('A battle must end with exactly one destroyed combatant.');
  const winner=defeated===attacker?defender:attacker;
  const lostOwner=defeated.owner,winningOwner=winner.owner;
  recordSeenDamage(g,lostOwner,winner,winner.damage-(damageBefore.get(winner.id)??winner.damage));
  removeUnitAndCargo(g,defeated.id,winningOwner);
  // Manual p. 23: a carrier loses fighters over its capacity when it is hit. A transport (p. 22) loses its surplus
  // armies only when it next moves, so they can be landed first; `moveUnit` does that. ALG-011 orders the losses.
  if(winner.kind==='carrier')for(const id of resolveCargoOverload(g,winner)){
    log(g,winner.owner,'cargo.lostOverCapacity',{cargo:unitRef({id,owner:winner.owner,kind:'fighter'}),ship:unitRef(winner)});
  }
  if(winner.id===attacker.id){
    attacker.spent++;
    if(advances){
      attacker.position={...defender.position};
      for(const cargo of g.units)if(cargo.aboard===attacker.id)cargo.position={...defender.position};
    }
    if(attacker.kind==='fighter'){
      attacker.fuel=(attacker.fuel??20)-1;
      const arrival=cityAt(g,attacker.position);
      if(arrival?.owner===attacker.owner)attacker.fuel=20;
      else if(attacker.fuel<=0)removeUnitAndCargo(g,attacker.id);
    }
  }
  fight.attackerWon=winner.id===attacker.id;
  log(g,winningOwner,'combat.won',{winner:unitRef(winner),loser:unitRef(defeated),advanced:advances&&winner.id===attacker.id},fight.attackerWon?undefined:fight);
  log(g,lostOwner,'combat.lost',{loser:unitRef(defeated),winner:unitRef(winner)},fight.attackerWon?fight:undefined);
  updateAllKnowledge(g);
  return g;
}
/** City outcome supplied by a manual reference test; no invented capture odds. */
export function adjudicateCityCapture(game:Game, record:CaptureRecord,mutable=false):Game {
  if(!['captured','repelled'].includes(record.outcome))throw new Error('Invalid city resolution.');
  const g=mutable?game:structuredClone(game),army=ready(g,record.armyId,'army');
  const city=g.cities.find(c=>c.id===record.cityId);
  if(!city)throw new Error('Unknown city.');
  if(city.owner===army.owner)throw new Error('City is already friendly.');
  if(!oneStep(army.position,city.position))throw new Error('The army must be adjacent to the city.');
  if(!playable(g,city.position))throw new Error('The city is outside the playable map.');
  const fight:FightRecord={from:{...army.position},at:{...city.position},attacker:{owner:army.owner,kind:'army',damage:0},
    defender:null,hits:'',attackerWon:record.outcome==='captured'};
  if(record.outcome==='repelled'){
    removeUnitAndCargo(g,army.id,city.owner);
    log(g,army.owner,'city.attackFailed',{army:unitRef(army),city:cityRef(city.id)});
    if(city.owner)log(g,city.owner,'city.repelled',{city:cityRef(city.id)},fight);
  } else {
    const previousOwner=city.owner;
    // All units occupying a captured city are destroyed; cargo perishes with its ship.
    for(const resident of g.units.filter(u=>!u.aboard&&equal(u.position,city.position))){
      removeUnitAndCargo(g,resident.id,army.owner);
    }
    removeUnitAndCargo(g,army.id,null,false); // Victorious army becomes an immobile city garrison
    city.owner=army.owner;
    countStat(g,army.owner,'citiesCaptured');
    if(previousOwner)countStat(g,previousOwner,'citiesLost');
    // `0x19809`: the capturer's tally word for this city goes back to 0.
    if(isClassicDosPolicy(resolveAiPolicy(g))) classicClearCityTally(g, army.owner, city.id);
    // Captured-city production transfer/initialization timing needs executable verification.
    // The lab leaves the city's factory unassigned instead of copying enemy production.
    city.production=null;city.progress=0;city.firstCycle=true;
    log(g,army.owner,'city.captured',{city:cityRef(city.id),army:unitRef(army)});
    if(previousOwner){
      // Correct every faction that remembered the previous owner, not only the
      // loser. Otherwise neutral observers keep stale friendly/enemy ownership in
      // evaluation and AI planning (round-764 class bugs).
      for(const faction of ['blue','red','green'] as const){
        const store=g.knowledge[faction];
        if(!store)continue;
        const prior=store.cities[city.id];
        if(!prior||prior.owner!==previousOwner)continue;
        store.cities[city.id]={id:city.id,owner:army.owner,
          production:null,productionKnown:false};
      }
      // The loss notification is known even when the city's sight is removed.
      log(g,previousOwner,'city.lost',{city:cityRef(city.id)},fight);
    }
  }
  updateAllKnowledge(g);
  return g;
}
