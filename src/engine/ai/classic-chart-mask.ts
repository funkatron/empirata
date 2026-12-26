import type { ChartSource, FactionId, Game, Unit, UnitType } from '../types.js';
import type { DosComputerGrade } from './classic-grades.js';
import { dosAiGradeBFlag } from './classic-grades.js';
import { classicDosPlayerIndex } from './classic-glyph.js';

/**
 * [D] ALG-AI-001 passability masks at `DS:(base + 0x22*player)`, players 1–3,
 * read by `1A9E:014A` (`0x1ACE0`) after `0x4714` picks the base: army `0x618`,
 * fighter `0x67E`, ship `0x6E4` when `ES:62FA == 0`, else `0x74A`. Image
 * `0x2E938` onward (data segment `0x2E320`). Listed: the glyphs whose byte is 1.
 */
const MASKS = {
  army: [
    [0, 1, 3, 5, 6, 14, 15, 16, 24, 25, 26],
    [0, 1, 3, 4, 5, 6, 15, 16, 24, 25, 26],
    [0, 1, 3, 4, 5, 6, 14, 15, 16, 25, 26],
  ],
  fighter: [
    [0, 2, 3, 4, 12, 15, 16, 17, 18, 19, 20, 21, 22, 23, 25, 26, 27, 28, 29, 30, 31, 32, 33],
    [0, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 22, 25, 26, 27, 28, 29, 30, 31, 32, 33],
    [0, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 32],
  ],
  'ship-a': [
    [0, 2, 7, 8, 9, 10, 11, 12, 13, 17, 18, 19, 20, 21, 22, 23, 27, 28, 29, 30, 31, 32, 33],
    [0, 2, 7, 8, 9, 10, 11, 12, 13, 17, 18, 19, 20, 21, 22, 23, 27, 28, 29, 30, 31, 32, 33],
    [0, 2, 7, 8, 9, 10, 11, 12, 13, 17, 18, 19, 20, 21, 22, 23, 27, 28, 29, 30, 31, 32, 33],
  ],
  'ship-b': [
    [0, 2, 17, 18, 19, 20, 21, 22, 23, 27, 28, 29, 30, 31, 32, 33],
    [0, 2, 7, 8, 9, 10, 11, 12, 13, 27, 28, 29, 30, 31, 32, 33],
    [0, 2, 7, 8, 9, 10, 11, 12, 13, 17, 18, 19, 20, 21, 22, 23],
  ],
} as const;

/** [D] `DS:2B3E`, the fixed table of `1A9E:006C`: uncharted, sea, and fighters over sea. */
const TABLE_2B3E = [0, 2, 7, 17, 27] as const;

const GLYPHS = 34;

function toTable(glyphs: readonly number[]): Uint8Array {
  const t = new Uint8Array(GLYPHS);
  for (const g of glyphs) t[g] = 1;
  return t;
}

/** DOS unit type: 0 army, 1 fighter, 2 destroyer … 7 battleship. */
const DOS_TYPE: Record<UnitType, number> = {
  army: 0, fighter: 1, destroyer: 2, transport: 3, submarine: 4, cruiser: 5, carrier: 6, battleship: 7,
};

/** Player slot 1–3 for a faction (DOS `6CB4`). */
function slotOf(game: Pick<Game, 'players'>, faction: FactionId): number {
  return Math.min(3, classicDosPlayerIndex(game, faction) + 1);
}

/** Chart glyph of a unit: army `10s−5`, fighter `10s−4` over land or `10s−3` over sea, ship `10s−4+type`. */
function unitGlyph(slot: number, kind: UnitType, overSea: boolean): number {
  const base = 10 * slot - 6;
  if (kind === 'army') return base + 1;
  if (kind === 'fighter') return base + (overSea ? 3 : 2);
  return base + 2 + DOS_TYPE[kind];
}

/**
 * The faction's chart as DOS glyphs (`ES:234` analogue): 0 uncharted, 1 neutral
 * city, 2 sea, 3 land, `10s−6` a city of slot `s`, then that slot's units. A
 * city shows as the city whatever is inside. Where no city stands, an own unit
 * not aboard shows; else the latest enemy sighting; else the terrain.
 */
export function classicChartGlyphs(game: Game, view: ChartSource, faction: FactionId): Uint8Array {
  const glyphs = new Uint8Array(game.width * game.height);
  for (let i = 0; i < glyphs.length; i++) {
    const cell = view.cells[i];
    if (!cell || cell.terrain === null) continue;
    if (cell.city) {
      glyphs[i] = cell.city.owner === null ? 1 : 10 * slotOf(game, cell.city.owner) - 6;
      continue;
    }
    glyphs[i] = cell.terrain === 'sea' ? 2 : 3;
  }
  const seen = new Int32Array(glyphs.length).fill(-1);
  for (const s of view.enemies) {
    const i = s.position.y * game.width + s.position.x;
    if (i < 0 || i >= glyphs.length || view.cells[i]?.city || !view.cells[i] || view.cells[i]!.terrain === null) continue;
    if (s.observedRound < seen[i]!) continue;
    seen[i] = s.observedRound;
    glyphs[i] = unitGlyph(slotOf(game, s.owner), s.kind, view.cells[i]!.terrain === 'sea');
  }
  const own = slotOf(game, faction);
  for (const u of view.ownUnits) {
    if (u.aboard) continue;
    const i = u.position.y * game.width + u.position.x;
    if (i < 0 || i >= glyphs.length || view.cells[i]?.city || !view.cells[i] || view.cells[i]!.terrain === null) continue;
    glyphs[i] = unitGlyph(own, u.kind, view.cells[i]!.terrain === 'sea');
  }
  return glyphs;
}

/** Which table a DOS search reads: the unit's mask (`014A`) or the fixed sea table (`006C`). */
export type ClassicChartTable = 'unit-mask' | 'sea-2b3e';

/** The 34-byte table for a unit and search (`0x4714`: ship mask by `62FA`, set on grade 2). */
export function classicChartTable(
  game: Pick<Game, 'players'>,
  unit: Unit,
  grade: DosComputerGrade,
  which: ClassicChartTable,
): Uint8Array {
  if (which === 'sea-2b3e') return toTable(TABLE_2B3E);
  const slot = slotOf(game, unit.owner);
  const profile =
    unit.kind === 'army' ? 'army'
      : unit.kind === 'fighter' ? 'fighter'
        : dosAiGradeBFlag(grade) === 1 ? 'ship-b' : 'ship-a';
  return toTable(MASKS[profile][slot - 1]!);
}
