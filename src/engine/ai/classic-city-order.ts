import type { Coord, FactionId, Game, PlayerView, Unit } from '../types.js';
import type { DosComputerGrade } from './classic-grades.js';
import { classicChartPathCost, classicRouteStep } from './classic-path.js';
import { classicCityTallyOf } from './classic-tally.js';
import { getPlayerViewShared } from '../knowledge.js';
import { directions, index, playable } from '../world.js';

/** Initial best word in `0x1DC3C`. */
export const CLASSIC_CITY_ORDER_BEST = 0x2710;

function chebyshev(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

function chartedSea(view: PlayerView, pos: Coord): boolean {
  if (pos.x < 0 || pos.y < 0 || pos.x >= view.width || pos.y >= view.height) return false;
  const cell = view.cells[pos.y * view.width + pos.x];
  return cell?.terrain === 'sea';
}

/** `1E46:0CBA`: a charted sea square beside the city. */
export function classicChartedSeaBeside(view: PlayerView, city: Coord): boolean {
  for (const direction of directions) {
    if (chartedSea(view, { x: city.x + direction.x, y: city.y + direction.y })) return true;
  }
  return false;
}

/**
 * `0x41C0` [D]. Status 1 (drop) when the ship is under 2 away, or the city is
 * its own and still more than 10 away. Any other non-neutral city is kept.
 */
export function classicCityOrderKeeps(ship: Unit, city: Coord, owner: FactionId | null): boolean {
  const away = chebyshev(ship.position, city);
  if (away < 2) return false;
  if (owner === ship.owner && away > 10) return false;
  return true;
}

/**
 * Length of `1A9E:006C` to the city. An enemy city square is not enterable
 * here, so a charted sea square beside it stands in and the length gains the
 * last step onto the city. A zero-length path does not count.
 */
function cityPathLength(
  game: Game,
  ship: Unit,
  city: Coord,
  grade: DosComputerGrade,
  view: PlayerView,
): number | null {
  const direct = classicChartPathCost(game, ship, city, grade);
  if (direct !== null && direct > 0) return direct;
  let best: number | null = null;
  for (const direction of directions) {
    const sea = { x: city.x + direction.x, y: city.y + direction.y };
    if (!chartedSea(view, sea)) continue;
    const cost = classicChartPathCost(game, ship, sea, grade);
    if (cost === null) continue;
    const via = cost + 1;
    if (best === null || via < best) best = via;
  }
  if (best === null || best === 0) return null;
  return best;
}

/**
 * `0x1DC3C` [D]. Cities from the last toward the first. A known non-neutral
 * city whose tally is nonzero, with a charted sea neighbor, replaces the
 * order when its Chebyshev distance is strictly inside the best and its sea
 * path is no longer than that best. The best then becomes the path length
 * minus 1. A city this player has always owned stays at tally 0.
 */
export function classicShipCityOrder(
  game: Game,
  ship: Unit,
  grade: DosComputerGrade,
): { position: Coord; owner: FactionId } | null {
  const view = getPlayerViewShared(game, ship.owner);
  let best = CLASSIC_CITY_ORDER_BEST;
  let chosen: { position: Coord; owner: FactionId } | null = null;
  for (let i = game.cities.length - 1; i >= 0; i--) {
    const city = game.cities[i]!;
    if (!playable(game, city.position)) continue;
    const cell = view.cells[index(game, city.position)];
    const known = cell?.city;
    if (!known || known.owner === null) continue;
    if (classicCityTallyOf(game, ship.owner, city.id) === 0) continue;
    const away = chebyshev(ship.position, city.position);
    if (away >= best) continue;
    if (!classicChartedSeaBeside(view, city.position)) continue;
    const path = cityPathLength(game, ship, city.position, grade, view);
    if (path === null || path > best) continue;
    best = path - 1;
    chosen = {
      position: { x: city.position.x, y: city.position.y },
      owner: known.owner,
    };
  }
  return chosen;
}

/** One step toward the city. A blocked city square uses the nearest charted sea beside it. */
export function classicCitySailStep(
  game: Game,
  ship: Unit,
  city: Coord,
  grade: DosComputerGrade,
): Coord | null {
  const direct = classicRouteStep(game, ship, city, grade);
  if (direct) return direct;
  const view = getPlayerViewShared(game, ship.owner);
  let best: { cost: number; pos: Coord } | null = null;
  for (const direction of directions) {
    const sea = { x: city.x + direction.x, y: city.y + direction.y };
    if (!chartedSea(view, sea)) continue;
    if (sea.x === ship.position.x && sea.y === ship.position.y) continue;
    const cost = classicChartPathCost(game, ship, sea, grade);
    if (cost === null || cost === 0) continue;
    if (best && cost >= best.cost) continue;
    best = { cost, pos: sea };
  }
  if (!best) return null;
  return classicRouteStep(game, ship, best.pos, grade);
}
