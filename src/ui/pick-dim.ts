/** Dimmed units in a picking order mode, as in the rev 7 OrderEscort artboard (`.dim{opacity:.45}`). */
export const PICK_DIM_ALPHA=.45;
/** How opaque to draw a unit: stale sightings fade; in a picking mode, units that cannot be picked fade too. */
export function unitAlpha(unit:{id:string;stale:boolean},selectedUnit:string|null,pickable:ReadonlySet<string>|null|undefined):number {
  const base=unit.stale?.48:1;
  if(!pickable||unit.id===selectedUnit||pickable.has(unit.id))return base;
  return base*PICK_DIM_ALPHA;
}
