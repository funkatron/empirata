/**
 * DOS per-city tally `ES:51A` [D] (image `145cfaba…`).
 *
 * Word at `player * 0xC8 + city * 2`. New game `0xF0D2` stores 0. The only
 * store of 1 is the first chart of a city this player does not own (`0x1EA21`).
 * Capture `0x19809` stores 0 for the capturer only. Grade 2 army accept
 * `0x1F55C` adds 1. A committed transport objective `0x1DC2E` adds cargo, and
 * the standing scan at the tail of `0x30EB` (`0x33FD`, `0x3478`) does the same
 * for an order that is already in force.
 */
import type { FactionId, Game, Unit } from '../types.js';
import { cityAt } from '../world.js';

export function classicCityTallyOf(game: Game, faction: FactionId, cityId: string): number {
  const tally = game.knowledge[faction]?.classicCityTally;
  if (!tally) return 0;
  const value = tally[cityId];
  if (value === undefined) return 0;
  return value;
}

/** `(0x78 − 6368[p]) / 10` at `0x1F516`. Combat 50 → 7. */
export function classicArmyCityTallyCap(combat: number): number {
  return Math.trunc((120 - combat) / 10);
}

/**
 * Grade 2 transport cap at `0x1DA8C` / `0x1DBA1`.
 * Neutral: `0x78 − combat/10`. Enemy: `0xB4 − combat/10`.
 * Combat 50 → 115 and 175.
 */
export function classicTransportCityTallyCap(combat: number, neutral: boolean): number {
  const tenth = Math.trunc(combat / 10);
  if (neutral) return 120 - tenth;
  return 180 - tenth;
}

export function classicPlayerCombat(game: Game, faction: FactionId): number {
  const player = game.players.find(entry => entry.id === faction);
  if (!player) return 50;
  return player.combatEfficiency;
}

export function classicAddCityTally(game: Game, faction: FactionId, cityId: string, by: number): void {
  const knowledge = game.knowledge[faction];
  if (!knowledge.classicCityTally) knowledge.classicCityTally = {};
  const current = knowledge.classicCityTally[cityId] ?? 0;
  knowledge.classicCityTally[cityId] = current + by;
}

/** `0x19809`: one word, the player who just took the city. */
export function classicClearCityTally(game: Game, faction: FactionId, cityId: string): void {
  const knowledge = game.knowledge[faction];
  if (!knowledge.classicCityTally) knowledge.classicCityTally = {};
  knowledge.classicCityTally[cityId] = 0;
}

/**
 * A save from before this word has no record. Cities already on the chart
 * and not owned by this player become 1, and that seeding does not reset
 * sailing orders. An explicit 0 (a capture) is left at 0.
 */
export function classicSeedLegacyCityTally(game: Game, faction: FactionId): void {
  const knowledge = game.knowledge[faction];
  if (knowledge.classicCityTally) return;
  const seeded: Record<string, number> = {};
  for (const id of Object.keys(knowledge.cities)) {
    const intel = knowledge.cities[id];
    if (!intel) continue;
    if (intel.owner === faction) continue;
    seeded[id] = 1;
  }
  knowledge.classicCityTally = seeded;
}

/**
 * `0x1EA21`. Returns true only when the word was 0, which is the first-chart
 * reset of transport orders 3 and `0xD`. A later sight leaves the word alone.
 */
export function classicMarkForeignChart(game: Game, faction: FactionId, cityId: string): boolean {
  const knowledge = game.knowledge[faction];
  const tally = knowledge.classicCityTally?.[cityId] ?? 0;
  if (tally !== 0) return false;
  if (!knowledge.classicCityTally) knowledge.classicCityTally = {};
  knowledge.classicCityTally[cityId] = 1;
  return true;
}

function cargoCount(game: Game, shipId: string): number {
  let count = 0;
  for (const unit of game.units) {
    if (unit.aboard === shipId) count += 1;
  }
  return count;
}

/** Cargo add at the end of a successful `0xDA38` (`0x1DC2E`). */
export function classicCommitTransportCityTally(game: Game, ship: Unit, cityId: string): void {
  classicAddCityTally(game, ship.owner, cityId, cargoCount(game, ship.id));
}

/**
 * `0x30EB`, once per classic turn, before production. First the city loop at `0x31A4` [D]
 * sets every nonzero city word back to 1 (`0x31D0`), so the word counts only what is
 * committed now. Then the tail (`0x3303`) adds: an army already on order `0xF` adds 1 when
 * the city word is nonzero, and a transport already on order `0xB` adds its cargo. The cap
 * is not applied here; the next assignment is what the cap rejects.
 */
export function classicAccountStandingTallies(game: Game, faction: FactionId): void {
  classicResetCityTallies(game, faction);
  for (const unit of game.units) {
    if (unit.owner !== faction || unit.aboard) continue;
    accountStandingUnit(game, faction, unit);
  }
}

/** `0x31A4`–`0x31D0` [D]: a nonzero city word becomes 1; a zero word (city not yet charted, or just captured) stays 0. */
export function classicResetCityTallies(game: Game, faction: FactionId): void {
  const tally = game.knowledge[faction]?.classicCityTally;
  if (!tally) return;
  for (const id of Object.keys(tally)) {
    if (tally[id] !== 0) tally[id] = 1;
  }
}

function accountStandingUnit(game: Game, faction: FactionId, unit: Unit): void {
  if (unit.kind === 'army' && unit.order.kind === 'move-to') {
    const city = cityAt(game, unit.order.destination);
    if (!city) return;
    if (classicCityTallyOf(game, faction, city.id) === 0) return;
    classicAddCityTally(game, faction, city.id, 1);
    return;
  }
  if (unit.kind !== 'transport') return;
  if (unit.classicSailOrder !== 0xb) return;
  const cityId = unit.classicSailCityId;
  if (!cityId) return;
  if (classicCityTallyOf(game, faction, cityId) === 0) return;
  classicAddCityTally(game, faction, cityId, cargoCount(game, unit.id));
}
