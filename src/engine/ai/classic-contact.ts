import type { Coord, Game, PlayerView, Unit, UnitType } from '../types.js';
import type { DosComputerGrade } from './classic-grades.js';
import { dosAiModeFlags } from './classic-grades.js';
import { classicCarrierLink } from './classic-carrier.js';
import { CLASSIC_DOS_DIRECTION_ORDER } from './classic-order-tick.js';
import { classicTilePassableChart } from './classic-passability.js';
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

function dosIndexOfNeighbor(from: Coord, to: Coord): number | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  for (let dos = 0; dos < 8; dos++) {
    const delta = directions[CLASSIC_DOS_DIRECTION_ORDER[dos]!]!;
    if (delta.x === dx && delta.y === dy) return dos;
  }
  return null;
}

/**
 * `0x1D50E` skips `0x485E` for order 8, for a transport on order `0xB`, and for a
 * carrier whose `180C` is still the spawn value `-1`.
 */
function classicShipExploreSkipped(ship: Unit): boolean {
  if (ship.order.kind === 'go-home') return true;
  if (ship.kind === 'transport' && ship.classicSailOrder === 0xb) return true;
  if (ship.kind === 'carrier' && classicCarrierLink(ship) < 0) return true;
  return false;
}

/**
 * `03BF:0C6E` (`0x485E`) [D] on a ship that already has a direction.
 * Start at that direction with bit 0 set, then add 2. After four tries the
 * next add also includes 1, so the scan finishes the other four headings.
 * The first passable neighbor whose tile two steps out is still uncharted
 * (chart glyph 0) replaces the direction. `0x1D50E` then returns before the
 * grade-1 masks.
 */
function classicShipExploreStep(
  game: Game,
  view: PlayerView,
  ship: Unit,
  grade: DosComputerGrade,
  planned: Coord,
): Coord | null {
  if (classicShipExploreSkipped(ship)) return null;
  const start = dosIndexOfNeighbor(ship.position, planned);
  if (start === null) return null;
  let heading = start | 1;
  let counter = 8;
  while (counter > 0) {
    const dos = heading & 7;
    const first = neighbour(ship.position, dos);
    const passable =
      playable(game, first) &&
      classicTilePassableChart(game, view, ship.owner, ship, first, grade);
    if (passable) {
      const delta = directions[CLASSIC_DOS_DIRECTION_ORDER[dos]!]!;
      const second = { x: ship.position.x + 2 * delta.x, y: ship.position.y + 2 * delta.y };
      if (playable(game, second) && view.cells[index(game, second)]?.terrain === null) return first;
    }
    counter -= 1;
    heading += 2;
    if (counter === 4) heading += 1;
  }
  return null;
}

/**
 * One `0x4A2A` pair. An attack hit replaces the step. A turn-away hit adds
 * `rand % 3 + 3` and legalizes. `hit` is false when neither mask matches.
 */
function classicContactMaskPair(
  game: Game,
  view: PlayerView,
  ship: Unit,
  grade: DosComputerGrade,
  planned: Coord,
  skipAttack: boolean,
): { game: Game; step: Coord | null; hit: boolean } {
  const masks = SHIP_MASKS[ship.kind];
  if (!masks) return { game, step: planned, hit: false };
  if (!skipAttack) {
    const attack = firstMaskHit(game, view, ship, masks.attack);
    if (attack) return { game, step: attack.pos, hit: true };
  }
  const flee = firstMaskHit(game, view, ship, masks.flee);
  if (!flee) return { game, step: planned, hit: false };
  const draw = nextRandom15(game.rng);
  const dos = (flee.dos + (draw.value % 3) + 3) & 7;
  const engine = CLASSIC_DOS_DIRECTION_ORDER[dos]!;
  const next = { ...game, rng: draw.next };
  const turned = classicResolveLegalDirection(next, ship, engine, grade);
  return { game: next, step: turned.step, hit: true };
}

/** Whether `classicShipContactStep` does anything for this kind of unit; it returns the planned step unchanged otherwise. */
export function classicShipHasContactStep(kind: Unit['kind']): boolean {
  return SHIP_MASKS[kind] !== undefined;
}

/**
 * Ship type-step contact `0x1D50E` [D].
 * Grade 1 (`62F4` = 0) skips the early pair. `0x485E` runs, and a hit returns
 * that step. A miss uses the late pair.
 * Grade 2 runs the early pair first and skips the attack call when the order
 * is 8 (go-home). A hit returns before the probe. A miss still probes, except
 * a transport on order `0xE`, and the late pair does not run.
 * `0x1DF56` is called from here only when the order is not `0xE`, and the body
 * returns at once unless the order is `0xE`, so the call does not change the step.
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
  if (grade2) {
    const early = classicContactMaskPair(game, view, ship, grade, planned, ship.order.kind === 'go-home');
    if (early.hit) return { game: early.game, step: early.step };
    if (ship.kind === 'transport' && ship.classicSailOrder === 0xe) {
      return { game: early.game, step: planned };
    }
    const explored = classicShipExploreStep(early.game, view, ship, grade, planned);
    if (explored) return { game: early.game, step: explored };
    return { game: early.game, step: planned };
  }
  const explored = classicShipExploreStep(game, view, ship, grade, planned);
  if (explored) return { game, step: explored };
  const late = classicContactMaskPair(game, view, ship, grade, planned, false);
  return { game: late.game, step: late.step };
}
