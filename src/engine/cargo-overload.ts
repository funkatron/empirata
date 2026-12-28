import type { Game, Unit } from './types.js';
import { countLostUnit } from './stats.js';
import { capacity } from './units.js';
import { cityAt } from './world.js';
import { resolveAiPolicy } from './ai/policy.js';

/** ALG-007 slot table length. */
export const DOS_SLOT_COUNT = 1000;

/** Lowest free DOS slot, or 0 when the table is full. The caller still enforces the cap. */
export function lowestFreeDosSlot(units: readonly Unit[]): number {
  const used = new Set<number>();
  for (const unit of units) {
    if (unit.dosSlot !== undefined) used.add(unit.dosSlot);
  }
  for (let slot = 0; slot < DOS_SLOT_COUNT; slot++) {
    if (!used.has(slot)) return slot;
  }
  return 0;
}

/** Give `unit` the lowest free slot. Existing slots stay put. */
export function assignFreshDosSlot(units: readonly Unit[], unit: Unit): void {
  unit.dosSlot = lowestFreeDosSlot(units);
}

/**
 * Stamp any unit that never received a slot, in array order.
 * A later production then reuses the lowest freed index, matching `1E46:077B`.
 */
export function ensureDosSlots(units: Unit[]): void {
  const used = new Set<number>();
  for (const unit of units) {
    if (unit.dosSlot === undefined) continue;
    if (used.has(unit.dosSlot)) {
      delete unit.dosSlot;
      continue;
    }
    used.add(unit.dosSlot);
  }
  let slot = 0;
  for (const unit of units) {
    if (unit.dosSlot !== undefined) continue;
    while (slot < DOS_SLOT_COUNT && used.has(slot)) slot++;
    const assigned = slot < DOS_SLOT_COUNT ? slot : 0;
    unit.dosSlot = assigned;
    used.add(assigned);
    slot = assigned + 1;
  }
}

/** `ES:6D9E`: one past the highest live DOS slot. Holes below that stay in the scan. */
export function dosUnitHighWater(units: readonly Unit[]): number {
  let high = 0;
  for (const unit of units) {
    if (unit.dosSlot === undefined) continue;
    if (unit.dosSlot + 1 > high) high = unit.dosSlot + 1;
  }
  return high;
}

function slotRank(unit: Unit): number {
  if (unit.dosSlot !== undefined) return unit.dosSlot;
  return 0;
}

/** ALG-011 `0x18F05`: human overload scan may stop at capacity on a city square. */
function humanOverloadCityStop(game: Game, ship: Unit): boolean {
  if (resolveAiPolicy(game).kind !== 'classic-dos') return false;
  if (game.scenario === 'ai-vs-ai') return false;
  if (ship.owner !== game.active) return false;
  return cityAt(game, ship.position) !== null;
}

/**
 * ALG-011: walk DOS slots from high to low. The first `capacity` matching
 * cargo survive. A reused low slot is destroyed before an older high slot.
 * Mutates the supplied cloned game; does not consume RNG.
 */
export function resolveCargoOverload(game: Game, ship: Unit): string[] {
  if (ship.kind !== 'transport' && ship.kind !== 'carrier') return [];
  ensureDosSlots(game.units);
  const limit = capacity(ship) ?? 0;
  const cargoKind = ship.kind === 'transport' ? 'army' : 'fighter';
  const indexed = game.units
    .filter(unit => unit.aboard === ship.id && unit.kind === cargoKind)
    .sort((a, b) => slotRank(b) - slotRank(a));
  const cityStop = humanOverloadCityStop(game, ship);
  const doomed: string[] = [];
  let kept = 0;
  for (const unit of indexed) {
    if (kept < limit) {
      kept++;
      continue;
    }
    if (cityStop) break;
    doomed.push(unit.id);
  }
  if (!doomed.length) return [];
  const doomedSet = new Set(doomed);
  doomed.forEach(() => countLostUnit(game, ship.owner, cargoKind));
  game.units = game.units.filter(unit => !doomedSet.has(unit.id));
  return doomed;
}
