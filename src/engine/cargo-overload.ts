import type { Game, Unit } from './types.js';
import { capacity } from './units.js';
import { cityAt } from './world.js';
import { resolveAiPolicy } from './ai/policy.js';

/** ALG-011 `0x18F05`: human overload scan may stop at capacity on a city square. */
function humanOverloadCityStop(game: Game, ship: Unit): boolean {
  if (resolveAiPolicy(game).kind !== 'classic-dos') return false;
  if (game.scenario === 'ai-vs-ai') return false;
  if (ship.owner !== game.active) return false;
  return cityAt(game, ship.position) !== null;
}

/**
 * ALG-011: keep the highest occupied unit-slot indices when a damaged ship
 * cannot carry all of its cargo. Empirata's unit-array order is its current
 * slot-order approximation; explicit DOS slot reuse is not yet modeled.
 * Mutates the supplied cloned game; does not consume RNG.
 */
export function resolveCargoOverload(game: Game, ship: Unit): string[] {
  if (ship.kind !== 'transport' && ship.kind !== 'carrier') return [];
  const limit = capacity(ship) ?? 0;
  const cargoKind = ship.kind === 'transport' ? 'army' : 'fighter';
  const indexed = game.units.map((unit, index) => ({unit, index}))
    .filter(({unit}) => unit.aboard === ship.id && unit.kind === cargoKind)
    .sort((a,b) => b.index - a.index);
  const cityStop = humanOverloadCityStop(game, ship);
  const doomed: string[] = [];
  let kept = 0;
  for (const {unit} of indexed) {
    if (kept < limit) {
      kept++;
      continue;
    }
    if (cityStop) break;
    doomed.push(unit.id);
  }
  if (!doomed.length) return [];
  const doomedSet = new Set(doomed);
  game.units = game.units.filter(unit => !doomedSet.has(unit.id));
  return doomed;
}
