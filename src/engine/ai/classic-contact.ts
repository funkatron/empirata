import type { Coord, Game, PlayerView, Unit, UnitType } from '../types.js';
import type { DosComputerGrade } from './classic-grades.js';
import { dosAiModeFlags } from './classic-grades.js';
import { CLASSIC_DOS_DIRECTION_ORDER } from './classic-order-tick.js';
import { classicResolveLegalDirection } from './classic-path.js';
import { nextRandom15 } from '../rng.js';
import { directions, index, playable } from '../world.js';

/**
 * DOS `0x4A2A` ship masks [D], words at `DS:4BD0` / `DS:4BDC` (image `145cfaba…`).
 * Attack is the first word, turn-away the second. Class bits are `6464[class] = 0x80 >> class`.
 */
const SHIP_MASKS: Partial<Record<UnitType, { attack: number; flee: number }>> = {
  destroyer: { attack: 0x78, flee: 0x87 },
  transport: { attack: 0x00, flee: 0xef },
  submarine: { attack: 0x3f, flee: 0xc0 },
  cruiser: { attack: 0xff, flee: 0x00 },
  carrier: { attack: 0x10, flee: 0xfd },
  battleship: { attack: 0xff, flee: 0x00 },
};

/** `6464` class bit for a charted unit. */
const CLASS_BIT: Readonly<Record<UnitType, number>> = Object.freeze({
  army: 0x80, fighter: 0x40, destroyer: 0x20, transport: 0x10,
  submarine: 0x08, cruiser: 0x04, carrier: 0x02, battleship: 0x01,
});

/** `0x4A2A` scans DOS directions 7 … 0 (SE first). */
const DOS_SCAN_7_TO_0: ReadonlyArray<number> = Object.freeze([7, 6, 5, 4, 3, 2, 1, 0]);

function neighbour(pos: Coord, dos: number): Coord {
  const d = directions[CLASSIC_DOS_DIRECTION_ORDER[dos]!]!;
  return { x: pos.x + d.x, y: pos.y + d.y };
}

/**
 * First adjacent charted enemy whose class bit is in `mask`. Ships skip a fighter over land
 * (`63CE`). Own glyphs and cities (class < 0) are not hits.
 */
function firstMaskHit(
  game: Game,
  view: PlayerView,
  ship: Unit,
  mask: number,
): { pos: Coord; dos: number } | null {
  if (mask === 0) return null;
  for (const dos of DOS_SCAN_7_TO_0) {
    const pos = neighbour(ship.position, dos);
    if (!playable(game, pos)) continue;
    const enemy = view.enemies.find(
      e => e.position.x === pos.x && e.position.y === pos.y && e.owner !== ship.owner,
    );
    if (!enemy) continue;
    if ((CLASS_BIT[enemy.kind] & mask) === 0) continue;
    if (enemy.kind === 'fighter' && view.cells[index(game, pos)]?.terrain === 'land') continue;
    return { pos, dos };
  }
  return null;
}

/**
 * Ship type-step contact `0x1D50E` [D], masks only.
 * Grade 1 (`62F4` = 0) uses the late pair: an attack hit replaces the step; a turn-away hit
 * sets the direction to that neighbor, then adds `rand % 3 + 3` and legalizes (`0x4C52`).
 * Grade 2 uses the early pair and skips the attack call when the order is 8 (go-home).
 * Not modelled here: `0x1DF56` and the explore probe `0x485E`, which in DOS can run before
 * the grade-1 pair and steal the step.
 */
export function classicShipContactStep(
  game: Game,
  view: PlayerView,
  ship: Unit,
  grade: DosComputerGrade,
  planned: Coord,
): { game: Game; step: Coord | null } {
  const masks = SHIP_MASKS[ship.kind];
  if (!masks) return { game, step: planned };
  const grade2 = dosAiModeFlags(grade)[6] === 1;
  const repairing = ship.order.kind === 'go-home';
  if (!grade2 || !repairing) {
    const attack = firstMaskHit(game, view, ship, masks.attack);
    if (attack) return { game, step: attack.pos };
  }
  const flee = firstMaskHit(game, view, ship, masks.flee);
  if (!flee) return { game, step: planned };
  const draw = nextRandom15(game.rng);
  const dos = (flee.dos + (draw.value % 3) + 3) & 7;
  const engine = CLASSIC_DOS_DIRECTION_ORDER[dos]!;
  const next = { ...game, rng: draw.next };
  const turned = classicResolveLegalDirection(next, ship, engine, grade);
  return { game: next, step: turned.step };
}
