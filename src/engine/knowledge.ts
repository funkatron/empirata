import { classicRememberArmyLocation } from './ai/classic-army-ring.js';
import { classicRememberHuntSighting } from './ai/classic-hunt-memory.js';
import { classicMarkForeignChart, classicSeedLegacyCityTally } from './ai/classic-tally.js';
import { isClassicDosPolicy, resolveAiPolicy } from './ai/policy.js';
import { report, unitRef } from './reports.js';
import { clonePlain } from './clone.js';
import type { ChartSource, City, CityIntel, Coord, FactionId, Game, Knowledge, PlayerCell, PlayerView, Terrain, Unit } from './types.js';
import { directions, index, inMap } from './world.js';
import { STATS } from './units.js';
import { gameOutcome } from './presentation.js';

/**
 * The least damage a faction can count on for an enemy unit now: what it saw at `entry.round`, less one point
 * per round since for a ship (one dock repair a turn, `dockShip`). Armies and fighters never repair.
 */
export function knownDamageNow(entry:{damage:number;round:number}|undefined,kind:Unit['kind'],round:number):number {
  if(!entry)return 0;
  const repairs=STATS[kind].domain==='sea'?Math.max(0,round-entry.round):0;
  return Math.max(0,entry.damage-repairs);
}

/** ALG-012: recovered DOS 8x8 observer/target detection matrix. */
export function canDetect(observer:Unit['kind']|'city', target:Unit['kind']):boolean {
  if(observer==='city')return true;
  if(target==='submarine')return observer==='destroyer'||observer==='submarine'||observer==='cruiser';
  if(observer==='submarine')return target!=='army'&&target!=='fighter';
  return true;
}


/** The observer's own square, then its neighbours: the order cells are first seen in. */
const SIGHT_OFFSETS=[{x:0,y:0},...directions];
const SEES_SURFACE=1,SEES_SUBMARINE=2,SEES_ARMY_OR_FIGHTER=4;
/** Not a target class: set where an own fighter is on or beside the square, which reveals a city's production. */
const FIGHTER_OVERHEAD=8;
const COVERAGE_BITS=[SEES_SURFACE,SEES_SUBMARINE,SEES_ARMY_OR_FIGHTER,FIGHTER_OVERHEAD] as const;
const ALL_KINDS=['army','fighter','destroyer','transport','submarine','cruiser','carrier','battleship'] as const;
/** Which coverage class a target kind falls in; derived from `canDetect` so the two cannot drift. */
const TARGET_FLAG=Object.fromEntries(ALL_KINDS.map(kind=>[kind,
  kind==='submarine'?SEES_SUBMARINE:kind==='army'||kind==='fighter'?SEES_ARMY_OR_FIGHTER:SEES_SURFACE])) as Record<Unit['kind'],number>;
const OBSERVER_FLAGS=Object.fromEntries((['city',...ALL_KINDS] as const).map(observer=>[observer,
  ALL_KINDS.reduce((flags,target)=>canDetect(observer,target)?flags|TARGET_FLAG[target]:flags,0)])) as Record<Unit['kind']|'city',number>;

/** The coverage flags a unit of this kind gives the squares it sees. */
function unitObserverFlags(kind:Unit['kind']):number {
  return kind==='fighter'?OBSERVER_FLAGS.fighter|FIGHTER_OVERHEAD:OBSERVER_FLAGS[kind];
}

/**
 * What one side's observers cover, kept between refreshes so that a refresh only redoes the squares around
 * observers that changed. It hangs on the side's live Knowledge object, like `cellCache`: the computer's turn
 * replaces the game object with a shallow copy for each random draw, and those copies share their knowledge.
 * It is never saved and never trusted: every refresh compares it with the live cities and units
 * (`syncSight`), so a game edited in place is still read correctly, and a deep copy of a game starts from
 * nothing.
 */
