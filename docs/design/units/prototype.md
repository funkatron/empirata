# Unit symbols: prototype and drawing data

PROTOTYPE code: not reviewed. It holds only the chosen drawings. Checked on January 2, 2027: it redraws three approved boards (the whole set, the tiny forms, the port sizes) with zero pixel difference. The game does not use it. The plan that builds it is [`agents/unit-symbols-ooda-plan.md`](../../../agents/unit-symbols-ooda-plan.md).

- `FLAT`: the flat (`large`, `detail`) and tiny (`small`) icons by unit. `PORT_H_FLAT`: the port.
- `DETAILED`: the close-zoom parts. `DETAIL_KEY` gives the entry for each unit, city and port.
- `SHADE` below replaces `boxOf`.

## SHADE: fixed gradient boxes

For each symbol, `[part index, top, height]` in grid units (24 to a square). Parts not listed get a plain color.

```json
{"army":[[0,15,4],[1,15.85,2.5],[3,15.85,2.5],[5,15.85,2.5],[7,15.85,2.5],[9,15.85,2.5],[11,15.85,2.5],[13,12.4,3.7],[23,9.4,1.8],[24,7.2,1.8],[27,7.7,1.3],[30,8.8,3.8]],
"transport":[[0,4.2,4.4],[2,7.2,3.2],[4,8.4,5.3],[5,8.4,2.1],[10,10.6,2.1],[13,12.3,6.9],[14,12.3,1.5],[15,17.5,1.7],[16,14.6,2.3]],
"destroyer":[[0,5.4,4.9],[2,4.15,1.5],[3,11.2,3.3],[5,10.5,4],[7,10.1,4.4],[12,12.6,1.5],[14,12.7,6.1],[15,12.7,2.05],[17,17.3,1.5]],
"cruiser":[[0,5.6,4],[2,3.8,4.8],[4,10.2,4],[6,9.4,4.9],[8,8.4,5.9],[10,10.4,2.6],[11,11,2.4],[15,12.8,1.4],[17,12.5,1.5],[19,12.6,6.6],[20,12.6,2.05],[21,17.5,1.7]],
"battleship":[[1,2.8,2],[2,8.2,5.6],[4,4.6,9.3],[10,7.7,2.9],[11,9,2.8],[13,11.7,2.2],[14,10.6,2.3],[15,11.3,2.6],[17,11.1,1.8],[18,11.3,2.6],[20,12.3,7.7],[21,12.3,2],[22,18,2]],
"carrier":[[1,5.6,1.6],[2,7,4.7],[7,9.3,2.2],[9,9.3,2.2],[11,9.3,2.2],[13,13,6.4],[14,17.7,1.7],[15,14,2.2],[16,14,2.2],[18,11.5,1.9]],
"submarine":[[0,11.8,4],[5,14.4,4.5],[7,17.1,1.8],[8,9.3,5.3]],
"fighter":[[0,17,4.5],[1,17,4.5],[2,8.4,9],[3,8.4,7.1],[5,0.7,21.3],[6,0.7,7.9],[7,7.6,4],[9,20.8,1.2],[10,20.8,1.2],[11,15.2,4.9],[12,15.2,4.9],[13,3.6,6.6]],
"city":[[0,3,18],[6,19.7,1.3],[7,14,5.7],[9,13,6.7],[11,13,6.7],[13,14,5.7],[15,5.3,2.4]],
"port":[[0,20.6,1.9],[6,3,17.6],[12,19.4,1.2],[13,14,5.4],[15,13,6.4],[17,13,6.4],[19,14,5.4],[21,5.2,2],[23,19,1.6],[25,17.9,1.2],[26,6,12],[29,2.9,1.5],[30,4.1,2.2],[33,5.6,2.4],[34,6.3,2.4],[37,7.4,1.7]]}
```

## `detail-units.js`

