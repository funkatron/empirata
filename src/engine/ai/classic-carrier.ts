import type { Coord, FactionId, Game, Unit } from '../types.js';
import type { DosComputerGrade } from './classic-grades.js';
import { dosAiModeFlags } from './classic-grades.js';
import { classicShipHunt } from './classic-hunt.js';
import { classicCityOrderKeeps, classicShipCityOrder } from './classic-city-order.js';
import { CLASSIC_ESCORT_ASSIGN_DISTANCE, classicStationWindowGoal } from './classic-escort.js';
import { getPlayerViewShared } from '../knowledge.js';
import { index, playable } from '../world.js';
import { classicCityTallyOf } from './classic-tally.js';

/** `0x1D39F` pushes this radius. The window is `(2n+1)²`. */
export const CLASSIC_CARRIER_STATION_RADIUS = 10;

/**
 * DOS `180C` on a carrier. Absent means the spawn value `-1`.
 * A homed fighter increments it (`-1` becomes `0`).
 */
export function classicCarrierLink(unit: Unit): number {
  if (unit.classicCarrierLink === undefined) return -1;
  return unit.classicCarrierLink;
}

function chebyshev(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/**
 * `0x4152` keeps order `0xA` when the goal's chart byte is 0 or 2.
 * Empirata does not store that byte. Uncharted stands in for 0. Charted sea
 * with no city stands in for 2. A city or land chart sends the carrier back
 * to reissue.
 */
export function classicStationChartKeepsGoing(game: Game, faction: FactionId, destination: Coord): boolean {
  if (!playable(game, destination)) return false;
  const view = getPlayerViewShared(game, faction);
  const cell = view.cells[index(game, destination)];
  if (!cell || cell.terrain === null) return true;
  if (cell.city) return false;
  return cell.terrain === 'sea';
}

/**
 * Grade 2 sets `62EA` (`62E8[1]`). While `180C` is negative, dispatch clears
 * every carrier order except byte 5 (Load) before the order runs.
 */
/**
 * `0x40E4` [D]. Order 9 stays while any city with a nonzero tally is within
 * Chebyshev 6 of `24A` (the station square). Own cities stay at tally 0.
 * Cities run from the high index down. No such city returns status 1.
 */
export function classicOrder9Holds(game: Game, carrier: Unit, station: Coord): boolean {
  for (let i = game.cities.length - 1; i >= 0; i--) {
    const city = game.cities[i]!;
    if (classicCityTallyOf(game, carrier.owner, city.id) === 0) continue;
    if (chebyshev(city.position, station) <= 6) return true;
  }
  return false;
}

export function classicGrade2CarrierClearsOrder(unit: Unit, grade: DosComputerGrade): boolean {
  if (unit.kind !== 'carrier' || unit.aboard) return false;
  if (dosAiModeFlags(grade)[1] === 0) return false;
  if (classicCarrierLink(unit) >= 0) return false;
  return unit.order.kind !== 'load-ship';
}

/**
 * Nearest own city whose production word `E06` is 1 (fighter). The walk is
 * from the last city toward the first. Only a strictly smaller Chebyshev
 * distance replaces the choice, so a tie keeps the later city. No city, or a
 * best distance of 10 or less, skips the probe.
 */
export function classicCarrierFighterCity(
  game: Game,
  carrier: Unit,
): Coord | null {
  let best = CLASSIC_ESCORT_ASSIGN_DISTANCE;
  let chosen: Coord | null = null;
  for (let i = game.cities.length - 1; i >= 0; i--) {
    const city = game.cities[i]!;
    if (city.owner !== carrier.owner || city.production !== 'fighter') continue;
    const away = chebyshev(city.position, carrier.position);
    if (away >= best) continue;
    best = away;
    chosen = { x: city.position.x, y: city.position.y };
  }
  if (!chosen || best <= CLASSIC_CARRIER_STATION_RADIUS) return null;
  return chosen;
}

export type ClassicCarrierReissue = {
  game: Game;
  destination: Coord | null;
  /** `station` is order `0xA`. `city` is order `0xB`. */
  order: 'station' | 'city' | null;
};

/**
 * Carrier reissue `0x1D29E` after the grade-2 escort call.
 * `180C < 0`: probe `n=10` around the fighter city when it is farther than 10.
 * A miss, or `180C >= 0`, tries the ship hunt `0x1DE2A`. Either hit is order
 * `0xA`. Both missing calls `0x1DC3C`, which writes order `0xB`.
 */
export function classicCarrierReissue(
  game: Game,
  carrier: Unit,
  grade: DosComputerGrade,
): ClassicCarrierReissue {
  let cursor = game;
  if (classicCarrierLink(carrier) < 0) {
    const city = classicCarrierFighterCity(cursor, carrier);
    if (city) {
      const probed = classicStationWindowGoal(cursor, carrier, city, grade, CLASSIC_CARRIER_STATION_RADIUS);
      cursor = probed.game;
      if (probed.goal) return { game: cursor, destination: probed.goal, order: 'station' };
    }
  }
  const hunted = classicShipHunt(cursor, carrier, grade);
  if (hunted) return { game: cursor, destination: { x: hunted.x, y: hunted.y }, order: 'station' };
  const city = classicShipCityOrder(cursor, carrier, grade);
  if (city && classicCityOrderKeeps(carrier, city.position, city.owner)) {
    return { game: cursor, destination: city.position, order: 'city' };
  }
  return { game: cursor, destination: null, order: null };
}
