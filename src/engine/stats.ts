import type { FactionId, Game, UnitType } from './types.js';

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
  /** One point per finished round, oldest first. Absent in a save from 0.12.9, which counted without it. */
  history?: RoundPoint[];
  /** Losses and kills by unit type. Absent in a save from before 0.13.39 until the next unit is lost. */
  byType?: { since: number; sides: Partial<Record<FactionId, UnitTallies>> };
};
export type UnitTally = Partial<Record<UnitType, number>>;
/** A side's own units lost and enemy units destroyed, by type. */
export type UnitTallies = { lost: UnitTally; destroyed: UnitTally };
/** What each side held when a round ended. */
export type RoundPoint = {
  round: number;
  sides: Partial<Record<FactionId, { cities: number; units: number }>>;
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
/** The round counts by unit type began in: later than round 1 when units were lost before they existed. */
function typeCountsSince(game: Game): number {
  const stats = game.stats;
  if (stats?.byType) return stats.byType.since;
  if (!stats) return game.round;
  return Object.values(stats.sides).some(side => side.unitsLost || side.unitsDestroyed) ? game.round : stats.since;
}
/** Count one unit of `faction` lost, and destroyed by `creditTo` when another side brought that about. Mutates `g`. */
export function countLostUnit(g: Game, faction: FactionId, kind: UnitType, creditTo: FactionId | null = null): void {
  const byType = ensureStats(g).byType ??= { since: typeCountsSince(g), sides: {} };
  const add = (side: FactionId, list: keyof UnitTallies): void => {
    const tally = (byType.sides[side] ??= { lost: {}, destroyed: {} })[list];
    tally[kind] = (tally[kind] ?? 0) + 1;
  };
  countStat(g, faction, 'unitsLost');
  add(faction, 'lost');
  if (!creditTo || creditTo === faction) return;
  countStat(g, creditTo, 'unitsDestroyed');
  add(creditTo, 'destroyed');
}
/** A side's losses and kills by unit type, and the round counting them began in. A copy. */
export function unitTallies(game: Game, faction: FactionId): UnitTallies & { since: number } {
  const side = game.stats?.byType?.sides[faction];
  return { since: typeCountsSince(game), lost: { ...side?.lost }, destroyed: { ...side?.destroyed } };
}
/**
 * What the war report (manual p. 51) says beyond a side's own view: how many cities the world has, which the
 * original tells every player, and the side's tallies. Kept out of `PlayerView`, which holds only what a side knows
 * and is what the computer plans from.
 */
export type WarFacts = UnitTallies & { cities: number; since: number };
export function warFacts(game: Game, faction: FactionId): WarFacts {
  return { cities: game.cities.length, ...unitTallies(game, faction) };
}
/** A side's counters, all zero when nothing was counted yet. A copy. */
export function sideStats(game: Game, faction: FactionId): SideStats {
  return { ...emptySide(), ...game.stats?.sides[faction] };
}
/** The round counting began in, or null when this game has not counted anything yet. */
export function statsSince(game: Game): number | null {
  return game.stats?.since ?? null;
}
/** Note what each side holds as the current round ends. Mutates `g`. Call once per round, before the round number advances. */
export function recordRound(g: Game): void {
  const stats = ensureStats(g), point: RoundPoint = { round: g.round, sides: {} };
  for (const player of g.players) {
    point.sides[player.id] = {
      cities: g.cities.filter(city => city.owner === player.id).length,
      units: g.units.filter(unit => unit.owner === player.id).length,
    };
  }
  (stats.history ??= []).push(point);
}
/** The recorded rounds, oldest first. Empty when nothing was recorded. */
export function statsHistory(game: Game): readonly RoundPoint[] {
  return game.stats?.history ?? [];
}