type SightCache={
  width:number; height:number; cellCount:number;
  /** Observers covering each square, per coverage bit: `counts[bitIndex*cellCount+cell]`. */
  counts:Uint16Array;
  /** The coverage byte `updateKnowledge` reads: a bit is set while its count is above zero. */
  coverage:Uint8Array;
  /** Squares with any coverage, ascending. */
  visible:number[];
  cityX:number[]; cityY:number[]; cityOwned:Uint8Array;
  /** Indexes into `game.cities` of the city that counts at its square (the first listed there, as `cityAt`). */
  cityWinners:number[];
  /** That city's square. */
  cityCell:Int32Array;
  unitX:number[]; unitY:number[];
  /** A unit's observer flags, or 0 while it does not observe for this side (another owner's, or aboard). */
  unitFlags:Uint8Array;
};
const sightCaches=new WeakMap<Knowledge,SightCache>();

/** Position of `cell` in the ascending list, or where it would be inserted. */
function lowerBound(sorted:number[],cell:number):number {
  let low=0,high=sorted.length;
  while(low<high){
    const middle=(low+high)>>1;
    if(sorted[middle]!<cell)low=middle+1;else high=middle;
  }
  return low;
}

/** Adds (`delta` 1) or removes (`delta` -1) one observer at a position. `trackVisible` keeps `visible` in step. */
function applyObserver(sight:SightCache,x:number,y:number,flags:number,delta:1|-1,trackVisible:boolean):void {
  for(const d of SIGHT_OFFSETS){
    const q={x:x+d.x,y:y+d.y};
    if(!inMap(sight,q))continue;
    const cell=q.y*sight.width+q.x;
    const before=sight.coverage[cell]!;
    let after=before;
    for(let bit=0;bit<COVERAGE_BITS.length;bit++){
      const flag=COVERAGE_BITS[bit]!;
      if(!(flags&flag))continue;
      const at=bit*sight.cellCount+cell;
      const count=sight.counts[at]!+delta;
      sight.counts[at]=count;
      if(count>0)after|=flag;else after&=~flag;
    }
    if(after===before)continue;
    sight.coverage[cell]=after;
    if(!trackVisible)continue;
    if(before===0)sight.visible.splice(lowerBound(sight.visible,cell),0,cell);
    else if(after===0)sight.visible.splice(lowerBound(sight.visible,cell),1);
  }
}

function buildSight(game:Game,faction:FactionId):SightCache {
  const cellCount=game.tiles.length,cityCount=game.cities.length,unitCount=game.units.length;
  const sight:SightCache={width:game.width,height:game.height,cellCount,
    counts:new Uint16Array(COVERAGE_BITS.length*cellCount),coverage:new Uint8Array(cellCount),visible:[],
    cityX:new Array<number>(cityCount),cityY:new Array<number>(cityCount),
    cityOwned:new Uint8Array(cityCount),cityWinners:[],cityCell:new Int32Array(cityCount),
    unitX:new Array<number>(unitCount),unitY:new Array<number>(unitCount),
    unitFlags:new Uint8Array(unitCount)};
  const winnerAt=new Map<number,number>();
  for(let i=0;i<cityCount;i++){
    const city=game.cities[i]!,owned=city.owner===faction?1:0;
    sight.cityX[i]=city.position.x;sight.cityY[i]=city.position.y;sight.cityOwned[i]=owned;
    if(owned)applyObserver(sight,city.position.x,city.position.y,OBSERVER_FLAGS.city,1,false);
    // Same rule as `citiesByCell`: a city off the map is on no square, and the first city listed at a square wins.
    const p=city.position;
    if(!inMap(game,p)){sight.cityCell[i]=-1;continue;}
    const cell=index(game,p);
    sight.cityCell[i]=cell;
    if(!winnerAt.has(cell)){winnerAt.set(cell,i);sight.cityWinners.push(i);}
  }
  for(let i=0;i<unitCount;i++){
    const unit=game.units[i]!,flags=unit.owner===faction&&!unit.aboard?unitObserverFlags(unit.kind):0;
    sight.unitX[i]=unit.position.x;sight.unitY[i]=unit.position.y;sight.unitFlags[i]=flags;
    if(flags)applyObserver(sight,unit.position.x,unit.position.y,flags,1,false);
  }
  for(let cell=0;cell<cellCount;cell++)if(sight.coverage[cell])sight.visible.push(cell);
  return sight;
}