```js
// PROTOTYPE, chosen set only. Copied from the project doc empirata-unit-symbols-prototype-final.md.
const OUTLINE='#0b1b25',DETAIL='#203543';
const hex=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
const p=(d,fill='ink')=>({d,fill,body:true});
const l=(d,width=.55,stroke='ink')=>({d,stroke,width,body:true});
const f=(d,fill='detail')=>({d,fill});
const s=(d,width=.3,stroke='detail')=>({d,stroke,width});
const R=(x0,y0,x1,y1)=>`M${x0} ${y0}H${x1}V${y1}H${x0}Z`;
const C=(x,y,r)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0Z`;
export const DETAILED={};
const STEEL=[150,162,170];
const rgb=a=>`rgb(${a.map(v=>Math.round(v)).join()})`;
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const boxes=new Map();
export const boxTable=()=>boxes;
function boxOf(d){
  if(!boxes.has(d)){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',d);svg.append(path);document.body.append(svg);boxes.set(d,path.getBBox());svg.remove();
  }
  return boxes.get(d);
}
const WATERLINE={};
const GREY=[122,132,140];
const unitHash=(a,b)=>{let h=Math.imul(a+1,374761393)^Math.imul(b+7,668265263);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296;};
const FUNNELS={};
const DUST=new Set(['armyD']);
let vivid=false,afloat=true;
export function setAfloat(on){afloat=on;}
export function setVivid(on){vivid=on;}
function realTones(ink){
  const c=vivid?hex(ink):blend(hex(ink),GREY,.22),o=hex(OUTLINE),w=[255,255,255];
  return {ink:c,light:blend(c,w,.42),dark:blend(STEEL,c,.16),deep:blend(c,o,.62),steel:blend(blend(STEEL,c,.1),o,.6),
    detail:[36,42,48],glass:[232,240,236],outline:blend(c,o,.8),shade:blend(c,o,.28),
    stone:[188,180,162],stoneDark:[134,128,116],road:[104,106,108],ground:[176,158,118],tree:[62,110,48]};
}
function paintBodyReal(ctx,kind,ink,k){
  const t=realTones(ink),parts=DETAILED[kind];
  ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=rgb(t.outline);
  for(const part of parts)if(part.body){ctx.lineWidth=part.stroke?part.width+.3:.3;ctx.stroke(new Path2D(part.d));}
  for(const part of parts){
    const name=part.fill??part.stroke;
    if(name==='foam'||name==='shadow')continue;
    const path=new Path2D(part.d),color=name==='outline'?t.steel:t[name];
    const solid=part.body&&part.fill;
    ctx.shadowColor=solid?'rgba(4,10,14,.38)':'transparent';ctx.shadowBlur=.45*k;ctx.shadowOffsetX=.12*k;ctx.shadowOffsetY=.26*k;
    if(part.fill){
      const box=boxOf(part.d);
      if(box.height>1.2&&name!=='glass'){
        const shade=ctx.createLinearGradient(0,box.y,0,box.y+box.height);
        shade.addColorStop(0,rgb(blend(color,[255,255,255],.3)));shade.addColorStop(.4,rgb(color));
        shade.addColorStop(1,rgb(blend(color,hex(OUTLINE),.42)));
        ctx.fillStyle=shade;
      }else ctx.fillStyle=rgb(color);
      ctx.fill(path);
    }else{ctx.strokeStyle=rgb(name==='ink'?(kind==='port'?t.ink:blend(STEEL,t.ink,.2)):color);ctx.lineWidth=part.width;ctx.stroke(path);}
  }
  ctx.shadowColor='transparent';
  ctx.globalCompositeOperation='source-atop';
  const seed=kind.length*31+kind.charCodeAt(0);
  for(let i=0;i<420;i++){
    ctx.fillStyle=unitHash(seed,i)<.5?'rgba(255,255,255,.055)':'rgba(0,0,0,.075)';
    ctx.fillRect(unitHash(seed+1,i)*24,unitHash(seed+2,i)*24,.3,.3);
  }
  const water=WATERLINE[kind];
  if(water)for(let i=0;i<16;i++){
    const x=2.4+unitHash(seed+3,i)*19,top=water-4.6+unitHash(seed+4,i)*1.6;
    ctx.fillStyle=`rgba(40,24,14,${.08+unitHash(seed+5,i)*.1})`;ctx.fillRect(x,top,.16+unitHash(seed+6,i)*.14,1.2+unitHash(seed+7,i)*2.6);
  }
  const light=ctx.createLinearGradient(2,2,22,22);light.addColorStop(0,'rgba(255,255,255,.12)');light.addColorStop(.5,'rgba(255,255,255,0)');light.addColorStop(1,'rgba(0,0,0,.16)');
  ctx.fillStyle=light;ctx.fillRect(-8,-8,40,40);
  ctx.globalCompositeOperation='source-over';
}
const puff=(ctx,x,y,r,color)=>{const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,color.replace(/[\d.]+\)$/,'0)'));ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);};
export function paintReal(ctx,kind,x,y,size,ink){
  const k=size/24,pad=Math.ceil(size*.3),side=Math.ceil(size)+2*pad,layer=document.createElement('canvas');
  layer.width=layer.height=side;
  const body=layer.getContext('2d');body.translate(pad,pad);body.scale(k,k);paintBodyReal(body,kind,ink,k);
  const water=afloat&&WATERLINE[kind],seed=kind.length*17;
  ctx.save();ctx.translate(x,y);
  if(water){
    const rows=Math.round(size*.2),line=pad+water*k;
    for(let j=0;j<rows;j++){
      const depth=j/rows;ctx.globalAlpha=.3*(1-depth);
      ctx.drawImage(layer,0,line-j/.45,side,1,-pad+Math.sin(j*.9)*size*.012*depth,water*k+j,side,1);
    }
    ctx.globalAlpha=1;ctx.save();ctx.scale(k,k);
    for(let i=0;i<44;i++)puff(ctx,2.6+i*.43,water+.12+unitHash(seed,i)*.16,.2+unitHash(seed+1,i)*.22,'rgba(240,246,242,.5)');
    for(let i=0;i<9;i++)puff(ctx,21+i*.3,water-.1-i*.1+unitHash(seed+2,i)*.2,.42-i*.03,'rgba(244,249,246,.7)');
    for(let i=0;i<26;i++)puff(ctx,2.8-i*.15-unitHash(seed+3,i)*.3,water+.2+unitHash(seed+4,i)*(.3+i*.03),.5+i*.012,`rgba(236,244,240,${(.5*(1-i/26)).toFixed(3)})`);
    ctx.restore();
  }else{
    const lift=kind.startsWith('fighter')?size*.09:size*.014;
    ctx.shadowColor='rgba(4,14,10,.55)';ctx.shadowBlur=size*(kind.startsWith('fighter')?.07:.035);ctx.shadowOffsetX=lift;ctx.shadowOffsetY=lift+size*.012;
  }
  ctx.drawImage(layer,-pad,-pad);
  ctx.shadowColor='transparent';ctx.scale(k,k);
  if(afloat)for(const [fx,fy] of FUNNELS[kind]??[])for(let i=0;i<9;i++)
    puff(ctx,fx-i*.85-unitHash(seed+5,i)*.5,fy-.5-i*.62-unitHash(seed+6,i)*.3,.6+i*.27,`rgba(58,62,66,${(.34*(1-i/9)).toFixed(3)})`);
  if(kind.startsWith('fighter')){puff(ctx,12,22.3,1.5,'rgba(255,196,110,.75)');puff(ctx,12,22.1,.7,'rgba(255,246,220,.9)');}
  if(DUST.has(kind))for(let i=0;i<8;i++)puff(ctx,1.5+unitHash(seed+7,i)*4,19.4+unitHash(seed+8,i)*.8,.9+unitHash(seed+9,i)*.6,'rgba(196,178,130,.22)');
  ctx.restore();
}

