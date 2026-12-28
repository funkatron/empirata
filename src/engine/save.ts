import type { Coord, FightRecord, Game, GameEvent, UnitOrder } from './types.js';
import { updateAllKnowledge } from './knowledge.js';
import { STATS, isShip } from './units.js';
import { STAT_KEYS } from './stats.js';
import { playable, equal } from './world.js';
import { cleanShipName } from './unit-names.js';
const DATABASE='empirata-rules-lab';
const STORE='saves';
export function exportSave(game:Game):string {
  return JSON.stringify(game,null,2);
}
/** Compact serialization for IndexedDB autosaves; Export JSON stays pretty. */
export function exportAutosave(game:Game):string {
  return JSON.stringify(game);
}
function migrateSchema(raw: Record<string, unknown>): Record<string, unknown> {
  // Add a migration case here for each future schema bump.
  // Pattern: if (raw['schema'] === 1) raw = migrate1to2(raw);
  return raw;
}
export function importSave(json:string):Game {
  const data:unknown=JSON.parse(json);
  if(typeof data!=='object'||data===null)throw new Error('Invalid save file.');
  const raw=migrateSchema(data as Record<string,unknown>);
  const g=raw as Partial<Game>;
  if(g.schema!==1||g.ruleset!=='interstel-2.05'||g.mode!=='rules-lab')throw new Error('Save version or ruleset is not supported.');
  const sizeOk=(g.width===100&&g.height===60)||[[30,18],[50,30],[70,42]].some(([w,h])=>g.width===w&&g.height===h);
  if(!sizeOk||!Array.isArray(g.tiles)||g.tiles.length!==g.width!*g.height!||
    !g.tiles.every(t=>t==='land'||t==='sea'))throw new Error('Invalid world dimensions or terrain.');
  if(!Array.isArray(g.players)||!Array.isArray(g.units)||!Array.isArray(g.cities)||
    typeof g.active!=='string'||!g.players.some(p=>p?.id===g.active)||
    !Number.isInteger(g.round)||!Number.isInteger(g.nextId)||!Number.isInteger(g.nextEventId)||
    !g.knowledge||!g.rng||!Array.isArray(g.events))throw new Error('Invalid game structure.');
  if(g.roundLimit!==undefined&&(!Number.isInteger(g.roundLimit)||g.roundLimit<1))throw new Error('Invalid round limit.');
  if(g.playId!==undefined&&typeof g.playId!=='string')throw new Error('Invalid game id.');
  if(g.aiPolicy!==undefined){
    const policy=g.aiPolicy;
    if(!policy||typeof policy!=='object'||
      !(policy.kind==='modern-experimental'||
        (policy.kind==='classic-dos'&&(policy.grade===1||policy.grade===2))))
      throw new Error('Invalid AI policy.');
    // When absent, resolveAiPolicy uses legacy modern for old saves; campaigns store explicit policy.
  }
  const validFaction=(id:unknown)=>id==='blue'||id==='red'||id==='green';
  if(g.classicResignOffered!==undefined){
    if(!g.classicResignOffered||typeof g.classicResignOffered!=='object')throw new Error('Invalid classic resign metadata.');
    for(const [key,val] of Object.entries(g.classicResignOffered)){
      if(!validFaction(key)||typeof val!=='boolean')throw new Error('Invalid classic resign metadata.');
    }
  }
  const finiteInt=(value:unknown)=>Number.isSafeInteger(value)&&Number.isFinite(value);
  if(g.classicResignPending!==undefined&&g.classicResignPending!==null){
    const p=g.classicResignPending;
    if(!p||typeof p!=='object'||!validFaction(p.computer)||!validFaction(p.human)||!finiteInt(p.round)||p.round<1)
      throw new Error('Invalid classic resign pending state.');
  }
  const validPosition=(pos:unknown)=>{const p=pos as Coord;return p&&finiteInt(p.x)&&finiteInt(p.y)&&playable(g as Game,p);};
  if(g.classicHuntMemory!==undefined){
    const memory=g.classicHuntMemory;
    const huntKinds=['destroyer','transport','submarine','cruiser','carrier','battleship'];
    if(!memory||typeof memory!=='object')throw new Error('Invalid classic hunt memory.');
    for(const [faction,table] of Object.entries(memory)){
      if(!validFaction(faction)||!table||typeof table!=='object')throw new Error('Invalid classic hunt memory.');
      for(const [kind,slots] of Object.entries(table)){
        if(!huntKinds.includes(kind)||!Array.isArray(slots)||slots.length!==5)throw new Error('Invalid classic hunt memory.');
        for(const slot of slots){
          if(slot===null)continue;
          if(!validPosition(slot))throw new Error('Invalid classic hunt memory.');
        }
      }
    }
  }
  if(g.classicArmyRing!==undefined){
    const ring=g.classicArmyRing;
    if(!ring||typeof ring!=='object')throw new Error('Invalid classic army ring.');
    for(const [faction,slots] of Object.entries(ring)){
      if(!validFaction(faction)||!Array.isArray(slots)||slots.length!==20)throw new Error('Invalid classic army ring.');
      for(const slot of slots){
        if(slot===null)continue;
        if(!validPosition(slot))throw new Error('Invalid classic army ring.');
      }
    }
  }
  if(g.stats!==undefined){
    const stats=g.stats;
    if(!stats||typeof stats!=='object'||!finiteInt(stats.since)||stats.since<1||!stats.sides||typeof stats.sides!=='object')
      throw new Error('Invalid match statistics.');
    for(const [faction,side] of Object.entries(stats.sides)){
      if(!validFaction(faction)||!side||typeof side!=='object')throw new Error('Invalid match statistics.');
      const counters=side as Record<string,unknown>;
      if(Object.keys(counters).length!==STAT_KEYS.length||STAT_KEYS.some(key=>!finiteInt(counters[key])||(counters[key] as number)<0))
        throw new Error('Invalid match statistics.');
    }
    if(stats.byType!==undefined){
      const {since,sides}=stats.byType??{};
      const validTally=(tally:unknown)=>!!tally&&typeof tally==='object'&&Object.entries(tally).every(([kind,count])=>Object.hasOwn(STATS,kind)&&finiteInt(count)&&count>=0);
      if(!finiteInt(since)||since<1||!sides||typeof sides!=='object'||
        !Object.entries(sides).every(([faction,side])=>validFaction(faction)&&!!side&&validTally(side.lost)&&validTally(side.destroyed)))
        throw new Error('Invalid match statistics.');
    }
    if(stats.history!==undefined){
      if(!Array.isArray(stats.history))throw new Error('Invalid match statistics.');
      let last=0;
      for(const point of stats.history as unknown[]){
        const p=point as {round:number;sides?:unknown}|null;
        // Rounds must rise, so a chart never draws backwards.
        if(!p||typeof p!=='object'||Object.keys(p).length!==2||!finiteInt(p.round)||p.round<=last||!p.sides||typeof p.sides!=='object')
          throw new Error('Invalid match statistics.');
        last=p.round;
        for(const [faction,held] of Object.entries(p.sides)){
          const h=held as {cities:number;units:number}|null;
          if(!validFaction(faction)||!h||typeof h!=='object'||Object.keys(h).length!==2||
            !finiteInt(h.cities)||h.cities<0||!finiteInt(h.units)||h.units<0)throw new Error('Invalid match statistics.');
        }
      }
    }
  }
  if(!finiteInt(g.round)||g.round!<1||!finiteInt(g.nextId)||g.nextId!<1||
    !finiteInt(g.nextEventId)||g.nextEventId!<1)throw new Error('Invalid counters.');
  if(!g.rng||!finiteInt(g.rng.seed)||g.rng.seed<0||g.rng.seed>0xffffffff||
    !finiteInt(g.rng.draws)||g.rng.draws<0)throw new Error('Invalid random state.');
  const playerIds=new Set<string>();
  for(const p of g.players){
    if(!p||!validFaction(p.id)||playerIds.has(p.id)||p.productionEfficiency!==50||p.combatEfficiency!==50)
      throw new Error('Invalid faction settings.');
    playerIds.add(p.id);
  }
  const validOwner=(owner:unknown)=>owner===null||(typeof owner==='string'&&playerIds.has(owner));
  const validFighter=(side:unknown)=>{const f=side as NonNullable<FightRecord['defender']>|null;
    return !!f&&playerIds.has(f.owner)&&Object.hasOwn(STATS,f.kind)&&finiteInt(f.damage)&&f.damage>=0;};
  for(const {fight} of g.events as GameEvent[]){
    if(fight===undefined)continue;
    if(!fight||!validPosition(fight.from)||!validPosition(fight.at)||!validFighter(fight.attacker)||(fight.defender!==null&&!validFighter(fight.defender))||
      typeof fight.hits!=='string'||!/^[ad]*$/.test(fight.hits)||typeof fight.attackerWon!=='boolean')throw new Error('Invalid fight record.');
  }
  const cityIds=new Set<string>();
  const cityPositions=new Set<number>();
  for(const city of g.cities){
    if(!city||typeof city.id!=='string'||!city.id||cityIds.has(city.id)||!validPosition(city.position)||
      !validOwner(city.owner)||!(city.production===null||Object.hasOwn(STATS,city.production))||
      !finiteInt(city.progress)||city.progress<0||typeof city.firstCycle!=='boolean')throw new Error('Invalid city entry.');
    const tile=city.position.y*100+city.position.x;
    if(cityPositions.has(tile))throw new Error('Duplicate city position.');
    cityIds.add(city.id);cityPositions.add(tile);
  }
  for(const city of g.cities)
    if(city.flightPath!==undefined&&(typeof city.flightPath!=='string'||!cityIds.has(city.flightPath)||city.flightPath===city.id))
      throw new Error('Invalid flight path.');
  const unitIds=new Set<string>();
  for(const u of g.units){
    if(!u||typeof u.id!=='string'||!u.id||unitIds.has(u.id)||!playerIds.has(u.owner)||
      !Object.hasOwn(STATS,u.kind)||!validPosition(u.position)||
      !finiteInt(u.spent)||u.spent<0||!finiteInt(u.damage)||u.damage<0||
      !(u.fuel===null||(finiteInt(u.fuel)&&u.fuel>=0)))throw new Error('Invalid unit entry.');
    if(u.aiObjective!==undefined&&(u.kind!=='transport'||typeof u.aiObjective!=='string'||!cityIds.has(u.aiObjective)))
      throw new Error('Invalid AI transport objective.');
    if(u.aiPickup!==undefined){const p=u.aiPickup;if(u.kind!=='transport'||!p||!Array.isArray(p.armies)||!p.armies.length||p.armies.some(id=>typeof id!=='string')||new Set(p.armies).size!==p.armies.length||!finiteInt(p.startedRound)||p.startedRound<1||p.startedRound>g.round!)throw new Error('Invalid AI pickup.');}
    if(u.aiBeachhead!==undefined&&(u.kind!=='army'||typeof u.aiBeachhead!=='string'||!cityIds.has(u.aiBeachhead)))
      throw new Error('Invalid AI beachhead objective.');
    if(u.aiAssembly!==undefined){
      const a=u.aiAssembly;
      if(u.kind!=='transport'||!a||(a.gathered!==undefined&&typeof a.gathered!=='boolean')||!cityIds.has(a.objective)||!finiteInt(a.startedRound)||a.startedRound<1||a.startedRound>g.round!||(a.staging!==undefined&&!validPosition(a.staging)))
        throw new Error('Invalid AI assembly state.');
    }
    if(u.aiMissionProgress!==undefined){
      const p=u.aiMissionProgress;
      if(!u.aiObjective||!p||!finiteInt(p.round)||p.round<1||p.round>g.round!||
        (p.metric!=='sea'&&p.metric!=='city')||!finiteInt(p.bestDistance)||p.bestDistance<0||!finiteInt(p.cargo)||p.cargo<0)
        throw new Error('Invalid AI mission progress.');
    }
    if(u.name!==undefined&&(typeof u.name!=='string'||!u.name||!isShip(u.kind)||cleanShipName(u.name)!==u.name))throw new Error('Invalid ship name.');
    if(u.wokenAboard!==undefined&&(u.wokenAboard!==true||u.aboard===null))throw new Error('Invalid unloading state.');
    if(u.contactWatch!==undefined){
      const w=u.contactWatch;
      if(!w||!Array.isArray(w.known)||w.known.some(id=>typeof id!=='string')||(w.stopped!==undefined&&w.stopped!==true))
        throw new Error('Invalid contact watch.');
    }
    if(u.classicWander!==undefined){
      const w=u.classicWander;
      if(!w||!Number.isInteger(w.direction)||w.direction<0||w.direction>7)
        throw new Error('Invalid classic wander heading.');
    }
    if(u.classicBoardGoal!==undefined){
      const b=u.classicBoardGoal;
      if(u.kind!=='transport'||!b||!Number.isInteger(b.x)||!Number.isInteger(b.y)||b.x<0||b.y<0||b.x>=g.width!||b.y>=g.height!)
        throw new Error('Invalid classic boarding goal.');
    }
    if(u.dosSlot!==undefined){
      if(!finiteInt(u.dosSlot)||u.dosSlot<0||u.dosSlot>=1000)
        throw new Error('Invalid DOS unit slot.');
    }
    if(u.classicBoardClaim!==undefined){
      if(u.kind!=='army'||typeof u.classicBoardClaim!=='string'||!u.classicBoardClaim)
        throw new Error('Invalid classic boarding claim.');
    }
    if(u.classicSailOrder!==undefined){
      const sail=u.classicSailOrder;
      if(u.kind!=='transport'||(sail!==3&&sail!==0xb&&sail!==0xd&&sail!==0xe))
        throw new Error('Invalid classic sailing order.');
    }
    if(u.classicSailCityId!==undefined){
      if(u.kind!=='transport'||u.classicSailOrder!==0xb||typeof u.classicSailCityId!=='string'||!u.classicSailCityId)
        throw new Error('Invalid classic sail city.');
    }
    if(u.classicEscortTally!==undefined){
      if(!finiteInt(u.classicEscortTally)||u.classicEscortTally<0)
        throw new Error('Invalid classic escort tally.');
    }
    if(u.classicCarrierLink!==undefined&&!finiteInt(u.classicCarrierLink))
      throw new Error('Invalid classic carrier link.');
    if(u.classicHomeCarrierId!==undefined){
      if(u.kind!=='fighter'||typeof u.classicHomeCarrierId!=='string'||!u.classicHomeCarrierId)
        throw new Error('Invalid classic home carrier.');
    }
    if(u.classicFighterCityOrder!==undefined&&u.classicFighterCityOrder!==true)
      throw new Error('Invalid classic fighter city order.');
    if(u.classicFighterCityOrder===true&&u.kind!=='fighter')
      throw new Error('Invalid classic fighter city order.');
    if(u.classicFighterListOrder!==undefined&&u.classicFighterListOrder!==true)
      throw new Error('Invalid classic fighter list order.');
    if(u.classicFighterListOrder===true&&u.kind!=='fighter')
      throw new Error('Invalid classic fighter list order.');
    if(u.classicStationOrder!==undefined&&u.classicStationOrder!==true)
      throw new Error('Invalid classic station order.');
    if(u.classicStationAt!==undefined&&!validPosition(u.classicStationAt))
      throw new Error('Invalid classic station square.');
    if(u.classicCitySail!==undefined){
      const sailKind=u.kind==='destroyer'||u.kind==='submarine'||u.kind==='cruiser'||u.kind==='carrier'||u.kind==='battleship';
      if(u.classicCitySail!==true||!sailKind)
        throw new Error('Invalid classic city sail.');
    }
    if(u.aiAvoidObjective!==undefined){
      const a=u.aiAvoidObjective;
      if(u.kind!=='transport'||!a||!cityIds.has(a.id)||!finiteInt(a.until)||a.until<1)
        throw new Error('Invalid AI mission retry.');
    }
    const kind=u.order?.kind;
    if(!['none','skip','sentry','random','move-to','go-direction','patrol','go-home','escort','load-ship'].includes(kind))throw new Error('Invalid unit order.');
    if(kind==='sentry'&&u.kind==='fighter'&&u.aboard===null&&
      !g.cities.some(c=>c.owner===u.owner&&equal(c.position,u.position)))
      throw new Error('Sentry fighter requires a friendly base.');
    if(kind==='move-to'&&!validPosition((u.order as Extract<UnitOrder,{kind:'move-to'}>).destination))throw new Error('Invalid Move To destination.');
    if(kind==='move-to'&&!['undefined','string'].includes(typeof (u.order as Extract<UnitOrder,{kind:'move-to'}>).carrierId))throw new Error('Invalid Move To carrier.');
    if(kind==='go-home'&&(u.order as Extract<UnitOrder,{kind:'go-home'}>).destination!==undefined&&
      !validPosition((u.order as Extract<UnitOrder,{kind:'go-home'}>).destination))
      throw new Error('Invalid repair destination.');
    if(kind==='go-direction'){
      const d=(u.order as Extract<UnitOrder,{kind:'go-direction'}>).direction;
      if(!d||!finiteInt(d.x)||!finiteInt(d.y)||Math.max(Math.abs(d.x),Math.abs(d.y))!==1)
        throw new Error('Invalid direction.');
    }
    if(kind==='patrol'){
      const o=u.order as Extract<UnitOrder,{kind:'patrol'}>;
      if(!validPosition(o.from)||!validPosition(o.to)||equal(o.from,o.to)||typeof o.outbound!=='boolean'||
        (o.carrierId!==undefined&&(typeof o.carrierId!=='string'||!o.carrierId)))
        throw new Error('Invalid patrol route.');
    }
    if(kind==='escort'&&(typeof (u.order as Extract<UnitOrder,{kind:'escort'}>).targetId!=='string'||!(u.order as Extract<UnitOrder,{kind:'escort'}>).targetId))
      throw new Error('Invalid escort target.');
    if(kind==='load-ship'&&u.kind!=='transport'&&u.kind!=='carrier')
      throw new Error('Only transport ships and carriers may wait for cargo.');
    unitIds.add(u.id);
  }
  for(const u of g.units){
    if(u.aboard!==null){
      const parent=g.units.find(v=>v.id===u.aboard);
      if(!parent||parent.id===u.id||parent.owner!==u.owner||!['transport','carrier'].includes(parent.kind)||
        (parent.kind==='transport'&&u.kind!=='army')||(parent.kind==='carrier'&&u.kind!=='fighter')||
        parent.aboard)
        throw new Error('Invalid embarked unit.');
      // Before 0.13.33 a ship that won a fight and advanced left its cargo's position behind. Cargo is where its ship is.
      u.position={...parent.position};
    }
  }
  for(const u of g.units){
    if(u.order.kind==='escort'){
      const escortId=u.order.targetId;
      const target=g.units.find(v=>v.id===escortId);
      if(!target||target.id===u.id||target.owner!==u.owner||target.aboard)
        throw new Error('Invalid escort relationship.');
      // Before 0.13.8 an army or fighter could escort or be escorted. Such a save still loads, without that order.
      if(!isShip(u.kind)||!isShip(target.kind))u.order={kind:'none'};
    }
  }
  for(const faction of playerIds){
    const k=g.knowledge?.[faction as keyof Game['knowledge']];
    if(!k||!Array.isArray(k.terrain)||k.terrain.length!==g.tiles.length||
      !k.terrain.every(t=>t===null||t==='land'||t==='sea')||
      !Array.isArray(k.visible)||!Array.isArray(k.sightings)||!Array.isArray(k.freshEnemies)||
      !k.cities||typeof k.cities!=='object')throw new Error('Invalid faction knowledge.');
    if(k.seenDamage!==undefined){
      const seen=k.seenDamage;
      if(!seen||typeof seen!=='object'||Array.isArray(seen))throw new Error('Invalid seen damage.');
      for(const entry of Object.values(seen)){
        if(!entry||!Number.isInteger(entry.damage)||entry.damage<0||!Number.isInteger(entry.round)||entry.round<1)throw new Error('Invalid seen damage.');
      }
    }
    if(k.classicCityTally!==undefined){
      const tally=k.classicCityTally;
      if(!tally||typeof tally!=='object'||Array.isArray(tally))throw new Error('Invalid classic city tally.');
      for(const value of Object.values(tally)){
        if(!finiteInt(value)||value<0)throw new Error('Invalid classic city tally.');
      }
    }
  }
  const result=structuredClone(g as Game);
  // Rebuild known visibility from current authoritative state while retaining remembered terrain and sightings.
  updateAllKnowledge(result,false); // Restoring a save must not execute activation transitions.
  return result;
}
function openDB():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(DATABASE,1);
    req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE);};
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
let autosaveWriting=false;
let autosavePending:Game|undefined;
let autosaveTail:Promise<void>=Promise.resolve();
/** Latest-wins coalesced writer: a slow earlier put never overwrites a newer snapshot. */
export async function saveLocally(game:Game):Promise<void>{
  autosavePending=game;
  if(autosaveWriting)return autosaveTail;
  autosaveWriting=true;
  autosaveTail=(async()=>{
    try{
      while(autosavePending){
        const next=autosavePending;
        autosavePending=undefined;
        const db=await openDB();
        try{await new Promise<void>((resolve,reject)=>{
          const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(exportAutosave(next),'autosave');
          tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);
        });}finally{db.close();}
      }
    }finally{autosaveWriting=false;}
  })();
  return autosaveTail;
}
export async function loadLocal():Promise<Game|null>{
  const db=await openDB();
  try{return await new Promise<Game|null>((resolve,reject)=>{
    const tx=db.transaction(STORE,'readonly');const req=tx.objectStore(STORE).get('autosave');
    req.onsuccess=()=>{try{resolve(typeof req.result==='string'?importSave(req.result):null);}catch(err){reject(err);}};
    req.onerror=()=>reject(req.error);
  });}finally{db.close();}
}
/** What the Saved games list shows for one kept game, without loading the game itself. */
export interface SavedGameMeta {
  id: string;
  /** The automatic title from the map and mode; refreshed each time the game is kept. */
  title: string;
  round: number;
  savedAt: number;
  /** The player's own name for the game, when they gave one; it outlives later saves. */
  name?: string;
}
const SAVED_INDEX='saved-games-index';
const slotKey=(id:string)=>`saved-game:${id}`;
function validMeta(m:unknown):m is SavedGameMeta{
  const v=m as SavedGameMeta;
  return !!v&&typeof v.id==='string'&&!!v.id&&typeof v.title==='string'&&Number.isInteger(v.round)&&Number.isFinite(v.savedAt)&&(v.name===undefined||typeof v.name==='string');
}
async function storeRequest<T>(mode:IDBTransactionMode,work:(store:IDBObjectStore)=>IDBRequest<T>|void):Promise<T|undefined>{
  const db=await openDB();
  try{return await new Promise<T|undefined>((resolve,reject)=>{
    const tx=db.transaction(STORE,mode);const req=work(tx.objectStore(STORE));let result:T|undefined;
    if(req)req.onsuccess=()=>{result=req.result;};
    tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });}finally{db.close();}
}
/** The Saved games index, newest first. Entries that fail validation are dropped. */
export async function listSavedGames():Promise<SavedGameMeta[]>{
  const raw=await storeRequest<unknown>('readonly',s=>s.get(SAVED_INDEX));
  return Array.isArray(raw)?raw.filter(validMeta):[];
}
/** Writes the game under its slot, then the index; removes slots that are no longer in the index. */
/** `put.json` is the game serialized at the moment it was kept (see exportAutosave). */
export async function writeSavedGames(index:SavedGameMeta[],put:{id:string;json:string}|null,removed:string[]):Promise<void>{
  await storeRequest('readwrite',s=>{
    if(put)s.put(put.json,slotKey(put.id));
    for(const id of removed)s.delete(slotKey(id));
    s.put(index.map(m=>({...m})),SAVED_INDEX);
  });
}
export async function loadSavedGame(id:string):Promise<Game>{
  const raw=await storeRequest<unknown>('readonly',s=>s.get(slotKey(id)));
  if(typeof raw!=='string')throw new Error('That saved game is missing from this device.');
  return importSave(raw);
}
