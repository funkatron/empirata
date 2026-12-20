import type { FactionId } from '../types.js';

/** Player slot `0…3` for DOS glyph bands (`10p−6` city encoding). */
export function classicDosPlayerIndex(game: { players: { id: FactionId }[] }, faction: FactionId): number {
  const idx = game.players.findIndex(p => p.id === faction);
  return idx >= 0 ? idx : 0;
}