/**
 * Brings the kept coverage up to date with the live game, slot by slot: what matters is the observer in each
 * place of the city and unit lists, not which unit it is. Returns false, leaving it half done, when a list
 * changed length or a city is somewhere else, so the caller builds it again.
 */
function resyncSight(sight:SightCache,game:Game,faction:FactionId):boolean {
  if(sight.width!==game.width||sight.height!==game.height||sight.cellCount!==game.tiles.length||
    sight.cityX.length!==game.cities.length||sight.unitX.length!==game.units.length)return false;
  for(let i=0;i<game.cities.length;i++){
    const city=game.cities[i]!;
    if(city.position.x!==sight.cityX[i]||city.position.y!==sight.cityY[i])return false;
    const owned=city.owner===faction?1:0;
    if(owned===sight.cityOwned[i])continue;
    applyObserver(sight,city.position.x,city.position.y,OBSERVER_FLAGS.city,owned?1:-1,true);
    sight.cityOwned[i]=owned;
  }
  for(let i=0;i<game.units.length;i++){
    const unit=game.units[i]!;
    const flags=unit.owner===faction&&!unit.aboard?unitObserverFlags(unit.kind):0,was=sight.unitFlags[i]!;
    const x=unit.position.x,y=unit.position.y;
    if(flags===was&&x===sight.unitX[i]&&y===sight.unitY[i])continue;
    if(was)applyObserver(sight,sight.unitX[i]!,sight.unitY[i]!,was,-1,true);
    if(flags)applyObserver(sight,x,y,flags,1,true);
    sight.unitX[i]=x;sight.unitY[i]=y;sight.unitFlags[i]=flags;
  }
  return true;
}

/** This side's coverage for the game as it is now. */
function syncSight(game:Game,faction:FactionId):SightCache {
  const knowledge=game.knowledge[faction];
  const kept=sightCaches.get(knowledge);
  if(kept&&resyncSight(kept,game,faction))return kept;
  const built=buildSight(game,faction);
  sightCaches.set(knowledge,built);
  return built;
}

/**
 * The order squares are first seen in when every observer is read in turn (own cities, then own units, each
 * its own square and then its neighbours), for the squares in `wanted` only. New cities enter the chart in
 * this order.
 */
function firstSeenRank(game:Game,faction:FactionId,wanted:Set<number>):Map<number,number> {
  const rank=new Map<number,number>();
  const see=(position:Coord):void=>{
    for(const d of SIGHT_OFFSETS){
      const q={x:position.x+d.x,y:position.y+d.y};
      if(!inMap(game,q))continue;
      const cell=index(game,q);
      if(wanted.has(cell)&&!rank.has(cell))rank.set(cell,rank.size);
    }
  };
  for(const c of game.cities)if(c.owner===faction)see(c.position);
  for(const u of game.units)if(u.owner===faction&&!u.aboard)see(u.position);
  return rank;
}

