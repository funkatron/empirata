import type { City, FactionId, Game, UnitType } from '../types.js';
import { requiredProductionTurns, STATS } from '../units.js';
import { getPlayerViewShared } from '../knowledge.js';
import { cityAt, directions, isCoastal, playable, terrainAt } from '../world.js';
import { dosShipMixChoice } from './dos-production.js';
import type { DosComputerGrade } from './classic-grades.js';
import { dosAiGradeBFlag } from './classic-grades.js';
import { classicRememberedArmyNearCity } from './classic-amphibious.js';
import { classicArmyReachableOnChart } from './classic-path.js';

const MAX_TRACKED_THREATS = 20;

const COUNTABLE: readonly UnitType[] = [
  'army',
  'fighter',
  'destroyer',
  'transport',
  'submarine',
  'cruiser',
  'carrier',
  'battleship',
];

/**
 * ALG-AI-002 `0x30EB` [D], block `ES:15DA`: living owned units per type
 * (cargo aboard ships still counts).
 */
export function classicLivingUnitCounts(game: Game, faction: FactionId): Record<UnitType, number> {
  const view = getPlayerViewShared(game, faction);
  const counts = Object.fromEntries(COUNTABLE.map(k => [k, 0])) as Record<UnitType, number>;
  for (const unit of view.ownUnits) counts[unit.kind] += 1;
  return counts;
}

/**
 * ALG-AI-002 `0x30EB` [D], block `ES:1810`: owned cities producing each type.
 * Not living units: a city adds one at its current type `E06`.
 */
export function classicProducerCounts(game: Game, faction: FactionId): Record<UnitType, number> {
  const counts = Object.fromEntries(COUNTABLE.map(k => [k, 0])) as Record<UnitType, number>;
  for (const city of game.cities) {
    if (city.owner === faction && city.production) counts[city.production] += 1;
  }
  return counts;
}

