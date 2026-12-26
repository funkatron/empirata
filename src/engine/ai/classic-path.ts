import type { Coord, FactionId, Game, PlayerView, Unit } from '../types.js';
import { directions } from '../world.js';
import type { DosComputerGrade } from './classic-grades.js';
import { classicPathBudget } from './classic-passability.js';
import { classicRandomRotationBias, classicRotateDirectionIndex } from './classic-order-tick.js';
import { getChartSourceShared } from '../knowledge.js';
import { classicDangerProbe, classicMoveCheck } from './classic-move-check.js';
import { classicChartGlyphs, classicChartTable, type ClassicChartTable } from './classic-chart-mask.js';
import { index, playable } from '../world.js';

/** ALG-AI-002 `0x3ADC` army passability on charted PlayerView cells (ES:234 analogue). */
export function classicKnowledgeArmyPassable(
  game: Game,
  view: PlayerView,
  faction: FactionId,
  pos: Coord,
): boolean {
  if (!playable(game, pos)) return false;
  const cell = view.cells[pos.y * game.width + pos.x];
  if (!cell || cell.terrain !== 'land') return false;
  if (cell.city && cell.city.owner !== faction) return false;
  return true;
}

/** Path invasion probe: can an army reach `to` from `from` on the faction chart within DOS budget? */
export function classicArmyReachableOnChart(
  game: Game,
  view: PlayerView,
  faction: FactionId,
  from: Coord,
  to: Coord,
): boolean {
  const goalIdx = index(game, to);
  const startIdx = index(game, from);
  if (startIdx === goalIdx) return true;
  const budget = classicPathBudget(from, to);
  const visited = new Set<number>([startIdx]);
  const queue: Array<{ idx: number; depth: number }> = [{ idx: startIdx, depth: 0 }];
  for (let head = 0; head < queue.length; head++) {
    const { idx: here, depth } = queue[head]!;
    if (here === goalIdx) return true;
    if (depth >= budget) continue;
    const x = here % game.width;
    const y = Math.floor(here / game.width);
    for (const direction of directions) {
      const pos = { x: x + direction.x, y: y + direction.y };
      if (!classicKnowledgeArmyPassable(game, view, faction, pos)) continue;
      const k = index(game, pos);
      if (visited.has(k)) continue;
      visited.add(k);
      queue.push({ idx: k, depth: depth + 1 });
    }
  }
  return false;
}

/** Work space of `chartSearch`, kept between searches. A search never runs inside another. */
let searchQueue = new Int32Array(0);
let searchBlocked = new Uint8Array(0);

/** Deepest search `classicPathBudget` allows. */
const MAX_PATH_BUDGET = 125;

type ChartSearch = {
  /** Steps from the unit's square, or -1 where the search did not go. */
  depth: Int16Array;
  /** The square each reached square was first reached from. */
  parent: Int32Array;
};

/**
 * The one breadth-first search behind `1A9E:006C` and `1A9E:014A`: from the unit's
 * square over chart-passable squares, eight neighbours in `directions` order,
 * not expanding a square at `budget` depth. It stops when `goalIdx` comes off
 * the queue; pass -1 to search everything in reach. Passability of a square
 * does not depend on where it is entered from, so it is asked once per square.
 */
function chartSearch(
  game: Game,
  unit: Unit,
  grade: DosComputerGrade,
  goalIdx: number,
  budget: number,
  /**
   * [D] The computer's searches test only `table[chart glyph]` (`0x1ACE0`): the
   * fixed sea table for `006C`, the unit's mask for `014A`. No terrain, city or
   * friendly-stack rule, and an uncharted square passes.
   */
  dos: ClassicChartTable,
): ChartSearch {
  const cells = game.width * game.height;
  const depth = new Int16Array(cells).fill(-1);
  const parent = new Int32Array(cells).fill(-1);
  if (searchQueue.length !== cells) {
    searchQueue = new Int32Array(cells);
    searchBlocked = new Uint8Array(cells);
  } else searchBlocked.fill(0);
  const blocked = searchBlocked;
  const queue = searchQueue;
  // The search ends before the game changes again, so it reads the chart in place instead of a copied view.
  const glyphs = classicChartGlyphs(game, getChartSourceShared(game, unit.owner), unit.owner);
  const table = classicChartTable(game, unit, grade, dos);
  const startIdx = index(game, unit.position);
  // `playable` for whole-number squares: inside the rim.
  const width = game.width;
  const lastX = width - 1;
  const lastY = game.height - 1;
  let tail = 0;
  depth[startIdx] = 0;
  queue[tail++] = startIdx;
  for (let head = 0; head < tail; head++) {
    const here = queue[head]!;
    if (here === goalIdx) break;
    const d = depth[here]!;
    if (d >= budget) continue;
    const x = here % width;
    const y = Math.floor(here / width);
    for (const direction of directions) {
      const nx = x + direction.x;
      const ny = y + direction.y;
      if (!(nx > 0 && ny > 0 && nx < lastX && ny < lastY)) continue;
      const k = ny * width + nx;
      if (depth[k] !== -1 || blocked[k]) continue;
      // `0x1B01A` / `0x1AD18` [D]: the goal square is reached whatever its glyph.
      const onGoal = k === goalIdx;
      const open = table[glyphs[k]!] === 1;
      if (!onGoal && !open) {
        blocked[k] = 1;
        continue;
      }
      depth[k] = d + 1;
      parent[k] = here;
      queue[tail++] = k;
    }
  }
  return { depth, parent };
}

