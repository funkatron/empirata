/**
 * The parts of the close-zoom symbols on a 24-unit grid, back to front (agents/unit-symbols-ooda-plan.md, S3).
 * symbol-paint.ts paints them. The approved look is in docs/design/units/.
 */
import type {UnitType} from '../engine/index.js';

export type SymbolKind=UnitType|'city'|'port';
/** Colors by role; symbol-paint.ts makes them from the owner's color. */
export type Tone='ink'|'light'|'dark'|'deep'|'steel'|'shade'|'glass'|'outline';
export type SymbolPart={
  d:string;
  /** A filled shape, or a line of `width`. */
  fill?:Tone;stroke?:Tone;width?:number;
  /** Solid parts have a dark outline; filled ones also throw a small shadow. */
  solid?:true;
  /** Top and height of the light-to-dark gradient. Parts without it have one plain color. */
  shade?:readonly [top:number,height:number];
};

const body=(d:string,fill:Tone='ink'):SymbolPart=>({d,fill,solid:true});
const rod=(d:string,width:number,stroke:Tone='ink'):SymbolPart=>({d,stroke,width,solid:true});
const flat=(d:string,fill:Tone):SymbolPart=>({d,fill});
const line=(d:string,width:number,stroke:Tone):SymbolPart=>({d,stroke,width});
const box=(x0:number,y0:number,x1:number,y1:number)=>`M${x0} ${y0}H${x1}V${y1}H${x0}Z`;
const disc=(x:number,y:number,r:number)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0Z`;
const wheels=(xs:readonly number[],y:number,r:number,rim:Tone,hub:Tone)=>xs.flatMap(x=>[flat(disc(x,y,r),rim),flat(disc(x,y,r*.38),hub)]);
/** Tall dark openings, each with a pane of glass of `pane` units, `inset` from its upper left corner. */
const openings=(frames:readonly (readonly [x0:number,y0:number,x1:number,y1:number])[],inset:number,pane:number)=>frames.flatMap(([x0,y0,x1,y1])=>
  [flat(box(x0,y0,x1,y1),'deep'),flat(box(x0+inset,y0+inset,x0+inset+pane,y1),'glass')]);

const PARTS:Readonly<Record<SymbolKind,readonly SymbolPart[]>>={
  army:[
    body('M1.2 15H19.8L20 16.4L17.8 19H3.6L1 16.4Z','steel'),
    ...wheels([3.9,6.6,9.3,12,14.7,17.2],17.1,1.25,'ink','deep'),
    body('M1 12.4H14.6L20.4 14.4L19.7 16.1H1.4Z'),flat('M1 12.4H14.6L16.3 13H1.1Z','light'),flat('M1.3 15.5H19.95L19.7 16.1H1.4Z','shade'),
    ...[4.6,8,11.4,14.8].map(x=>line(`M${x} 13.9V15.9`,.18,'deep')),line('M1.5 13.8H18.4',.16,'deep'),
    body('M13.4 9.8H23.1V10.8H13.4Z'),flat(box(13.4,9.8,23.1,10.1),'light'),body(box(17.2,9.4,19.3,11.2)),
    body(box(8.3,7.2,10.4,9)),flat(box(8.3,7.2,10.4,7.5),'light'),flat(box(9.1,7.8,10.1,8.5),'glass'),
    body(box(4.4,7.7,6.2,9),'dark'),rod('M6 8.1L8 7.7',.35),line('M2.8 9L2.2 4.4',.22,'outline'),
    body('M2 8.8H10.8L15 10.4L13.4 12.6H3.6L1.2 11.4Z'),flat('M2 8.8H10.8L12 9.25H1.9Z','light'),flat('M2.9 12L13.8 12L13.4 12.6H3.6Z','shade'),
    line('M10.6 9.3L9.6 12.3M5 9.4V12',.18,'deep'),
  ],
  fighter:[
    body('M9 17L4.9 20V21.5L9.6 20.9Z'),body('M15 17L19.1 20V21.5L14.4 20.9Z'),
    body('M9.6 8.4L1.4 14.9V16.7L9.4 17.4H14.6L22.6 16.7V14.9L14.4 8.4Z'),flat('M9.6 8.4L1.4 14.9V15.5L9.8 9.3H14.2L22.6 15.5V14.9L14.4 8.4Z','light'),
    line('M3 16.2L8.6 15.4M21 16.2L15.4 15.4M6.6 11.6V16.6M17.4 11.6V16.6',.18,'deep'),
    body('M12 .7L12.9 3.2L13.6 7.4L15 9.2L14.9 20.4L14.1 22H12.5L12 21.2L11.5 22H9.9L9.1 20.4L9 9.2L10.4 7.4L11.1 3.2Z'),
    flat('M12 .7L12.9 3.2L13.6 7.4L13.9 7.8L12 8.6Z','light'),
    flat('M9 9.2L10.3 7.6V10.6L9.05 11.6ZM15 9.2L13.7 7.6V10.6L14.95 11.6Z','deep'),line('M12 11.5V21',.2,'deep'),
    flat(box(9.9,20.8,11.5,22),'deep'),flat(box(12.5,20.8,14.1,22),'deep'),
    body('M9.5 15.2L7.7 19.3L8.7 20.1L10.3 17Z','dark'),body('M14.5 15.2L16.3 19.3L15.3 20.1L13.7 17Z','dark'),
    flat('M12 3.6Q13.1 5.6 12.9 8.4L12 10.2L11.1 8.4Q10.9 5.6 12 3.6Z','deep'),flat('M12 4.1Q12.7 5.8 12.55 8.1L12 9.2Z','glass'),
  ],
  transport:[
    body('M12.9 8.6L13.4 4.2H14.6L15.3 8.6Z'),line('M12.4 5.8H15.6',.26,'outline'),
    body('M8.2 10.4L8.6 7.2H10L10.4 10.4Z'),flat('M8.53 7.8L8.6 7.2H10L10.07 7.8Z','deep'),
    body('M7 13.7L7.5 10.1H10.6L11 8.4H15.7L18.3 11L19.1 13.7Z'),flat('M7.5 10.1H10.6L11 8.4H15.7L16.1 8.8H11.3L10.9 10.5H7.45Z','light'),
    flat('M12 9.7H16.3L17.3 10.7H12Z','deep'),flat(box(12.2,9.85,13.1,10.7),'glass'),flat(box(13.7,9.85,14.6,10.7),'glass'),
    line('M7.3 12H18.5',.18,'deep'),
    body('M1.6 11.5H3.5Q3.9 10.6 5 10.6Q6.2 10.8 6.2 11.8Q6 12.7 4.6 12.7H3.7L1.6 12Z','dark'),flat('M5 10.9Q5.9 11 5.95 11.7H5Z','glass'),line('M2.4 10.1H6.9M4.6 10.1V10.6',.24,'outline'),
    body('M.9 13.3H17.8L23.3 12.3L21.3 19.2H2L1 18.1Z'),flat('M.9 13.3H17.8L23.3 12.3L23.2 12.7L17.8 13.8H.9Z','light'),flat('M.95 17.5H21.8L21.3 19.2H2L1 18.1Z','steel'),
    flat(box(9.4,14.6,13,16.9),'deep'),line('M10.6 14.6V16.9M11.8 14.6V16.9',.18,'shade'),
    line('M3 13.8V17.4',.2,'deep'),line('M14.6 15.4H21.8',.18,'deep'),...[4.6,6.2,7.8].map(x=>flat(disc(x,15.5,.28),'deep')),
  ],
  submarine:[
    body('M1.9 15.8L2.2 11.8H3.9L5.2 14.8Z'),flat('M2.17 12.2L2.2 11.8H3.9L4.07 12.2Z','light'),
    rod('M14.4 9.8V6.6',.32),rod('M15.6 9.8V5.6',.32),line('M15.6 5.6H16.6',.32,'outline'),
    body('M1.5 16.5Q2.6 14.6 6.2 14.4H18.2Q22.4 14.6 23.3 16.7Q22.2 18.7 18 18.9H6.2Q3 18.7 1.5 16.5Z'),
    flat('M3.2 15.3Q4.4 14.7 6.2 14.75H18.2Q20.6 14.8 21.8 15.4Q20 15.2 18 15.2H6.4Q4.6 15.2 3.2 15.3Z','light'),
    flat('M2 17.1Q12 18.1 23 17.3Q21.6 18.7 18 18.9H6.2Q3.4 18.7 2 17.1Z','steel'),
    body('M12 14.6L13 9.7Q13.1 9.3 13.6 9.3H16.8Q17.3 9.3 17.4 9.8L18 14.6Z'),flat('M13 9.75Q13.1 9.3 13.6 9.3H16.8Q17.3 9.3 17.4 9.75Z','light'),
    body(box(13.7,11.3,16.9,11.9),'dark'),...[6.4,7.6,8.8,10].map(x=>flat(box(x,15.8,x+.7,16.2),'deep')),line('M19.6 15.4V17.2',.16,'deep'),
  ],
  carrier:[
    line('M16 6.8V3.4M14.8 4.8H17.2',.3,'outline'),body(box(15,5.6,17,7.2),'dark'),
    body('M13.6 11.7L14.1 7H18L18.8 11.7Z'),flat('M14.1 7H18L18.08 7.45H14.05Z','light'),flat('M14.6 8.3H17.9L18.1 9.2H14.5Z','deep'),flat(box(14.9,8.4,15.6,9.2),'glass'),flat(box(16.4,8.4,17.1,9.2),'glass'),
    ...[1.8,5.6,9.4].flatMap(x=>[body(`M${x} 11.5L${x+.1} 9.3H${x+.8}L${x+1.5} 10.4H${x+2.5}L${x+3.5} 11.1L${x+2.8} 11.5Z`,'light'),flat(`M${x+1.7} 10.4L${x+2.1} 10.1L${x+2.6} 10.5Z`,'deep')]),
    body('M2.6 13H21.8L19.8 19.4H4.8Z'),flat('M4.2 17.7H20.3L19.8 19.4H4.8Z','steel'),
    flat(box(6,14,9.6,16.2),'deep'),flat(box(11.4,14,15,16.2),'deep'),line('M7.2 14V16.2M8.4 14V16.2M12.6 14V16.2M13.8 14V16.2',.16,'shade'),
    body('M.5 11.5H23.5L22.6 13.4H1.6Z'),flat('M.5 11.5H23.5L23.3 11.95H.75Z','light'),
  ],
  destroyer:[
    body('M12.6 10.3L13.1 5.4H13.9L14.9 10.3Z'),line('M11.7 7.2H15.1M12.2 8.6H15.4',.26,'outline'),body(disc(13.5,4.9,.75),'light'),
    body('M6.4 14.5L6.8 11.2H8.4L8.8 14.5Z'),flat('M6.73 11.8L6.8 11.2H8.4L8.47 11.8Z','deep'),
    body('M9 14.5L9.4 10.5H11L11.4 14.5Z'),flat('M9.34 11.1L9.4 10.5H11L11.06 11.1Z','deep'),
    body('M11.3 14.5L11.8 10.1H15.1L17 12.2L17.5 14.5Z'),flat('M11.8 10.1H15.1L15.5 10.5H11.75Z','light'),
    flat('M13 11.2H15.5L16.2 12H13Z','deep'),flat(box(13.15,11.3,13.9,12),'glass'),flat(box(14.4,11.3,15.1,12),'glass'),
    body('M18 14.1V12.6H19.3L20.3 13.8Z'),rod('M19.4 13L22 12.2',.4),
    body('M1 15.2H6V14.3H17.4L23.3 12.7L21 18.8H2.2L1 17.6Z'),flat('M6 14.3H17.4L23.3 12.7L23.15 13.1L17.4 14.75H6Z','light'),flat(box(1,15.2,6,15.6),'light'),
    flat('M1 17.3H21.55L21 18.8H2.2L1 17.6Z','steel'),...[8,10,12,14,16].map(x=>flat(disc(x,16,.24),'deep')),line('M17.6 15.6H21.4',.16,'deep'),
  ],
  cruiser:[
    body('M6.4 9.6L6.8 5.6H7.6L8.1 9.6Z'),line('M5.8 7H8.6',.26,'outline'),
    body('M13.2 8.6L13.7 3.8H14.5L15.1 8.6Z'),line('M12.5 5.4H15.7M12.9 6.9H15.5',.26,'outline'),
    body('M9.9 14.2V10.2H11.5V14.2Z','dark'),flat(box(9.9,10.2,11.5,10.9),'deep'),
    body('M4.7 14.3V9.4H9.2L9.7 10V14.3Z'),flat('M4.7 9.4H9.2L9.6 9.85H4.7Z','light'),
    body('M11.7 14.3V8.4H16L17.6 10.4V14.3Z'),flat('M11.7 8.4H16L16.4 8.85H11.7Z','light'),
    flat('M5.9 11L6.5 10.4H7.9L8.5 11V12.4L7.9 13H6.5L5.9 12.4Z','deep'),flat('M12.4 11.5L12.9 11H14.3L14.8 11.5V12.9L14.3 13.4H12.9L12.4 12.9Z','deep'),
    flat('M14 9.4H16.1L16.8 10.3H14Z','deep'),flat(box(14.15,9.5,14.8,10.3),'glass'),flat(box(15.3,9.5,15.9,10.3),'glass'),
    body('M4.1 14.2V12.8H2.9L2 14Z'),rod('M2.8 13.2L.8 12.5',.42),body('M18.4 14V12.5H19.8L20.7 13.7Z'),rod('M19.9 12.9L22.6 12',.42),
    body('M.9 14.2H18.2L23.4 12.6L21 19.2H2.3L.9 17.9Z'),flat('M.9 14.2H18.2L23.4 12.6L23.25 13L18.2 14.65H.9Z','light'),flat('M.9 17.5H21.6L21 19.2H2.3L.9 17.9Z','steel'),
    line('M1.1 16H22',.16,'deep'),
  ],
  battleship:[
    line('M11 3.2V1.2',.3,'outline'),body(box(9.6,2.8,12.5,4.8),'dark'),
    body('M6 13.8L6.4 8.2H8.6L8.9 13.8Z'),flat('M6.35 8.9L6.4 8.2H8.6L8.65 8.9Z','deep'),
    body('M8.5 13.9L9.1 4.6H12.9L14.1 13.9Z'),flat('M9.1 4.6H12.9L12.97 5.1H9.07Z','light'),
    flat('M10 6.1H12.8L12.95 7.1H10Z','deep'),flat(box(10.2,6.2,10.9,7.1),'glass'),flat(box(11.6,6.2,12.3,7.1),'glass'),line('M9 8.7H13.3M8.8 11.2H13.6',.2,'deep'),
    body('M16.3 9.6L21.4 7.7L21.7 8.5L16.6 10.6Z'),body('M14 11.8V9.8L14.8 9H16.6L17.3 10.2V11.8Z'),flat('M14.3 9.5L14.8 9H16.6L16.9 9.5Z','light'),body(box(14.2,11.7,17,13.9),'dark'),
    body('M19.6 12L23.5 10.6L23.7 11.4L19.9 12.9Z'),body('M17.2 13.9V12L18 11.3H19.9L20.7 12.6L20.9 13.4Z'),flat('M17.5 11.7L18 11.3H19.9L20.15 11.7Z','light'),
    body('M3 12L.4 11.1L.2 11.9L2.8 12.9Z'),body('M5.5 13.9V12L4.7 11.3H2.9L2.1 12.6L1.9 13.9Z'),flat('M5.2 11.7L4.7 11.3H2.9L2.65 11.7Z','light'),
    body('M.7 13.8H18.8L23.5 12.3L21 20H2.5L.9 18.6Z'),flat('M.7 13.8H18.8L23.5 12.3L23.35 12.75L18.8 14.3H.7Z','light'),flat('M.85 18H21.65L21 20H2.5L.9 18.6Z','steel'),
    flat(box(1,15.9,22.2,16.5),'shade'),
  ],
  city:[
    body('M1 21V12H5V10H8V8H9V4H10V3H14V4H15V8H16V10H19V12H23V21Z'),
    flat(box(1,12,23,12.55),'light'),flat(box(5,10,19,10.5),'light'),flat(box(8,8,16,8.45),'light'),flat(box(9,4,15,4.45),'light'),flat(box(10,3,14,3.4),'light'),
    flat(box(1,19.7,23,21),'dark'),
    ...openings([[4,14,6,19.7],[9,13,11,19.7],[13,13,15,19.7],[18,14,20,19.7]],.25,.5),
    flat(box(10.8,5.3,13.2,7.7),'deep'),flat(box(11.05,5.55,11.6,7.7),'glass'),
    ...[6.6,7.6,16,17].map(x=>flat(box(x,11,x+.5,11.6),'deep')),
    line('M1 15.8H3.6M6.4 15.8H8.6M11.4 15.8H12.6M15.4 15.8H17.6M20.4 15.8H23',.16,'deep'),
  ],
  port:[
    body(box(1,20.6,23,22.5),'steel'),...[2.5,6.5,10.5,14.5,18.5].map(x=>flat(box(x,21.3,x+1.6,21.7),'deep')),
    body('M1 20.6V12H3.6V10H5.6V8H6.3V4H7V3H10V4H10.7V8H11.4V10H13.4V12H16V20.6Z'),
    flat(box(1,12,16,12.5),'light'),flat(box(3.6,10,13.4,10.45),'light'),flat(box(5.6,8,11.4,8.4),'light'),flat(box(6.3,4,10.7,4.4),'light'),flat(box(7,3,10,3.35),'light'),
    flat(box(1,19.4,16,20.6),'dark'),
    ...openings([[3,14,4.4,19.4],[6.2,13,7.6,19.4],[9.4,13,10.8,19.4],[12.6,14,14,19.4]],.2,.4),
    flat(box(7.5,5.2,9.5,7.2),'deep'),flat(box(7.7,5.4,8.2,7.2),'glass'),
    body(box(16,19,23,20.6),'dark'),flat(box(16,19,23,19.4),'light'),
    body(box(18.1,17.9,21.7,19.1),'dark'),
    body(box(19,6,20.8,18)),
    line('M19.2 17.6L20.6 15.8L19.2 14L20.6 12.2L19.2 10.4L20.6 8.6',.3,'deep'),
    line('M19.2 15.8H20.6M19.2 12.2H20.6M19.2 8.6H20.6',.22,'deep'),
    body(box(19,2.9,20.8,4.4)),
    body('M12.4 4.5L19 4.1H23.2V6.3H19L12.4 5.9Z'),flat('M12.4 4.5L19 4.1H23.2V4.5H19L12.4 4.9Z','light'),
    line('M13.6 5.8L14.6 4.9L15.6 5.9L16.6 4.9L17.6 6L18.6 4.9',.22,'deep'),
    body(box(21.3,5.6,23.2,8),'dark'),
    body(box(17,6.3,19.1,8.7)),flat(box(17.35,6.9,18.3,7.9),'glass'),
    line('M13.8 5.9V7.6',.28,'outline'),body(box(12.9,7.4,14.7,9.1),'dark'),
  ],
};

/**
 * [part, top, height] of each gradient. These are the parts' own bounds, kept here so that painting does not have
 * to measure shapes in the page; smoke/unit-symbols.mjs checks them against the browser.
 */
const SHADES:Readonly<Record<SymbolKind,readonly (readonly [part:number,top:number,height:number])[]>>={
  army:[[0,15,4],[1,15.85,2.5],[3,15.85,2.5],[5,15.85,2.5],[7,15.85,2.5],[9,15.85,2.5],[11,15.85,2.5],[13,12.4,3.7],[23,9.4,1.8],[24,7.2,1.8],[27,7.7,1.3],[30,8.8,3.8]],
  fighter:[[0,17,4.5],[1,17,4.5],[2,8.4,9],[3,8.4,7.1],[5,0.7,21.3],[6,0.7,7.9],[7,7.6,4],[9,20.8,1.2],[10,20.8,1.2],[11,15.2,4.9],[12,15.2,4.9],[13,3.6,6.6]],
  transport:[[0,4.2,4.4],[2,7.2,3.2],[4,8.4,5.3],[5,8.4,2.1],[10,10.6,2.1],[13,12.3,6.9],[14,12.3,1.5],[15,17.5,1.7],[16,14.6,2.3]],
  submarine:[[0,11.8,4],[5,14.4,4.5],[7,17.1,1.8],[8,9.3,5.3]],
  carrier:[[1,5.6,1.6],[2,7,4.7],[7,9.3,2.2],[9,9.3,2.2],[11,9.3,2.2],[13,13,6.4],[14,17.7,1.7],[15,14,2.2],[16,14,2.2],[18,11.5,1.9]],
  destroyer:[[0,5.4,4.9],[2,4.15,1.5],[3,11.2,3.3],[5,10.5,4],[7,10.1,4.4],[12,12.6,1.5],[14,12.7,6.1],[15,12.7,2.05],[17,17.3,1.5]],
  cruiser:[[0,5.6,4],[2,3.8,4.8],[4,10.2,4],[6,9.4,4.9],[8,8.4,5.9],[10,10.4,2.6],[11,11,2.4],[15,12.8,1.4],[17,12.5,1.5],[19,12.6,6.6],[20,12.6,2.05],[21,17.5,1.7]],
  battleship:[[1,2.8,2],[2,8.2,5.6],[4,4.6,9.3],[10,7.7,2.9],[11,9,2.8],[13,11.7,2.2],[14,10.6,2.3],[15,11.3,2.6],[17,11.1,1.8],[18,11.3,2.6],[20,12.3,7.7],[21,12.3,2],[22,18,2]],
  city:[[0,3,18],[6,19.7,1.3],[7,14,5.7],[9,13,6.7],[11,13,6.7],[13,14,5.7],[15,5.3,2.4]],
  port:[[0,20.6,1.9],[6,3,17.6],[12,19.4,1.2],[13,14,5.4],[15,13,6.4],[17,13,6.4],[19,14,5.4],[21,5.2,2],[23,19,1.6],[25,17.9,1.2],[26,6,12],[29,2.9,1.5],[30,4.1,2.2],[33,5.6,2.4],[34,6.3,2.4],[37,7.4,1.7]],
};

const withShades=(kind:SymbolKind):SymbolPart[]=>{
  const shades=new Map(SHADES[kind].map(([part,top,height])=>[part,[top,height] as const]));
  return PARTS[kind].map((part,i)=>{const shade=shades.get(i);return shade?{...part,shade}:part;});
};
export const SYMBOL_PARTS=Object.fromEntries((Object.keys(PARTS) as SymbolKind[]).map(kind=>[kind,withShades(kind)])) as unknown as Readonly<Record<SymbolKind,readonly SymbolPart[]>>;

/** Where a ship's hull meets the water. */
export const WATERLINE:Readonly<Partial<Record<SymbolKind,number>>>={transport:18.9,submarine:18.5,carrier:19.2,destroyer:18.6,cruiser:19,battleship:19.8};
/** The tops of the funnels, where the smoke starts. */
export const FUNNELS:Readonly<Partial<Record<SymbolKind,readonly (readonly [x:number,y:number])[]>>>={
  destroyer:[[7.6,11.2],[10.2,10.5]],cruiser:[[10.6,10]],battleship:[[7.5,8.2]],
};
/** Seeds of the weathering and of the water, smoke and dust. They keep the approved pictures exactly as they were. */
export const SEEDS:Readonly<Record<SymbolKind,readonly [grain:number,effects:number]>>={
  army:[252,85],fighter:[350,136],transport:[426,170],submarine:[425,170],carrier:[347,136],destroyer:[410,170],cruiser:[347,136],battleship:[439,187],city:[254,85],port:[422,170],
};
