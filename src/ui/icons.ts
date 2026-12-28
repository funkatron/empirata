/**
 * Inline SVG icons for the rev 7 interface, returned as markup strings.
 *
 * - Line icons: 24-unit grid, 2-unit stroke, `currentColor`. Shapes follow
 *   Lucide (ISC licence, https://lucide.dev/license) as drawn in the rev 7
 *   design (docs/design/rev7/screens).
 * - Game icons: the map's own unit and city sprites (sprite-paths.ts), filled
 *   with the owner's colour.
 *
 * Icons beside a visible label are decorative (`aria-hidden`). An icon used
 * alone needs `label`, which gives it `role="img"` and an accessible name.
 */
import type {UnitType} from '../engine/index.js';
import {MARK,ownerColor} from './palette.js';
import {CITY_PATHS,FIGHTER_PATHS,OUTLINE,UNIT_PATHS} from './sprite-paths.js';

export type IconSize=16|22|24|28;
export type IconOptions={size?:IconSize;label?:string;className?:string};

/** Each name is the label the design gives the control it sits on. */
export const LINE_ICONS={
  brand:'<path d="M12 2 14 10 22 12 14 14 12 22 10 14 2 12 10 10z"/>',
  game:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  help:'<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  endTurn:'<path d="M4 22V4c4-2 8 2 12 0v10c-4 2-8-2-12 0"/>',
  close:'<path d="M18 6 6 18M6 6l12 12"/>',
  fit:'<path d="M3 8V3h5M21 8V3h-5M3 16v5h5M21 16v5h-5"/>',
  zoomOut:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/>',
  zoomIn:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M11 8v6M8 11h6"/>',
  center:'<circle cx="12" cy="12" r="8"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  next:'<path d="m6 4 10 8-10 8z"/><path d="M19 5v14"/>',
  selection:'<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
  reports:'<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 12h6M9 16h6"/>',
  overview:'<path d="M3 3v18h18M8 17v-5M13 17V8M18 17v-9"/>',
  chevron:'<path d="m9 6 6 6-6 6"/>',
  confirm:'<path d="M20 6 9 17l-5-5"/>',
  waiting:'<path d="M5 22h14M5 2h14M17 22v-4.2a2 2 0 0 0-.6-1.4L12 12l-4.4 4.4a2 2 0 0 0-.6 1.4V22M7 2v4.2a2 2 0 0 0 .6 1.4L12 12l4.4-4.4a2 2 0 0 0 .6-1.4V2"/>',
  target:'<path d="M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  moveTo:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  attack:'<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/>',
  observing:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  play:'<path d="m6 3 14 9-14 9z"/>',
  pause:'<path d="M8 4v16M16 4v16"/>',
  fastForward:'<path d="m4 5 8 7-8 7zM13 5l8 7-8 7z"/>',
  sentry:'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/>',
  load:'<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  share:'<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13"/>',
  more:'<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  unload:'<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>',
  goHome:'<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  random:'<path d="M3 7h3.5c2 0 3.2 1 4.4 2.8l2.2 4.4C14.3 16 15.5 17 17.5 17H21"/><path d="M3 17h3.5c1.3 0 2.3-.5 3.1-1.3"/><path d="M14.4 8.3C15.2 7.5 16.2 7 17.5 7H21"/><path d="m18 4 3 3-3 3"/><path d="m18 14 3 3-3 3"/>',
  direction:'<circle cx="12" cy="12" r="10"/><path d="m16 8-2 6-6 2 2-6z"/>',
  patrol:'<path d="M17 2l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3"/>',
  escort:'<circle cx="9" cy="7" r="4"/><path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 3.1a4 4 0 0 1 0 7.8M21 21v-2a4 4 0 0 0-3-3.9"/>',
  group:'<path d="M5 3a2 2 0 0 0-2 2M19 3a2 2 0 0 1 2 2M21 19a2 2 0 0 1-2 2M5 21a2 2 0 0 1-2-2M9 3h1M9 21h1M14 3h1M14 21h1M3 9v1M21 9v1M3 14v1M21 14v1"/>',
  rename:'<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  clear:'<path d="m7 21-4-4 10-10 8 8-6 6zM22 21H7M5 11l9 9"/>',
  hideDock:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
  saved:'<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  settings:'<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  lab:'<path d="M9 3h6M10 3v6L4 20a1 1 0 0 0 1 1.5h14A1 1 0 0 0 20 20L14 9V3"/><path d="M7 15h10"/>',
  copy:'<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  download:'<path d="M12 3v12M7 10l5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  upload:'<path d="M12 15V3M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  leave:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
} as const;
export type LineIconName=keyof typeof LINE_ICONS;
export type GameIconKind=UnitType|'city'|'port';

const escapeAttr=(text:string)=>text.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]!);

function svg(body:string,attrs:string,{size=16,label,className}:IconOptions):string {
  const a11y=label===undefined?'aria-hidden="true"':`role="img" aria-label="${escapeAttr(label)}"`;
  const cls=className?` class="${escapeAttr(className)}"`:'';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}"${cls} ${attrs} ${a11y} focusable="false">${body}</svg>`;
}

/** A line icon in the current text colour. */
export function lineIcon(name:LineIconName,options:IconOptions={}):string {
  return svg(LINE_ICONS[name],'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"',options);
}

/**
 * A unit or city sprite filled with its owner's colour (neutral when unowned).
 * The outline sits under the fill, as on the map, so the shape keeps its size.
 */
export function gameIcon(kind:GameIconKind,owner:string|null|undefined,options:IconOptions={}):string {
  const fill=ownerColor(owner);
  const outline=(d:string,width:number,evenodd=false)=>
    `<path d="${d}" fill="${fill}" stroke="${MARK.outline}" stroke-width="${width}" stroke-linejoin="${kind==='army'?'miter':'round'}" paint-order="stroke"${evenodd?' fill-rule="evenodd"':''}/>`;
  const detail=(d:string,color:string=MARK.detail)=>`<path d="${d}" fill="${color}"/>`;
  let body:string;
  if(kind==='fighter')body=outline(FIGHTER_PATHS.large,OUTLINE.unit)+detail(FIGHTER_PATHS.detail)+detail(FIGHTER_PATHS.canopy,MARK.detailLight);
  else if(kind==='city'||kind==='port')body=outline(CITY_PATHS[kind].large,OUTLINE.city,true)+detail(CITY_PATHS[kind].detail);
  else body=outline(UNIT_PATHS[kind].large,OUTLINE.unit)+detail(UNIT_PATHS[kind].detail);
  return svg(body,'',options);
}