const CITY_OUTLINE='M1 21V12H5V10H8V8H9V4H10V3H14V4H15V8H16V10H19V12H23V21Z';
DETAILED.cityE=[
  p(CITY_OUTLINE),
  f(R(1,12,23,12.55),'light'),f(R(5,10,19,10.5),'light'),f(R(8,8,16,8.45),'light'),f(R(9,4,15,4.45),'light'),f(R(10,3,14,3.4),'light'),
  f(R(1,19.7,23,21),'dark'),
  ...[[4,14,6,19.7],[9,13,11,19.7],[13,13,15,19.7],[18,14,20,19.7]].flatMap(([x0,y0,x1,y1])=>[f(R(x0,y0,x1,y1),'deep'),f(R(x0+.25,y0+.25,x0+.75,y1),'glass')]),
  f(R(10.8,5.3,13.2,7.7),'deep'),f(R(11.05,5.55,11.6,7.7),'glass'),
  ...[6.6,7.6,16,17].map(x=>f(R(x,11,x+.5,11.6),'deep')),
  s('M1 15.8H3.6M6.4 15.8H8.6M11.4 15.8H12.6M15.4 15.8H17.6M20.4 15.8H23',.16,'deep'),
];
const PORT_H_CITY=[
  p(R(1,20.6,23,22.5),'steel'),...[2.5,6.5,10.5,14.5,18.5].map(x=>f(R(x,21.3,x+1.6,21.7),'deep')),
  p('M1 20.6V12H3.6V10H5.6V8H6.3V4H7V3H10V4H10.7V8H11.4V10H13.4V12H16V20.6Z'),
  f(R(1,12,16,12.5),'light'),f(R(3.6,10,13.4,10.45),'light'),f(R(5.6,8,11.4,8.4),'light'),f(R(6.3,4,10.7,4.4),'light'),f(R(7,3,10,3.35),'light'),
  f(R(1,19.4,16,20.6),'dark'),
  ...[[3,14,4.4,19.4],[6.2,13,7.6,19.4],[9.4,13,10.8,19.4],[12.6,14,14,19.4]].flatMap(([x0,y0,x1,y1])=>[f(R(x0,y0,x1,y1),'deep'),f(R(x0+.2,y0+.2,x0+.6,y1),'glass')]),
  f(R(7.5,5.2,9.5,7.2),'deep'),f(R(7.7,5.4,8.2,7.2),'glass'),
  p(R(16,19,23,20.6),'dark'),f(R(16,19,23,19.4),'light'),
];
DETAILED.portHTower=[...PORT_H_CITY,
  p(R(18.1,17.9,21.7,19.1),'dark'),
  p(R(19,6,20.8,18)),
  s('M19.2 17.6L20.6 15.8L19.2 14L20.6 12.2L19.2 10.4L20.6 8.6',.3,'deep'),
  s('M19.2 15.8H20.6M19.2 12.2H20.6M19.2 8.6H20.6',.22,'deep'),
  p(R(19,2.9,20.8,4.4)),
  p('M12.4 4.5L19 4.1H23.2V6.3H19L12.4 5.9Z'),f('M12.4 4.5L19 4.1H23.2V4.5H19L12.4 4.9Z','light'),
  s('M13.6 5.8L14.6 4.9L15.6 5.9L16.6 4.9L17.6 6L18.6 4.9',.22,'deep'),
  p(R(21.3,5.6,23.2,8),'dark'),
  p(R(17,6.3,19.1,8.7)),f(R(17.35,6.9,18.3,7.9),'glass'),
  s('M13.8 5.9V7.6',.28,'outline'),p(R(12.9,7.4,14.7,9.1),'dark'),
];
const wheels=(xs,y,r,rim,hub)=>xs.flatMap(x=>[f(C(x,y,r),rim),f(C(x,y,r*.38),hub)]);
DETAILED.armyD=[
  p('M1.2 15H19.8L20 16.4L17.8 19H3.6L1 16.4Z','steel'),
  ...wheels([3.9,6.6,9.3,12,14.7,17.2],17.1,1.25,'ink','deep'),
  p('M1 12.4H14.6L20.4 14.4L19.7 16.1H1.4Z'),f('M1 12.4H14.6L16.3 13H1.1Z','light'),f('M1.3 15.5H19.95L19.7 16.1H1.4Z','shade'),
  ...[4.6,8,11.4,14.8].map(x=>s(`M${x} 13.9V15.9`,.18,'deep')),s('M1.5 13.8H18.4',.16,'deep'),
  p('M13.4 9.8H23.1V10.8H13.4Z'),f(R(13.4,9.8,23.1,10.1),'light'),p(R(17.2,9.4,19.3,11.2)),
  p(R(8.3,7.2,10.4,9)),f(R(8.3,7.2,10.4,7.5),'light'),f(R(9.1,7.8,10.1,8.5),'glass'),
  p(R(4.4,7.7,6.2,9),'dark'),l('M6 8.1L8 7.7',.35),s('M2.8 9L2.2 4.4',.22,'outline'),
  p('M2 8.8H10.8L15 10.4L13.4 12.6H3.6L1.2 11.4Z'),f('M2 8.8H10.8L12 9.25H1.9Z','light'),f('M2.9 12L13.8 12L13.4 12.6H3.6Z','shade'),
  s('M10.6 9.3L9.6 12.3M5 9.4V12',.18,'deep'),
];
Object.assign(WATERLINE,{transportB:18.9,destroyerA:18.6,cruiserA:19,battleshipA:19.8,carrierA:19.2,submarineA:18.5});
Object.assign(FUNNELS,{destroyerA:[[7.6,11.2],[10.2,10.5]],cruiserA:[[10.6,10]],battleshipA:[[7.5,8.2]]});
DETAILED.transportB=[
  p('M12.9 8.6L13.4 4.2H14.6L15.3 8.6Z'),s('M12.4 5.8H15.6',.26,'outline'),
  p('M8.2 10.4L8.6 7.2H10L10.4 10.4Z'),f('M8.53 7.8L8.6 7.2H10L10.07 7.8Z','deep'),
  p('M7 13.7L7.5 10.1H10.6L11 8.4H15.7L18.3 11L19.1 13.7Z'),f('M7.5 10.1H10.6L11 8.4H15.7L16.1 8.8H11.3L10.9 10.5H7.45Z','light'),
  f('M12 9.7H16.3L17.3 10.7H12Z','deep'),f(R(12.2,9.85,13.1,10.7),'glass'),f(R(13.7,9.85,14.6,10.7),'glass'),
  s('M7.3 12H18.5',.18,'deep'),
  p('M1.6 11.5H3.5Q3.9 10.6 5 10.6Q6.2 10.8 6.2 11.8Q6 12.7 4.6 12.7H3.7L1.6 12Z','dark'),f('M5 10.9Q5.9 11 5.95 11.7H5Z','glass'),s('M2.4 10.1H6.9M4.6 10.1V10.6',.24,'outline'),
  p('M.9 13.3H17.8L23.3 12.3L21.3 19.2H2L1 18.1Z'),f('M.9 13.3H17.8L23.3 12.3L23.2 12.7L17.8 13.8H.9Z','light'),f('M.95 17.5H21.8L21.3 19.2H2L1 18.1Z','steel'),
  f(R(9.4,14.6,13,16.9),'deep'),s('M10.6 14.6V16.9M11.8 14.6V16.9',.18,'shade'),
  s('M3 13.8V17.4',.2,'deep'),s('M14.6 15.4H21.8',.18,'deep'),...[4.6,6.2,7.8].map(x=>f(C(x,15.5,.28),'deep')),
];
DETAILED.destroyerA=[
  p('M12.6 10.3L13.1 5.4H13.9L14.9 10.3Z'),s('M11.7 7.2H15.1M12.2 8.6H15.4',.26,'outline'),p(C(13.5,4.9,.75),'light'),
  p('M6.4 14.5L6.8 11.2H8.4L8.8 14.5Z'),f('M6.73 11.8L6.8 11.2H8.4L8.47 11.8Z','deep'),
  p('M9 14.5L9.4 10.5H11L11.4 14.5Z'),f('M9.34 11.1L9.4 10.5H11L11.06 11.1Z','deep'),
  p('M11.3 14.5L11.8 10.1H15.1L17 12.2L17.5 14.5Z'),f('M11.8 10.1H15.1L15.5 10.5H11.75Z','light'),
  f('M13 11.2H15.5L16.2 12H13Z','deep'),f(R(13.15,11.3,13.9,12),'glass'),f(R(14.4,11.3,15.1,12),'glass'),
  p('M18 14.1V12.6H19.3L20.3 13.8Z'),l('M19.4 13L22 12.2',.4),
  p('M1 15.2H6V14.3H17.4L23.3 12.7L21 18.8H2.2L1 17.6Z'),f('M6 14.3H17.4L23.3 12.7L23.15 13.1L17.4 14.75H6Z','light'),f(R(1,15.2,6,15.6),'light'),
  f('M1 17.3H21.55L21 18.8H2.2L1 17.6Z','steel'),...[8,10,12,14,16].map(x=>f(C(x,16,.24),'deep')),s('M17.6 15.6H21.4',.16,'deep'),
];
DETAILED.cruiserA=[
  p('M6.4 9.6L6.8 5.6H7.6L8.1 9.6Z'),s('M5.8 7H8.6',.26,'outline'),
  p('M13.2 8.6L13.7 3.8H14.5L15.1 8.6Z'),s('M12.5 5.4H15.7M12.9 6.9H15.5',.26,'outline'),
  p('M9.9 14.2V10.2H11.5V14.2Z','dark'),f(R(9.9,10.2,11.5,10.9),'deep'),
  p('M4.7 14.3V9.4H9.2L9.7 10V14.3Z'),f('M4.7 9.4H9.2L9.6 9.85H4.7Z','light'),
  p('M11.7 14.3V8.4H16L17.6 10.4V14.3Z'),f('M11.7 8.4H16L16.4 8.85H11.7Z','light'),
  f('M5.9 11L6.5 10.4H7.9L8.5 11V12.4L7.9 13H6.5L5.9 12.4Z','deep'),f('M12.4 11.5L12.9 11H14.3L14.8 11.5V12.9L14.3 13.4H12.9L12.4 12.9Z','deep'),
  f('M14 9.4H16.1L16.8 10.3H14Z','deep'),f(R(14.15,9.5,14.8,10.3),'glass'),f(R(15.3,9.5,15.9,10.3),'glass'),
  p('M4.1 14.2V12.8H2.9L2 14Z'),l('M2.8 13.2L.8 12.5',.42),p('M18.4 14V12.5H19.8L20.7 13.7Z'),l('M19.9 12.9L22.6 12',.42),
  p('M.9 14.2H18.2L23.4 12.6L21 19.2H2.3L.9 17.9Z'),f('M.9 14.2H18.2L23.4 12.6L23.25 13L18.2 14.65H.9Z','light'),f('M.9 17.5H21.6L21 19.2H2.3L.9 17.9Z','steel'),
  s('M1.1 16H22',.16,'deep'),
];
DETAILED.battleshipA=[
  s('M11 3.2V1.2',.3,'outline'),p(R(9.6,2.8,12.5,4.8),'dark'),
  p('M6 13.8L6.4 8.2H8.6L8.9 13.8Z'),f('M6.35 8.9L6.4 8.2H8.6L8.65 8.9Z','deep'),
  p('M8.5 13.9L9.1 4.6H12.9L14.1 13.9Z'),f('M9.1 4.6H12.9L12.97 5.1H9.07Z','light'),
  f('M10 6.1H12.8L12.95 7.1H10Z','deep'),f(R(10.2,6.2,10.9,7.1),'glass'),f(R(11.6,6.2,12.3,7.1),'glass'),s('M9 8.7H13.3M8.8 11.2H13.6',.2,'deep'),
  p('M16.3 9.6L21.4 7.7L21.7 8.5L16.6 10.6Z'),p('M14 11.8V9.8L14.8 9H16.6L17.3 10.2V11.8Z'),f('M14.3 9.5L14.8 9H16.6L16.9 9.5Z','light'),p(R(14.2,11.7,17,13.9),'dark'),
  p('M19.6 12L23.5 10.6L23.7 11.4L19.9 12.9Z'),p('M17.2 13.9V12L18 11.3H19.9L20.7 12.6L20.9 13.4Z'),f('M17.5 11.7L18 11.3H19.9L20.15 11.7Z','light'),
  p('M3 12L.4 11.1L.2 11.9L2.8 12.9Z'),p('M5.5 13.9V12L4.7 11.3H2.9L2.1 12.6L1.9 13.9Z'),f('M5.2 11.7L4.7 11.3H2.9L2.65 11.7Z','light'),
  p('M.7 13.8H18.8L23.5 12.3L21 20H2.5L.9 18.6Z'),f('M.7 13.8H18.8L23.5 12.3L23.35 12.75L18.8 14.3H.7Z','light'),f('M.85 18H21.65L21 20H2.5L.9 18.6Z','steel'),
  f(R(1,15.9,22.2,16.5),'shade'),
];
DETAILED.carrierA=[
  s('M16 6.8V3.4M14.8 4.8H17.2',.3,'outline'),p(R(15,5.6,17,7.2),'dark'),
  p('M13.6 11.7L14.1 7H18L18.8 11.7Z'),f('M14.1 7H18L18.08 7.45H14.05Z','light'),f('M14.6 8.3H17.9L18.1 9.2H14.5Z','deep'),f(R(14.9,8.4,15.6,9.2),'glass'),f(R(16.4,8.4,17.1,9.2),'glass'),
  ...[1.8,5.6,9.4].flatMap(x=>[p(`M${x} 11.5L${x+.1} 9.3H${x+.8}L${x+1.5} 10.4H${x+2.5}L${x+3.5} 11.1L${x+2.8} 11.5Z`,'light'),f(`M${x+1.7} 10.4L${x+2.1} 10.1L${x+2.6} 10.5Z`,'deep')]),
  p('M2.6 13H21.8L19.8 19.4H4.8Z'),f('M4.2 17.7H20.3L19.8 19.4H4.8Z','steel'),
  f(R(6,14,9.6,16.2),'deep'),f(R(11.4,14,15,16.2),'deep'),s('M7.2 14V16.2M8.4 14V16.2M12.6 14V16.2M13.8 14V16.2',.16,'shade'),
  p('M.5 11.5H23.5L22.6 13.4H1.6Z'),f('M.5 11.5H23.5L23.3 11.95H.75Z','light'),
];
DETAILED.submarineA=[
  p('M1.9 15.8L2.2 11.8H3.9L5.2 14.8Z'),f('M2.17 12.2L2.2 11.8H3.9L4.07 12.2Z','light'),
  l('M14.4 9.8V6.6',.32),l('M15.6 9.8V5.6',.32),s('M15.6 5.6H16.6',.32,'outline'),
  p('M1.5 16.5Q2.6 14.6 6.2 14.4H18.2Q22.4 14.6 23.3 16.7Q22.2 18.7 18 18.9H6.2Q3 18.7 1.5 16.5Z'),
  f('M3.2 15.3Q4.4 14.7 6.2 14.75H18.2Q20.6 14.8 21.8 15.4Q20 15.2 18 15.2H6.4Q4.6 15.2 3.2 15.3Z','light'),
  f('M2 17.1Q12 18.1 23 17.3Q21.6 18.7 18 18.9H6.2Q3.4 18.7 2 17.1Z','steel'),
  p('M12 14.6L13 9.7Q13.1 9.3 13.6 9.3H16.8Q17.3 9.3 17.4 9.8L18 14.6Z'),f('M13 9.75Q13.1 9.3 13.6 9.3H16.8Q17.3 9.3 17.4 9.75Z','light'),
  p(R(13.7,11.3,16.9,11.9),'dark'),...[6.4,7.6,8.8,10].map(x=>f(R(x,15.8,x+.7,16.2),'deep')),s('M19.6 15.4V17.2',.16,'deep'),
];
DETAILED.fighterA=[
  p('M9 17L4.9 20V21.5L9.6 20.9Z'),p('M15 17L19.1 20V21.5L14.4 20.9Z'),
  p('M9.6 8.4L1.4 14.9V16.7L9.4 17.4H14.6L22.6 16.7V14.9L14.4 8.4Z'),f('M9.6 8.4L1.4 14.9V15.5L9.8 9.3H14.2L22.6 15.5V14.9L14.4 8.4Z','light'),
  s('M3 16.2L8.6 15.4M21 16.2L15.4 15.4M6.6 11.6V16.6M17.4 11.6V16.6',.18,'deep'),
  p('M12 .7L12.9 3.2L13.6 7.4L15 9.2L14.9 20.4L14.1 22H12.5L12 21.2L11.5 22H9.9L9.1 20.4L9 9.2L10.4 7.4L11.1 3.2Z'),
  f('M12 .7L12.9 3.2L13.6 7.4L13.9 7.8L12 8.6Z','light'),
  f('M9 9.2L10.3 7.6V10.6L9.05 11.6ZM15 9.2L13.7 7.6V10.6L14.95 11.6Z','deep'),s('M12 11.5V21',.2,'deep'),
  f(R(9.9,20.8,11.5,22),'deep'),f(R(12.5,20.8,14.1,22),'deep'),
  p('M9.5 15.2L7.7 19.3L8.7 20.1L10.3 17Z','dark'),p('M14.5 15.2L16.3 19.3L15.3 20.1L13.7 17Z','dark'),
  f('M12 3.6Q13.1 5.6 12.9 8.4L12 10.2L11.1 8.4Q10.9 5.6 12 3.6Z','deep'),f('M12 4.1Q12.7 5.8 12.55 8.1L12 9.2Z','glass'),
];
export const PORT_H_FLAT={
  small:'M1 21V12H4V8H6V4H11V8H12V12H14V21Z M18.5 21V7H13V4H18.5V3H21V4H23V8H21V21Z',
  large:'M1 21V12H3.5V10H5.5V8H6V4H7V3H10V4H11V8H11.5V10H13.5V12H14.5V21Z M19 21V6.6L12.5 5.8V4.4L19 4V3H20.8V4H23V7.5H21.5V6.6H20.8V21Z M13 6.2H14.6V8.4H13Z',
  detail:'M2.6 14H4V19H2.6Z M5.4 13H6.8V19H5.4Z M8.2 13H9.6V19H8.2Z M11 14H12.4V19H11Z M7.5 5H9.5V7H7.5Z',
};
// Keyed by the game's unit names.
export const FLAT={
  army:{small:'M1 12H4V7H12L15 8.5H23V11.5H15L20 14L19 19H3L1 16Z',large:'M1 12.4H3.6L1.2 11.4L2 8.8H4.4V7.2H10.4V8.8H10.8L13.4 9.4H23V11.1H14.5L13.4 12.4H14.6L20.4 14.4L20 16.4L17.8 19H3.6L1 16.4Z',
    detail:'M2.6 14H17.4L18 15H2.6Z M3 16.4H18L16.8 17.9H4.3Z M4.6 9.9H10.2L11.8 10.7H4.6Z'},
  transport:{small:'M1 12H11V5H18V11H23L21 20H2Z',large:'M1 13.3H2V10.4H6.4V13.3H7L7.5 10.1H8.1L8.5 7H10.1L10.5 9.9L11 8.4H12.7L13.2 4H14.8L15.4 8.4H15.7L18.3 11L18.9 13.1L23.3 12.3L21.3 19.3H2L1 18.1Z',
    detail:'M11.6 9.8H15.8L17 11H11.6Z M9.4 14.4H13V16.6H9.4Z M2.6 17.4H21L20.6 18.3H3Z'},
  destroyer:{small:'M1 15H8V12H11V3H15V12H18V14H23L21 19H2Z',large:'M1 15.2H6L6.8 11.2H8.4L8.9 13.4L9.4 10.5H11.2L11.8 10.1H12.6L13 4.2H14L14.9 10.1H15.1L17 12.2L17.3 13.8H18V12.5H19.5L23.3 11.8V12.7L21 18.8H2.2L1 17.6Z',
    detail:'M12.9 11.2H15.4L16.2 12.1H12.9Z M2.6 16.8H21L20.6 17.8H3Z'},
  cruiser:{small:'M1 14H3V6H8V12H12V4H17V13H23L21 19H2Z',large:'M.9 14.2H1.6L.6 13V12L2.9 12.4H4.1L4.7 13.4V9.4H6.2L6.6 5.4H7.8L8.3 9.4H9.7V10.2H11.7V8.4H13L13.4 3.6H14.8L15.3 8.4H16L17.6 10.4V13.4L18.4 12.3H19.8L23.4 11.4V12.6L21 19.2H2.3L.9 17.9Z',
    detail:'M6 10.9H8.4V12.9H6Z M13 10.2H16L16.6 11.4H13Z M2.4 16.7H21L20.5 17.8H3Z'},
  battleship:{small:'M1 14H5L1 10L3 7L9 11V3H15V11L21 7L23 10L19 14H23L21 20H3Z',large:'M.7 13.8H1.9L2 12.9L.2 12.4V10.9L3 11.2H4.7L5.9 12.4L6.4 8.2H8.8L9.1 4.6H9.6V2.8H12.5V4.6H12.9L13.7 9.8L14.8 9H16.4L21.6 7.3V8.9L17.3 10.6V11.4H19.9L23.6 10.3V12.3L21 20H2.5L.9 18.6Z',
    detail:'M10 6H12.5L12.7 7.3H10Z M9.4 9.4H12.9L13.1 10.6H9.3Z M2.4 16.8H21L20.5 18.2H3.2Z'},
  carrier:{small:'M1 10H13V4H18V10H23V14H21L19 19H5L3 14H1Z',large:'M.5 11.5H1.8V9.3H2.8L3.8 10.9L5.2 11.4L5.6 9.3H6.6L7.6 10.9L9 11.4L9.4 9.3H10.4L11.4 10.9L13.6 11.4L14.1 7H15V3.6H17V7H18L18.8 11.5H23.5L22.6 13.4H21.7L19.8 19.4H4.8L2.7 13.4H1.6Z',
    detail:'M14.9 8.3H17.6L17.8 9.3H14.8Z M5.6 14.4H19.2L18.7 16H6.2Z'},
  submarine:{small:'M1 11H4L5 14H11V8H17V14H20L23 16.5L20 19H4L1 17Z',large:'M1.9 15.6L2.2 11.8H3.9L5.2 14.5H12L13 9.3H14V6H15.2V9.3H16.8Q17.3 9.3 17.4 9.8L18 14.4Q22.4 14.6 23.3 16.7Q22.2 18.7 18 18.9H6.2Q3 18.7 1.5 16.5Z',
    detail:'M13.8 11H17L17.2 12H13.6Z M4 16.4Q12 17.3 21 16.5Q20 17.8 17.6 17.9H6.4Q4.8 17.8 4 16.4Z'},
  fighter:{small:'M12 1L15 8L23 15V18L15.5 16L19.5 20V23L12 20L4.5 23V20L8.5 16L1 18V15L9 8Z',large:'M12 .7L12.9 3.2L13.6 7.4L15 9L22.6 14.9V16.7L15 17.3L19.1 20V21.5L14.6 20.9L14.1 22H9.9L9.4 20.9L4.9 21.5V20L9 17.3L1.4 16.7V14.9L9 9L10.4 7.4L11.1 3.2Z',
    detail:'M12 3.6Q13.1 5.6 12.9 8.4L12 10.2L11.1 8.4Q10.9 5.6 12 3.6Z M10.2 15.4H11.5V20.4H10.2Z M12.5 15.4H13.8V20.4H12.5Z'},
};
export const DETAIL_KEY={army:'armyD',transport:'transportB',destroyer:'destroyerA',cruiser:'cruiserA',battleship:'battleshipA',carrier:'carrierA',submarine:'submarineA',fighter:'fighterA',city:'cityE',port:'portHTower'};
```

## `units.html` (draws the map boards)

```html
<!doctype html><meta charset="utf-8"><script type="importmap">{"imports":{"intl-messageformat":"./vendor/intl-messageformat.js"}}</script>
<script type="module">
import {makeCampaignMap} from './engine/index.js';
import {createFieldCache} from './ui/terrain-field.js';
import {paintBlock} from './ui/terrain-canvas.js';
import {loadTerrainTextures} from './ui/terrain-textures.js';
import {drawUnit,drawCity,isTerrainAtlasReady} from './ui/map-art.js';
import {PLAYER,MARK} from './ui/palette.js';
import {drawOwnerMark} from './ui/owner-mark.js';
import {paintReal,setVivid,setAfloat,PORT_H_FLAT,FLAT,DETAIL_KEY,DETAILED,boxTable} from './detail-units.js';
await loadTerrainTextures();
const g=makeCampaignMap('continents',83,'ai-vs-ai',false,{algorithm:'organic-v1'}),W=g.width,H=g.height;
const codes=Uint8Array.from(g.tiles,t=>(t?.terrain??t)==='land'?1:2),field=createFieldCache(W,H);
function terrain(ctx,x0,y0,nx,ny,t,dx=0,dy=0){
  const s=Math.min(512,2**Math.ceil(Math.log2(t))),c=document.createElement('canvas');c.width=nx*s;c.height=ny*s;
  paintBlock(c.getContext('2d'),field,codes,{x0,y0,x1:x0+nx,y1:y0+ny},s,0,0);
  ctx.imageSmoothingQuality='high';ctx.drawImage(c,dx,dy,nx*t,ny*t);
}
function grid(ctx,nx,ny,t,dx=0,dy=0){
  const lines=(style,w)=>{ctx.strokeStyle=style;ctx.lineWidth=w;ctx.beginPath();for(let x=0;x<=nx;x++){ctx.moveTo(dx+x*t,dy);ctx.lineTo(dx+x*t,dy+ny*t);}for(let y=0;y<=ny;y++){ctx.moveTo(dx,dy+y*t);ctx.lineTo(dx+nx*t,dy+y*t);}ctx.stroke();};
  if(t>=24){lines('rgba(6,26,22,.10)',Math.min(t*.09,5));lines('rgba(6,26,22,.42)',2);}else lines('rgba(6,26,22,.30)',1);
}
const canvasOf=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
const SEA=[40,28],TINY=20;
const cargoMark=(ctx,x,y,size)=>{ctx.save();ctx.translate(x,y);ctx.scale(size/24,size/24);ctx.fillStyle='#0b1b25';ctx.fillRect(1,1,7,6);ctx.fillStyle='#ffe49a';ctx.fillRect(2,2,2,4);ctx.fillRect(5,2,2,4);ctx.restore();};
const drawFlatUnit=(ctx,icon,x,y,size,ink)=>{const small=size<TINY&&!icon.noSmall&&icon.small,path=new Path2D(small||icon.large);
  ctx.save();ctx.translate(x,y);ctx.scale(size/24,size/24);ctx.lineJoin='round';ctx.strokeStyle='#0b1b25';ctx.lineWidth=size<16||small?2:1.65;ctx.stroke(path);
  ctx.fillStyle=ink;ctx.fill(path);if(size>=16&&!small){ctx.fillStyle='#203543';ctx.fill(new Path2D(icon.detail));}ctx.restore();};