export function emptyKnowledge(game:Game): Knowledge {
  return {terrain:Array.from({length:game.tiles.length},()=>null),visible:[], sightings:[],freshEnemies:[],cities:{}};
}
/** Knowledge is an independent snapshot, never a live alias of the omniscient state. */
export function updateKnowledge(game:Game, faction:FactionId): void {
  const trackCityTally=isClassicDosPolicy(resolveAiPolicy(game));
  if(trackCityTally) classicSeedLegacyCityTally(game, faction);
  const k=game.knowledge[faction];
  // Terrain sight and target detection differ: submarines do not detect armies
  // or adjacent fighters. Cities, destroyers and cruisers detect submarines
  // (Interstel manual pp. 22–24, 26). `canDetect` gives three coverage classes, so each
  // seen cell carries three flags instead of one set per target kind.
  const sight=syncSight(game,faction);
  const coverage=sight.coverage;
  const detected=(kind:Unit['kind'],cell:number)=>(coverage[cell]!&TARGET_FLAG[kind])!==0;
  const freshEnemies=new Set<string>();
  const previousSightings=new Map(k.sightings.map(s=>[s.id,s]));
  const firstForeignCities: Coord[]=[];
  for(const cell of sight.visible){
    const terrain=game.tiles[cell]??null;
    if(k.terrain[cell]!==terrain)k.terrain[cell]=terrain;
  }
  const seenCities:number[]=[];
  let uncharted=0;
  for(const ci of sight.cityWinners){
    if(!coverage[sight.cityCell[ci]!])continue;
    seenCities.push(ci);
    if(!(game.cities[ci]!.id in k.cities))uncharted++;
  }
  if(uncharted>1){
    // Two cities charted in one refresh enter `k.cities` in the order their squares are first seen.
    const rank=firstSeenRank(game,faction,new Set(seenCities.map(ci=>sight.cityCell[ci]!)));
    seenCities.sort((a,b)=>rank.get(sight.cityCell[a]!)!-rank.get(sight.cityCell[b]!)!);
  }
  for(const ci of seenCities){
    const city=game.cities[ci]!;
    const known=k.cities[city.id];
    const isOwned=city.owner===faction;
    const spyPresent=(coverage[sight.cityCell[ci]!]!&FIGHTER_OVERHEAD)!==0;
    const revealProduction=isOwned||spyPresent;
    const intel:CityIntel={id:city.id,owner:city.owner,
      production:revealProduction?city.production:(known?.production??null),
      productionKnown:revealProduction||(known?.productionKnown??false)};
    k.cities[city.id]=intel;
    if(trackCityTally && city.owner!==faction && classicMarkForeignChart(game, faction, city.id)) {
      firstForeignCities.push({...city.position});
    }
  }
  for(const enemy of game.units){
    if(enemy.owner===faction||enemy.aboard) continue;
    const isSeen=detected(enemy.kind,index(game,enemy.position));
    if(isSeen){
      freshEnemies.add(enemy.id);
      previousSightings.set(enemy.id,{id:enemy.id,kind:enemy.kind,owner:enemy.owner,
        position:{...enemy.position}, observedRound:game.round});
      classicRememberHuntSighting(game, faction, enemy.kind, enemy.position);
      if(enemy.kind==='army') classicRememberArmyLocation(game, faction, enemy.position);
    }
  }
  for(const [id,sight] of previousSightings){
    // If this square is visible and the type is detectable, stale enemy reports are disproven.
    if(detected(sight.kind,index(game,sight.position)) && !freshEnemies.has(id)) previousSightings.delete(id);
  }
  k.visible=sight.visible.slice();
  k.freshEnemies=Array.from(freshEnemies);
  k.sightings=Array.from(previousSightings.values()).sort((a,b)=>a.id.localeCompare(b.id));
  if(k.seenDamage){
    // Forget units that no longer exist, so the record stays bounded.
    const alive=new Set(game.units.map(u=>u.id));
    for(const id of Object.keys(k.seenDamage))if(!alive.has(id))delete k.seenDamage[id];
  }
  for(const cityPos of firstForeignCities) classicChartResetSailingOrders(game, faction, cityPos);
}

/**
 * True when `after` tells `faction` something `before` did not. The UI uses it to drop Undo after an action
 * that scouted (rev 7 plan 4.1), so a move cannot be taken back once it has shown what is there.
 *
 * Counts as new: terrain charted for the first time; a city it does not own that is new to it or whose owner or
 * known production changed; an enemy unit sighted for the first time, seen again after going stale, or seen in
 * a new place; and an old sighting cleared because the square is now seen to be empty.
 * Does not count: losing sight of a square, and anything about the faction's own cities.
 */
export function knowledgeRevealed(before:Knowledge,after:Knowledge,faction:FactionId):boolean {
  for(let i=0;i<after.terrain.length;i++)if(after.terrain[i]!==null&&(before.terrain[i]??null)===null)return true;
  for(const [id,intel] of Object.entries(after.cities)){
    if(intel.owner===faction)continue;
    const known=before.cities[id];
    if(!known||known.owner!==intel.owner||known.production!==intel.production||known.productionKnown!==intel.productionKnown)return true;
  }
  const earlier=new Map(before.sightings.map(s=>[s.id,s]));
  const wasFresh=new Set(before.freshEnemies);
  for(const sight of after.sightings){
    const old=earlier.get(sight.id);
    if(!old||old.position.x!==sight.position.x||old.position.y!==sight.position.y||old.kind!==sight.kind)return true;
    earlier.delete(sight.id);
  }
  if(earlier.size)return true;
  return after.freshEnemies.some(id=>!wasFresh.has(id));
}

