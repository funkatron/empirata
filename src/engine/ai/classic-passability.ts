import type { Coord } from '../types.js';

function chebyshev(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** DOS path budget for `1A9E:006C` / `1A9E:014A`: `min(125, 2 * Chebyshev + 25)`. */
export function classicPathBudget(from: Coord, to: Coord): number {
  return Math.min(125, 2 * chebyshev(from, to) + 25);
}
