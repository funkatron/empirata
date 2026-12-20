import {isShip,type UnitType} from '../engine/index.js';
/** Dimmed units in a picking order mode, as in the rev 7 OrderEscort artboard (`.dim{opacity:.45}`). */
export const PICK_DIM_ALPHA=.45;
/** How opaque to draw a unit: stale sightings fade; in a picking mode, units that cannot be picked fade too. */
export function unitAlpha(unit:{id:string;stale:boolean},selectedUnit:string|null,pickable:ReadonlySet<string>|null|undefined):number {
  const base=unit.stale?.48:1;
  if(!pickable||unit.id===selectedUnit||pickable.has(unit.id))return base;
  return base*PICK_DIM_ALPHA;
}

/** Units another unit may escort, by the engine's rule in `setOrder`: a ship escorts any other friendly ship; an army or fighter escorts nothing. */
export function escortCandidates<U extends {id:string;kind:UnitType;aboard?:string|null}>(ownUnits:readonly U[],unitId:string):U[] {
  const self=ownUnits.find(u=>u.id===unitId);
  if(!self||!isShip(self.kind))return [];
  return ownUnits.filter(u=>u.id!==unitId&&!u.aboard&&isShip(u.kind));
}
