/**
 * Which drawing of a unit the map uses (agents/unit-symbols-ooda-plan.md, section 2):
 * - tiny: one exaggerated feature, for the smallest squares;
 * - flat: the icon that the panels use too;
 * - close: the realistic symbol, for squares zoomed in far enough.
 */
export type SymbolForm='tiny'|'flat'|'close';
/** The forms that are drawn from paths each time (sprite-paths.ts). */
export type DrawnForm=Exclude<SymbolForm,'close'>;

/** Squares below this many points hold tiny units. */
export const TINY_TILE=20;
/** A unit in a city is drawn smaller than its square; below this many points its flat details are lost. */
export const TINY_DRAWN=16;
/** Squares from this many points on hold close symbols. */
export const CLOSE_TILE=38;

/** The form to draw where there is no close symbol, or not yet: flat in its place. */
export function drawnForm(tile:number,drawn:number):DrawnForm {
  const form=symbolForm(tile,drawn);
  return form==='close'?'flat':form;
}

/** `tile`: points per square. `drawn`: points the unit itself is drawn at. */
export function symbolForm(tile:number,drawn:number):SymbolForm {
  if(tile>=CLOSE_TILE)return 'close';
  return tile<TINY_TILE||drawn<TINY_DRAWN?'tiny':'flat';
}