/**
 * `0x1E901` [D]: when this player charts a city it does not own and the tally word is 0,
 * own transports on DOS order 3 or 0xD within Chebyshev 10 (`0x1EDB7`) drop that order.
 * Order 3 may be a wander (order kind None) or a Move To. The word then becomes 1
 * (`0x1EA21`). A later sight leaves it, and order 0xB, alone.
 */
function classicChartResetSailingOrders(game:Game, faction:FactionId, city:Coord): void {
  for(const unit of game.units){
    if(unit.owner!==faction||unit.kind!=='transport'||unit.aboard) continue;
    const sail=unit.classicSailOrder;
    if(sail!==3&&sail!==0xd) continue;
    if(sail===0xd&&unit.order.kind!=='move-to') continue;
    const dist=Math.max(Math.abs(unit.position.x-city.x), Math.abs(unit.position.y-city.y));
    if(dist>10) continue;
    unit.order={kind:'none'};
    delete unit.classicSailOrder;
    delete unit.classicSailCityId;
    delete unit.classicWander;
  }
}
export function updateAllKnowledge(game:Game,activateSentries=true):void {
  for(const player of game.players) updateKnowledge(game,player.id);
  if(!activateSentries)return;
  // ALG-012 wake set [D]: Sentry, Patrol-from, Wait (`skip` in Empirata UI).
  const wakesOnContact=(kind:typeof game.units[number]['order']['kind'])=>
    kind==='sentry'||kind==='patrol'||kind==='skip';
  // Where each side has an enemy in sight now, worked out once per side instead of once per unit.
  const contacts:Partial<Record<string,Coord[]>>={};
  const contactsOf=(owner:FactionId):Coord[]=>{
    const knowledge=game.knowledge[owner],fresh=new Set(knowledge.freshEnemies);
    return knowledge.sightings.filter(s=>fresh.has(s.id)).map(s=>s.position);
  };
  for(const unit of game.units){
    if(unit.aboard||!wakesOnContact(unit.order.kind))continue;
    const inSight=contacts[unit.owner]??=contactsOf(unit.owner);
    if(!inSight.some(p=>Math.max(Math.abs(p.x-unit.position.x),Math.abs(p.y-unit.position.y))<=1))continue;
    const order=unit.order.kind;
    unit.order={kind:'none'};
    report(game,unit.owner,'system','order.woken',{unit:unitRef(unit),order});
  }
}
function mergeCityIntel(a: CityIntel | null, b: CityIntel | null): CityIntel | null {
  if (!a && !b) return null;
  if (!a) return b;
  if (!b) return a;
  if (a.id !== b.id) return a;
  const owner =
    a.owner === b.owner ? a.owner : a.owner === null ? b.owner : b.owner === null ? a.owner : null;
  const productionKnown = a.productionKnown || b.productionKnown;
  const production =
    productionKnown && a.productionKnown && b.productionKnown && a.production !== b.production
      ? null
      : a.productionKnown
        ? a.production
        : b.productionKnown
          ? b.production
          : null;
  return { id: a.id, owner, production, productionKnown };
}

