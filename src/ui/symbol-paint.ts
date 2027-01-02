/**
 * Paints the realistic close-zoom symbols (agents/unit-symbols-ooda-plan.md, S3). One picture takes several
 * milliseconds, so symbol-pictures.ts keeps them and the map only stamps them.
 */
import {MARK} from './palette.js';
import {FUNNELS,SEEDS,SYMBOL_PARTS,WATERLINE,type SymbolKind,type SymbolPart,type Tone} from './symbol-parts.js';

/**
 * - open: on its own square, a ship with wake and smoke;
 * - dry: without wake and smoke, for the dark squares of the attack replay;
 * - garrison: smaller and in front, for a unit in a city;
 * - behind: a city or port dimmed under such a unit.
 */
export type SymbolState='open'|'dry'|'garrison'|'behind';

/** Where a unit in a city stands, as a share of the square; the same as on the zoomed-out map. */
const GARRISON={offset:.28,size:.66};
const GARRISON_HALO={color:'#08131b',blur:.03,layers:4};
const BEHIND_DIM='rgba(8,19,27,.45)';

/** The parts' grid: this many units to a square. */
const GRID=24;
type Rgb=readonly [number,number,number];
const WHITE:Rgb=[255,255,255],STEEL:Rgb=[150,162,170],GLASS:Rgb=[232,240,236];
const parse=(hex:string):Rgb=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)) as unknown as Rgb;
const css=(color:Rgb)=>`rgb(${color.map(Math.round).join()})`;
const blend=(from:Rgb,to:Rgb,share:number):Rgb=>from.map((v,i)=>v+(to[i]!-v)*share) as unknown as Rgb;
const NIGHT=parse(MARK.outline);

function tonesFor(ink:Rgb):Record<Tone,Rgb>&{edge:Rgb;rod:Rgb} {
  const steel=blend(blend(STEEL,ink,.1),NIGHT,.6);
  return {ink,light:blend(ink,WHITE,.42),dark:blend(STEEL,ink,.16),deep:blend(ink,NIGHT,.62),steel,
    shade:blend(ink,NIGHT,.28),glass:GLASS,outline:steel,edge:blend(ink,NIGHT,.8),rod:blend(STEEL,ink,.2)};
}

/** A number from 0 to 1 that is the same for the same seed and index. */
function noise(seed:number,index:number):number {
  let h=Math.imul(seed+1,374761393)^Math.imul(index+7,668265263);
  h=Math.imul(h^h>>>13,1274126177);
  return ((h^h>>>16)>>>0)/4294967296;
}

function makeCanvas(side:number):CanvasRenderingContext2D {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=side;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('no canvas for the unit symbols');
  return ctx;
}
/** Safari gives a canvas's memory back late; an empty canvas holds none. */
function release(ctx:CanvasRenderingContext2D):void {ctx.canvas.width=ctx.canvas.height=0;}

/** A soft round spot. */
function puff(ctx:CanvasRenderingContext2D,x:number,y:number,radius:number,rgb:string,opacity:number):void {
  const spot=ctx.createRadialGradient(x,y,0,x,y,radius);
  spot.addColorStop(0,`rgba(${rgb},${opacity.toFixed(3)})`);
  spot.addColorStop(1,`rgba(${rgb},0)`);
  ctx.fillStyle=spot;
  ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
}

/** Shadows ignore the canvas scale, so they take `scale`, in pixels per grid unit. */
function paintPart(ctx:CanvasRenderingContext2D,part:SymbolPart,tones:ReturnType<typeof tonesFor>,scale:number):void {
  const path=new Path2D(part.d),casts=part.solid&&part.fill;
  ctx.shadowColor=casts?'rgba(4,10,14,.38)':'transparent';
  ctx.shadowBlur=.45*scale;ctx.shadowOffsetX=.12*scale;ctx.shadowOffsetY=.26*scale;
  if(part.fill){
    const color=tones[part.fill];
    if(part.shade){
      const [top,height]=part.shade,shade=ctx.createLinearGradient(0,top,0,top+height);
      shade.addColorStop(0,css(blend(color,WHITE,.3)));
      shade.addColorStop(.4,css(color));
      shade.addColorStop(1,css(blend(color,NIGHT,.42)));
      ctx.fillStyle=shade;
    }else ctx.fillStyle=css(color);
    ctx.fill(path);
  }else if(part.stroke){
    ctx.strokeStyle=css(part.stroke==='ink'?tones.rod:tones[part.stroke]);
    ctx.lineWidth=part.width!;
    ctx.stroke(path);
  }
}

/** Grain, streaks of rust down a hull, and light from the upper left; only where something is painted already. */
function weather(ctx:CanvasRenderingContext2D,kind:SymbolKind):void {
  const [seed]=SEEDS[kind],water=WATERLINE[kind];
  ctx.globalCompositeOperation='source-atop';
  for(let i=0;i<420;i++){
    ctx.fillStyle=noise(seed,i)<.5?'rgba(255,255,255,.055)':'rgba(0,0,0,.075)';
    ctx.fillRect(noise(seed+1,i)*GRID,noise(seed+2,i)*GRID,.3,.3);
  }
  if(water)for(let i=0;i<16;i++){
    ctx.fillStyle=`rgba(40,24,14,${.08+noise(seed+5,i)*.1})`;
    ctx.fillRect(2.4+noise(seed+3,i)*19,water-4.6+noise(seed+4,i)*1.6,.16+noise(seed+6,i)*.14,1.2+noise(seed+7,i)*2.6);
  }
  const light=ctx.createLinearGradient(2,2,22,22);
  light.addColorStop(0,'rgba(255,255,255,.12)');light.addColorStop(.5,'rgba(255,255,255,0)');light.addColorStop(1,'rgba(0,0,0,.16)');
  ctx.fillStyle=light;
  ctx.fillRect(-8,-8,40,40);
  ctx.globalCompositeOperation='source-over';
}