const SET=['transport','destroyer','submarine','cruiser','carrier','battleship','fighter','army'];
window.fleet=(t=144)=>{
  setVivid(true);const c=canvasOf(SET.length*t,5*t),ctx=c.getContext('2d');
  SET.forEach((unit,i)=>{const kind=DETAIL_KEY[unit];for(let r=0;r<5;r++){const x=i*t,y=r*t,land=r===4||unit==='army';
    if(land)terrain(ctx,86+i%3,9,1,1,t,x,y);else terrain(ctx,SEA[0]+i%3,SEA[1]+r%2,1,1,t,x,y);grid(ctx,1,1,t,x,y);
    ctx.save();ctx.beginPath();ctx.rect(x,y,t,t);ctx.clip();
    if(r===0)drawUnit(ctx,unit,x,y,t,PLAYER.blue);else if(r===1)drawFlatUnit(ctx,FLAT[unit],x,y,t,PLAYER.blue);
    else if(r<4)paintReal(ctx,kind,x,y,t,PLAYER[r===2?'blue':'red']);
    else{const b=canvasOf(t,t),g=b.getContext('2d');paintReal(g,unit==='army'||unit==='fighter'?'cityE':'portHTower',0,0,t,PLAYER.blue);
      g.globalCompositeOperation='source-atop';g.fillStyle='rgba(8,19,27,.45)';g.fillRect(0,0,t,t);ctx.drawImage(b,x,y);
      const u=canvasOf(t,t);setAfloat(false);paintReal(u.getContext('2d'),kind,.28*t,.28*t,t*.66,PLAYER.blue);setAfloat(true);
      ctx.shadowColor='#08131b';ctx.shadowBlur=t*.03;for(let n=0;n<4;n++)ctx.drawImage(u,x,y);}
    if(r===2&&(unit==='transport'||unit==='carrier'))cargoMark(ctx,x,y,t);ctx.restore();}});
  setVivid(false);return c.toDataURL('image/png');
};
window.tinyBoard=()=>{
  const cell=112,c=canvasOf(SET.length*cell,6*cell),ctx=c.getContext('2d');ctx.fillStyle='#0b1823';ctx.fillRect(0,0,c.width,c.height);ctx.imageSmoothingEnabled=false;
  SET.forEach((unit,i)=>{for(let r=0;r<6;r++){const s=r%2?16:12,k=canvasOf(s*2,s*2),g=k.getContext('2d');g.scale(2,2);
    if(unit==='army')terrain(g,86,9,1,1,s);else terrain(g,SEA[0],SEA[1],1,1,s);grid(g,1,1,s);
    if(r<2)drawUnit(g,unit,0,0,s,PLAYER.blue);else drawFlatUnit(g,r<4?{large:FLAT[unit].large,detail:FLAT[unit].detail,noSmall:true}:FLAT[unit],0,0,s,PLAYER.blue);
    const z=s*6,o=(cell-z)/2;ctx.drawImage(k,i*cell+o,r*cell+o,z,z);}});
  return c.toDataURL('image/png');
};
const drawFlatCity=(ctx,icon,x,y,size,ink)=>{const small=size<16,profile=new Path2D(small?icon.small:icon.large);
  ctx.save();ctx.translate(x,y);ctx.scale(size/24,size/24);ctx.lineJoin='round';ctx.strokeStyle='#0b1b25';ctx.lineWidth=small?2:1.5;ctx.stroke(profile);
  ctx.fillStyle=ink;ctx.fill(profile,'evenodd');if(!small){ctx.fillStyle='#203543';ctx.fill(new Path2D(icon.detail));}ctx.restore();};
