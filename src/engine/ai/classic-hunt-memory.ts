import type { ClassicHuntKind, Coord, FactionId, Game, UnitType } from '../types.js';
import { resolveAiPolicy } from './policy.js';

/** Five words per class at `0x5A + player*0x3C + class*0xA`. */
export const CLASSIC_HUNT_SLOT_COUNT = 5;

const HUNT_KINDS: readonly ClassicHuntKind[] = [
  'destroyer',
  'transport',
  'submarine',
  'cruiser',
  'carrier',
  'battleship',
];

function isHuntKind(kind: UnitType): kind is ClassicHuntKind {
  return HUNT_KINDS.some(huntKind => huntKind === kind);
}

function slotsFor(game: Game, faction: FactionId, kind: ClassicHuntKind): Array<Coord | null> {
  const memory = game.classicHuntMemory ?? (game.classicHuntMemory = {});
  const table = memory[faction] ?? (memory[faction] = {});
  const existing = table[kind];
  if (existing && existing.length === CLASSIC_HUNT_SLOT_COUNT) return existing;
  const created: Array<Coord | null> = [null, null, null, null, null];
  table[kind] = created;
  return created;
}

/**
 * `0x1EB32` [D]. The sight chain passes a map location and a unit type.
 * The same location is ignored. Otherwise the first empty slot is used.
 * When all five are full, slots shift toward the end and the new location is first.
 * Classes 0 and 1 are not in this 60-byte table. Modern games do not write it.
 */
export function classicRememberHuntSighting(
  game: Game,
  faction: FactionId,
  kind: UnitType,
  at: Coord,
): void {
  if (resolveAiPolicy(game).kind !== 'classic-dos') return;
  if (!isHuntKind(kind)) return;
  const slots = slotsFor(game, faction, kind);
  for (const slot of slots) {
    if (slot && slot.x === at.x && slot.y === at.y) return;
  }
  const empty = slots.findIndex(slot => slot === null);
  if (empty >= 0) {
    slots[empty] = { x: at.x, y: at.y };
    return;
  }
  for (let index = CLASSIC_HUNT_SLOT_COUNT - 1; index > 0; index--) {
    slots[index] = slots[index - 1] ?? null;
  }
  slots[0] = { x: at.x, y: at.y };
}