/** The symbol itself, without water, smoke or a shadow on the ground. */
function paintBody(ctx:CanvasRenderingContext2D,kind:SymbolKind,ink:Rgb,scale:number):void {
  const tones=tonesFor(ink),parts=SYMBOL_PARTS[kind];
  ctx.lineJoin='round';ctx.lineCap='round';
  ctx.strokeStyle=css(tones.edge);
  for(const part of parts)if(part.solid){ctx.lineWidth=.3+(part.stroke?part.width!:0);ctx.stroke(new Path2D(part.d));}
  for(const part of parts)paintPart(ctx,part,tones,scale);
  ctx.shadowColor='transparent';
  weather(ctx,kind);
}

/** The hull mirrored in the water, row by row, with a ripple that grows with depth. */
function paintReflection(ctx:CanvasRenderingContext2D,body:HTMLCanvasElement,margin:number,size:number,water:number):void {
  const rows=Math.round(size*.2),side=body.width;
  for(let row=0;row<rows;row++){
    const depth=row/rows;
    ctx.globalAlpha=.3*(1-depth);
    ctx.drawImage(body,0,margin+water-row/.45,side,1,-margin+Math.sin(row*.9)*size*.012*depth,water+row,side,1);
  }
  ctx.globalAlpha=1;
}
/** Foam along the waterline, a bow wave, and a wake that spreads and fades astern. In grid units. */
function paintFoam(ctx:CanvasRenderingContext2D,water:number,seed:number):void {
  for(let i=0;i<44;i++)puff(ctx,2.6+i*.43,water+.12+noise(seed,i)*.16,.2+noise(seed+1,i)*.22,'240,246,242',.5);
  for(let i=0;i<9;i++)puff(ctx,21+i*.3,water-.1-i*.1+noise(seed+2,i)*.2,.42-i*.03,'244,249,246',.7);
  for(let i=0;i<26;i++)puff(ctx,2.8-i*.15-noise(seed+3,i)*.3,water+.2+noise(seed+4,i)*(.3+i*.03),.5+i*.012,'236,244,240',.5*(1-i/26));
}
function paintSmoke(ctx:CanvasRenderingContext2D,kind:SymbolKind,seed:number):void {
  for(const [x,y] of FUNNELS[kind]??[])for(let i=0;i<9;i++)
    puff(ctx,x-i*.85-noise(seed+5,i)*.5,y-.5-i*.62-noise(seed+6,i)*.3,.6+i*.27,'58,62,66',.34*(1-i/9));
}
function paintExhaust(ctx:CanvasRenderingContext2D):void {
  puff(ctx,12,22.3,1.5,'255,196,110',.75);
  puff(ctx,12,22.1,.7,'255,246,220',.9);
}
function paintDust(ctx:CanvasRenderingContext2D,seed:number):void {
  for(let i=0;i<8;i++)puff(ctx,1.5+noise(seed+7,i)*4,19.4+noise(seed+8,i)*.8,.9+noise(seed+9,i)*.6,'196,178,130',.22);
}

/** Paints a whole symbol into the square at (x,y) of `size` pixels. `underWay` adds a ship's water and smoke. */
function paintSymbol(ctx:CanvasRenderingContext2D,kind:SymbolKind,x:number,y:number,size:number,ink:Rgb,underWay:boolean):void {
  const scale=size/GRID,margin=Math.ceil(size*.3),body=makeCanvas(Math.ceil(size)+2*margin);
  body.translate(margin,margin);body.scale(scale,scale);
  paintBody(body,kind,ink,scale);
  const water=underWay?WATERLINE[kind]:undefined,[,seed]=SEEDS[kind],flies=kind==='fighter';
  ctx.save();
  ctx.translate(x,y);
  if(water){
    paintReflection(ctx,body.canvas,margin,size,water*scale);
    ctx.save();ctx.scale(scale,scale);paintFoam(ctx,water,seed);ctx.restore();
  }else{
    // A shadow on the ground; a fighter's falls farther away.
    const lift=size*(flies?.09:.014);
    ctx.shadowColor='rgba(4,14,10,.55)';ctx.shadowBlur=size*(flies?.07:.035);
    ctx.shadowOffsetX=lift;ctx.shadowOffsetY=lift+size*.012;
  }
  ctx.drawImage(body.canvas,-margin,-margin);
  ctx.shadowColor='transparent';
  ctx.scale(scale,scale);
  if(underWay)paintSmoke(ctx,kind,seed);
  if(flies)paintExhaust(ctx);
  if(kind==='army')paintDust(ctx,seed);
  ctx.restore();
  release(body);
}

/** A new canvas of `px` × `px` pixels that holds one whole square, with the symbol in its place. */
export function paintSymbolPicture(kind:SymbolKind,ink:string,state:SymbolState,px:number):HTMLCanvasElement {
  const picture=makeCanvas(px),color=parse(ink);
  if(state==='garrison'){
    const unit=makeCanvas(px);
    paintSymbol(unit,kind,GARRISON.offset*px,GARRISON.offset*px,GARRISON.size*px,color,false);
    picture.shadowColor=GARRISON_HALO.color;picture.shadowBlur=GARRISON_HALO.blur*px;
    for(let i=0;i<GARRISON_HALO.layers;i++)picture.drawImage(unit.canvas,0,0);
    release(unit);
    return picture.canvas;
  }
  paintSymbol(picture,kind,0,0,px,color,state==='open');
  if(state==='behind'){
    picture.globalCompositeOperation='source-atop';
    picture.fillStyle=BEHIND_DIM;
    picture.fillRect(0,0,px,px);
  }
  return picture.canvas;
}
