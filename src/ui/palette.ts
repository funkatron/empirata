/**
 * The one source of colour for canvas drawing. Player and neutral values match
 * the rev 7 design tokens (docs/design/rev7/design-system/tokens.json) and the
 * CSS custom properties in public/styles.css. Map art values are unchanged
 * from earlier versions; rev 7 highlight and warn colours arrive with the
 * order-preview PRs.
 */
export type Owner='blue'|'red'|'green'|'neutral';

/** Player and neutral-city colours: the only hues that mean a side. */
export const PLAYER:Readonly<Record<Owner,string>>={blue:'#68c4f1',red:'#f47c73',green:'#a4dc8b',neutral:'#e2c37c'};

/** Colour for an owner, falling back to neutral for unknown or missing owners. */
export function ownerColor(owner:string|null|undefined):string {
  return PLAYER[(owner??'neutral') as Owner]??PLAYER.neutral;
}

export const MAP={
  /** Unexplored ground and the map background. */
  void:'#08131b',
  /** The chart sheet around a map smaller than the view: its paper, its hatching and its ruled lines. */
  sheet:'#0f1b29',sheetHatch:'#1c2b3c',sheetInk:'#d9bd7a',
  /** Fallback tile fill while the atlas is loading. */
  voidTile:'#080e15',
  land:'#6f9746',
  sea:'#134c78',
  shallows:'#40a5b4',
  sand:'#c9b57a',
  coastHighlight:'#e3d49c',
  grid:'rgba(120,159,166,.14)',
} as const;

export const MARK={
  /** Dark outline behind sprites and stack counts. */
  outline:'#0b1b25',
  /** Sprite and city detail fill. */
  detail:'#203543',
  /** City windows and other light sprite details. */
  detailLight:'#d5dfd7',
  /** Cargo pips on a loaded transport. */
  cargo:'#ffe49a',
  stackCount:'#f2e5ba',
  selected:'#fff0a4',
  selectedCity:'#fff7c4',
  /** Order paths, goal markers and idle-city rings. */
  order:'#f0dd9b',
  combat:'#ff6b5e',
  /** Halo on units that can be chosen as an order's target (Escort). */
  candidate:'#68c4f1',
  /** Attack preview path and marker (matches --warn). */
  attack:'#f0a868',
  /** Keyboard map cursor brackets, drawn over a MARK.outline stroke. */
  cursor:'#ffffff',
} as const;
