import type { Coord, FactionId, Game, PlayerView, Unit } from '../types.js';
import { directions } from '../world.js';
import type { DosComputerGrade } from './classic-grades.js';
import { classicPathBudget, classicTilePassableChart } from './classic-passability.js';
import { classicRandomRotationBias, classicRotateDirectionIndex } from './classic-order-tick.js';
import { getPlayerViewShared } from '../knowledge.js';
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

/**
 * ALG-AI-001 `1A9E:006C` / `0x400E`: goal reachable within DOS path budget on chart masks.
 * `allowFriendlyOnGoal` is for a destination that is another unit's square (`0x1DD44`).
 * DOS passability there is the chart glyph. Movement still refuses to path onto a friend.
 */
export function classicUnitReachableGoal(
  game: Game,
  unit: Unit,
  destination: Coord,
  grade: DosComputerGrade,
  allowFriendlyOnGoal = false,
): boolean {
  const start = unit.position;
  const goalIdx = index(game, destination);
  const startIdx = index(game, start);
  if (startIdx === goalIdx) return true;
  const view = getPlayerViewShared(game, unit.owner);
  const budget = classicPathBudget(start, destination);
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
      if (!playable(game, pos)) continue;
      const k = index(game, pos);
      if (visited.has(k)) continue;
      const goalSquare = allowFriendlyOnGoal && k === goalIdx;
      if (!classicTilePassableChart(game, view, unit.owner, unit, pos, grade, goalSquare)) continue;
      visited.add(k);
      queue.push({ idx: k, depth: depth + 1 });
    }
  }
  return false;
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
  const startIdx = index(game, unit.position);
  if (startIdx === goalIdx) return 0;
  const view = getPlayerViewShared(game, unit.owner);
  const budget = classicPathBudget(unit.position, destination);
  const visited = new Set<number>([startIdx]);
  const queue: Array<{ idx: number; depth: number }> = [{ idx: startIdx, depth: 0 }];
  for (let head = 0; head < queue.length; head++) {
    const { idx: here, depth } = queue[head]!;
    if (here === goalIdx) return depth;
    if (depth >= budget) continue;
    const x = here % game.width;
    const y = Math.floor(here / game.width);
    for (const direction of directions) {
      const pos = { x: x + direction.x, y: y + direction.y };
      if (!playable(game, pos)) continue;
      const k = index(game, pos);
      if (visited.has(k)) continue;
      if (!classicTilePassableChart(game, view, unit.owner, unit, pos, grade)) continue;
      visited.add(k);
      queue.push({ idx: k, depth: depth + 1 });
    }
  }
  return null;
}

/** ALG-AI-001 goal step: BFS toward goal with DOS depth budget. */
export function classicRouteStep(
  game: Game,
  unit: Unit,
  destination: Coord,
  grade: DosComputerGrade,
  allowFriendlyOnGoal = false,
): Coord | null {
  const start = unit.position;
  const goalIdx = index(game, destination);
  const startIdx = index(game, start);
  if (startIdx === goalIdx) return null;
  if (!classicUnitReachableGoal(game, unit, destination, grade, allowFriendlyOnGoal)) return null;
  const view = getPlayerViewShared(game, unit.owner);
  const budget = classicPathBudget(start, destination);
  const visited = new Set<number>([startIdx]);
  const parent = new Map<number, number>();
  const queue: Array<{ idx: number; depth: number }> = [{ idx: startIdx, depth: 0 }];
  for (let head = 0; head < queue.length; head++) {
    const { idx: here, depth } = queue[head]!;
    if (here === goalIdx) break;
    if (depth >= budget) continue;
    const x = here % game.width;
    const y = Math.floor(here / game.width);
    for (const direction of directions) {
      const pos = { x: x + direction.x, y: y + direction.y };
      if (!playable(game, pos)) continue;
      const k = index(game, pos);
      if (visited.has(k)) continue;
      const goalSquare = allowFriendlyOnGoal && k === goalIdx;
      if (!classicTilePassableChart(game, view, unit.owner, unit, pos, grade, goalSquare)) continue;
      visited.add(k);
      parent.set(k, here);
      queue.push({ idx: k, depth: depth + 1 });
    }
  }
  if (!visited.has(goalIdx)) return null;
  let cursor = goalIdx;
  while (parent.get(cursor) !== startIdx) {
    const previous = parent.get(cursor);
    if (previous === undefined) return null;
    cursor = previous;
  }
  return { x: cursor % game.width, y: Math.floor(cursor / game.width) };
}