window.portSmall=(port='portHTower')=>{
  setVivid(true);
  const sizes=[12,16,24,32,48,64,80,96,128],gap=16,w=sizes.reduce((a,b)=>a+b+gap,gap),rowH=128+gap,c=canvasOf(w,rowH*3+gap),ctx=c.getContext('2d');
  ctx.fillStyle='#0b1823';ctx.fillRect(0,0,c.width,c.height);
  ['city','portToday','portNew'].forEach((row,r)=>{let x=gap;for(const t of sizes){
    const y=gap+r*rowH+(128-t);terrain(ctx,86,9,1,1,t,x,y);grid(ctx,1,1,t,x,y);
    const ink=PLAYER.blue,o=x+.13*t,oy=y+.13*t,z=t*.74;
    if(row==='city'){if(t>=96)paintReal(ctx,'cityE',x,y,t,ink);else drawCity(ctx,false,o,oy,z,ink);}
    else if(row==='portToday')drawCity(ctx,true,o,oy,z,ink);
    else if(t>=96)paintReal(ctx,port,x,y,t,ink);else drawFlatCity(ctx,PORT_H_FLAT,o,oy,z,ink);
    x+=t+gap;}});
  setVivid(false);return c.toDataURL('image/png');
};
Object.assign(window,{U:{terrain,grid,canvasOf,drawFlatUnit,drawFlatCity,drawUnit,drawCity,drawOwnerMark,cargoMark,paintReal,setVivid,setAfloat,PLAYER,MARK,FLAT,PORT_H_FLAT,DETAIL_KEY,DETAILED,boxTable,SEA,SET,codes,W,H}});

