import type { Coord, FactionId, Game, PlayerView, Unit } from '../types.js';
import { playable } from '../world.js';

function chebyshev(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/**
 * A square a person's planned route may cross, on the faction chart (not the
 * true world): charted, not another of the side's stacks, an own city, or the
 * unit's own terrain. It draws routes only (`classicRoutePath`); the computer
 * moves by `classicMoveCheck` (`12C2:099C`) and the chart masks
 * (`classic-chart-mask.ts`). DOS has no grade-2 coastal rule here.
 */
export function classicTilePassableChart(
  game: Game,
  view: PlayerView,
  faction: FactionId,
  unit: Unit,
  pos: Coord,
  ignoreFriendlyStack = false,
  friendly?: Uint8Array,
): boolean {
  if (!playable(game, pos)) return false;
  const cellIdx = pos.y * game.width + pos.x;
  const cell = view.cells[cellIdx];
  if (!cell || cell.terrain === null) return false;
  // `friendly` is the same answer for every square, worked out once (`classicFriendlySquares`).
  const friendlyStack =
    (friendly
      ? friendly[cellIdx] === 1
      : view.ownUnits.some(
          u => !u.aboard && u.id !== unit.id && u.position.x === pos.x && u.position.y === pos.y,
        )) && !cell.city;
  if (friendlyStack && !ignoreFriendlyStack) return false;
  if (cell.city) return cell.city.owner === faction;
  if (unit.kind === 'army') return cell.terrain === 'land';
  if (unit.kind === 'fighter') return true;
  return cell.terrain === 'sea';
}

/**
 * Squares that hold another unit of the view's side that is not aboard: the
 * friendly-stack test of `classicTilePassableChart`, for a search that asks it
 * about many squares.
 */
export function classicFriendlySquares(game: Game, view: PlayerView, unit: Unit): Uint8Array {
  const squares = new Uint8Array(game.width * game.height);
  for (const u of view.ownUnits) {
    if (u.aboard || u.id === unit.id) continue;
    const { x, y } = u.position;
    if (x < 0 || y < 0 || x >= game.width || y >= game.height) continue;
    squares[y * game.width + x] = 1;
  }
  return squares;
}

export function classicPathBudget(from: Coord, to: Coord): number {
  return Math.min(125, 2 * chebyshev(from, to) + 25);
}