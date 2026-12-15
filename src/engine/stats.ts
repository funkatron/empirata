import type { FactionId, Game } from './types.js';

/** What a side has done in a match so far. Never read by rules or by either computer policy. */
export type SideStats = {
  /** Units a city finished building. */
  unitsBuilt: number;
  /** Of those, transports. */
  transportsBuilt: number;
  /** Own units removed for any reason: combat, a failed city attack, lost cargo, a fighter out of fuel. */
  unitsLost: number;
  /** Enemy units this side destroyed: in combat (cargo included), in a captured city, or by repelling an attack. */
  unitsDestroyed: number;
  citiesCaptured: number;
  /** Own cities an enemy captured. */
  citiesLost: number;
  /** Armies that went aboard a transport. */
  armiesLoaded: number;
  /** Armies that left a transport onto land outside a home port. */
  armiesLanded: number;
  /** Unit-turns ended without moving, with no order, and not aboard. */
  idleTurns: number;
};
export type MatchStats = {
  /** The round counting began in: 1 for a new game, later for a save from before statistics existed. */
  since: number;
  sides: Partial<Record<FactionId, SideStats>>;
};
export const STAT_KEYS = [
  'unitsBuilt', 'transportsBuilt', 'unitsLost', 'unitsDestroyed', 'citiesCaptured', 'citiesLost',
  'armiesLoaded', 'armiesLanded', 'idleTurns',
] as const satisfies readonly (keyof SideStats)[];

function emptySide(): SideStats {
  return { unitsBuilt: 0, transportsBuilt: 0, unitsLost: 0, unitsDestroyed: 0, citiesCaptured: 0, citiesLost: 0,
    armiesLoaded: 0, armiesLanded: 0, idleTurns: 0 };
}
/** Start counting if this game has no statistics yet. Mutates `g`. */
export function ensureStats(g: Game): MatchStats {
  return g.stats ??= { since: g.round, sides: {} };
}
/** Add to one of a side's counters. Mutates `g`. */
export function countStat(g: Game, faction: FactionId, key: keyof SideStats, amount = 1): void {
  if (amount <= 0) return;
  const stats = ensureStats(g);
  const side = stats.sides[faction] ??= emptySide();
  side[key] += amount;
}
/** A side's counters, all zero when nothing was counted yet. A copy. */
export function sideStats(game: Game, faction: FactionId): SideStats {
  return { ...emptySide(), ...game.stats?.sides[faction] };
}
/** The round counting began in, or null when this game has not counted anything yet. */
export function statsSince(game: Game): number | null {
  return game.stats?.since ?? null;
}