import {drawTerrain,drawCoast} from './ui/map-art.js';import {coastMaskAt} from './ui/coast-shape.js';
function hash(x,y,k){let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(k,1274126177);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296;}
function wood(x,y){const n=(a,b)=>{const i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j,s=t=>t*t*(3-2*t);const h=(p,q)=>hash(p,q,9);return (h(i,j)*(1-s(u))+h(i+1,j)*s(u))*(1-s(v))+(h(i,j+1)*(1-s(u))+h(i+1,j+1)*s(u))*s(v);};const X=x*.82+y*.57,Y=y*.82-x*.57;return n(X*.2,Y*.2)*.68+n(X*.55+7,Y*.55+3)*.32;}
function trees(ctx,x0,y0,nx,ny,t,skip,seen){
 const list=[];for(let y=y0-1;y<y0+ny+1;y++)for(let x=x0-1;x<x0+nx+1;x++){
  if(x<1||y<1||x>=W-1||y>=H-1||skip.has(y*W+x)||wood(x+.5,y+.5)<.4)continue;
  let ok=true;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(codes[(y+j)*W+x+i]!==1)ok=false;if(!ok)continue;
  for(let k=0;k<15;k++)if(wood(x+hash(x,y,k),y+hash(x,y,k+40))>.55+hash(x,y,k+160)*.06)list.push([x+hash(x,y,k),y+hash(x,y,k+40),.1+hash(x,y,k+80)*.06,hash(x,y,k+120),seen&&!seen[y*W+x]]);}
 list.sort((a,b)=>a[1]-b[1]);
 for(const [x,y,r,v,dim] of list){const K=dim?.56:1,C=(a,b,c)=>`rgb(${a*K+8*(1-K)},${b*K+20*(1-K)},${c*K+29*(1-K)})`;const px=(x-x0)*t,py=(y-y0)*t,R=r*t;
  ctx.fillStyle='rgba(18,26,12,.4)';ctx.beginPath();ctx.ellipse(px+R*.5,py+R*.55,R*1.15,R*.7,0,0,7);ctx.fill();
  const G=ctx.createRadialGradient(px-R*.35,py-R*.55,R*.1,px,py-R*.1,R*1.1);G.addColorStop(0,C(106+v*26,150+v*20,58));G.addColorStop(.6,C(62+v*16,106+v*16,38));G.addColorStop(1,C(36,70,28));
  ctx.fillStyle=G;ctx.beginPath();for(let a=0;a<5;a++){const q=a*1.257+v*6;ctx.moveTo(px+Math.cos(q)*R*.45+R*.62,py-R*.2+Math.sin(q)*R*.38);ctx.arc(px+Math.cos(q)*R*.45,py-R*.2+Math.sin(q)*R*.38,R*.62,0,7);}ctx.fill('nonzero');}
}