function chebyshev(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** `1E46:0D1F` [D]: true-map neighbours, rim skipped. Sea class (`6CD6`) versus the rest. */
export function classicCityNeighborCounts(game: Game, city: City): { land: number; sea: number } {
  let land = 0;
  let sea = 0;
  for (const d of directions) {
    const pos = { x: city.position.x + d.x, y: city.position.y + d.y };
    if (!playable(game, pos)) continue;
    if (terrainAt(game, pos) === 'sea') sea++;
    else land++;
  }
  return { land, sea };
}

/** `0x38F0` [D] is 0 when a neighbour is true glyph 3: land with no city and no unit. */
export function classicEmptyLandBeside(game: Game, city: City): boolean {
  for (const d of directions) {
    const pos = { x: city.position.x + d.x, y: city.position.y + d.y };
    if (!playable(game, pos) || terrainAt(game, pos) !== 'land') continue;
    if (cityAt(game, pos)) continue;
    if (game.units.some(u => u.position.x === pos.x && u.position.y === pos.y)) continue;
    return true;
  }
  return false;
}

/**
 * `0x383D` [D]: the player's own armies within 6 of the city, not aboard a
 * transport, with a `1A9E:004C` land path from the army to the city.
 */
export function classicOwnArmiesNear(game: Game, faction: FactionId, city: City): number {
  const view = getPlayerViewShared(game, faction);
  let n = 0;
  for (const u of view.ownUnits) {
    if (u.kind !== 'army' || u.aboard) continue;
    if (chebyshev(u.position, city.position) > 6) continue;
    if (classicArmyReachableOnChart(game, view, faction, u.position, city.position)) n++;
  }
  return n;
}

function ownedCityCount(game: Game, faction: FactionId): number {
  return game.cities.filter(c => c.owner === faction).length;
}

/** Empirata rejects sea units at inland cities; map DOS inland sealift to army here. */
export function legalizeClassicProductionForCity(game: Game, city: City, kind: UnitType): UnitType {
  if (STATS[kind].domain === 'sea' && !isCoastal(game, city.position)) return 'army';
  return kind;
}

/** Rank chart contacts for the ~20 tracked threat slots (fresh beats stale when capped). */
function trackedThreatRank(
  stale: boolean,
  position: { x: number; y: number },
  city: City,
): [number, number] {
  return [stale ? 1 : 0, chebyshev(position, city.position)];
}

/**
 * Chart contacts ranked for a 20-slot cap. `0x3ADC` does not read this list.
 * Its slots are the army ring at `player * 0x28 + 0xD02`.
 */
export function classicTrackedThreatLocations(game: Game, faction: FactionId, city: City) {
  const view = getPlayerViewShared(game, faction);
  const dedupe = new Map<string, { x: number; y: number; stale: boolean }>();
  for (const enemy of view.enemies) {
    const key = `${enemy.position.x},${enemy.position.y}`;
    const prev = dedupe.get(key);
    if (!prev || (prev.stale && !enemy.stale)) {
      dedupe.set(key, { ...enemy.position, stale: enemy.stale });
    }
  }
  return [...dedupe.values()]
    .sort((a, b) => {
      const ra = trackedThreatRank(a.stale, a, city);
      const rb = trackedThreatRank(b.stale, b, city);
      return ra[0] - rb[0] || ra[1] - rb[1];
    })
  .slice(0, MAX_TRACKED_THREATS)
    .map(({ x, y }) => ({ x, y }));
}

/**
 * `0x3ADC` [D]. Walks the 20-slot army ring from slot 0. A zero slot is skipped.
 * The first slot with a land path to this city (`1A9E:004C`, threat square toward
 * the city) forces production to army (`E06 = 0`). A charted ship or fighter
 * that was never stored in the ring does not.
 */
export function classicCityPathInvasionThreat(
  game: Game,
  faction: FactionId,
  city: City,
  _grade: DosComputerGrade,
): boolean {
  const ring = game.classicArmyRing?.[faction];
  if (!ring) return false;
  const view = getPlayerViewShared(game, faction);
  for (const slot of ring) {
    if (!slot) continue;
    if (classicArmyReachableOnChart(game, view, faction, slot, city.position)) return true;
  }
  return false;
}

/**
 * `0x393A` [D], reached when the city has no land neighbour (`8AC4 == 0`).
 * One city: a transport while none is alive (`15E0`), else an army.
 * More cities: an army city goes to the ship mix; any other type stays.
 */
export function classicEarlyProduction0x393A(
  living: Record<UnitType, number>,
  producers: Record<UnitType, number>,
  cityCount: number,
  current: UnitType,
  grade: DosComputerGrade,
): UnitType {
  if (cityCount <= 1) return living.transport === 0 ? 'transport' : 'army';
  if (current === 'army') return dosShipMixChoice(producers, grade);
  return current;
}

/**
 * `0x3B45` [D]. `pick` is the type it writes; `settled` is its return value.
 * When `settled` is false the caller runs the ship mix `0x39A9` instead.
 * Inland: a fighter while `3 * fighters < armies`; else an army when empty land
 * is beside the city, else a fighter. Coastal: an army when at most 2 own
 * armies are near and empty land is beside; else a fighter, settled only while
 * `cityCount / 2 > fighters`.
 */
export function classicFighterPressure0x3B45(
  living: Record<UnitType, number>,
  coastal: boolean,
  cityCount: number,
  emptyLandBeside: boolean,
  ownArmiesNear: number,
): { pick: UnitType; settled: boolean } {
  if (!coastal) {
    if (living.fighter * 3 < living.army) return { pick: 'fighter', settled: true };
    return { pick: emptyLandBeside ? 'army' : 'fighter', settled: true };
  }
  if (ownArmiesNear <= 2 && emptyLandBeside) return { pick: 'army', settled: true };
  return { pick: 'fighter', settled: Math.trunc(cityCount / 2) > living.fighter };
}

function playerProductionEfficiency(game: Game, faction: FactionId): number {
  const player = game.players.find(p => p.id === faction);
  if (!player) return 50;
  return player.productionEfficiency;
}

/**
 * `0x356A` [D]. A build that is not an army is replaced when a remembered army
 * can reach the city (`1E46:08E3`) and a fresh army would finish before the
 * current deadline. `6D8E + armyCost < 18F4` is remaining turns greater than
 * a first-cycle army on this city's clock. An army build is left alone, and
 * so is a build with no clock tick yet (`progress === 0`), which re-enters
 * the chooser instead.
 */
function classicInterruptForNearbyArmy(game: Game, faction: FactionId, city: City): boolean {
  if (city.production === null || city.production === 'army') return false;
  const efficiency = playerProductionEfficiency(game, faction);
  const required = requiredProductionTurns(city.production, city.firstCycle, efficiency);
  const remaining = required - city.progress;
  const armyCost = requiredProductionTurns('army', true, efficiency);
  if (remaining <= armyCost) return false;
  const view = getPlayerViewShared(game, faction);
  return classicRememberedArmyNearCity(game, view, faction, city.position);
}

/**
 * ALG-AI-002 `0x3490` [D], traced in agents/production-tree-3490-trace-2026-12-18.md.
 * A city decides only when it has no type or has just finished a unit; the
 * `0x356A` army interrupt runs every turn. A fresh decision starts from an army.
 * Counts are producers (`1810`) except where DOS reads living units (`15DA`).
 */
export function chooseClassicCityProduction(
  game: Game,
  faction: FactionId,
  city: City,
  grade: DosComputerGrade,
): UnitType {
  const type = city.production;
  if (type !== null && type !== 'army' && classicInterruptForNearbyArmy(game, faction, city)) return 'army';
  if (type !== null && city.progress > 0) return type;
  const gradeB = dosAiGradeBFlag(grade) === 1;
  const producers = classicProducerCounts(game, faction);
  const living = classicLivingUnitCounts(game, faction);
  const cities = ownedCityCount(game, faction);
  const { land, sea } = classicCityNeighborCounts(game, city);
  // `0x3790`: a coastal city with more than one city adds a transport when no city builds one.
  const tail = (pick: UnitType): UnitType => {
    if (sea > 0 && producers.transport === 0 && cities > 1) return 'transport';
    return pick;
  };
  // `0x3736`
  const decide = (): UnitType => {
    if (land === 0) return classicEarlyProduction0x393A(living, producers, cities, 'army', grade);
    if (gradeB && producers.transport > producers.army) return 'army';
    if (classicCityPathInvasionThreat(game, faction, city, grade)) return tail('army');
    const pressure = classicFighterPressure0x3B45(
      living,
      sea > 0,
      cities,
      classicEmptyLandBeside(game, city),
      sea > 0 ? classicOwnArmiesNear(game, faction, city) : 0,
    );
    if (pressure.settled) return tail(pressure.pick);
    return tail(dosShipMixChoice(producers, grade));
  };
  if (type === null) return decide();
  if (land === 0) return classicEarlyProduction0x393A(living, producers, cities, type, grade);
  if (gradeB && type !== 'army' && type !== 'fighter' && producers.army < producers.transport) return 'army';
  if (type === 'fighter') {
    if (gradeB) {
      if (producers.army === 0 && living.fighter !== 0) return 'army';
      if (producers.transport > producers.army) return 'army';
      return tail(type);
    }
    if (living.fighter !== 0 && cities === 1) return decide();
    return tail(type);
  }
  if (type !== 'army') return type;
  if (gradeB && sea > 0 && producers.transport === 0 && producers.army > 1) return 'transport';
  if (classicOwnArmiesNear(game, faction, city) <= 5) return type;
  if (!classicEmptyLandBeside(game, city)) return decide();
  if (producers.army > 1) return decide();
  return type;
}
