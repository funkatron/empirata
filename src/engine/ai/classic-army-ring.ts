import type { Coord, FactionId, Game } from '../types.js';
import { resolveAiPolicy } from './policy.js';

/** Twenty words at `player * 0x28 + 0xD02` in segment `0x2C86`. */
export const CLASSIC_ARMY_RING_SLOTS = 20;

function sameSquare(slot: Coord | null, at: Coord): boolean {
  return Boolean(slot && slot.x === at.x && slot.y === at.y);
}

function slotsFor(game: Game, faction: FactionId): Array<Coord | null> {
  const table = game.classicArmyRing ?? (game.classicArmyRing = {});
  const existing = table[faction];
  if (existing && existing.length === CLASSIC_ARMY_RING_SLOTS) return existing;
  const created: Array<Coord | null> = [];
  for (let index = 0; index < CLASSIC_ARMY_RING_SLOTS; index++) created.push(null);
  table[faction] = created;
  return created;
}

/**
 * `0x1EA94` [D]. Charting an enemy army inserts its square. A square already in the
 * ring is left alone. Otherwise it fills the highest empty slot. When every slot
 * is full, each slot shifts toward the higher index and the new square is slot 0.
 * Modern games do not write the ring.
 */
export function classicRememberArmyLocation(game: Game, faction: FactionId, at: Coord): void {
  if (resolveAiPolicy(game).kind !== 'classic-dos') return;
  const slots = slotsFor(game, faction);
  for (const slot of slots) {
    if (sameSquare(slot, at)) return;
  }
  for (let index = slots.length - 1; index >= 0; index--) {
    if (slots[index] !== null) continue;
    slots[index] = { x: at.x, y: at.y };
    return;
  }
  for (let index = slots.length - 1; index > 0; index--) {
    slots[index] = slots[index - 1] ?? null;
  }
  slots[0] = { x: at.x, y: at.y };
}

/**
 * `0x499E` [D], called from unit setup `0x3CA3`. A slot whose word is this unit's
 * square becomes 0. The same routine also clears the unused 30-word table.
 */
export function classicForgetArmyRingSquare(game: Game, faction: FactionId, at: Coord): void {
  if (resolveAiPolicy(game).kind !== 'classic-dos') return;
  const slots = game.classicArmyRing?.[faction];
  if (!slots) return;
  for (let index = 0; index < slots.length; index++) {
    if (!sameSquare(slots[index] ?? null, at)) continue;
    slots[index] = null;
  }
}