const DIM='rgba(8,19,27,.45)';
// One square of t points at 2 device pixels a point, drawn in the order of render.ts.
function square(ctx,px,py,t,o){
  const P=2*t,land=o.land,at=o.at??(land?[86,9]:SEA);
  if(o.pixel){drawTerrain(ctx,land?'land':'sea',px,py,t,at[0],at[1]);ctx.strokeStyle='rgba(120,159,166,.14)';ctx.lineWidth=1;ctx.strokeRect(px,py,t,t);}
  else{const c=canvasOf(P,P),g=c.getContext('2d');if(o.dark){g.fillStyle=MARK.outline;g.fillRect(0,0,P,P);}else{terrain(g,at[0],at[1],1,1,P);if(o.woods)trees(g,at[0],at[1],1,1,P,new Set());grid(g,1,1,P);}ctx.drawImage(c,px,py,t,t);}
  const close=t>=96,blue=PLAYER.blue;
  const pic=(fn)=>{const c=canvasOf(P,P);fn(c.getContext('2d'));return c;};
  const put=(c,a=1)=>{ctx.globalAlpha=a;ctx.drawImage(c,px,py,t,t);ctx.globalAlpha=1;};
  setVivid(true);
  if(o.city)put(pic(g=>{paintReal(g,o.city==='port'?'portHTower':'cityE',0,0,P,PLAYER[o.owner??'blue']);if(o.unit){g.globalCompositeOperation='source-atop';g.fillStyle=DIM;g.fillRect(0,0,P,P);}}));
  if(o.city&&!o.dark){drawOwnerMark(ctx,o.owner??'blue','blue',px,py,t);if(o.selectedCity){ctx.strokeStyle=MARK.selectedCity;ctx.lineWidth=2;ctx.strokeRect(px+2,py+2,t-4,t-4);}}
  if(o.unit){const k=DETAIL_KEY[o.unit],ink=PLAYER[o.owner??'blue'];
    put(o.city?pic(g=>{const u=canvasOf(P,P);setAfloat(false);paintReal(u.getContext('2d'),k,.28*P,.28*P,P*.66,ink);setAfloat(true);g.shadowColor='#08131b';g.shadowBlur=P*.03;for(let n=0;n<4;n++)g.drawImage(u,0,0);}):pic(g=>{if(o.port)setAfloat(false);paintReal(g,k,0,0,P,ink);setAfloat(true);}),o.alpha??1);
    ctx.globalAlpha=o.alpha??1;
    if(o.loaded)cargoMark(ctx,px+(o.city?.28*t:0),py+(o.city?.28*t:0),o.city?.66*t:t);
    if(!o.dark)drawOwnerMark(ctx,o.owner??'blue','blue',px,py,t);ctx.globalAlpha=1;
    if(o.count){ctx.font=`bold ${Math.max(12,t*.3)}px ui-monospace, monospace`;ctx.textAlign='right';ctx.textBaseline='top';ctx.strokeStyle=MARK.outline;ctx.lineWidth=2.5;ctx.lineJoin='round';ctx.fillStyle=MARK.stackCount;ctx.strokeText(o.count,px+t-2,py+2);ctx.fillText(o.count,px+t-2,py+2);}
    if(o.selected){ctx.strokeStyle=MARK.selected;ctx.lineWidth=2.3;ctx.strokeRect(px+1,py+1,t-2,t-2);}}
  if(o.fog){ctx.fillStyle='rgba(3,13,22,.52)';ctx.fillRect(px,py,t,t);}
  setVivid(false);
}
window.board=(rows,t=96)=>{const n=Math.max(...rows.map(r=>r.length)),gap=8,c=canvasOf(2*(n*(t+gap)-gap),2*(rows.length*(t+gap)-gap)),ctx=c.getContext('2d');ctx.scale(2,2);
  ctx.fillStyle='#0b1823';ctx.fillRect(0,0,c.width,c.height);rows.forEach((r,j)=>r.forEach((o,i)=>{ctx.save();ctx.beginPath();ctx.rect(i*(t+gap),j*(t+gap),t,t);ctx.clip();square(ctx,i*(t+gap),j*(t+gap),t,o);ctx.restore();}));return c.toDataURL('image/png');};
// Units in a city at playing zoom. Rows: today; tiny form by drawn size; tiny form by square size. Enlarged 3 times.
window.rule=(t)=>{const list=['army','fighter','transport','destroyer','submarine','cruiser','carrier','battleship'],z=3,cell=t*z+8,c=canvasOf(list.length*cell-8,3*cell-8),ctx=c.getContext('2d');ctx.fillStyle='#0b1823';ctx.fillRect(0,0,c.width,c.height);ctx.imageSmoothingEnabled=false;
  list.forEach((u,i)=>{for(let r=0;r<3;r++){const k=canvasOf(2*t,2*t),g=k.getContext('2d');g.scale(2,2);terrain(g,86,9,1,1,t);grid(g,1,1,t);const ink=PLAYER.blue,port=u!=='army'&&u!=='fighter',S=.44*t,o=.04*t;
    if(r===0)drawCity(g,port,o,o,S,ink);else if(port)drawFlatCity(g,PORT_H_FLAT,o,o,S,ink);else drawCity(g,false,o,o,S,ink);
    const d=.66*t,q=.28*t;if(r===0)drawUnit(g,u,q,q,d,ink);else{const tiny=r===1?d<20:t<20;drawFlatUnit(g,tiny?{large:FLAT[u].small,detail:''}:{...FLAT[u],noSmall:true},q,q,d,ink);}
    ctx.drawImage(k,i*cell,r*cell,t*z,t*z);}});return c.toDataURL('image/png');};

let best=null;for(let y=2;y<H-2;y++)for(let x=2;x<W-2;x++){let ok=true;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(codes[(y+j)*W+x+i]!==1)ok=false;if(ok){const v=wood(x+.5,y+.5);if(!best||v>best[0])best=[v,x,y];}}
const WOOD=[best[1],best[2]];
const own=u=>({unit:u,land:u==='army'});
window.states=()=>board([
 [own('cruiser'),{...own('cruiser'),owner:'red'},{...own('cruiser'),selected:true},{...own('cruiser'),count:'3'},{...own('transport'),loaded:true,count:'2'},{...own('cruiser'),owner:'red',alpha:.48,fog:true},{...own('cruiser'),alpha:.45}],
 [own('army'),{...own('army'),owner:'red'},{...own('army'),selected:true},{...own('army'),count:'3'},{land:true,unit:'army',at:WOOD,woods:true},{...own('army'),owner:'red',alpha:.48,fog:true},{land:true,unit:'fighter',at:WOOD,woods:true}],
 [{land:true,city:'city'},{land:true,city:'city',owner:'red'},{land:true,city:'city',selectedCity:true},{land:true,city:'city',owner:'red',unit:'army',count:'2'},{land:true,city:'port',unit:'transport',loaded:true,count:'4'},{land:true,city:'port',owner:'neutral',fog:true},{land:true,city:'port',unit:'cruiser',selected:true}]]);
