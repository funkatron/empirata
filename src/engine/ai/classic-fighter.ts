import type { Coord, Game, Unit } from '../types.js';
import type { DosComputerGrade } from './classic-grades.js';
import { dosAiModeFlags } from './classic-grades.js';
import { classicCarrierLink } from './classic-carrier.js';
import { classicShipReissues } from './classic-escort.js';
import { nextRandom15 } from '../rng.js';
import { STATS } from '../units.js';

/**
 * DOS `180C` on a fighter names its carrier. Empirata stores that unit's id.
 * Absent means the word is still `-1`.
 */
export function classicFighterHomed(fighter: Unit): boolean {
  return typeof fighter.classicHomeCarrierId === 'string' && fighter.classicHomeCarrierId.length > 0;
}

function chebyshev(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** `(distance − 1) / 5 + 1` added to the Chebyshev distance. Division truncates toward 0. */
function paddedDistance(distance: number): number {
  return distance + Math.trunc((distance - 1) / 5) + 1;
}

function wrapIndex(index: number, count: number): number {
  const mod = index % count;
  if (mod < 0) return mod + count;
  return mod;
}

function remainingHp(unit: Unit): number {
  return STATS[unit.kind].hitPoints - unit.damage;
}

function adjustCarrierCount(carrier: Unit, delta: number): void {
  const next = classicCarrierLink(carrier) + delta;
  if (next < 0) delete carrier.classicCarrierLink;
  else carrier.classicCarrierLink = next;
}

function dropHome(game: Game, fighter: Unit): void {
  const id = fighter.classicHomeCarrierId;
  if (!id) return;
  const previous = game.units.find(unit => unit.id === id);
  if (previous) adjustCarrierCount(previous, -1);
  delete fighter.classicHomeCarrierId;
}

function clearHomeWithoutDecrement(fighter: Unit): void {
  delete fighter.classicHomeCarrierId;
}

function acceptHome(game: Game, fighter: Unit, carrier: Unit): void {
  if (classicFighterHomed(fighter)) {
    const previousId = fighter.classicHomeCarrierId;
    const previous = previousId ? game.units.find(unit => unit.id === previousId) : undefined;
    if (previous) adjustCarrierCount(previous, -1);
  }
  adjustCarrierCount(carrier, 1);
  fighter.classicHomeCarrierId = carrier.id;
  delete fighter.classicFighterCityOrder;
}

function carrierOrderByte(unit: Unit): number {
  if (unit.order.kind === 'go-home') return 8;
  if (unit.classicStationOrder && unit.order.kind === 'sentry') return 9;
  if (unit.classicWander) return 3;
  if (unit.order.kind === 'none') return 0;
  return 0;
}

/**
 * Order 6 dispatch `0x3F9A` [D]. Status 0 (keep) only when `24A` is an own
 * carrier, on the map, off this square, and within remaining fuel.
 */
export function classicFighterOrder6Holds(game: Game, fighter: Unit): boolean {
  const id = fighter.classicHomeCarrierId;
  if (!id) return false;
  const carrier = game.units.find(unit => unit.id === id);
  if (!carrier || carrier.aboard) return false;
  if (carrier.owner !== fighter.owner || carrier.kind !== 'carrier') return false;
  if (carrier.position.x === fighter.position.x && carrier.position.y === fighter.position.y) return false;
  return chebyshev(fighter.position, carrier.position) <= (fighter.fuel ?? 0);
}

/**
 * Order 7 dispatch for a fighter, the fuel half of `0x400E` [D].
 * At the city, or farther than the fuel that remains, the order ends.
 */
export function classicFighterOrder7Holds(fighter: Unit): boolean {
  if (fighter.order.kind !== 'move-to') return false;
  const away = chebyshev(fighter.position, fighter.order.destination);
  if (away < 1) return false;
  return away <= (fighter.fuel ?? 0);
}

/**
 * Order 4 and order 5 for a fighter (`0x400E`): stay on the remembered square
 * while it is not the fighter's square and the Chebyshev distance is within
 * the remaining fuel.
 */
export function classicFighterListOrderHolds(fighter: Unit): boolean {
  if (!fighter.classicFighterListOrder || fighter.order.kind !== 'move-to') return false;
  const away = chebyshev(fighter.position, fighter.order.destination);
  if (away === 0) return false;
  return away <= (fighter.fuel ?? 0);
}

/**
 * Order 3 dispatch `0x3F64` for a fighter [D] (`0x3F65`–`0x3F93`): when the fuel is at or
 * below 14 (homed, `180C >= 0`) or 10 (not homed), return status 1 without the random
 * turn, so the activation goes to the type reissue (`0x4462` → `0x1F7B8`).
 */
export function classicFighterWanderLowFuel(unit: Unit): boolean {
  if (unit.kind !== 'fighter' || unit.aboard) return false;
  const threshold = unit.classicHomeCarrierId ? 14 : 10;
  return (unit.fuel ?? 0) <= threshold;
}

/**
 * A fighter activation runs `0x1F7B8` when its order has ended.
 * Order 3 with the heading still on the map stays a wander, unless the fuel is low (`0x3F64`).
 * Order 6 and order 7 are handled every activation so the dispatch can reissue.
 */
export function classicFighterHandledThisActivation(game: Game, unit: Unit): boolean {
  if (unit.kind !== 'fighter' || unit.aboard) return false;
  if (unit.classicFighterListOrder && unit.order.kind === 'move-to') return true;
  if (unit.classicHomeCarrierId && unit.order.kind === 'move-to' && !unit.classicFighterCityOrder) return true;
  if (unit.classicFighterCityOrder && unit.order.kind === 'move-to') return true;
  if (unit.classicWander && !classicShipReissues(game, unit) && !classicFighterWanderLowFuel(unit)) return false;
  if (unit.order.kind === 'none' || unit.order.kind === 'random') return true;
  if (unit.classicWander) return true;
  return false;
}

/** Order byte still in force when tasking starts. Order 3 is the wander heading. */
export function classicFighterEnteringOrder(unit: Unit): number {
  if (unit.classicHomeCarrierId && unit.order.kind === 'move-to' && !unit.classicFighterCityOrder) return 6;
  if (unit.classicFighterCityOrder && unit.order.kind === 'move-to') return 7;
  if (unit.classicWander) return 3;
  return 0;
}

type HomeHit = { game: Game; carrier: Unit | null };

/**
 * `0x1FB92` [D]. Flag nonzero and already homed: stay, or drop, and do not search.
 * Otherwise scan carriers from `rand() %` unit count. Flag nonzero applies the
 * grade-2 refusals (order 8, and `180C` above remaining HP).
 */
function classicFighterHomeCall(
  game: Game,
  fighter: Unit,
  grade: DosComputerGrade,
  radius: number,
  flagged: boolean,
): HomeHit {
  if (flagged && classicFighterHomed(fighter)) {
    const id = fighter.classicHomeCarrierId;
    const carrier = id ? game.units.find(unit => unit.id === id) : undefined;
    if (!carrier || carrier.aboard || carrierOrderByte(carrier) === 8) {
      clearHomeWithoutDecrement(fighter);
      return { game, carrier: null };
    }
    const away = chebyshev(fighter.position, carrier.position);
    if ((fighter.fuel ?? 0) < paddedDistance(away)) {
      dropHome(game, fighter);
      return { game, carrier: null };
    }
    return { game, carrier };
  }
  const units = game.units;
  if (!units.length) return { game, carrier: null };
  const draw = nextRandom15(game.rng);
  const cursor: Game = { ...game, rng: draw.next };
  const fuel = fighter.fuel ?? 0;
  const homed = classicFighterHomed(fighter);
  const requireStation = fuel !== radius && homed;
  const gradeChecks = flagged;
  const first = draw.value % units.length;
  for (let n = 0; n < units.length; n++) {
    const carrier = units[wrapIndex(first + n, units.length)]!;
    if (carrier.kind !== 'carrier' || carrier.aboard || carrier.owner !== fighter.owner) continue;
    if (carrier.position.x === fighter.position.x && carrier.position.y === fighter.position.y) continue;
    if (requireStation && carrierOrderByte(carrier) !== 9) continue;
    const away = chebyshev(fighter.position, carrier.position);
    let needed = away;
    if (dosAiModeFlags(grade)[2] !== 0) needed = paddedDistance(away);
    if (fuel < needed) continue;
    if (gradeChecks && carrierOrderByte(carrier) === 8) continue;
    if (gradeChecks && classicCarrierLink(carrier) > remainingHp(carrier)) continue;
    acceptHome(cursor, fighter, carrier);
    return { game: cursor, carrier };
  }
  return { game: cursor, carrier: null };
}

/**
 * `0x1FA10` [D]. Random start, random step, first own city the fuel can reach.
 * A full tank (`163C == 20`) skips a city at distance 5 or less.
 * A hit is order 7 and clears the home, decrement included.
 */
function classicFighterCityHeading(game: Game, fighter: Unit): { game: Game; destination: Coord | null } {
  const cities = game.cities;
  if (!cities.length) return { game, destination: null };
  const startDraw = nextRandom15(game.rng);
  let cursor: Game = { ...game, rng: startDraw.next };
  const stepDraw = nextRandom15(cursor.rng);
  cursor = { ...cursor, rng: stepDraw.next };
  const fuel = fighter.fuel ?? 0;
  const fullTank = fuel === 20;
  const step = stepDraw.value % 2 === 0 ? -1 : 1;
  const start = startDraw.value % cities.length;
  for (let n = 0; n < cities.length; n++) {
    const city = cities[wrapIndex(start + step * n, cities.length)]!;
    if (city.owner !== fighter.owner) continue;
    if (city.position.x === fighter.position.x && city.position.y === fighter.position.y) continue;
    const away = chebyshev(fighter.position, city.position);
    if (fuel < away) continue;
    if (fullTank && away <= 5) continue;
    dropHome(cursor, fighter);
    delete fighter.classicFighterCityOrder;
    return { game: cursor, destination: { x: city.position.x, y: city.position.y } };
  }
  return { game: cursor, destination: null };
}

export type ClassicFighterTask =
  | { kind: 'home'; game: Game; carrierId: string; destination: Coord }
  | { kind: 'city'; game: Game; destination: Coord }
  | { kind: 'list'; game: Game; destination: Coord }
  | { kind: 'wander'; game: Game };

function wander(game: Game, fighter: Unit): ClassicFighterTask {
  delete fighter.classicFighterCityOrder;
  delete fighter.classicFighterListOrder;
  return { kind: 'wander', game };
}

/**
 * `0x1F94E` over the 20-word army ring at `player*0x28+0xD02`. The 10-slot list
 * at `+0x78` has no gameplay writer, so that probe misses. The first nonzero
 * slot whose Chebyshev distance is within `91B4` is the hit. A greater distance
 * is skipped.
 */
function rememberedArmyWithin(game: Game, fighter: Unit, radius: number): Coord | null {
  const slots = game.classicArmyRing?.[fighter.owner];
  if (!slots) return null;
  for (const slot of slots) {
    if (!slot) continue;
    if (chebyshev(fighter.position, slot) > radius) continue;
    return { x: slot.x, y: slot.y };
  }
  return null;
}

function listTask(game: Game, fighter: Unit, destination: Coord): ClassicFighterTask {
  delete fighter.classicFighterCityOrder;
  fighter.classicFighterListOrder = true;
  return { kind: 'list', game, destination };
}

/**
 * Fighter tasking `0x1F7B8` [D]. Fuel of 20 or more halves the radius, subtracts
 * 4 when the fighter is already homed, then misses the empty 10-slot list.
 * `rand() % 3`: remainder 2 writes order 3; remainder 0 walks the army ring and
 * returns on a hit; remainder 1 goes to the carrier section. Fuel under 20 skips
 * the draw and both lists. When the carrier section misses, the retry word is
 * set and the army ring is walked once without another draw.
 */
export function classicFighterTask(
  game: Game,
  fighter: Unit,
  grade: DosComputerGrade,
  orderByte: number,
): ClassicFighterTask {
  delete fighter.classicFighterListOrder;
  const fuel = fighter.fuel ?? 0;
  let cursor = game;
  let radius = fuel;
  if (fuel >= 20) {
    radius = Math.floor(fuel / 2);
    if (classicFighterHomed(fighter)) radius -= 4;
    const draw = nextRandom15(cursor.rng);
    cursor = { ...cursor, rng: draw.next };
    const remainder = draw.value % 3;
    if (remainder === 2) return wander(cursor, fighter);
    if (remainder === 0) {
      const hit = rememberedArmyWithin(cursor, fighter, radius);
      if (hit) return listTask(cursor, fighter, hit);
    }
  }
  if (dosAiModeFlags(grade)[2] !== 0 && orderByte === 3) {
    const threshold = classicFighterHomed(fighter) ? 14 : 12;
    if (threshold < radius) return wander(cursor, fighter);
  }
  const grade2 = dosAiModeFlags(grade)[1] !== 0;
  if (grade2) {
    const first = classicFighterHomeCall(cursor, fighter, grade, radius, true);
    cursor = first.game;
    if (first.carrier) {
      return {
        kind: 'home',
        game: cursor,
        carrierId: first.carrier.id,
        destination: { x: first.carrier.position.x, y: first.carrier.position.y },
      };
    }
  }
  const city = classicFighterCityHeading(cursor, fighter);
  cursor = city.game;
  if (city.destination) return { kind: 'city', game: cursor, destination: city.destination };
  const second = classicFighterHomeCall(cursor, fighter, grade, radius, false);
  cursor = second.game;
  if (second.carrier) {
    return {
      kind: 'home',
      game: cursor,
      carrierId: second.carrier.id,
      destination: { x: second.carrier.position.x, y: second.carrier.position.y },
    };
  }
  const retry = rememberedArmyWithin(cursor, fighter, radius);
  if (retry) return listTask(cursor, fighter, retry);
  return wander(cursor, fighter);
}