/** Full chart path for UI overlays (same constraints as `classicRouteStep`). */
export function classicRoutePath(
  game: Game,
  unit: Unit,
  destination: Coord,
  grade: DosComputerGrade,
): Coord[] | null {
  const start = unit.position;
  const goalIdx = index(game, destination);
  const startIdx = index(game, start);
  if (startIdx === goalIdx) return [{ ...start }];
  if (!classicUnitReachableGoal(game, unit, destination, grade)) return null;
  const view = getPlayerViewShared(game, unit.owner);
  const budget = classicPathBudget(start, destination);
  const visited = new Set<number>([startIdx]);
  const parent = new Map<number, number>();
  const queue: Array<{ idx: number; depth: number }> = [{ idx: startIdx, depth: 0 }];
  for (let head = 0; head < queue.length; head++) {
    const { idx: here, depth } = queue[head]!;
    if (here === goalIdx) break;
    if (depth >= budget) continue;
    const x = here % game.width;
    const y = Math.floor(here / game.width);
    for (const direction of directions) {
      const pos = { x: x + direction.x, y: y + direction.y };
      if (!playable(game, pos)) continue;
      const k = index(game, pos);
      if (visited.has(k)) continue;
      if (!classicTilePassableChart(game, view, unit.owner, unit, pos, grade)) continue;
      visited.add(k);
      parent.set(k, here);
      queue.push({ idx: k, depth: depth + 1 });
    }
  }
  if (!visited.has(goalIdx)) return null;
  const path: Coord[] = [];
  let cursor = goalIdx;
  while (true) {
    path.push({ x: cursor % game.width, y: Math.floor(cursor / game.width) });
    if (cursor === startIdx) break;
    const previous = parent.get(cursor);
    if (previous === undefined) return null;
    cursor = previous;
  }
  path.reverse();
  return path;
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
  const view = getPlayerViewShared(game, unit.owner);
  const back = classicRotateDirectionIndex(heading, -3 * classicRandomRotationBias(unit));
  const d = directions[back]!;
  const side = { x: unit.position.x + d.x, y: unit.position.y + d.y };
  const sideOpen = playable(game, side) && classicTilePassableChart(game, view, unit.owner, unit, side, grade);
  return classicResolveLegalDirection(game, unit, sideOpen ? heading : back, grade);
}

/** ALG-AI-001 `0x4C52`: try up to eight rotations from a preferred compass index. */
export function classicResolveLegalDirection(
  game: Game,
  unit: Unit,
  preferredIndex: number,
  grade: DosComputerGrade,
): ClassicLegalDirectionResult {
  const view = getPlayerViewShared(game, unit.owner);
  // DOS sweep: first probe is the preferred dir, then ±1 around the DOS ring.
  // No rim/border special case exists in `0x4C52` [D]; border tiles fail the tile probe.
  const bias = classicRandomRotationBias(unit);
  for (let attempt = 0; attempt < directions.length; attempt++) {
    const idx = classicRotateDirectionIndex(preferredIndex, attempt * bias);
    const dir = directions[idx]!;
    const step = { x: unit.position.x + dir.x, y: unit.position.y + dir.y };
    if (classicTilePassableChart(game, view, unit.owner, unit, step, grade)) {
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