/** CvC spectator overlay: union of two factions' private charts (not omniscient). */
export function mergeSpectatorPlayerViews(blue: PlayerView, red: PlayerView): PlayerView {
  if (blue.width !== red.width || blue.height !== red.height) {
    throw new Error('Cannot merge player views with different dimensions.');
  }
  const cells: PlayerCell[] = blue.cells.map((left, i) => {
    const right = red.cells[i]!;
    return {
      terrain: left.terrain ?? right.terrain,
      visible: left.visible || right.visible,
      city: mergeCityIntel(left.city, right.city),
    };
  });
  const enemiesById = new Map<string, PlayerView['enemies'][number]>();
  for (const sighting of [...blue.enemies, ...red.enemies]) {
    const prev = enemiesById.get(sighting.id);
    if (!prev) {
      enemiesById.set(sighting.id, clonePlain(sighting));
      continue;
    }
    enemiesById.set(sighting.id, {
      ...prev,
      stale: prev.stale && sighting.stale,
      position: !sighting.stale ? sighting.position : prev.position,
      kind: !sighting.stale ? sighting.kind : prev.kind,
      owner: !sighting.stale ? sighting.owner : prev.owner,
      observedRound: Math.max(prev.observedRound, sighting.observedRound),
    });
  }
  const events = [...blue.events, ...red.events]
    .sort((a, b) => a.id - b.id)
    .slice(-30);
  return {
    width: blue.width,
    height: blue.height,
    active: blue.active,
    round: blue.round,
    cells,
    ownCities: [...blue.ownCities, ...red.ownCities],
    ownUnits: [...blue.ownUnits, ...red.ownUnits],
    enemies: Array.from(enemiesById.values()).sort((a, b) => a.id.localeCompare(b.id)),
    events,
  };
}

/**
 * Cell index → city, built in reverse so the first city listed at a cell wins (same as
 * `cityAt`). Off-map cities are skipped so `y*width + x` cannot alias another cell.
 */
function citiesByCell(game:Pick<Game,'cities'|'width'|'height'>):Map<number,City> {
  const byCell=new Map<number,City>();
  for(let ci=game.cities.length-1;ci>=0;ci--){
    const c=game.cities[ci]!;
    if(c.position.x<0||c.position.y<0||c.position.x>=game.width||c.position.y>=game.height) continue;
    byCell.set(c.position.y*game.width+c.position.x,c);
  }
  return byCell;
}

type CellCache={
  cells:readonly PlayerCell[]; width:number; cities:Game['cities']; cityCount:number;
  terrain:Array<Terrain|null>; visible:number[]; intel:Map<string,CityIntel>;
};
/**
 * Cell grids keyed by the live Knowledge object. Ops mutate games in place, so every call
 * re-checks a snapshot of the inputs (terrain, visible, city intel, city list) before reuse.
 * The check is far cheaper than allocating a new 6,000-cell grid. Cells are frozen because
 * views share them.
 */
const cellCache=new WeakMap<Knowledge,CellCache>();

function sameArray<T>(a:readonly T[],b:readonly T[]):boolean {
  if(a.length!==b.length)return false;
  for(let i=0;i<a.length;i++) if(a[i]!==b[i])return false;
  return true;
}

function sameIntel(snapshot:Map<string,CityIntel>,cities:Record<string,CityIntel>):boolean {
  let n=0;
  for(const id in cities){
    const live=cities[id]!,seen=snapshot.get(id);
    if(!seen||seen.id!==live.id||seen.owner!==live.owner||seen.production!==live.production||
      seen.productionKnown!==live.productionKnown)return false;
    n++;
  }
  return n===snapshot.size;
}

function buildCells(game:Game,k:Knowledge,frozen:boolean):PlayerCell[] {
  const visible=new Set(k.visible);
  const cityByCell=citiesByCell(game);
  const freeze=frozen?Object.freeze:<T,>(o:T)=>o;
  return k.terrain.map((terrain,i)=>{
    const actual=cityByCell.get(i);
    const intel=actual ? (k.cities[actual.id]??null) : null;
    // City lookup only checks whether a known city exists; never reads live city properties.
    const city=terrain===null?null:(intel?freeze({...intel}):null);
    return freeze({terrain,visible:visible.has(i),city});
  });
}

function cachedCells(game:Game,k:Knowledge):readonly PlayerCell[] {
  const hit=cellCache.get(k);
  const sameCities=!!hit&&hit.width===game.width&&hit.cities===game.cities&&hit.cityCount===game.cities.length&&
    sameIntel(hit.intel,k.cities);
  const sameTerrain=sameCities&&sameArray(hit!.terrain,k.terrain);
  if(sameTerrain&&sameArray(hit!.visible,k.visible))return hit!.cells;
  // A move changes sight on a few squares and charts a few more. With the cities unchanged, every other
  // cell is the same frozen object as before, so only the changed ones are made again.
  const cells=Object.freeze(sameCities&&hit!.terrain.length===k.terrain.length
    ?patchCells(game,k,hit!):buildCells(game,k,true));
  // What was just found equal to the snapshot is kept; only what differs is copied again.
  let intel=hit?.intel;
  if(!sameCities||!intel){
    intel=new Map<string,CityIntel>();
    for(const id in k.cities) intel.set(id,{...k.cities[id]!});
  }
  cellCache.set(k,{cells,width:game.width,cities:game.cities,cityCount:game.cities.length,
    terrain:sameTerrain?hit!.terrain:k.terrain.slice(),visible:k.visible.slice(),intel});
  return cells;
}