/**
 * ALG-AI-001 `1A9E:006C` / `0x400E`: goal reachable within DOS path budget on chart masks.
 * The DOS search reaches the goal whatever it holds, another unit's square
 * (`0x1DD44`) included.
 */
export function classicUnitReachableGoal(
  game: Game,
  unit: Unit,
  destination: Coord,
  grade: DosComputerGrade,
): boolean {
  const goalIdx = index(game, destination);
  if (index(game, unit.position) === goalIdx) return true;
  const budget = classicPathBudget(unit.position, destination);
  return chartSearch(game, unit, grade, goalIdx, budget, 'sea-2b3e').depth[goalIdx] !== -1;
}

/**
 * Sea path length for `1A9E:006C`, or null when no path fits the budget.
 * The ship's own square is length 0. `0x1DE2A` treats 0 as "no path".
 */
export function classicChartPathCost(
  game: Game,
  unit: Unit,
  destination: Coord,
  grade: DosComputerGrade,
): number | null {
  const goalIdx = index(game, destination);
  if (index(game, unit.position) === goalIdx) return 0;
  const budget = classicPathBudget(unit.position, destination);
  const found = chartSearch(game, unit, grade, goalIdx, budget, 'sea-2b3e').depth[goalIdx]!;
  return found === -1 ? null : found;
}

/**
 * `classicChartPathCost` from one unit to many destinations, for a caller that
 * measures several while nothing moves. One search to the deepest budget serves
 * them all: a destination's length is its depth in that search, and it counts
 * only when it fits that destination's own budget.
 */
export function classicChartPathCosts(
  game: Game,
  unit: Unit,
  grade: DosComputerGrade,
): (destination: Coord) => number | null {
  let search: ChartSearch | null = null;
  return destination => {
    const goalIdx = index(game, destination);
    if (index(game, unit.position) === goalIdx) return 0;
    search ??= chartSearch(game, unit, grade, -1, MAX_PATH_BUDGET, 'sea-2b3e');
    const budget = classicPathBudget(unit.position, destination);
    let found = search.depth[goalIdx]!;
    if (found === -1) {
      // `0x1B01A` [D]: the goal square is reached from any square the search expanded.
      for (const direction of directions) {
        const pos = { x: destination.x + direction.x, y: destination.y + direction.y };
        if (!playable(game, pos)) continue;
        const d = search.depth[index(game, pos)]!;
        if (d === -1 || d >= budget) continue;
        if (found === -1 || d + 1 < found) found = d + 1;
      }
    }
    if (found === -1 || found > budget) return null;
    return found;
  };
}

/**
 * `classicUnitReachableGoal` for a caller that tries one goal after another while nothing moves. The first
 * goal gets its own search, which stops as soon as it is reached and is usually the only one needed. From
 * the second goal on, one search to the deepest budget answers them all (`classicChartPathCosts`).
 */
export function classicUnitReachableGoals(
  game: Game,
  unit: Unit,
  grade: DosComputerGrade,
): (destination: Coord) => boolean {
  let first = true;
  let costs: ((destination: Coord) => number | null) | null = null;
  return destination => {
    if (first) {
      first = false;
      return classicUnitReachableGoal(game, unit, destination, grade);
    }
    costs ??= classicChartPathCosts(game, unit, grade);
    return costs(destination) !== null;
  };
}

