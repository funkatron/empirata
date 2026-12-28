/**
 * ALG-AI-001 classic army activation [D unless marked]
 * (`agents/alg-ai-001-army-reissue-trace-2026-11-26.md`).
 *
 * Pipeline for one army. An embarked army uses the class-3 chain and does not
 * walk the land reissue. A land step from that chain is a disembark.
 * 1. Order dispatch. Order 0xF (Empirata `move-to`) ends (`0x4418`) when the goal's chart
 *    owner is the player, or the land pathfinder `1A9E:000C` can no longer reach it.
 *    Orders 0 / 0x10 (Empirata `none`, with or without `classicWander`) always end.
 * 2. Type reissue `0x1F238` (land branch), when the order ended:
 *    a. if `(turns[p] ^ unitIndex) & 1`: city task `0x1F454`;
 *    b. twenty-slot list `0x1F5F4` — first remembered enemy army within 12 with a land path;
 *    c. board a transport `0x1F6AA` — `classicArmyBoardingClaim`;
 *    d. wander order 0x10 (heading `0x4836` unless already wandering).
 * Sentry after a claim is `0x3E7C`: keep it only while the transport is still an own empty
 * type-3 on order 0xE and the army's square is not a transport glyph. Otherwise status 1
 * and this reissue runs again. An army on a transport glyph takes the class-3 chain
 * (`12C2:0845`, then `0x1F454`, then the explore probe) and does not call `0x1F6AA`.
 * The status-0 picker
 * `0x45E4` steps toward the ship on the land chart and clears the order when that path fails.
 * 3. Picker: 0xF → one step along the land path [? tie-break of `0x4714`]; 0x10 → `0x4542`.
 * 4. Type step `0x1F376`: adjacent non-own city (`12C2:115F`), explore probe
 *    (`03BF:0C6E`), attack mask 0xF0 (`0x4A2A`), else legalize the picker direction (`0x4C52`).
 */
import { classicMoveCheck } from './classic-move-check.js';
import type { Coord, FactionId, Game, PlayerView, Unit, UnitOrder, UnitType } from '../types.js';
import { directions, index, playable } from '../world.js';
import { nextRandom15 } from '../rng.js';
import { getPlayerViewShared } from '../knowledge.js';
import { classicForgetArmyRingSquare } from './classic-army-ring.js';
import { dosAiModeFlags, type DosComputerGrade } from './classic-grades.js';
import {
  classicAddCityTally,
  classicArmyCityTallyCap,
  classicCityTallyOf,
  classicPlayerCombat,
} from './classic-tally.js';
import { classicPathBudget } from './classic-passability.js';
import { classicCityArmyExploreProbe } from './classic-move.js';
import { classicArmyWanderStep, classicResolveLegalDirection } from './classic-path.js';
import {
  CLASSIC_DOS_DIRECTION_ORDER,
  classicRandomRotationBias,
  classicWanderHeadingRoll,
} from './classic-order-tick.js';

/**
 * `1E46:09C4` quadrant table at `DS:0x530a`. Index is `xCode * 3 + yCode`.
 * xCode is 2 when the goal is east, 1 when it shares x, 0 when it is west.
 * yCode is 2 when the goal is south, 1 when it shares y, 0 when it is north.
 * DOS indices: 0 E, 1 NE, 2 N, 3 NW, 4 W, 5 SW, 6 S, 7 SE. `-1` is no step.
 */
const GOAL_QUADRANT_DIRECTION: ReadonlyArray<number> = Object.freeze([3, 4, 5, 2, -1, 6, 1, 0, 7]);