/** `buildCells(game,k,true)`, reusing the cells of `old` whose terrain and visibility did not change. */
function patchCells(game:Game,k:Knowledge,old:CellCache):PlayerCell[] {
  const visible=new Uint8Array(k.terrain.length);
  for(const cell of k.visible)if(cell>=0&&cell<visible.length)visible[cell]=1;
  let cityByCell:Map<number,City>|null=null;
  const cells=new Array<PlayerCell>(k.terrain.length);
  for(let i=0;i<cells.length;i++){
    const terrain=k.terrain[i]!,was=old.cells[i]!,seen=visible[i]===1;
    if(terrain===old.terrain[i]&&seen===was.visible){cells[i]=was;continue;}
    const actual=(cityByCell??=citiesByCell(game)).get(i);
    const intel=actual?(k.cities[actual.id]??null):null;
    cells[i]=Object.freeze({terrain,visible:seen,city:terrain===null?null:(intel?Object.freeze({...intel}):null)});
  }
  return cells;
}

/**
 * A frozen deep copy of a live unit or city, with its keys in order, so that a later look can tell without
 * allocating whether the live object still equals it. `inner` holds the same for each value that is an object.
 */
type Snapshot={copy:object; keys:string[]; inner:Array<Snapshot|null>};
/**
 * The last copy made of each live unit and city for a shared view. Most units do not change between two
 * views of a computer's turn, and those views share one frozen copy instead of each making its own.
 */
const snapshots=new WeakMap<object,Snapshot>();

/** `clonePlain(live)`, frozen at every depth, with the record `stillEquals` reads. */
function takeSnapshot(live:object):Snapshot {
  const keys:string[]=[],inner:Array<Snapshot|null>=[];
  const from=live as Record<string,unknown>;
  const copy:Record<string,unknown>=Array.isArray(live)?(new Array(live.length) as unknown as Record<string,unknown>):{};
  // An array is copied index by index, holes included, as `clonePlain` does.
  const names=Array.isArray(live)?Array.from(live,(_,i)=>String(i)):Object.keys(live);
  for(const key of names){
    const value=from[key];
    const nested=value!==null&&typeof value==='object'?takeSnapshot(value):null;
    copy[key]=nested?nested.copy:value;
    keys.push(key);inner.push(nested);
  }
  return {copy:Object.freeze(copy),keys,inner};
}

/** True while the live object has the same keys in the same order, and the same values, as the copy. */
function stillEquals(live:object,snapshot:Snapshot):boolean {
  const copy=snapshot.copy as Record<string,unknown>,from=live as Record<string,unknown>;
  if(Array.isArray(live)!==Array.isArray(copy))return false;
  let at=0;
  for(const key in from){
    if(snapshot.keys[at]!==key)return false;
    const value=from[key],nested=snapshot.inner[at]!;
    if(nested){
      if(value===null||typeof value!=='object'||!stillEquals(value,nested))return false;
    }else if(value!==copy[key])return false;
    at++;
  }
  return at===snapshot.keys.length;
}

/** A frozen copy of a live unit or city as it is now, shared with earlier views while it has not changed. */
function sharedCopy<T extends object>(live:T):T {
  const kept=snapshots.get(live);
  if(kept&&stillEquals(live,kept))return kept.copy as T;
  const made=takeSnapshot(live);
  snapshots.set(live,made);
  return made.copy as T;
}

/** The sole reader contract for player UI and future AI. Returns fresh, mutable cells. */
export function getPlayerView(game:Game,faction:FactionId):PlayerView {
  return playerView(game,faction,false);
}

