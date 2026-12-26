import type { ChartSource, Coord, Game, Unit, UnitType } from '../types.js';
import { capacity } from '../units.js';
import { cityAt, directions, playable, terrainAt } from '../world.js';
import type { DosComputerGrade } from './classic-grades.js';

/**
 * `12C2:099C` [D] for a computer player (`63C0 == 0`): may `unit` step onto `pos`?
 * It reads the true map (`ES:234` without the player offset), not the chart.
 *
 * - The rim, or any enemy unit on the square: no. The computer's attacks come from other code.
 * - Army: empty land or its own city. Its own transport with room (`0x38FD`).
 *   Never sea otherwise; never a neutral or enemy city or another own land unit.
 * - Fighter or ship: empty sea. Its own city, except a ship on sail order `0xE`.
 *   A fighter also takes empty land, and its own carrier with room.
 *
 * Trace: `agents/move-check-099c-trace-2026-12-18.md`.
 */
export function classicMoveCheck(game: Game, unit: Unit, pos: Coord): boolean {
  if (!playable(game, pos)) return false;
  const here = game.units.filter(
    u => !u.aboard && u.id !== unit.id && u.position.x === pos.x && u.position.y === pos.y,
  );
  if (here.some(u => u.owner !== unit.owner)) return false;
  const city = cityAt(game, pos);
  if (city) {
    if (city.owner !== unit.owner) return false;
    return unit.kind === 'army' || unit.classicSailOrder !== 0xe;
  }
  const terrain = terrainAt(game, pos);
  if (here.length === 0) {
    if (unit.kind === 'army') return terrain === 'land';
    if (unit.kind === 'fighter') return terrain === 'land' || terrain === 'sea';
    return terrain === 'sea';
  }
  const ship = unit.kind === 'army' ? 'transport' : unit.kind === 'fighter' ? 'carrier' : null;
  if (!ship) return false;
  const carrier = here.find(u => u.kind === ship);
  if (!carrier) return false;
  const aboard = game.units.filter(u => u.aboard === carrier.id).length;
  return aboard < (capacity(carrier) ?? 0);
}

/** `DS:7D2[t]`: the enemy classes a ship of type `t` will not move beside (`6464[c]` bits, class 0 high). */
const DANGER_BITS: Partial<Record<UnitType, number>> = {
  destroyer: 0x87, transport: 0xef, submarine: 0xc0, cruiser: 0x00, carrier: 0xfd, battleship: 0x00,
};
const CLASS: Record<UnitType, number> = {
  army: 0, fighter: 1, destroyer: 2, transport: 3, submarine: 4, cruiser: 5, carrier: 6, battleship: 7,
};

/**
 * `0x4B52` [D]: on grade 2 (`62F4`), a ship refuses a square beside an enemy unit
 * of a class it fears, as last seen on its chart. Armies, fighters and grade 1 pass.
 */
export function classicDangerProbe(
  game: Pick<Game, 'width' | 'height'>,
  view: Pick<ChartSource, 'cells' | 'enemies'>,
  unit: Unit,
  pos: Coord,
  grade: DosComputerGrade,
): boolean {
  if (grade !== 2) return true;
  const bits = DANGER_BITS[unit.kind];
  if (bits === undefined || bits === 0) return true;
  // The chart shows the latest sighting on each square.
  const latest = new Map<number, { round: number; kind: UnitType }>();
  for (const s of view.enemies) {
    const i = s.position.y * game.width + s.position.x;
    const seen = latest.get(i);
    if (!seen || s.observedRound >= seen.round) latest.set(i, { round: s.observedRound, kind: s.kind });
  }
  for (const d of directions) {
    const x = pos.x + d.x;
    const y = pos.y + d.y;
    if (x < 0 || y < 0 || x >= game.width || y >= game.height) continue;
    const i = y * game.width + x;
    if (view.cells[i]?.city) continue;
    const enemy = latest.get(i);
    if (enemy && (bits & (0x80 >> CLASS[enemy.kind])) !== 0) return false;
  }
  return true;
}
