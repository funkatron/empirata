import type { Coord, FactionId, Game, PlayerView, Unit } from '../types.js';
import type { DosComputerGrade } from './classic-grades.js';
import { classicArmyReachableOnChart, classicChartPathCosts, classicRouteStep } from './classic-path.js';
import { classicLandPathSteps } from './classic-army.js';
import { classicKnownHostileCityTiles } from './classic-move.js';
import { cityAt, directions, isCoastal, playable, terrainAt } from '../world.js';
import { nextRandom15 } from '../rng.js';
import { dosAiModeFlags } from './classic-grades.js';
import { classicWanderHeadingRoll } from './classic-order-tick.js';
import {
  classicCityTallyOf,
  classicCommitTransportCityTally,
  classicPlayerCombat,
  classicTransportCityTallyCap,
} from './classic-tally.js';

function chebyshev(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** Objectives visible on the chart that no friendly army can reach over land (same intel as `0x3ADC`). */
export function classicOffshoreObjectives(game: Game, view: PlayerView, faction: FactionId): Coord[] {
  const hostile = classicKnownHostileCityTiles(view);
  const armies = game.units.filter(u => u.owner === faction && u.kind === 'army' && !u.aboard);
  if (!armies.length) return hostile;
  return hostile.filter(
    city =>
      !armies.some(army => classicArmyReachableOnChart(game, view, faction, army.position, city)),
  );
}

function classicChartedBeach(view: PlayerView, pos: Coord): boolean {
  const cell = view.cells[pos.y * view.width + pos.x];
  if (cell?.terrain !== 'land') return false;
  if (cell.city) return false;
  if (view.enemies.some(e => !e.stale && e.position.x === pos.x && e.position.y === pos.y)) return false;
  if (view.ownUnits.some(u => !u.aboard && u.position.x === pos.x && u.position.y === pos.y)) return false;
  return true;
}

/** Nearest offshore objective from a transport (charted cities only). */
export function classicTransportObjective(
  game: Game,
  view: PlayerView,
  faction: FactionId,
  ship: Unit,
): Coord | null {
  const goals = classicOffshoreObjectives(game, view, faction);
  if (!goals.length) return null;
  goals.sort(
    (a, b) =>
      chebyshev(a, ship.position) - chebyshev(b, ship.position) || a.x - b.x || a.y - b.y,
  );
  return goals[0] ?? null;
}

function seaApproachesForLand(view: PlayerView, land: Coord): Coord[] {
  const out: Coord[] = [];
  for (const d of directions) {
    const sea = { x: land.x + d.x, y: land.y + d.y };
    const cell = view.cells[sea.y * view.width + sea.x];
    if (cell?.terrain === 'sea') out.push(sea);
  }
  return out;
}

/** Sea tile to approach an offshore objective, preferring charted water near charted beaches. */
export function classicSealiftApproachTile(
  view: PlayerView,
  ship: Unit,
  objective: Coord,
): Coord {
  const beaches: Coord[] = [];
  for (const d of directions) {
    const land = { x: objective.x + d.x, y: objective.y + d.y };
    if (!classicChartedBeach(view, land)) continue;
    for (const sea of seaApproachesForLand(view, land)) beaches.push(sea);
  }
  const candidates = beaches.length ? beaches : seaApproachesForLand(view, objective);
  if (!candidates.length) return objective;
  candidates.sort(
    (a, b) =>
      chebyshev(a, ship.position) - chebyshev(b, ship.position) || a.x - b.x || a.y - b.y,
  );
  return candidates[0]!;
}

export function classicTransportSeaStep(
  game: Game,
  view: PlayerView,
  faction: FactionId,
  ship: Unit,
  grade: DosComputerGrade,
  objective: Coord,
): Coord | null {
  const target = classicSealiftApproachTile(view, ship, objective);
  if (terrainAt(game, ship.position) === 'sea' && chebyshev(ship.position, target) <= 1) return null;
  return classicRouteStep(game, ship, target, grade);
}

export type ClassicLandingChoice =
  | { kind: 'disembark'; armyId: string; to: Coord }
  | { kind: 'step'; to: Coord };

/** Land one army on a charted beach beside the transport, or keep approaching. */
export function classicTransportLandingChoice(
  game: Game,
  view: PlayerView,
  ship: Unit,
): ClassicLandingChoice | null {
  if (ship.kind !== 'transport' || ship.aboard) return null;
  const cargo = game.units.filter(u => u.aboard === ship.id && u.kind === 'army');
  if (!cargo.length) return null;
  if (terrainAt(game, ship.position) !== 'sea') return null;
  for (const d of directions) {
    const beach = { x: ship.position.x + d.x, y: ship.position.y + d.y };
    if (!playable(game, beach) || !classicChartedBeach(view, beach)) continue;
    const army = cargo.sort((a, b) => a.id.localeCompare(b.id))[0]!;
    if (army.spent > 0) continue;
    return { kind: 'disembark', armyId: army.id, to: beach };
  }
  return null;
}

/**
 * `1E46:08E3` [D]. True when a remembered army is within 14 of the city and
 * the land path to it is 1 through 15 steps. `0x1D92C` then skips the city.
 * `0x356A` uses the same test to interrupt a longer build.
 */
export function classicRememberedArmyNearCity(game: Game, view: PlayerView, faction: FactionId, city: Coord): boolean {
  const slots = game.classicArmyRing?.[faction];
  if (!slots) return false;
  for (const slot of slots) {
    if (!slot) continue;
    if (chebyshev(slot, city) >= 15) continue;
    const steps = classicLandPathSteps(game, view, city, slot);
    if (steps === null || steps < 1 || steps > 15) continue;
    return true;
  }
  return false;
}


/**
 * `0x1D92C` [D]. An empty transport searches own cities that are producing
 * armies, have no charted sea beside them, and are not beside a remembered
 * army. The shortest ship path wins. A miss always rolls a fresh heading and
 * stores sail order `0xE`.
 */
export function classicEmptyTransportReissue(
  game: Game,
  view: PlayerView,
  ship: Unit,
  grade: DosComputerGrade,
): { game: Game; destination: Coord | null; sailOrder: 0xe; wanderHeading: number | null } {
  let best = 0x2710;
  let destination: Coord | null = null;
  // Nothing moves during the search, so one chart search measures every city.
  const pathCost = classicChartPathCosts(game, ship, grade);
  for (let index = game.cities.length - 1; index >= 0; index--) {
    const city = game.cities[index]!;
    if (city.owner !== ship.owner) continue;
    if (city.production !== 'army') continue;
    if (chebyshev(city.position, ship.position) >= best) continue;
    if (seaApproachesForLand(view, city.position).length > 0) continue;
    if (classicRememberedArmyNearCity(game, view, ship.owner, city.position)) continue;
    // A path of no steps (the ship is on the city) does not count.
    const steps = pathCost(city.position) || null;
    if (steps === null || steps > best) continue;
    destination = { x: city.position.x, y: city.position.y };
    best = steps - 1;
  }
  if (destination) return { game, destination, sailOrder: 0xe, wanderHeading: null };
  const roll = classicWanderHeadingRoll(game);
  return { game: roll.game, destination: null, sailOrder: 0xe, wanderHeading: roll.directionIndex };
}

/** Empty transport heads to the nearest friendly coastal city (reload staging). */
export function classicEmptyTransportPortStep(
  game: Game,
  faction: FactionId,
  ship: Unit,
  grade: DosComputerGrade,
): Coord | null {
  const ports = game.cities
    .filter(c => c.owner === faction && isCoastal(game, c.position))
    .sort(
      (a, b) =>
        chebyshev(a.position, ship.position) - chebyshev(b.position, ship.position) ||
        a.id.localeCompare(b.id),
    );
  for (const port of ports) {
    const step = classicRouteStep(game, ship, port.position, grade);
    if (step) return step;
  }
  return null;
}

export function classicArmyPortEmbarkStep(
  game: Game,
  view: PlayerView,
  army: Unit,
): Coord | null {
  if (army.kind !== 'army' || army.aboard) return null;
  const transports = game.units.filter(
    u =>
      u.owner === army.owner &&
      u.kind === 'transport' &&
      !u.aboard &&
      chebyshev(u.position, army.position) === 1,
  );
  if (!transports.length) return null;
  const cell = view.cells[army.position.y * game.width + army.position.x];
  const port = cell?.city?.owner === army.owner;
  if (!port) return null;
  for (const d of directions) {
    const to = { x: army.position.x + d.x, y: army.position.y + d.y };
    if (transports.some(t => t.position.x === to.x && t.position.y === to.y)) return to;
  }
  return null;
}
/**
 * Sea length of `1A9E:006C` to a city. A city square is not sea, so a charted
 * sea square beside it stands in and the length gains that last step. Zero
 * does not count.
 */
function classicObjectivePathLength(
  pathCost: (destination: Coord) => number | null,
  city: Coord,
  view: PlayerView,
): number | null {
  const direct = pathCost(city);
  if (direct !== null && direct > 0) return direct;
  let best: number | null = null;
  for (const sea of seaApproachesForLand(view, city)) {
    const cost = pathCost(sea);
    if (cost === null) continue;
    const via = cost + 1;
    if (best === null || via < best) best = via;
  }
  if (best === null || best === 0) return null;
  return best;
}

/**
 * `0xDA38` objective pick for a loaded transport [D]: skip a city whose tally is 0.
 * Grade 2 also skips a neutral city at `120 − combat/10` and an enemy city at
 * `180 − combat/10` (`0x1DAAE`, strict `<`). The nearest remaining enemy city and
 * the nearest remaining neutral city that the ship can route to compete; the
 * neutral one wins when its distance `>> flag[62FC]` is smaller (flag is 0 on
 * grade 1). Chebyshev must be strictly under the running best, and `1A9E:006C`
 * must be nonzero and no greater than that best. The best then becomes the
 * path length minus 1.
 * Returns the sea tile to sail to and the city the cargo add belongs to.
 */
export function classicTransportObjectivePick(
  game: Game,
  view: PlayerView,
  ship: Unit,
  grade: DosComputerGrade,
): { tile: Coord; cityId: string } | null {
  let enemy = null as { d: number; city: Coord; cityId: string } | null;
  let neutral = null as { d: number; city: Coord; cityId: string } | null;
  const grade2 = dosAiModeFlags(grade)[7] !== 0;
  const combat = classicPlayerCombat(game, ship.owner);
  // Nothing moves during the pick, so one chart search measures every city and approach.
  const pathCost = classicChartPathCosts(game, ship, grade);
  for (const city of classicKnownHostileCityTiles(view)) {
    const live = cityAt(game, city);
    if (!live) continue;
    const tally = classicCityTallyOf(game, ship.owner, live.id);
    if (tally === 0) continue;
    if (grade2) {
      const cap = classicTransportCityTallyCap(combat, live.owner === null);
      if (tally >= cap) continue;
    }
    const info = view.cells[city.y * view.width + city.x]?.city;
    const slot = info?.owner === null ? 'neutral' : 'enemy';
    const cheb = chebyshev(city, ship.position);
    const best = slot === 'neutral' ? neutral : enemy;
    // `1E46:0957` must be strictly under the running best before the path is measured.
    if (best && cheb >= best.d) continue;
    // `1E46:0CBA`: the city needs at least one charted sea square beside it.
    if (!seaApproachesForLand(view, city).length) continue;
    const path = classicObjectivePathLength(pathCost, city, view);
    if (path === null || path === 0) continue;
    if (best && path > best.d) continue;
    const tile = classicSealiftApproachTile(view, ship, city);
    // The ship must have a route to the approach square (a route step exists exactly when a path does).
    if (chebyshev(tile, ship.position) > 0 && pathCost(tile) === null) continue;
    const chosen = { d: path - 1, city, cityId: live.id };
    if (slot === 'neutral') neutral = chosen;
    else enemy = chosen;
  }
  if (!neutral && !enemy) return null;
  const shift = dosAiModeFlags(grade)[10] ?? 0;
  let pick = enemy;
  if (neutral && (!enemy || (neutral.d >> shift) < enemy.d)) pick = neutral;
  if (!pick) return null;
  const tile = classicSealiftApproachTile(view, ship, pick.city);
  if (!playable(game, tile)) return null;
  return { tile, cityId: pick.cityId };
}

/** `03BF:0D34` [D]: up to 10 random cells; the first the player has not charted. One rand per try. */
export function classicTransportExploreTarget(
  game: Game,
  view: PlayerView,
): { game: Game; target: Coord | null } {
  let g = game;
  const cells = game.width * game.height;
  for (let tries = 0; tries < 10; tries++) {
    const draw = nextRandom15(g.rng);
    g = { ...g, rng: draw.next };
    const idx = draw.value % cells;
    const cell = { x: idx % game.width, y: Math.floor(idx / game.width) };
    if (view.cells[idx]?.terrain === null && playable(game, cell)) return { game: g, target: { x: idx % game.width, y: Math.floor(idx / game.width) } };
  }
  return { game: g, target: null };
}

/**
 * `0x1D114` [D]: a loaded transport flips a coin (`rand % 2`): odd tries the objective
 * (`0xDA38`, order 0xB) then the explore cell (order 0xD); even tries them in the other
 * order. When both miss, `0x1D16C` writes order 3 and a `03BF:0C46` heading unless the
 * order byte is already 3, in which case the heading stays.
 */
export function classicLoadedTransportReissue(
  game: Game,
  view: PlayerView,
  ship: Unit,
  grade: DosComputerGrade,
): {
  game: Game;
  destination: Coord | null;
  sailOrder: 3 | 0xb | 0xd | null;
  cityId: string | null;
  /** Compass index from `0x4836`. Null when the order was already 3, or a target was found. */
  wanderHeading: number | null;
} {
  const coin = nextRandom15(game.rng);
  let g: Game = { ...game, rng: coin.next };
  let sailOrder: 3 | 0xb | 0xd | null = null;
  let cityId: string | null = null;
  const takeObjective = (): Coord | null => {
    const picked = classicTransportObjectivePick(g, view, ship, grade);
    if (!picked) return null;
    sailOrder = 0xb;
    cityId = picked.cityId;
    classicCommitTransportCityTally(g, ship, picked.cityId);
    return picked.tile;
  };
  const takeExplore = (): Coord | null => {
    const found = classicTransportExploreTarget(g, view);
    g = found.game;
    if (!found.target) return null;
    sailOrder = 0xd;
    return found.target;
  };
  let destination: Coord | null = null;
  if (coin.value % 2 !== 0) {
    destination = takeObjective();
    if (!destination) destination = takeExplore();
  } else {
    destination = takeExplore();
    if (!destination) destination = takeObjective();
  }
  if (destination) {
    return { game: g, destination, sailOrder, cityId, wanderHeading: null };
  }
  if (ship.classicSailOrder === 3) {
    return { game: g, destination: null, sailOrder: 3, cityId: null, wanderHeading: null };
  }
  const rolled = classicWanderHeadingRoll(g);
  return {
    game: rolled.game,
    destination: null,
    sailOrder: 3,
    cityId: null,
    wanderHeading: rolled.directionIndex,
  };
}