/**
 * The whole world, for `faction` to look over once a game is finished (manual pp. 52-53, View). `ownUnits`,
 * `ownCities` and the reports stay that side's; every other unit is an enemy in plain sight. Refused while the
 * game runs: it holds what fog hides.
 */
export function getWorldView(game:Game,faction:FactionId):PlayerView {
  if(gameOutcome(game).state!=='finished')throw new Error('The whole world is shown only once the game is finished.');
  const cities=citiesByCell(game);
  return {...getPlayerView(game,faction),
    cells:game.tiles.map((terrain,i)=>{
      const city=cities.get(i);
      return {terrain,visible:true,city:city?{id:city.id,owner:city.owner,production:city.production,productionKnown:true}:null};
    }),
    enemies:game.units.filter(u=>u.owner!==faction&&!u.aboard).map(u=>({id:u.id,kind:u.kind,owner:u.owner,position:{...u.position},
      observedRound:game.round,stale:false,...(u.damage>0?{damageAtLeast:u.damage}:{})}))};
}

/**
 * Same view, but `cells` is a shared, frozen grid reused while the faction's knowledge is
 * unchanged, and each of `ownUnits` and `ownCities` is a frozen copy shared with earlier views
 * while that unit or city is unchanged. For engine AI readers that never mutate the view
 * (classic executor helpers). A write to one of these throws.
 */
export function getPlayerViewShared(game:Game,faction:FactionId):PlayerView {
  return playerView(game,faction,true);
}

/**
 * What a chart is drawn from, as `getPlayerViewShared` would give it at this moment, but without copying the
 * side's units and reports: `enemies` and `ownUnits` are the live objects. Only for a reader that takes what
 * it needs and returns before the game changes again; anything kept must come from a view.
 */
export function getChartSourceShared(game:Game,faction:FactionId):ChartSource {
  if(!game.players.some(p=>p.id===faction)) throw new Error('Unknown faction');
  const k=game.knowledge[faction];
  return {cells:cachedCells(game,k),enemies:k.sightings,ownUnits:game.units.filter(u=>u.owner===faction)};
}

/**
 * Copies of the attacks on `faction` in the other sides' latest turns. The first player's opponents moved in the
 * round before; everyone else's have moved, or are moving, in this one.
 */
function latestAttacksOn(game:Game,faction:FactionId):Game['events'] {
  const since=game.players[0]?.id===faction?game.round-1:game.round;
  return game.events.filter(e=>e.fight!==undefined&&e.recipient===faction&&e.round>=since).map(e=>structuredClone(e));
}
/** Copies of the newest `count` events the faction may read, oldest first, found from the end of the log. */
function lastEventsFor(game:Game,faction:FactionId,count:number):Game['events'] {
  const found:Game['events']=[];
  for(let i=game.events.length-1;i>=0&&found.length<count;i--){
    const e=game.events[i]!;
    if(e.recipient===null||e.recipient===faction)found.push({...e});
  }
  return found.reverse();
}

function playerView(game:Game,faction:FactionId,shared:boolean):PlayerView {
  if(!game.players.some(p=>p.id===faction)) throw new Error('Unknown faction');
  const k=game.knowledge[faction];
  const cells=shared?(cachedCells(game,k) as PlayerCell[]):buildCells(game,k,false);
  const fresh=new Set(k.freshEnemies);
  return {width:game.width,height:game.height,active:game.active,round:game.round,cells,
    ownCities:game.cities.filter(c=>c.owner===faction).map(c=>shared?sharedCopy(c):clonePlain(c)),
    ownUnits:game.units.filter(u=>u.owner===faction).map(u=>shared?sharedCopy(u):clonePlain(u)),
    enemies:k.sightings.map(s=>{
      const damage=knownDamageNow(k.seenDamage?.[s.id],s.kind,game.round);
      return damage>0?{...clonePlain(s),stale:!fresh.has(s.id),damageAtLeast:damage}:{...clonePlain(s),stale:!fresh.has(s.id)};
    }),
    events:lastEventsFor(game,faction,30),attacks:latestAttacksOn(game,faction)};
}