/** DOS directions are scanned 7 … 0 (SE, S, SW, W, NW, N, NE, E) by `115F` and `0x4A2A`. */
const DOS_SCAN_7_TO_0: ReadonlyArray<number> = Object.freeze([7, 6, 5, 4, 3, 2, 1, 0]);
/** `0x485E` probe order (DOS indices). */
const EXPLORE_DOS_ORDER: ReadonlyArray<number> = Object.freeze([1, 3, 5, 7, 2, 4, 6, 0]);
/** `6464[class] = 0x80 >> class` (ALG-006 type order). */
const CLASS_BIT: Readonly<Record<UnitType, number>> = Object.freeze({
  army: 0x80, fighter: 0x40, destroyer: 0x20, transport: 0x10,
  submarine: 0x08, cruiser: 0x04, carrier: 0x02, battleship: 0x01,
});
/** `0x1F376`: attack mask for an army on land, and for one on a transport glyph (armies and fighters only). */
const ARMY_LAND_ATTACK_MASK = 0xf0;
const ARMY_TRANSPORT_ATTACK_MASK = 0xc0;

export type ClassicArmyActivation = { game: Game; step: Coord | null; wandered: boolean };

function chebyshev(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

function neighbour(pos: Coord, dos: number): Coord {
  const d = directions[CLASSIC_DOS_DIRECTION_ORDER[dos]!]!;
  return { x: pos.x + d.x, y: pos.y + d.y };
}

/** Unit-index parity bit, the same bit `classicRandomRotationBias` uses (`8ADC`). */
export function classicUnitParityBit(unit: Unit): 0 | 1 {
  return classicRandomRotationBias(unit) === 1 ? 0 : 1;
}

/**
 * `0x1F238` parity gate: `(6D8E[p] ^ u) & 1`. `6D8E[p]` counts the player's completed turns
 * (incremented after `0xDF58`), taken here as `round − 1` [? offset].
 */
export function classicArmyCityTaskTurn(game: Game, unit: Unit): boolean {
  return (((game.round - 1) ^ classicUnitParityBit(unit)) & 1) === 1;
}

/**
 * Pathfinder table `DS:2AD8` (`1A9E:000C`): unexplored, land and **neutral** city glyphs pass;
 * every player city (own included) and sea are blocked. Unit glyphs on land pass.
 */
export function classicLandTable2AD8Passable(game: Game, view: PlayerView, pos: Coord): boolean {
  if (!playable(game, pos)) return false;
  const cell = view.cells[index(game, pos)];
  if (!cell) return false;
  if (cell.terrain === null) return true;
  if (cell.terrain !== 'land') return false;
  return !cell.city || cell.city.owner === null;
}

/**
 * `1A9E:000C` as a BFS on the player's chart with the DOS radius `min(2·dist + 25, 125)`.
 * Returns the first step of a shortest path (engine neighbour order), or null.
 * The goal square is reached whatever its glyph (`0x1B01A`, `0x1AD18` [D]): a path
 * may end on a ship at sea or on a city the table blocks.
 */
export function classicLandPath2AD8(game: Game, view: PlayerView, from: Coord, to: Coord): Coord | null | 'here' {
  const start = index(game, from);
  const goal = index(game, to);
  if (start === goal) return 'here';
  const budget = classicPathBudget(from, to);
  // One entry per square instead of a map, a set and a queue of objects; squares are visited in the same order.
  const cells = game.width * game.height;
  const parent = new Int32Array(cells);
  const depthOf = new Int16Array(cells);
  const visited = new Uint8Array(cells);
  const queue = new Int32Array(cells + 1);
  let tail = 0;
  visited[start] = 1;
  queue[tail++] = start;
  for (let head = 0; head < tail; head++) {
    const here = queue[head]!;
    if (here === goal) {
      let cursor = goal;
      while (parent[cursor] !== start) cursor = parent[cursor]!;
      return { x: cursor % game.width, y: Math.floor(cursor / game.width) };
    }
    const depth = depthOf[here]!;
    if (depth >= budget) continue;
    const x = here % game.width;
    const y = Math.floor(here / game.width);
    for (const d of directions) {
      const pos = { x: x + d.x, y: y + d.y };
      if (!playable(game, pos)) continue;
      const k = index(game, pos);
      if (visited[k]) continue;
      if (k !== goal && !classicLandTable2AD8Passable(game, view, pos)) continue;
      visited[k] = 1;
      parent[k] = here;
      depthOf[k] = depth + 1;
      queue[tail++] = k;
    }
  }
  return null;
}

/** Step count of `classicLandPath2AD8`, or null when that path does not exist. The goal square is reached whatever its glyph. */
export function classicLandPathSteps(
  game: Game,
  view: PlayerView,
  from: Coord,
  to: Coord,
): number | null {
  const start = index(game, from);
  const goal = index(game, to);
  if (start === goal) return 0;
  const budget = classicPathBudget(from, to);
  const visited = new Set<number>([start]);
  const queue: Array<{ idx: number; depth: number }> = [{ idx: start, depth: 0 }];
  for (let head = 0; head < queue.length; head++) {
    const { idx: here, depth } = queue[head]!;
    if (here === goal) return depth;
    if (depth >= budget) continue;
    const x = here % game.width;
    const y = Math.floor(here / game.width);
    for (const d of directions) {
      const pos = { x: x + d.x, y: y + d.y };
      if (!playable(game, pos)) continue;
      const k = index(game, pos);
      if (k !== goal && !classicLandTable2AD8Passable(game, view, pos)) continue;
      if (visited.has(k)) continue;
      visited.add(k);
      queue.push({ idx: k, depth: depth + 1 });
    }
  }
  return null;
}

/**
 * City task `0x1F454`. One `rand()` per call picks the start index; every city is visited
 * once (wrapping). Skip a city whose tally is 0. Accept the first remaining city
 * within Chebyshev 12 (grade 1) or 20 (grade 2, flag `62F6`) that `1A9E:000C`
 * reaches. Grade 2 also requires the tally to be strictly under
 * `(120 − combat)/10`, and a hit adds 1 (`0x1F55C`).
 */
export function classicArmyCityTask(
  game: Game,
  view: PlayerView,
  unit: Unit,
  grade: DosComputerGrade,
): { game: Game; destination: Coord | null } {
  const cities = game.cities;
  if (!cities.length) return { game, destination: null };
  const draw = nextRandom15(game.rng);
  const g = { ...game, rng: draw.next };
  const radius = dosAiModeFlags(grade)[7] ? 20 : 12;
  const first = draw.value % cities.length;
  for (let n = 0; n < cities.length; n++) {
    const city = cities[(first + n) % cities.length]!;
    if (classicCityTallyOf(game, unit.owner, city.id) === 0) continue;
    const known = view.cells[index(game, city.position)]?.city;
    if (!known) continue;
    if (chebyshev(city.position, unit.position) > radius) continue;
    if (classicLandPath2AD8(game, view, unit.position, city.position) === null) continue;
    if (dosAiModeFlags(grade)[7]) {
      const cap = classicArmyCityTallyCap(classicPlayerCombat(game, unit.owner));
      if (classicCityTallyOf(game, unit.owner, city.id) >= cap) continue;
      classicAddCityTally(game, unit.owner, city.id, 1);
    }
    return { game: g, destination: { ...city.position } };
  }
  return { game: g, destination: null };
}

/** Order 0xF dispatch `0x4418`: true while the army should keep its city task. */
export function classicArmyCityTaskActive(game: Game, view: PlayerView, unit: Unit, goal: Coord): boolean {
  const cell = view.cells[index(game, goal)];
  if (cell?.city?.owner === unit.owner) return false;
  return classicLandPath2AD8(game, view, unit.position, goal) !== null;
}

/**
 * `0x1F5F4` [D]. The first ring slot within Chebyshev 12 whose land path is nonzero
 * is the order-5 square. `1A9E:004C` is the path; this uses the chart land path.
 */
export function classicArmyRingDestination(game: Game, view: PlayerView, unit: Unit): Coord | null {
  const slots = game.classicArmyRing?.[unit.owner];
  if (!slots) return null;
  for (const slot of slots) {
    if (!slot) continue;
    const distance = Math.max(Math.abs(unit.position.x - slot.x), Math.abs(unit.position.y - slot.y));
    if (distance > 12) continue;
    const path = classicLandPath2AD8(game, view, unit.position, slot);
    if (path === null || path === 'here') continue;
    return { x: slot.x, y: slot.y };
  }
  return null;
}

/** `12C2:115F`: first adjacent city glyph not owned by the player, scanning DOS 7 … 0. */
export function classicAdjacentForeignCityStep(game: Game, view: PlayerView, unit: Unit): Coord | null {
  for (const dos of DOS_SCAN_7_TO_0) {
    const pos = neighbour(unit.position, dos);
    if (!playable(game, pos)) continue;
    const city = view.cells[index(game, pos)]?.city;
    if (city && city.owner !== unit.owner) return pos;
  }
  return null;
}

/** `03BF:0C6E` (`0x485E`): first legal step whose tile two steps out is uncharted. */
export function classicArmyExploreStep(game: Game, view: PlayerView, unit: Unit, _grade: DosComputerGrade): Coord | null {
  for (const dos of EXPLORE_DOS_ORDER) {
    const first = neighbour(unit.position, dos);
    if (!classicMoveCheck(game, unit, first)) continue;
    const second = neighbour(first, dos);
    if (!playable(game, second)) continue;
    if (view.cells[index(game, second)]?.terrain === null) return first;
  }
  return null;
}

/**
 * `0x4A2A` with mask 0xF0, or 0xC0 on a transport: first adjacent enemy glyph (DOS 7 … 0) whose class bit is in the
 * mask. An army skips a fighter over sea.
 */
export function classicArmyAttackStep(game: Game, view: PlayerView, unit: Unit): Coord | null {
  const mask = classicArmyOnTransportGlyph(game, unit) ? ARMY_TRANSPORT_ATTACK_MASK : ARMY_LAND_ATTACK_MASK;
  for (const dos of DOS_SCAN_7_TO_0) {
    const pos = neighbour(unit.position, dos);
    if (!playable(game, pos)) continue;
    const enemy = view.enemies.find(e => e.position.x === pos.x && e.position.y === pos.y);
    if (!enemy || enemy.owner === unit.owner) continue;
    if (!(CLASS_BIT[enemy.kind] & mask)) continue;
    if (enemy.kind === 'fighter' && view.cells[index(game, pos)]?.terrain === 'sea') continue;
    return pos;
  }
  return null;
}

function directionIndexToward(from: Coord, to: Coord): number {
  return directions.findIndex(d => d.x === to.x - from.x && d.y === to.y - from.y);
}

/**
 * `0x3E7C` [D]: a boarding sentry (order 1, `24A` = transport) stays only while that unit is a
 * live own transport with no cargo. Order 0xE is Empirata `none` on an empty transport, or any
 * empty transport that still has `classicBoardGoal` (the target table; `0x3D76` keeps 0xE).
 * Status 1 — the caller reissues — when the transport is gone, owned by someone else, loaded,
 * or no longer waiting, or the army's square is a transport glyph (class 3).
 * The status-0 picker is `0x45E4`.
 */
export function classicArmyOnTransportGlyph(game: Game, army: Unit): boolean {
  for (const unit of game.units) {
    if (unit.kind !== 'transport' || unit.aboard) continue;
    if (unit.position.x !== army.position.x || unit.position.y !== army.position.y) continue;
    return true;
  }
  return false;
}

/**
 * `12C2:0845` [D]: an army on a transport glyph stays when no on-map neighbour
 * is a city or land. Own sea alongside does not count.
 */
function classicTransportSeaAlongside(game: Game, army: Unit): boolean {
  for (const delta of directions) {
    const pos = { x: army.position.x + delta.x, y: army.position.y + delta.y };
    if (!playable(game, pos)) continue;
    for (const city of game.cities) {
      if (city.position.x === pos.x && city.position.y === pos.y) return false;
    }
    if (game.tiles[index(game, pos)] === 'land') return false;
  }
  return true;
}

export function classicBoardingSentryHolds(game: Game, army: Unit): boolean {
  if (classicArmyOnTransportGlyph(game, army)) return false;
  const id = army.classicBoardClaim;
  if (!id) return false;
  const ship = game.units.find(u => u.id === id);
  if (!ship || ship.owner !== army.owner || ship.kind !== 'transport' || ship.aboard) return false;
  if (game.units.some(u => u.aboard === ship.id)) return false;
  if (ship.classicBoardGoal) return true;
  return ship.order.kind === 'none';
}

/**
 * `0x4418` [D], order `0xE` dispatch for a transport whose `24A` is a square (a boarding
 * claim). Status 1, a reissue, when the square's chart glyph is the player's own
 * (`6C82`), or when `1A9E:000C` finds no army-table path from the ship's square to it.
 * The claim is the army's own square, so it holds only after the army has moved off it.
 */
export function classicBoardGoalHolds(game: Game, view: PlayerView, ship: Unit, goal: Coord): boolean {
  const cell = view.cells[index(game, goal)];
  if (cell?.city?.owner === ship.owner) return false;
  const own = view.ownUnits.some(u => !u.aboard && u.position.x === goal.x && u.position.y === goal.y);
  if (own) return false;
  return classicLandPath2AD8(game, view, ship.position, goal) !== null;
}

/** Own empty transport that is free to take an army (DOS order 0xE, unit type 3). */
export function classicWaitingTransport(game: Game, ship: Unit, faction: FactionId): boolean {
  if (ship.owner !== faction || ship.kind !== 'transport' || ship.aboard) return false;
  if (game.units.some(u => u.aboard === ship.id)) return false;
  return ship.order.kind === 'none';
}

/**
 * `0x1F6AA` [D]: draw one random unit slot, then scan every unit slot once (wrapping) for an
 * own, existing, waiting transport within Chebyshev 10 of the army. The first hit gets the
 * army's square as its goal and the army goes on Sentry (order 1). No capacity check.
 * The RNG advances whether or not a transport qualifies.
 */
export function classicArmyBoardingClaim(
  game: Game,
  faction: FactionId,
  army: Unit,
  setOrder: (g: Game, unitId: string, order: UnitOrder) => Game,
): { game: Game; claimed: boolean } {
  const units = game.units;
  if (!units.length) return { game, claimed: false };
  const draw = nextRandom15(game.rng);
  let g: Game = { ...game, rng: draw.next };
  const first = draw.value % units.length;
  for (let n = 0; n < units.length; n++) {
    const ship = units[(first + n) % units.length]!;
    if (!classicWaitingTransport(g, ship, faction)) continue;
    if (chebyshev(ship.position, army.position) > 10) continue;
    // The goal lives in the DOS target table, not in the order byte (0x3D76 keeps order 0xE).
    const live = g.units.find(u => u.id === ship.id)!;
    live.classicBoardGoal = { ...army.position };
    g = setOrder(g, army.id, { kind: 'sentry' });
    const claimedArmy = g.units.find(u => u.id === army.id);
    if (claimedArmy) claimedArmy.classicBoardClaim = ship.id;
    return { game: g, claimed: true };
  }
  return { game: g, claimed: false };
}

function axisCode(goal: number, from: number): number {
  if (goal > from) return 2;
  if (goal === from) return 1;
  return 0;
}

function dosNeighbor(
  game: Game,
  view: PlayerView,
  unit: Unit,
  grade: DosComputerGrade,
  dos: number,
): Coord | null {
  if (dos < 0 || dos > 7) return null;
  const engine = CLASSIC_DOS_DIRECTION_ORDER[dos];
  if (engine === undefined) return null;
  const delta = directions[engine];
  if (!delta) return null;
  const pos = { x: unit.position.x + delta.x, y: unit.position.y + delta.y };
  if (!playable(game, pos)) return null;
  if (!classicMoveCheck(game, unit, pos)) return null;
  return pos;
}

/**
 * `1E46:09C4` [D]. Called when `0x4714` cannot path to the goal. The first
 * try is the quadrant toward that square. A blocked try on one axis rolls
 * `rand() % 2` and probes the two neighboring compass points. A blocked try
 * with both axes open probes the longer axis, then one derived heading.
 * `12C2:099C` is the chart step. It stores `637a` only when `63C0` for the
 * current player is nonzero, which is a human chart copy. A computer returns
 * before that store, so a blocked tile keeps searching.
 */
export function classicGoalFallbackStep(
  game: Game,
  view: PlayerView,
  unit: Unit,
  goal: Coord,
  grade: DosComputerGrade,
): { game: Game; step: Coord | null } {
  const from = unit.position;
  const xCode = axisCode(goal.x, from.x);
  const yCode = axisCode(goal.y, from.y);
  const primary = GOAL_QUADRANT_DIRECTION[xCode * 3 + yCode] ?? -1;
  const primaryStep = dosNeighbor(game, view, unit, grade, primary);
  if (primaryStep) return { game, step: primaryStep };
  const dx = Math.abs(goal.x - from.x);
  const dy = Math.abs(goal.y - from.y);
  if (dx === dy) return { game, step: null };
  const reach = dx > dy ? dx : dy;
  if (reach === 1) return { game, step: null };
  if (dx === 0 || dy === 0) {
    const draw = nextRandom15(game.rng);
    const cursor: Game = { ...game, rng: draw.next };
    let sign = -1;
    if (draw.value % 2 === 0) sign = 1;
    const toward = dosNeighbor(cursor, view, unit, grade, (primary + sign) & 7);
    if (toward) return { game: cursor, step: toward };
    const other = dosNeighbor(cursor, view, unit, grade, (primary - sign) & 7);
    if (other) return { game: cursor, step: other };
    return { game: cursor, step: null };
  }
  let candidate = -1;
  if (dy > dx) {
    if (yCode === 0) candidate = 2;
    if (yCode === 2) candidate = 6;
  } else if (xCode === 0) {
    candidate = 4;
  } else if (xCode === 2) {
    candidate = 0;
  }
  const along = dosNeighbor(game, view, unit, grade, candidate);
  if (along) return { game, step: along };
  const gap = dx > dy ? dx - dy : dy - dx;
  if (gap <= 1) return { game, step: null };
  const turned = ((candidate << 1) - primary) & 7;
  const aside = dosNeighbor(game, view, unit, grade, turned);
  if (aside) return { game, step: aside };
  return { game, step: null };
}

/**
 * One classic army activation. `setOrder` writes the Empirata order for the DOS order the
 * activation ends with (0xF → `move-to`, 0x10 → `none` + `classicWander`).
 * `claimTransport` is `0x1F6AA` (`classicArmyBoardingClaim`): when it claims a transport the
 * army is on Sentry. A later activation paths toward that ship (`0x45E4`).
 */
export function classicArmyActivation(
  game: Game,
  faction: FactionId,
  unitId: string,
  grade: DosComputerGrade,
  setOrder: (g: Game, order: UnitOrder) => Game,
  claimTransport: (g: Game, unit: Unit) => { game: Game; claimed: boolean } | null,
): ClassicArmyActivation {
  let g = game;
  let unit = g.units.find(u => u.id === unitId);
  if (!unit || unit.kind !== 'army') return { game: g, step: null, wandered: false };
  classicForgetArmyRingSquare(g, faction, unit.position);
  let view = getPlayerViewShared(g, faction);

  // `0x3E7C`: a claimed army stays on Sentry only while its transport is still waiting.
  const claimId = unit.classicBoardClaim;
  if (unit.order.kind === 'sentry' && claimId) {
    if (classicBoardingSentryHolds(g, unit)) {
      const ship = g.units.find(u => u.id === claimId);
      if (ship) ship.classicBoardGoal = { ...unit.position };
      // `0x45E4` pushes the transport's square into `0x4714`. The army mask
      // does not cross charted sea, but the path may end on the ship's square
      // (`0x1AD18`). Already there stays. A failed path sets the order byte
      // to 0 and `1E46:09C4` picks a fallback step.
      let path: Coord | null | 'here' = null;
      if (ship) path = classicLandPath2AD8(g, view, unit.position, ship.position);
      if (path === 'here') return { game: g, step: null, wandered: false };
      if (path) return { game: g, step: path, wandered: false };
      g = setOrder(g, { kind: 'none' });
      unit = g.units.find(u => u.id === unitId)!;
      delete unit.classicBoardClaim;
      if (!ship) return { game: g, step: null, wandered: false };
      const fallback = classicGoalFallbackStep(g, view, unit, ship.position, grade);
      return { game: fallback.game, step: fallback.step, wandered: false };
    }
    g = setOrder(g, { kind: 'none' });
    unit = g.units.find(u => u.id === unitId)!;
    delete unit.classicBoardClaim;
    view = getPlayerViewShared(g, faction);
  }

  // 1. Dispatch.
  let goal: Coord | null = null;
  if (unit.order.kind === 'move-to') {
    if (classicArmyCityTaskActive(g, view, unit, unit.order.destination)) goal = unit.order.destination;
    else {
      g = setOrder(g, { kind: 'none' });
      unit = g.units.find(u => u.id === unitId)!;
    }
  } else if (unit.order.kind !== 'none') {
    // Sentry (after boarding) and other standing orders keep their own handlers.
    return { game: g, step: null, wandered: false };
  }

  // 2. Type reissue `0x1F238`.
  let wanderHeading: number | null = null;
  let reissueOnLand = !goal;
  if (!goal && classicArmyOnTransportGlyph(g, unit)) {
    reissueOnLand = false;
    if (!classicTransportSeaAlongside(g, unit)) {
      const task = classicArmyCityTask(g, view, unit, grade);
      g = task.game;
      if (task.destination) {
        goal = task.destination;
        g = setOrder(g, { kind: 'move-to', destination: goal });
        unit = g.units.find(u => u.id === unitId)!;
        view = getPlayerViewShared(g, faction);
      } else if (classicCityArmyExploreProbe(g, unit, grade)) {
        let heading = unit.classicWander?.direction;
        if (heading === undefined) {
          const roll = classicWanderHeadingRoll(g);
          g = roll.game;
          heading = roll.directionIndex;
        }
        wanderHeading = heading;
        unit = g.units.find(u => u.id === unitId)!;
      }
    }
  }
  if (reissueOnLand) {
    if (classicArmyCityTaskTurn(g, unit)) {
      const task = classicArmyCityTask(g, view, unit, grade);
      g = task.game;
      if (task.destination) {
        goal = task.destination;
        g = setOrder(g, { kind: 'move-to', destination: goal });
        unit = g.units.find(u => u.id === unitId)!;
        view = getPlayerViewShared(g, faction);
      }
    }
    if (!goal) {
      const remembered = classicArmyRingDestination(g, view, unit);
      if (remembered) {
        goal = remembered;
        g = setOrder(g, { kind: 'move-to', destination: goal });
        unit = g.units.find(u => u.id === unitId)!;
        view = getPlayerViewShared(g, faction);
      }
    }
    if (!goal) {
      const claim = claimTransport(g, unit);
      if (claim) {
        g = claim.game;
        if (claim.claimed) return { game: g, step: null, wandered: false };
        unit = g.units.find(u => u.id === unitId)!;
      }
      let heading = unit.classicWander?.direction;
      if (heading === undefined) {
        const roll = classicWanderHeadingRoll(g);
        g = roll.game;
        heading = roll.directionIndex;
      }
      wanderHeading = heading;
      unit = g.units.find(u => u.id === unitId)!;
    }
  }

  // 4. Type step `0x1F376` (overrides the picker).
  const override =
    classicAdjacentForeignCityStep(g, view, unit) ??
    classicArmyExploreStep(g, view, unit, grade) ??
    classicArmyAttackStep(g, view, unit);

  // 3. Picker (then `0x4C52`).
  let step: Coord | null = override;
  let heading = wanderHeading;
  if (!step && goal) {
    const path = classicLandPath2AD8(g, view, unit.position, goal);
    if (path && path !== 'here') {
      step = classicResolveLegalDirection(g, unit, directionIndexToward(unit.position, path), grade).step;
    }
  } else if (!step && wanderHeading !== null) {
    const resolved = classicArmyWanderStep(g, unit, wanderHeading, grade);
    step = resolved.step;
    heading = resolved.directionIndex ?? wanderHeading;
  }
  if (wanderHeading !== null) {
    const live = g.units.find(u => u.id === unitId);
    if (live) live.classicWander = { direction: heading ?? wanderHeading };
  }
  return { game: g, step, wandered: wanderHeading !== null };
}
