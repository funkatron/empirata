import type { Coord, Game, Unit } from '../types.js';
import { dosAiModeFlags, type DosComputerGrade } from './classic-grades.js';
import { classicShipHunt } from './classic-hunt.js';
import { classicCityOrderKeeps, classicShipCityOrder } from './classic-city-order.js';
import { classicTilePassableChart } from './classic-passability.js';
import { classicRouteStep, classicUnitReachableGoal } from './classic-path.js';
import { getPlayerViewShared } from '../knowledge.js';
import { nextRandom15 } from '../rng.js';
import { STATS } from '../units.js';
import { directions, playable } from '../world.js';

/** ALG-AI-001: radius `n=3` pushed for the escort close-range call at `0x46C2`. */
export const CLASSIC_ESCORT_STATION_RADIUS = 3;
/** Loop bound at `0x1D47E`. */
export const CLASSIC_ESCORT_STATION_PROBE_COUNT = 20;
/** First `idiv` axis (`imul 100` leg) — DOS `0x3A` clamp; Empirata **Y**. */
const DOS_STATION_IMUL_MAX = 58;
/** Second `idiv` axis (adder) — DOS `0x62` clamp; Empirata **X**. */
const DOS_STATION_ADD_MAX = 98;

function chebyshev(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/**
 * `0x1D6AA` initial best distance. A candidate at this distance or farther is not chosen.
 * The 100×60 map cannot reach it; the bound is what the compare uses.
 */
export const CLASSIC_ESCORT_ASSIGN_DISTANCE = 0x270f;

const CLASSIC_ESCORT_CANDIDATES: ReadonlySet<Unit['kind']> = new Set(['destroyer', 'submarine', 'cruiser']);

/**
 * Orders the scan accepts: 0 and 3 (both `none`; 3 still has a wander heading),
 * and loaded-transport sail orders 0xB and 0xD. A plain Move To is order 5 and is not eligible.
 */
function escortAssignOrderEligible(unit: Unit): boolean {
  if (unit.order.kind === 'none') return true;
  if (unit.order.kind !== 'move-to') return false;
  return unit.classicSailOrder === 0xb || unit.classicSailOrder === 0xd;
}

function remainingShipHits(unit: Unit): number {
  const left = STATS[unit.kind].hitPoints - unit.damage;
  if (left > 0) return left;
  return 0;
}

/**
 * `0x1D6AA` [D]: while `17F6[ship]` is below `limit`, assign the nearest own
 * destroyer, submarine, or cruiser whose order is 0, 3, 0xB, or 0xD.
 * The scan runs from the last slot toward the first. Only a strictly smaller
 * Chebyshev distance replaces the current choice, so a tie keeps the later slot.
 * The chosen ship's order becomes `0xC` with `24A` = this ship, and `17F6`
 * grows by that escort's remaining HP (`163C`, sign-extended). The tally never
 * shrinks. A zero add cannot loop: the escort is no longer eligible.
 * Callers pass the limit and already skip grade 1 (`ES:504` is 0).
 */
export function classicAssignShipEscorts(game: Game, ship: Unit, limit: number): void {
  const live = game.units.find(u => u.id === ship.id);
  if (!live) return;
  let tally = live.classicEscortTally ?? 0;
  while (tally < limit) {
    let best = CLASSIC_ESCORT_ASSIGN_DISTANCE;
    let chosen: Unit | null = null;
    for (let i = game.units.length - 1; i >= 0; i--) {
      const candidate = game.units[i]!;
      if (candidate.aboard || candidate.owner !== live.owner) continue;
      if (!CLASSIC_ESCORT_CANDIDATES.has(candidate.kind)) continue;
      if (!escortAssignOrderEligible(candidate)) continue;
      const away = chebyshev(candidate.position, live.position);
      if (away >= best) continue;
      best = away;
      chosen = candidate;
    }
    if (!chosen) return;
    chosen.order = { kind: 'escort', targetId: live.id };
    tally += remainingShipHits(chosen);
    live.classicEscortTally = tally;
  }
}

function nearestFriendlyCityPosition(game: Game, owner: Unit['owner'], near: Coord): Coord | null {
  const homes = game.cities
    .filter(c => c.owner === owner)
    .sort(
      (a, b) =>
        chebyshev(a.position, near) - chebyshev(b.position, near) || a.id.localeCompare(b.id),
    );
  return homes[0]?.position ?? null;
}

function clampStationAxis(value: number, min: number, max: number): number {
  if (value > max) return max;
  if (value < min) return min;
  return value;
}

/**
 * ALG-AI-001 `1D09:03C2` (`0x1D452`): up to 20 probes in an `(2n+1)²` window around the escort
 * target; two `25E6:0F64` draws per probe; first chart-passable reachable tile wins.
 */
/**
 * `0x1D452` window around `center`. Escort close-range passes the target and `n=3`.
 * The carrier reissue passes the fighter city and `n=10`.
 */
export function classicStationWindowGoal(
  game: Game,
  unit: Unit,
  center: Coord,
  grade: DosComputerGrade,
  radius: number = CLASSIC_ESCORT_STATION_RADIUS,
): { game: Game; goal: Coord | null } {
  const view = getPlayerViewShared(game, unit.owner);
  const span = 2 * radius + 1;
  const baseY = center.y - radius;
  const baseX = center.x - radius;
  let rng = game.rng;

  for (let probe = 0; probe < CLASSIC_ESCORT_STATION_PROBE_COUNT; probe++) {
    const drawY = nextRandom15(rng);
    rng = drawY.next;
    const y = clampStationAxis((drawY.value % span) + baseY, 1, DOS_STATION_IMUL_MAX);

    const drawX = nextRandom15(rng);
    rng = drawX.next;
    const x = clampStationAxis((drawX.value % span) + baseX, 1, DOS_STATION_ADD_MAX);

    const p = { x, y };
    if (!playable(game, p)) continue;
    if (!classicTilePassableChart(game, view, unit.owner, unit, p, grade)) continue;
    if (!classicUnitReachableGoal(game, unit, p, grade)) continue;
    return { game: { ...game, rng }, goal: p };
  }
  return { game: { ...game, rng }, goal: null };
}

export function classicEscortStationCandidates(
  game: Game,
  unit: Unit,
  target: Unit,
  grade: DosComputerGrade,
  radius: number = CLASSIC_ESCORT_STATION_RADIUS,
): { game: Game; candidates: Coord[] } {
  const probed = classicStationWindowGoal(game, unit, target.position, grade, radius);
  if (!probed.goal) return { game: probed.game, candidates: [] };
  return { game: probed.game, candidates: [probed.goal] };
}

export function classicEscortStationGoal(
  game: Game,
  unit: Unit,
  target: Unit,
  grade: DosComputerGrade,
): { game: Game; goal: Coord | null } {
  const probed = classicEscortStationCandidates(game, unit, target, grade);
  return { game: probed.game, goal: probed.candidates[0] ?? null };
}

/**
 * ALG-AI-001 `0x4600`: within Chebyshev 3 of the escort target, path goal follows the target’s standing order
 * (or the `1D09:03C2` station tile when the target is holding).
 */
export function classicEscortCloseRangeGoal(
  game: Game,
  unit: Unit,
  target: Unit,
  grade: DosComputerGrade,
): { game: Game; goal: Coord | null } {
  if (chebyshev(unit.position, target.position) >= 4) return { game, goal: null };
  const order = target.order;
  if (order.kind === 'move-to') return { game, goal: { ...order.destination } };
  if (order.kind === 'go-home') {
    if (order.destination) return { game, goal: { ...order.destination } };
    const home = nearestFriendlyCityPosition(game, unit.owner, target.position);
    return { game, goal: home ? { ...home } : null };
  }
  if (order.kind === 'go-direction') {
    return { game, goal: { x: target.position.x + order.direction.x, y: target.position.y + order.direction.y } };
  }
  if (order.kind === 'patrol') return { game, goal: order.outbound ? { ...order.to } : { ...order.from } };
  return classicEscortStationGoal(game, unit, target, grade);
}

/**
 * Tile this escort should path toward.
 *
 * Inside Chebyshev 3 this is `0x4600`: the target's standing order, or one `03C2`
 * station probe when that order does not name a destination. A failed route does not
 * roll the window again. Farther out, DOS does not call `03C2`; Empirata still aims at
 * one station tile from the same formula so the escort can close.
 */
export function classicEscortNavigationGoal(
  game: Game,
  unit: Unit,
  target: Unit,
  grade: DosComputerGrade,
): { game: Game; goal: Coord | null } {
  if (chebyshev(unit.position, target.position) >= 4) {
    return classicEscortStationGoal(game, unit, target, grade);
  }
  const close = classicEscortCloseRangeGoal(game, unit, target, grade);
  if (close.goal) return close;
  if (target.order.kind === 'go-home') return classicEscortStationGoal(close.game, unit, target, grade);
  return close;
}

/** Types 2, 4, 5, and 7 share warship reissue `1D09:0116`. */
const CLASSIC_ESCORT_WARSHIPS: ReadonlySet<Unit['kind']> = new Set([
  'destroyer',
  'submarine',
  'cruiser',
  'battleship',
]);

/** Grade flag `62F2` (`62E8[5]`): 0 on grade 1, so order `0xC` is reissued every activation. */
function classicEscortReissuedEveryTurn(grade: DosComputerGrade): boolean {
  return dosAiModeFlags(grade)[5] === 0;
}

function escortedUnitPresent(game: Game, unit: Unit): boolean {
  const order = unit.order;
  if (order.kind !== 'escort') return false;
  const targetId = order.targetId;
  return game.units.some(t => t.id === targetId);
}

/**
 * Order 3 holds while the heading's neighbor is on the map (`0x3F0C` status 0).
 * An off-map neighbor, or no heading at all (order 0), returns status 1 and reissues.
 */
export function classicShipReissues(game: Game, unit: Unit): boolean {
  const heading = unit.classicWander?.direction;
  if (heading === undefined) return true;
  const delta = directions[heading];
  if (!delta) return true;
  const next = { x: unit.position.x + delta.x, y: unit.position.y + delta.y };
  return !playable(game, next);
}

/**
 * `0x1DD44` [D]: one `rand() %` slot count, then every unit once, wrapping.
 * The first own live transport whose square has a sea path of length at least 1
 * (`1A9E:006C` nonzero) wins. A zero-length path (already on that square) does not.
 * Empty DOS slots are not in Empirata's unit list, same as `0x1F6AA`.
 * The draw happens whether or not a transport qualifies.
 */
export function classicWarshipAttachTransport(
  game: Game,
  warship: Unit,
  grade: DosComputerGrade,
): { game: Game; targetId: string | null } {
  const units = game.units;
  if (!units.length) return { game, targetId: null };
  const draw = nextRandom15(game.rng);
  const next: Game = { ...game, rng: draw.next };
  const first = draw.value % units.length;
  for (let n = 0; n < units.length; n++) {
    const ship = units[(first + n) % units.length]!;
    if (ship.id === warship.id || ship.owner !== warship.owner || ship.kind !== 'transport' || ship.aboard) {
      continue;
    }
    if (ship.position.x === warship.position.x && ship.position.y === warship.position.y) continue;
    if (!classicUnitReachableGoal(next, warship, ship.position, grade, true)) continue;
    return { game: next, targetId: ship.id };
  }
  return { game: next, targetId: null };
}

export type ClassicWarshipEscort =
  | { kind: 'skip'; game?: Game }
  | { kind: 'keep' }
  | { kind: 'release'; game: Game }
  | { kind: 'hunt'; destination: Coord }
  | { kind: 'city'; game: Game; destination: Coord }
  | { kind: 'attached'; game: Game; targetId: string }
  | { kind: 'missed'; game: Game };

function arrivedMoveTo(unit: Unit): boolean {
  if (unit.order.kind !== 'move-to') return false;
  return unit.order.destination.x === unit.position.x && unit.order.destination.y === unit.position.y;
}

/**
 * Reissue tries the ship hunt `0x1DE2A` before `0x1DD44`. A hit is order 5
 * (move to that remembered square). Grade 1 then attaches to a transport when
 * the hunt misses. Grade 2 does not attach; a dead escort or a finished hunt
 * is cleared so the ship can wander.
 */
function huntOrAttach(
  game: Game,
  unit: Unit,
  grade: DosComputerGrade,
  ifMiss: 'attach' | 'release' | 'skip',
): ClassicWarshipEscort {
  const destination = classicShipHunt(game, unit, grade);
  if (destination) return { kind: 'hunt', destination };
  // `0x1D21D`: hunt missed, then `rand() % 2`. Nonzero calls `0x1DC3C`.
  const coin = nextRandom15(game.rng);
  const cursor: Game = { ...game, rng: coin.next };
  if (coin.value % 2 !== 0) {
    const city = classicShipCityOrder(cursor, unit, grade);
    if (city && classicCityOrderKeeps(unit, city.position, city.owner)) {
      return { kind: 'city', game: cursor, destination: city.position };
    }
  }
  if (ifMiss === 'attach') return attachOrMiss(cursor, unit, grade);
  if (ifMiss === 'release') return { kind: 'release', game: cursor };
  return { kind: 'skip', game: cursor };
}

/**
 * Computer escort for one warship activation (`0x421E` / `0x1D1A6` / `0x1DD44`),
 * after the ship hunt on the same reissue.
 *
 * Grade 1 (`62F2` = 0): drop order `0xC` and call `0x1DD44` whenever the warship
 * is being reissued (no standing task, or its wander heading has left the map).
 * Grade 2: do not call `0x1DD44`. Keep an escort until that unit's slot is empty.
 * A finished move-to (order 5, already on the square) reissues on both grades.
 * Grade 2 battleship reissue calls `0x1D6AA` first (limit 2). Grade 1 never does.
 */
function assignBattleshipEscorts(game: Game, unit: Unit, grade: DosComputerGrade): void {
  // `0x1D1F3`: ES:504 != 0, type byte exactly 7, tally < 2, limit immediate 2.
  if (grade !== 2 || unit.kind !== 'battleship') return;
  classicAssignShipEscorts(game, unit, 2);
}

function reissueWarship(
  game: Game,
  unit: Unit,
  grade: DosComputerGrade,
  ifMiss: 'attach' | 'release' | 'skip',
): ClassicWarshipEscort {
  assignBattleshipEscorts(game, unit, grade);
  return huntOrAttach(game, unit, grade, ifMiss);
}

export function classicWarshipComputerEscort(
  game: Game,
  unit: Unit,
  grade: DosComputerGrade,
): ClassicWarshipEscort {
  if (!CLASSIC_ESCORT_WARSHIPS.has(unit.kind) || unit.aboard) return { kind: 'skip' };
  const reissueEachTurn = classicEscortReissuedEveryTurn(grade);
  if (arrivedMoveTo(unit)) {
    if (reissueEachTurn) return reissueWarship(game, unit, grade, 'attach');
    return reissueWarship(game, unit, grade, 'release');
  }
  if (unit.order.kind === 'escort' && reissueEachTurn) return reissueWarship(game, unit, grade, 'attach');
  if (unit.order.kind === 'escort') {
    if (escortedUnitPresent(game, unit)) return { kind: 'keep' };
    return reissueWarship(game, unit, grade, 'release');
  }
  if (unit.order.kind !== 'none') return { kind: 'skip' };
  if (!classicShipReissues(game, unit)) return { kind: 'skip' };
  if (reissueEachTurn) return reissueWarship(game, unit, grade, 'attach');
  return reissueWarship(game, unit, grade, 'skip');
}

function attachOrMiss(game: Game, unit: Unit, grade: DosComputerGrade): ClassicWarshipEscort {
  const attached = classicWarshipAttachTransport(game, unit, grade);
  if (attached.targetId) return { kind: 'attached', game: attached.game, targetId: attached.targetId };
  return { kind: 'missed', game: attached.game };
}

/** ALG-AI-001 escort: one step toward `classicEscortNavigationGoal`. */
export function classicEscortStep(
  game: Game,
  unit: Unit,
  grade: DosComputerGrade,
): { game: Game; step: Coord | null } {
  const order = unit.order;
  if (order.kind !== 'escort') return { game, step: null };
  const target = game.units.find(t => t.id === order.targetId && t.owner === unit.owner && !t.aboard);
  if (!target) return { game, step: null };
  if (chebyshev(unit.position, target.position) <= 1) return { game, step: null };

  const nav = classicEscortNavigationGoal(game, unit, target, grade);
  if (!nav.goal) return { game: nav.game, step: null };
  return { game: nav.game, step: classicRouteStep(nav.game, unit, nav.goal, grade) };
}