window.replay=()=>board([[{dark:true,...own('cruiser')},{dark:true,...own('destroyer'),owner:'red'},{dark:true,...own('army')},{dark:true,...own('fighter')}],[{dark:true,unit:'cruiser',port:true},{dark:true,unit:'destroyer',port:true,owner:'red'},{dark:true,unit:'army',port:true},{dark:true,unit:'fighter',port:true}]]);
window.pixelmap=()=>board([['transport','cruiser','submarine','army','fighter'].map(u=>({...own(u),pixel:true})).concat([{land:true,city:'city',pixel:true},{land:true,city:'port',pixel:true,unit:'destroyer'}])]);
window.ok=()=>isTerrainAtlasReady();
</script>
```

## `shoot.mjs`

```js
import {writeFileSync} from 'node:fs';
const {serve}=await import('/home/claude/empirata/smoke/serve.mjs'),{launchSmokeBrowser}=await import('/home/claude/empirata/smoke/browser.mjs');
const s=await serve(new URL('file:///home/claude/units/site/')),b=await launchSmokeBrowser('chromium'),p=await b.newPage();
p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>m.type()==='error'&&console.log(m.text()));
await p.goto(`http://127.0.0.1:${s.address().port}/units.html`);await p.waitForFunction(()=>window.ok?.());
for(const [name,fn,args] of JSON.parse(process.argv[2])){
  const u=await p.evaluate(([f,a])=>window[f](...a),[fn,args]);writeFileSync(`/home/claude/units/${name}.png`,Buffer.from(u.split(',')[1],'base64'));}
await b.close();s.close();
```

## `panels.html` (the game's real panels)

```html
<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="../styles.css">
<script type="importmap">{"imports":{"intl-messageformat":"../vendor/intl-messageformat.js"}}</script>
<style>html,body{height:auto!important;overflow:visible!important;background:#0f1b29}#row{display:flex;gap:24px;align-items:flex-start;padding:16px;width:max-content}.panel{width:330px;max-height:none!important;flex:none}.panel.dock{width:288px}.target-card{position:static!important;flex:none}.panel-body{overflow:visible!important}.war{width:520px;max-height:none;position:static;margin:0;flex:none;padding:16px;background:var(--panel);color:var(--ink);border:1px solid var(--line)}</style></head><body><div id="row"></div>
<script type="module">
import * as E from '../engine/index.js';
import {selectedCityBlock,selectedUnitBlock} from '../ui/inspector-panel.js';
import {shipListHtml} from '../ui/ship-list.js';import {warReportHtml} from '../ui/war-report.js';import {groupBlock} from '../ui/group.js';
import {attackCardHtml,targetCardHtml} from '../ui/target-card.js';import {reportsHtml} from '../ui/reports.js';
const g=E.makeCampaignMap('continents',83,'user-vs-computer',false,{algorithm:'organic-v1'});
const base=E.makeRulesLab().units.find(u=>u.kind==='army');
const port=g.cities.find(c=>c.owner==='blue'&&E.isCoastal(g,c.position))??g.cities.find(c=>E.isCoastal(g,c.position));
port.owner='blue';port.production='cruiser';port.progress=3;
const at=port.position,mk=(id,kind,owner='blue',x={})=>{const u={...structuredClone(base),id,kind,owner,position:{...at},damage:0,...x};if(kind==='fighter')u.fuel=20;g.units.push(u);return u;};
const tr=mk('blue-transport-1','transport'),ca=mk('blue-carrier-1','carrier');
for(const i of [1,2,3,4])mk('blue-army-'+i,'army','blue',{aboard:tr.id});for(const i of [1,2,3])mk('blue-fighter-'+i,'fighter','blue',{aboard:ca.id});
for(const k of ['destroyer','submarine','cruiser','battleship'])mk('blue-'+k+'-1',k);mk('blue-army-9','army');mk('blue-fighter-9','fighter');
const v=E.getPlayerView(g,'blue'),row=document.getElementById('row');
const add=(title,html,cls='panel')=>row.insertAdjacentHTML('beforeend',`<section class="${cls}"><header class="panel-head"><h2>${title}</h2></header><div class="panel-scroll"><div class="panel-body">${html}</div></div></section>`);
add('Selection',selectedCityBlock(g,port));add('Selection',selectedUnitBlock(v,v.ownUnits.find(u=>u.id===tr.id)));add('Selection',selectedUnitBlock(v,v.ownUnits.find(u=>u.id===ca.id)));
add('Overview',shipListHtml(v),'panel dock');
add('Selection',groupBlock(v,{from:at,to:at}));
row.insertAdjacentHTML('beforeend',`<div class="war endgame-dialog">${warReportHtml(v,{cities:g.cities.length,destroyed:{army:4,destroyer:2},lost:{army:3,fighter:1},since:1})}</div>`);
const a=attackCardHtml({target:at,targetHtml:'Red Destroyer',band:'Even',yours:{label:'Cruiser',kind:'cruiser',owner:'blue',strength:8,of:8,hitsFor:2,known:true},theirs:{label:'Destroyer',kind:'destroyer',owner:'red',strength:3,of:3,hitsFor:1,known:true}});
row.insertAdjacentHTML('beforeend',`<div class="target-card"><div class="tc-head">${a.head}</div><p class="tc-odds">${a.odds}</p><div class="tc-sides">${a.sides}</div></div>`);
document.querySelectorAll('.sel-banner').forEach(e=>e.remove());
await document.fonts.ready;window.done=true;
</script></body></html>
```

## `variants.mjs` (scratch copies of the built game with the new icons)

```js
import {cpSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
globalThis.document={};
const {FLAT,PORT_H_FLAT}=await import('./site/detail-units.js');
for(const v of ['today','flat','tiny']){
  const d=`/home/claude/units/v-${v}`;rmSync(d,{recursive:true,force:true});cpSync('/home/claude/empirata/dist',d,{recursive:true});cpSync('panels.html',d+'/play/icons.html');
  if(v==='today')continue;
  const {fighter,...units}=FLAT,sp=readFileSync(d+'/ui/sprite-paths.js','utf8');
  const city=sp.match(/city: \{[\s\S]*?\n    \},/)[0];
  writeFileSync(d+'/ui/sprite-paths.js',`export const UNIT_PATHS=${JSON.stringify(units)};export const FIGHTER_PATHS={...${JSON.stringify(fighter)},canopy:''};export const CITY_PATHS={${city}port:${JSON.stringify(PORT_H_FLAT)}};export const OUTLINE={small:2,unit:1.65,city:1.5};`);
  let ic=readFileSync(d+'/ui/icons.js','utf8').replace("kind === 'army' ? 'miter' : 'round'","'round'");
  if(v==='tiny'){const n=ic.replace(/let body;/,`let body;\n if((options.size??16)<20&&kind!=='city'&&kind!=='port')return svg(outline((kind==='fighter'?FIGHTER_PATHS:UNIT_PATHS[kind]).small,2),'',options);`);if(n===ic)throw Error('no patch');ic=n;}
  writeFileSync(d+'/ui/icons.js',ic);
}
```
