import { classicRememberArmyLocation } from './ai/classic-army-ring.js';
import { classicRememberHuntSighting } from './ai/classic-hunt-memory.js';
import { classicMarkForeignChart, classicSeedLegacyCityTally } from './ai/classic-tally.js';
import { isClassicDosPolicy, resolveAiPolicy } from './ai/policy.js';
import { report, unitRef } from './reports.js';
import { clonePlain } from './clone.js';
import type { City, CityIntel, Coord, FactionId, Game, Knowledge, PlayerCell, PlayerView, Terrain, Unit } from './types.js';
import { directions, index, inMap } from './world.js';
import { STATS } from './units.js';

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
const ALL_KINDS=['army','fighter','destroyer','transport','submarine','cruiser','carrier','battleship'] as const;
/** Which coverage class a target kind falls in; derived from `canDetect` so the two cannot drift. */
const TARGET_FLAG=Object.fromEntries(ALL_KINDS.map(kind=>[kind,
  kind==='submarine'?SEES_SUBMARINE:kind==='army'||kind==='fighter'?SEES_ARMY_OR_FIGHTER:SEES_SURFACE])) as Record<Unit['kind'],number>;
const OBSERVER_FLAGS=Object.fromEntries((['city',...ALL_KINDS] as const).map(observer=>[observer,
  ALL_KINDS.reduce((flags,target)=>canDetect(observer,target)?flags|TARGET_FLAG[target]:flags,0)])) as Record<Unit['kind']|'city',number>;

export function emptyKnowledge(game:Game): Knowledge {
  return {terrain:Array.from({length:game.tiles.length},()=>null),visible:[], sightings:[],freshEnemies:[],cities:{}};
}
/** Knowledge is an independent snapshot, never a live alias of the omniscient state. */
export function updateKnowledge(game:Game, faction:FactionId): void {
  const trackCityTally=isClassicDosPolicy(resolveAiPolicy(game));
  if(trackCityTally) classicSeedLegacyCityTally(game, faction);
  const k=game.knowledge[faction];
  const visible=new Set<number>();
  // Terrain sight and target detection differ: submarines do not detect armies
  // or adjacent fighters. Cities, destroyers and cruisers detect submarines
  // (Interstel manual pp. 22–24, 26). `canDetect` gives three coverage classes, so each
  // seen cell carries three flags instead of one set per target kind.
  const coverage=new Uint8Array(game.tiles.length);
  const cover=(position:Coord,flags:number):void=>{
    for(const d of SIGHT_OFFSETS){
      const q={x:position.x+d.x,y:position.y+d.y};
      if(!inMap(game,q))continue;
      const cell=index(game,q);
      if(!coverage[cell])visible.add(cell);
      coverage[cell]=coverage[cell]!|flags;
    }
  };
  for(const c of game.cities)if(c.owner===faction)cover(c.position,OBSERVER_FLAGS.city);
  for(const u of game.units)if(u.owner===faction&&!u.aboard)cover(u.position,OBSERVER_FLAGS[u.kind]);
  const detected=(kind:Unit['kind'],cell:number)=>(coverage[cell]!&TARGET_FLAG[kind])!==0;
  const freshEnemies=new Set<string>();
  const previousSightings=new Map(k.sightings.map(s=>[s.id,s]));
  const cityByCell=citiesByCell(game);
  const firstForeignCities: Coord[]=[];
  for(const i of visible) {
    k.terrain[i]=game.tiles[i] ?? null;
    const pos={x:i%game.width,y:Math.floor(i/game.width)};
    const city=cityByCell.get(i);
    if(city){
      const known=k.cities[city.id];
      const isOwned=city.owner===faction;
      const spyPresent=game.units.some(u=>u.owner===faction&&u.kind==='fighter'&&!u.aboard&&
        Math.max(Math.abs(u.position.x-pos.x),Math.abs(u.position.y-pos.y))<=1);
      const revealProduction=isOwned||spyPresent;
      const intel:CityIntel={id:city.id,owner:city.owner,
        production:revealProduction?city.production:(known?.production??null),
        productionKnown:revealProduction||(known?.productionKnown??false)};
      k.cities[city.id]=intel;
      if(trackCityTally && city.owner!==faction && classicMarkForeignChart(game, faction, city.id)) {
        firstForeignCities.push({...city.position});
      }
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
  k.visible=Array.from(visible).sort((a,b)=>a-b);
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
  const freshSets:Partial<Record<string,Set<string>>>={};
  for(const unit of game.units){
    if(unit.aboard||!wakesOnContact(unit.order.kind))continue;
    const knowledge=game.knowledge[unit.owner];
    const fresh=freshSets[unit.owner]??=new Set(knowledge.freshEnemies);
    if(!knowledge.sightings.some(s=>fresh.has(s.id)&&
      Math.max(Math.abs(s.position.x-unit.position.x),Math.abs(s.position.y-unit.position.y))<=1))continue;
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
  const intel=new Map<string,CityIntel>();
  for(const id in k.cities) intel.set(id,{...k.cities[id]!});
  cellCache.set(k,{cells,width:game.width,cities:game.cities,cityCount:game.cities.length,
    terrain:k.terrain.slice(),visible:k.visible.slice(),intel});
  return cells;
}

/** `buildCells(game,k,true)`, reusing the cells of `old` whose terrain and visibility did not change. */
function patchCells(game:Game,k:Knowledge,old:CellCache):PlayerCell[] {
  const visible=new Set(k.visible);
  const cityByCell=citiesByCell(game);
  const cells=new Array<PlayerCell>(k.terrain.length);
  for(let i=0;i<cells.length;i++){
    const terrain=k.terrain[i]!,was=old.cells[i]!,seen=visible.has(i);
    if(terrain===old.terrain[i]&&seen===was.visible){cells[i]=was;continue;}
    const actual=cityByCell.get(i);
    const intel=actual?(k.cities[actual.id]??null):null;
    cells[i]=Object.freeze({terrain,visible:seen,city:terrain===null?null:(intel?Object.freeze({...intel}):null)});
  }
  return cells;
}

/** The sole reader contract for player UI and future AI. Returns fresh, mutable cells. */
export function getPlayerView(game:Game,faction:FactionId):PlayerView {
  return playerView(game,faction,false);
}

/**
 * Same view, but `cells` is a shared, frozen grid reused while the faction's knowledge is
 * unchanged. For engine AI readers that never mutate the view (classic executor helpers).
 */
export function getPlayerViewShared(game:Game,faction:FactionId):PlayerView {
  return playerView(game,faction,true);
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
    ownCities:game.cities.filter(c=>c.owner===faction).map(c=>clonePlain(c)),
    ownUnits:game.units.filter(u=>u.owner===faction).map(u=>clonePlain(u)),
    enemies:k.sightings.map(s=>{
      const damage=knownDamageNow(k.seenDamage?.[s.id],s.kind,game.round);
      return damage>0?{...clonePlain(s),stale:!fresh.has(s.id),damageAtLeast:damage}:{...clonePlain(s),stale:!fresh.has(s.id)};
    }),
    events:lastEventsFor(game,faction,30)};
}