/** The squares from the unit's square to `goalIdx`, or null when the search did not reach it. */
function chartPath(game: Game, search: ChartSearch, startIdx: number, goalIdx: number): Coord[] | null {
  if (search.depth[goalIdx] === -1) return null;
  const path: Coord[] = [];
  let cursor = goalIdx;
  while (true) {
    path.push({ x: cursor % game.width, y: Math.floor(cursor / game.width) });
    if (cursor === startIdx) break;
    cursor = search.parent[cursor]!;
    if (cursor === -1) return null;
  }
  path.reverse();
  return path;
}

/** ALG-AI-001 goal step `0x4714` → `1A9E:014A`: BFS toward goal with DOS depth budget on the unit's mask. */
export function classicRouteStep(
  game: Game,
  unit: Unit,
  destination: Coord,
  grade: DosComputerGrade,
): Coord | null {
  const goalIdx = index(game, destination);
  const startIdx = index(game, unit.position);
  if (startIdx === goalIdx) return null;
  const budget = classicPathBudget(unit.position, destination);
  const search = chartSearch(game, unit, grade, goalIdx, budget, 'unit-mask');
  return chartPath(game, search, startIdx, goalIdx)?.[1] ?? null;
}

/**
 * The whole route `classicRouteStep` plans, for drawing a computer unit's route
 * line: the same search, so its second square is the step the computer takes.
 */
export function classicRoutePath(
  game: Game,
  unit: Unit,
  destination: Coord,
  grade: DosComputerGrade,
): Coord[] | null {
  const goalIdx = index(game, destination);
  const startIdx = index(game, unit.position);
  if (startIdx === goalIdx) return [{ ...unit.position }];
  const budget = classicPathBudget(unit.position, destination);
  return chartPath(game, chartSearch(game, unit, grade, goalIdx, budget, 'unit-mask'), startIdx, goalIdx);
}

export type ClassicLegalDirectionResult = {
  step: Coord | null;
  /** Compass index used when `step` is set (`0x4C52` rotation winner). */
  directionIndex: number | null;
};

/**
 * ALG-AI-001 order `0x10` wander step (`0x4542`) [D]. Probe the heading three DOS ring
 * steps back (`8ADE = 3 * 8ADC`) with the move check `12C2:099C`; when that side is
 * open keep the current heading, otherwise start the `0x4C52` sweep from that side.
 * Exhaustion returns no step (DOS `-1`) and leaves the stored heading unchanged.
 */
export function classicArmyWanderStep(
  game: Game,
  unit: Unit,
  heading: number,
  grade: DosComputerGrade,
): ClassicLegalDirectionResult {
  const back = classicRotateDirectionIndex(heading, -3 * classicRandomRotationBias(unit));
  const d = directions[back]!;
  const side = { x: unit.position.x + d.x, y: unit.position.y + d.y };
  const sideOpen = classicMoveCheck(game, unit, side);
  return classicResolveLegalDirection(game, unit, sideOpen ? heading : back, grade);
}

/** ALG-AI-001 `0x4C52`: try up to eight rotations from a preferred compass index. */
export function classicResolveLegalDirection(
  game: Game,
  unit: Unit,
  preferredIndex: number,
  grade: DosComputerGrade,
): ClassicLegalDirectionResult {
  // The sweep only reads the chart and returns, so it needs no copied view.
  const view = getChartSourceShared(game, unit.owner);
  // DOS sweep: first probe is the preferred dir, then ±1 around the DOS ring.
  // No rim/border special case exists in `0x4C52` [D]; border tiles fail the tile probe.
  const bias = classicRandomRotationBias(unit);
  for (let attempt = 0; attempt < directions.length; attempt++) {
    const idx = classicRotateDirectionIndex(preferredIndex, attempt * bias);
    const dir = directions[idx]!;
    const step = { x: unit.position.x + dir.x, y: unit.position.y + dir.y };
    // `0x4C52` [D]: the move check `12C2:099C`, then the danger probe `0x4B52`.
    if (classicMoveCheck(game, unit, step) && classicDangerProbe(game, view, unit, step, grade)) {
      return { step, directionIndex: idx };
    }
  }
  return { step: null, directionIndex: null };
}

export function classicLegalDirectionStep(
  game: Game,
  unit: Unit,
  preferredIndex: number,
  grade: DosComputerGrade,
): Coord | null {
  return classicResolveLegalDirection(game, unit, preferredIndex, grade).step;
}