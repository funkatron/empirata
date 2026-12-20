import type { UnitType, Unit } from './types.js';
export type UnitStats = {
  name: string; movement: number; hitPoints: number; hitDamage: number;
  first: number; repeat: number; domain: 'land' | 'air' | 'sea';
};
/** First/repeat production tables recovered from DOS 2.05C (ALG-006). */
export const STATS: Readonly<Record<UnitType, Readonly<UnitStats>>> = Object.freeze({
  army: {name:'Army',movement:1,hitPoints:1,hitDamage:1,first:6,repeat:5,domain:'land'},
  fighter: {name:'Fighter',movement:5,hitPoints:1,hitDamage:1,first:12,repeat:10,domain:'air'},
  destroyer: {name:'Destroyer',movement:3,hitPoints:3,hitDamage:1,first:24,repeat:20,domain:'sea'},
  transport: {name:'Transport',movement:2,hitPoints:3,hitDamage:1,first:30,repeat:25,domain:'sea'},
  submarine: {name:'Submarine',movement:2,hitPoints:2,hitDamage:3,first:24,repeat:20,domain:'sea'},
  cruiser: {name:'Cruiser',movement:2,hitPoints:8,hitDamage:2,first:36,repeat:30,domain:'sea'},
  carrier: {name:'Carrier',movement:2,hitPoints:8,hitDamage:1,first:48,repeat:40,domain:'sea'},
  battleship: {name:'Battleship',movement:2,hitPoints:12,hitDamage:3,first:60,repeat:50,domain:'sea'}
});
export const UNIT_TYPES = Object.freeze(Object.keys(STATS) as UnitType[]);
/** Every sea unit: the ones that can escort, and be escorted (DOS `E` key; manual p. 39). */
export function isShip(kind: UnitType): boolean {
  return STATS[kind].domain === 'sea';
}
export const MAX_FIGHTER_FUEL = 20;
export function movementAllowance(unit: Unit): number {
  const stats=STATS[unit.kind];
  return stats.domain === 'sea' && unit.damage * 2 >= stats.hitPoints ? 1 : stats.movement;
}
export function capacity(unit: Unit): number | null {
  if(unit.kind==='transport') return Math.max(0,6-2*unit.damage);
  if(unit.kind==='carrier') return Math.max(0,8-unit.damage);
  return null;
}
export function requiredProductionTurns(kind: UnitType, firstCycle: boolean, efficiency=50): number {
  if (!Number.isInteger(efficiency) || efficiency < 0 || efficiency > 100) {
    throw new RangeError('Production efficiency must be an integer between 0 and 100.');
  }
  if (efficiency === 0) return 999;
  const base = firstCycle ? STATS[kind].first : STATS[kind].repeat;
  return Math.min(999, Math.trunc((50 * base) / efficiency));
}
