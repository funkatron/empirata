import type { ClassicHuntKind, Coord, Game, Unit } from '../types.js';
import type { DosComputerGrade } from './classic-grades.js';
import { classicChartPathCost } from './classic-path.js';

/**
 * `DS:4BE4` hunt masks [D]. Class bits are `6464[class] = 0x80 >> class`.
 * `0x38` is destroyer, transport, and submarine. `0x3E` is destroyer through carrier.
 * `0x3A` is destroyer, transport, submarine, and carrier. `0x3F` is destroyer through battleship.
 */
const HUNT_MASK: Readonly<Record<ClassicHuntKind, number>> = Object.freeze({
  destroyer: 0x38,
  transport: 0x00,
  submarine: 0x38,
  cruiser: 0x3e,
  carrier: 0x3a,
  battleship: 0x3f,
});

/** `6464` bit for the classes `0x1DE2A` scans (2 … 7). */
const CLASS_BIT: Readonly<Record<ClassicHuntKind, number>> = Object.freeze({
  destroyer: 0x20,
  transport: 0x10,
  submarine: 0x08,
  cruiser: 0x04,
  carrier: 0x02,
  battleship: 0x01,
});

/** Class order inside `0x1DE2A`: destroyer, then transport, through battleship. */
const HUNT_CLASS_ORDER: readonly ClassicHuntKind[] = [
  'destroyer',
  'transport',
  'submarine',
  'cruiser',
  'carrier',
  'battleship',
];

function chebyshev(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/**
 * `0x1DE2A` [D]. Among remembered enemy locations whose class bit is in this ship's
 * mask, keep one when its Chebyshev distance and its sea path length are both within
 * the running best. A path of length 0 does not count. The best then becomes that
 * path length minus 1, so a later tie loses.
 * The trace does not quote the initial best word. `0x7FFF` is above the path budget,
 * so the first reachable location is accepted.
 * Callers: warship reissue keeps order 5. The carrier caller rewrites the order to
 * `0xA` after the unmodelled station search, and is not used here.
 */
function huntMask(kind: Unit['kind']): number {
  if (kind === 'destroyer' || kind === 'submarine') return HUNT_MASK.destroyer;
  if (kind === 'cruiser') return HUNT_MASK.cruiser;
  if (kind === 'carrier') return HUNT_MASK.carrier;
  if (kind === 'battleship') return HUNT_MASK.battleship;
  return 0;
}

export function classicShipHunt(game: Game, ship: Unit, grade: DosComputerGrade): Coord | null {
  const mask = huntMask(ship.kind);
  if (!mask) return null;
  const table = game.classicHuntMemory?.[ship.owner];
  if (!table) return null;
  let best = 0x7fff;
  let chosen: Coord | null = null;
  for (const kind of HUNT_CLASS_ORDER) {
    if ((CLASS_BIT[kind] & mask) === 0) continue;
    const slots = table[kind];
    if (!slots) continue;
    for (const slot of slots) {
      if (!slot) continue;
      const distance = chebyshev(ship.position, slot);
      if (distance > best) continue;
      const cost = classicChartPathCost(game, ship, slot, grade);
      if (cost === null || cost === 0 || cost > best) continue;
      best = cost - 1;
      chosen = { x: slot.x, y: slot.y };
    }
  }
  return chosen;
}
