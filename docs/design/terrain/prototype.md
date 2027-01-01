# Empirata painted terrain: prototype code (January 1, 2027, revision 2)

PROTOTYPE: not reviewed, not tested. This is the optimized painter. It made the pictures now on the Round 3 page of "Empirata map terrain directions", and the "Optimized prototype" timings in [`agents/painted-terrain-ooda-plan.md`](../../../agents/painted-terrain-ooda-plan.md). The game does not use this code: the reviewed version is built in `src/ui/`, step by step, as the plan describes.

The artboards used the style `brightwoods`: the look `LOOKS.bright`, with trees. Grid and square fog are drawn in `window.scene`. The settings were `N=4, PAD=3, PASSES=7, OPEN_PASSES=4, CORE=.26, MARGIN=.2`.

## 1. The painter: `src/ui/painted-terrain.ts`

```ts
// PROTOTYPE 2 (optimized): not read, not tested. Painted terrain from known cells only.
const T=2048;
function rng(seed:number){return()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
/** Tileable fractal value noise, T x T, about 0..1. */
function noise(seed:number,base:number,octaves:number,gain=.5):Float32Array{
  const out=new Float32Array(T*T);let amp=1,total=0;
  for(let o=0,n=base;o<octaves&&n<=T;o++,n*=2,amp*=gain){
    const r=rng(seed+o*101),g=new Float32Array(n*n);for(let i=0;i<g.length;i++)g[i]=r();
    const xi=new Int32Array(T),xf=new Float32Array(T);
    for(let x=0;x<T;x++){const u=x*n/T,i=Math.floor(u),f=u-i;xi[x]=i;xf[x]=f*f*(3-2*f);}
    for(let y=0;y<T;y++){const a=xi[y]!*n,b=((xi[y]!+1)%n)*n,fy=xf[y]!;
      for(let x=0;x<T;x++){const i=xi[x]!,j=(i+1)%n,fx=xf[x]!;
        const p=g[a+i]!+(g[a+j]!-g[a+i]!)*fx,q=g[b+i]!+(g[b+j]!-g[b+i]!)*fx;out[y*T+x]!+=amp*(p+(q-p)*fy);}}
    total+=amp;
  }
  for(let i=0;i<out.length;i++)out[i]!/=total;
  return out;
}
type RGB=readonly [number,number,number];
const clamp=(v:number)=>v<0?0:v>1?1:v;
const smooth=(a:number,b:number,v:number)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
function build(f:(i:number,x:number,y:number)=>RGB):Uint8ClampedArray{const d=new Uint8ClampedArray(T*T*3);
  for(let i=0;i<T*T;i++){const c=f(i,i%T,(i/T)|0);d[i*3]=c[0];d[i*3+1]=c[1];d[i*3+2]=c[2];}return d;}
const mix=(a:RGB,b:RGB,t:number):RGB=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
export interface Look{dark:RGB,light:RGB,dry:RGB,dryness:number,shade:RGB,sandA:RGB,sandB:RGB,shoal:RGB,mid:RGB,deep:RGB}
let look:Look;export function setLook(l:Look){look=l;tex=null;}
interface Mip{per:number;size:number;grass:Uint8ClampedArray;sand:Uint8ClampedArray;water:Uint8ClampedArray}
let tex:{mips:Mip[],wob:Float32Array,low:Float32Array}|null=null;
const NS=512;
export let textureMs=0;
function textures(){
  if(tex)return tex;const t0=performance.now();
  const big=noise(1,10,5),fine=noise(2,256,4,.8),patch=noise(3,14,5,.55),relief=noise(4,24,5,.55),wob=noise(5,32,4),low=noise(6,5,3),wave=noise(7,40,4,.6);
  const at=(n:Float32Array,x:number,y:number)=>n[((y+T)%T)*T+(x+T)%T]!;
  const grass=build((i,x,y)=>{
    let c=mix(look.dark,look.light,smooth(.3,.7,big[i]!));
    c=mix(c,look.dry,smooth(.56,.74,patch[i]!)*look.dryness);
    c=mix(c,look.shade,smooth(.56,.72,1-patch[i]!)*.55);
    const l=1+(at(relief,x-2,y-2)-at(relief,x+2,y+2))*1.5+(fine[i]!-.5)*.62;
    return [c[0]*l,c[1]*l,c[2]*l];});
  const sand=build((i,x,y)=>{const l=1+(at(relief,x-1,y-1)-at(relief,x+1,y+1))*.9+(fine[i]!-.5)*.26;
    const c=mix(look.sandA,look.sandB,big[i]!);return [c[0]*l,c[1]*l,c[2]*l];});
  const water=build((i,x,y)=>{const l=(at(wave,x,y-3)-at(wave,x+1,y+3))*64+(big[i]!-.5)*24;return [128+l*.7,128+l,128+l];});
  const half=(a:Uint8ClampedArray,n:number)=>{const m=n>>1,o=new Uint8ClampedArray(m*m*3);for(let y=0;y<m;y++)for(let x=0;x<m;x++)for(let c=0;c<3;c++){const i=((y*2)*n+x*2)*3+c;o[(y*m+x)*3+c]=(a[i]!+a[i+3]!+a[i+n*3]!+a[i+n*3+3]!)/4;}return o;};
  const m128:Mip={per:128,size:T,grass,sand,water},m64:Mip={per:64,size:T/2,grass:half(grass,T),sand:half(sand,T),water:half(water,T)},m32:Mip={per:32,size:T/4,grass:half(m64.grass,T/2),sand:half(m64.sand,T/2),water:half(m64.water,T/2)};
  const small=(a:Float32Array)=>{const o=new Float32Array(NS*NS),k=T/NS;for(let y=0;y<NS;y++)for(let x=0;x<NS;x++){let v=0;for(let j=0;j<k;j++)for(let i=0;i<k;i++)v+=a[(y*k+j)*T+x*k+i]!;o[y*NS+x]=v/(k*k)-.5;}return o;};
  tex={mips:[m32,m64,m128],wob:small(wob),low:small(low)};textureMs=performance.now()-t0;return tex;
}
export let N=4,PAD=3,PASSES=7,OPEN_PASSES=4,CORE=.26,MARGIN=.2;
export const NF=8; // fine samples a cell, after one smoothing subdivision of the N-a-cell grid
export function tune(n:number,pad:number,passes:number,open:number,core:number,margin:number){N=n;PAD=pad;PASSES=passes;OPEN_PASSES=open;CORE=core;MARGIN=margin;}
export const stats={uniform:0,fast:0,general:0};
function blur(f:Float32Array,t:Float32Array,W:number,H:number,passes:number,hold:Int8Array|null):void{
  for(let n=0;n<passes;n++){
    for(let y=0;y<H;y++){const r=y*W;t[r]=(3*f[r]!+f[r+1]!)*.25;for(let x=1;x<W-1;x++){const i=r+x;t[i]=(f[i-1]!+2*f[i]!+f[i+1]!)*.25;}t[r+W-1]=(f[r+W-2]!+3*f[r+W-1]!)*.25;}
    for(let y=0;y<H;y++){const up=y?-W:0,dn=y<H-1?W:0;for(let x=0;x<W;x++){const i=y*W+x;f[i]=(t[i+up]!+2*t[i]!+t[i+dn]!)*.25;}}
    if(hold)for(let i=0;i<hold.length;i++){const h=hold[i]!;if(h&&f[i]!*h<.1)f[i]=.1*h;}
  }
}
/** One cubic B-spline subdivision: twice the samples, and a smoother surface. */
function refine(f:Float32Array,W:number,H:number):Float32Array{
  const W2=W*2-1,H2=H*2-1,t=new Float32Array(W2*H),o=new Float32Array(W2*H2);
  for(let y=0;y<H;y++){const r=y*W,q=y*W2;for(let x=0;x<W;x++){const l=f[r+(x?x-1:x)]!,c=f[r+x]!,rt=f[r+(x<W-1?x+1:x)]!;t[q+2*x]=(l+6*c+rt)*.125;if(x<W-1)t[q+2*x+1]=(c+rt)*.5;}}
  for(let y=0;y<H;y++){const up=(y?y-1:y)*W2,c=y*W2,dn=(y<H-1?y+1:y)*W2;for(let x=0;x<W2;x++){o[2*y*W2+x]=(t[up+x]!+6*t[c+x]!+t[dn+x]!)*.125;if(y<H-1)o[(2*y+1)*W2+x]=(t[c+x]!+t[dn+x]!)*.5;}}
  return o;
}
export interface Fields{x0:number;y0:number;gw:number;shore:Float32Array|null;shoreConst:number;open:Float32Array|null;openConst:number}
/** Shore distance and open-sea fields for cells [cx0,cx1) x [cy0,cy1), grown by PAD cells: NF samples a cell. */
export function fields(codes:Uint8Array,W:number,H:number,cx0:number,cy0:number,cx1:number,cy1:number,always=false):Fields{
  const cw=cx1-cx0+2*PAD+4,ch=cy1-cy0+2*PAD+4,ox=cx0-PAD-2,oy=cy0-PAD-2;
  const at=(x:number,y:number)=>codes[Math.min(H-1,Math.max(0,y))*W+Math.min(W-1,Math.max(0,x))]!&3;
  const kind=new Uint8Array(cw*ch);let land=0,sea=0,none=0;
  for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){let c=at(ox+x,oy+y);
    if(!c){let l=0,w=0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const n=at(ox+x+i,oy+y+j);if(n===1)l++;else if(n===2)w++;}c=l||w?(l>=w?1:2):0;}
    kind[y*cw+x]=c;if(c===1)land++;else if(c===2)sea++;else none++;}
  const cells=cx1-cx0+2*PAD,rows=cy1-cy0+2*PAD,gw=cells*N+1,gh=rows*N+1,fw=cells*NF+1,fh=rows*NF+1,base={x0:cx0-PAD,y0:cy0-PAD,gw:fw};
  if(!always&&!none&&!sea){stats.uniform++;return {...base,shore:null,shoreConst:1,open:null,openConst:0};}
  if(!always&&!none&&!land){stats.uniform++;return {...base,shore:null,shoreConst:-1,open:null,openConst:1};}
  const f=new Float32Array(gw*gh),t=new Float32Array(gw*gh),hold=new Int8Array(gw*gh),K=(x:number,y:number)=>kind[(y+2)*cw+x+2]!;
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){const u=x/N,v=y/N,cx=Math.min(cells-1,u|0),cy=Math.min(rows-1,v|0),k=K(cx,cy),c=k===1?1:k===2?-1:0;
    f[y*gw+x]=c;if(c&&Math.hypot(u-cx-.5,v-cy-.5)<=CORE)hold[y*gw+x]=c;}
  blur(f,t,gw,gh,PASSES,hold);
  const r=refine(f,gw,gh),d=new Float32Array(fw*fh),shore=new Float32Array(fw*fh);
  for(let y=0;y<fh;y++)for(let x=0;x<fw;x++){const i=y*fw+x,gx=(r[x<fw-1?i+1:i]!-r[x?i-1:i]!)*NF/2,gy=(r[y<fh-1?i+fw:i]!-r[y?i-fw:i]!)*NF/2;
    d[i]=Math.max(-1,Math.min(1,r[i]!/Math.sqrt(gx*gx+gy*gy+.02)));}
  for(let y=0;y<fh;y++)for(let x=0;x<fw;x++){let s=0,n=0;for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){const a=y+j,b=x+k;if(a<0||b<0||a>=fh||b>=fw)continue;s+=d[a*fw+b]!;n++;}shore[y*fw+x]=s/n;}
  for(let cy=0;cy<rows;cy++)for(let cx=0;cx<cells;cx++){const c=at(cx0-PAD+cx,cy0-PAD+cy);if(!c)continue;const sg=c===1?1:-1;
    for(let j=0;j<=NF;j++)for(let i=0;i<=NF;i++){if(Math.hypot(i/NF-.5,j/NF-.5)>MARGIN)continue;const q=(cy*NF+j)*fw+cx*NF+i;if(shore[q]!*sg<.12)shore[q]=.12*sg;}}
  let open:Float32Array|null=null;
  if(sea){const o=new Float32Array(gw*gh),share=new Float32Array(cells*rows);
    for(let y=0;y<rows;y++)for(let x=0;x<cells;x++){let n=0,k=0;for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){const c=K(x+i,y+j);if(c){k++;if(c===2)n++;}}share[y*cells+x]=k?n/k:1;}
    for(let y=0;y<gh;y++)for(let x=0;x<gw;x++)o[y*gw+x]=share[Math.min(rows-1,(y/N)|0)*cells+Math.min(cells-1,(x/N)|0)]!;
    blur(o,t,gw,gh,OPEN_PASSES,null);open=refine(o,gw,gh);}
  return {...base,shore,shoreConst:0,open,openConst:1};
}
/** Paint cells [cx0,cx1) x [cy0,cy1) at `s` pixels per cell. Codes: 0 unknown, 1 land, 2 sea. */
export function paintCells(ctx:CanvasRenderingContext2D,codes:Uint8Array,W:number,H:number,cx0:number,cy0:number,cx1:number,cy1:number,s:number,ox=0,oy=0,shared?:Fields):void{
  const {mips,wob,low}=textures();
  const nx=cx1-cx0,ny=cy1-cy0,w=nx*s,h=ny*s,img=ctx.createImageData(w,h),d=img.data;
  const mip=mips.find(m=>m.per>=s)??mips[2]!,tp=mip.per/s,mask=mip.size-1,mag=tp<1,grass=mip.grass,sand=mip.sand,water=mip.water,TS=mip.size;
  const F=shared??fields(codes,W,H,cx0,cy0,cx1,cy1,mag),gw=F.gw,offx=(cx0-F.x0)*NF,offy=(cy0-F.y0)*NF,shore=F.shore,open=F.open;
  const step=NF/s,np=NS/(16*s),nm=NS-1; // noise: NS samples over 16 cells
  const dr=look.deep[0],dg=look.deep[1],db=look.deep[2],mr=look.mid[0],mg=look.mid[1],mb=look.mid[2];
  // Class of each cell: 1 inland grass, 2 open sea, 0 the general case.
  const cls=new Uint8Array(nx*ny);
  for(let cy=0;cy<ny;cy++)for(let cx=0;cx<nx;cx++){let c=0;
    if(!shore)c=F.shoreConst>0?1:3;
    else if(!mag){let lo=2,hi=-2;for(let j=0;j<=NF;j++){const r=(offy+cy*NF+j)*gw+offx+cx*NF;for(let i=0;i<=NF;i++){const v=shore[r+i]!;if(v<lo)lo=v;if(v>hi)hi=v;}}
      if(lo>=.31)c=1;else if(hi<=-.61)c=2;}
    if(c===2&&!mag){let deep=true;if(open)for(let j=0;j<=NF&&deep;j++){const r=(offy+cy*NF+j)*gw+offx+cx*NF;for(let i=0;i<=NF;i++)if(open[r+i]!<.999){deep=false;break;}}if(deep)c=3;}
    cls[cy*nx+cx]=c;if(c)stats.fast++;else stats.general++;}
  const mix4=new Float32Array(9);
  for(let y=0;y<h;y++){
    const v=(y+.5)*step,y0=v|0,fy=v-y0,wy=cy0*mip.per+y*tp,ty=(wy|0)&mask,trow=ty*TS,cy=(y/s)|0;
    const nyf=(cy0*16*NS/16*0+ (cy0*s+y)*np),nyi=(nyf|0)&nm,nfy=nyf-Math.floor(nyf),ly=(((cy0*s+y)*np*.37)|0)&nm;
    for(let cx=0;cx<nx;cx++){
      const c=cls[cy*nx+cx]!,xa=cx*s,xb=xa+s;let p=(y*w+xa)*4;
      if(c===1){
        for(let x=xa;x<xb;x++,p+=4){const t3=(trow+(((cx0*mip.per+x*tp)|0)&mask))*3,lo=1+low[ly*NS+((((cx0*s+x)*np*.37)|0)&nm)]!*.5;
          d[p]=grass[t3]!*lo;d[p+1]=grass[t3+1]!*lo;d[p+2]=grass[t3+2]!*lo;d[p+3]=255;}
      }else if(c===3){
        for(let x=xa;x<xb;x++,p+=4){const t3=(trow+(((cx0*mip.per+x*tp)|0)&mask))*3;d[p]=dr+water[t3]!-128;d[p+1]=dg+water[t3+1]!-128;d[p+2]=db+water[t3+2]!-128;d[p+3]=255;}
      }else if(c===2){
        for(let x=xa;x<xb;x++,p+=4){const t3=(trow+(((cx0*mip.per+x*tp)|0)&mask))*3;let deep=1;
          if(open){const u=(x+.5)*step,x0=u|0,fx=u-x0,g=(y0+offy)*gw+x0+offx,o=(open[g]!*(1-fx)+open[g+1]!*fx)*(1-fy)+(open[g+gw]!*(1-fx)+open[g+gw+1]!*fx)*fy;deep=smooth(.55,1,o);}
          d[p]=mr+(dr-mr)*deep+water[t3]!-128;d[p+1]=mg+(dg-mg)*deep+water[t3+1]!-128;d[p+2]=mb+(db-mb)*deep+water[t3+2]!-128;d[p+3]=255;}
      }else{
        for(let x=xa;x<xb;x++,p+=4){
          const u=(x+.5)*step,x0=u|0,fx=u-x0,g=(y0+offy)*gw+x0+offx,a=(1-fx)*(1-fy),b=fx*(1-fy),cc=(1-fx)*fy,e=fx*fy;
          const wx=cx0*mip.per+x*tp,tx=(wx|0)&mask;let t3=(trow+tx)*3;
          const nxf=(cx0*s+x)*np,nxi=(nxf|0)&nm,nfx=nxf-Math.floor(nxf),n1=(nxi+1)&nm,m1=((nyi+1)&nm)*NS;
          const wb=(wob[nyi*NS+nxi]!*(1-nfx)+wob[nyi*NS+n1]!*nfx)*(1-nfy)+(wob[m1+nxi]!*(1-nfx)+wob[m1+n1]!*nfx)*nfy;
          let G:ArrayLike<number>=grass,SA:ArrayLike<number>=sand,WA:ArrayLike<number>=water,s3=t3,w3=t3;
          if(mag){const ax=wx-Math.floor(wx),ay=wy-Math.floor(wy),x1=(tx+1)&mask,y1=((ty+1)&mask)*TS,i00=(trow+tx)*3,i10=(trow+x1)*3,i01=(y1+tx)*3,i11=(y1+x1)*3,w00=(1-ax)*(1-ay),w10=ax*(1-ay),w01=(1-ax)*ay,w11=ax*ay;
            for(let ch=0;ch<3;ch++){mix4[ch]=grass[i00+ch]!*w00+grass[i10+ch]!*w10+grass[i01+ch]!*w01+grass[i11+ch]!*w11;mix4[3+ch]=sand[i00+ch]!*w00+sand[i10+ch]!*w10+sand[i01+ch]!*w01+sand[i11+ch]!*w11;mix4[6+ch]=water[i00+ch]!*w00+water[i10+ch]!*w10+water[i01+ch]!*w01+water[i11+ch]!*w11;}
            G=mix4;SA=mix4;WA=mix4;t3=0;s3=3;w3=6;}
          const f=shore![g]!*a+shore![g+1]!*b+shore![g+gw]!*cc+shore![g+gw+1]!*e+wb*.1;let r:number,gn:number,bl:number;
          if(f>0){
            const m=smooth(.1,.2,f+wb*.1),lo=1+low[ly*NS+((((cx0*s+x)*np*.37)|0)&nm)]!*.5;
            r=SA[s3]!*(1-m)+G[t3]!*lo*m;gn=SA[s3+1]!*(1-m)+G[t3+1]!*lo*m;bl=SA[s3+2]!*(1-m)+G[t3+2]!*lo*m;
            if(f<.03){const q=.74+f*8.6;r*=q;gn*=q;bl*=q;}
          }else{
            const o=open?open[g]!*a+open[g+1]!*b+open[g+gw]!*cc+open[g+gw+1]!*e:1,near=smooth(-.55,-.02,f),deep=smooth(.55,1,o);
            r=mr+(dr-mr)*deep;gn=mg+(dg-mg)*deep;bl=mb+(db-mb)*deep;
            r+=(look.shoal[0]-r)*near*.8;gn+=(look.shoal[1]-gn)*near*.8;bl+=(look.shoal[2]-bl)*near*.8;
            r+=WA[w3]!-128;gn+=WA[w3+1]!-128;bl+=WA[w3+2]!-128;
            const foam=clamp(1-Math.abs(f+.035)/.02)*clamp(.5+wb*2.2)*.75;r+=(236-r)*foam;gn+=(242-gn)*foam;bl+=(234-bl)*foam;
          }
          d[p]=r;d[p+1]=gn;d[p+2]=bl;d[p+3]=255;
        }
      }
    }
  }
  ctx.putImageData(img,ox,oy);
}
```

## 2. The artboard generator: looks, woods, grid, fog and scenes

`window.treeBench` times drawing every tree of the map from sprites.

```js
import {makeCampaignMap} from './engine/index.js';
import {drawCity,drawUnit,drawTerrain,drawCoast,isTerrainAtlasReady} from './ui/map-art.js';
import {coastMaskAt} from './ui/coast-shape.js';
import {ownerColor,PLAYER,MAP} from './ui/palette.js';
import {paintCells,setLook,tune} from './ui/painted-terrain.js';window.tune=tune;
const g=makeCampaignMap('continents',83,'ai-vs-ai',false,{algorithm:'organic-v1'});
const W=g.width,H=g.height,raw=g.tiles;
window.info=()=>({W,H,keys:Object.keys(g),sample:JSON.stringify(raw?.[0])});
const code=new Uint8Array(W*H);for(let i=0;i<W*H;i++){const v=raw[i];code[i]=(v?.terrain??v)==='land'?1:2;}
window.ascii=()=>{const c=new Map(g.cities.map(c=>[c.position.y*W+c.position.x,c.owner?c.owner[0].toUpperCase():'o']));let s='';for(let y=0;y<H;y++){for(let x=0;x<W;x++)s+=c.get(y*W+x)??(code[y*W+x]===1?'#':'.');s+='\n';}return s;};
const LOOKS={
 earthy:{dark:[80,98,44],light:[120,132,64],dry:[146,134,80],dryness:.65,shade:[58,78,36],sandA:[192,170,120],sandB:[212,192,144],shoal:[92,158,152],mid:[36,94,122],deep:[14,58,94]},
 bright:{dark:[98,142,44],light:[146,184,62],dry:[186,192,84],dryness:.4,shade:[70,116,38],sandA:[216,190,130],sandB:[234,212,156],shoal:[96,190,190],mid:[24,106,152],deep:[13,70,122]}};
function hash(x,y,k){let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(k,1274126177);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296;}
function wood(x,y){const n=(a,b)=>{const i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j,s=t=>t*t*(3-2*t);const h=(p,q)=>hash(p,q,9);return (h(i,j)*(1-s(u))+h(i+1,j)*s(u))*(1-s(v))+(h(i,j+1)*(1-s(u))+h(i+1,j+1)*s(u))*s(v);};const X=x*.82+y*.57,Y=y*.82-x*.57;return n(X*.2,Y*.2)*.68+n(X*.55+7,Y*.55+3)*.32;}
function trees(ctx,x0,y0,nx,ny,t,skip,seen){
 const list=[];for(let y=y0-1;y<y0+ny+1;y++)for(let x=x0-1;x<x0+nx+1;x++){
  if(x<1||y<1||x>=W-1||y>=H-1||skip.has(y*W+x)||wood(x+.5,y+.5)<.4)continue;
  let ok=true;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(code[(y+j)*W+x+i]!==1)ok=false;if(!ok)continue;
  for(let k=0;k<15;k++)if(wood(x+hash(x,y,k),y+hash(x,y,k+40))>.55+hash(x,y,k+160)*.06)list.push([x+hash(x,y,k),y+hash(x,y,k+40),.1+hash(x,y,k+80)*.06,hash(x,y,k+120),seen&&!seen[y*W+x]]);}
 list.sort((a,b)=>a[1]-b[1]);
 for(const [x,y,r,v,dim] of list){const K=dim?.56:1,C=(a,b,c)=>`rgb(${a*K+8*(1-K)},${b*K+20*(1-K)},${c*K+29*(1-K)})`;const px=(x-x0)*t,py=(y-y0)*t,R=r*t;
  ctx.fillStyle='rgba(18,26,12,.4)';ctx.beginPath();ctx.ellipse(px+R*.5,py+R*.55,R*1.15,R*.7,0,0,7);ctx.fill();
  const G=ctx.createRadialGradient(px-R*.35,py-R*.55,R*.1,px,py-R*.1,R*1.1);G.addColorStop(0,C(106+v*26,150+v*20,58));G.addColorStop(.6,C(62+v*16,106+v*16,38));G.addColorStop(1,C(36,70,28));
  ctx.fillStyle=G;ctx.beginPath();for(let a=0;a<5;a++){const q=a*1.257+v*6;ctx.moveTo(px+Math.cos(q)*R*.45+R*.62,py-R*.2+Math.sin(q)*R*.38);ctx.arc(px+Math.cos(q)*R*.45,py-R*.2+Math.sin(q)*R*.38,R*.62,0,7);}ctx.fill('nonzero');}
}
window.ready=()=>isTerrainAtlasReady();
window.treeBench=()=>{const list=[];for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){if(wood(x+.5,y+.5)<.4)continue;let ok=true;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(code[(y+j)*W+x+i]!==1)ok=false;if(!ok)continue;
  for(let k=0;k<15;k++)if(wood(x+hash(x,y,k),y+hash(x,y,k+40))>.55+hash(x,y,k+160)*.06)list.push([x+hash(x,y,k),y+hash(x,y,k+40),.1+hash(x,y,k+80)*.06,(hash(x,y,k+120)*4)|0]);}
 const sp=[0,1,2,3].map(v=>{const c=document.createElement('canvas');c.width=c.height=64;const q=c.getContext('2d');q.fillStyle='rgba(18,26,12,.4)';q.beginPath();q.ellipse(38,40,24,15,0,0,7);q.fill();q.fillStyle=`rgb(${60+v*8},${104+v*8},38)`;q.beginPath();q.arc(30,28,20,0,7);q.fill();return c;});
 const l=document.createElement('canvas');l.width=3200;l.height=1920;const q=l.getContext('2d');const a=[];
 for(let n=0;n<5;n++){const t=performance.now();for(const [x,y,r,v] of list){const R=r*32*2.6;q.drawImage(sp[v],x*32-R/2,y*32-R/2,R,R);}q.getImageData(0,0,1,1);a.push(performance.now()-t);}
 return {trees:list.length,drawAllMs:+a.sort((x,y)=>x-y)[2].toFixed(1)};};
let last='';
window.scene=(style,x0,y0,nx,ny,t,units,fog=null,grid=MAP.grid,sq=false)=>{
 const full=code.slice();let seen=null;
 if(fog){seen=new Uint8Array(W*H);const kn=new Uint8Array(W*H);const disc=(a,px,py,r)=>{for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(Math.hypot(x-px,y-py)<=r+.3)a[y*W+x]=1;};
  for(const [x,y,r] of fog.known)disc(kn,x,y,r);for(const u of units)if(u[3]==='blue'){disc(seen,u[1],u[2],fog.sight);}disc(seen,3,46,fog.sight);for(let i=0;i<W*H;i++){if(seen[i])kn[i]=1;if(!kn[i])code[i]=0;}}
 try{
 const c=document.createElement('canvas');c.width=nx*t;c.height=ny*t;const ctx=c.getContext('2d');
 if(style==='today'){const l=document.createElement('canvas');l.width=nx*32;l.height=ny*32;const q=l.getContext('2d');
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const a=x0+x,b=y0+y;drawTerrain(q,code[b*W+a]===1?'land':code[b*W+a]===2?'sea':null,x*32,y*32,32,a,b);if(code[b*W+a]===1)drawCoast(q,x*32,y*32,32,coastMaskAt(code,W,H,a,b));}
  ctx.imageSmoothingEnabled=t<32;ctx.drawImage(l,0,0,c.width,c.height);
 if(seen){for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const i=(y0+y)*W+x0+x;if(code[i]&&!seen[i]){ctx.fillStyle='rgba(3,13,22,.52)';ctx.fillRect(x*t,y*t,t,t);}}}
 }else{const k=style==='woods'?'earthy':style==='brightwoods'?'bright':style;if(last!==k){setLook(LOOKS[k]);last=k;}
  const s=t>128?t:t<64?64:128,l=document.createElement('canvas');l.width=nx*s;l.height=ny*s;const q=l.getContext('2d');
  paintCells(q,code,W,H,x0,y0,x0+nx,y0+ny,s,0,0,sq?undefined:seen??undefined);ctx.imageSmoothingQuality='high';ctx.drawImage(l,0,0,c.width,c.height);
  if(style.endsWith('woods'))trees(ctx,x0,y0,nx,ny,t,new Set(g.cities.map(c=>c.position.y*W+c.position.x)),sq?null:seen);}
 if(grid&&t>=9){const [ink,w0,band]=Array.isArray(grid)?grid:[grid,1,0];const lines=(style,w)=>{ctx.strokeStyle=style;ctx.lineWidth=w;ctx.beginPath();for(let x=0;x<=nx;x++){ctx.moveTo(x*t,0);ctx.lineTo(x*t,c.height);}for(let y=0;y<=ny;y++){ctx.moveTo(0,y*t);ctx.lineTo(c.width,y*t);}ctx.stroke();};if(band&&t>=24)lines(`rgba(6,26,22,${band})`,Math.min(t*.09,5*(grid[3]||1)));lines(ink,t<24?1:w0);}
 if(sq){for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const i=(y0+y)*W+x0+x;if(!code[i]){ctx.fillStyle=MAP.voidTile;ctx.fillRect(x*t,y*t,t,t);}else if(!seen[i]){ctx.fillStyle='rgba(3,13,22,.52)';ctx.fillRect(x*t,y*t,t,t);}}
  ctx.strokeStyle=MAP.grid;ctx.lineWidth=1;ctx.beginPath();for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)if(!code[(y0+y)*W+x0+x])ctx.rect(x*t+.5,y*t+.5,t,t);ctx.stroke();}
 for(const ci of g.cities){if(!code[ci.position.y*W+ci.position.x])continue;const x=ci.position.x-x0,y=ci.position.y-y0;if(x<0||y<0||x>=nx||y>=ny)continue;let coastal=false;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(code[(ci.position.y+j)*W+ci.position.x+i]===2)coastal=true;drawCity(ctx,coastal,(x+.13)*t,(y+.13)*t,t*.74,ci.owner?ownerColor(ci.owner):PLAYER.neutral);}
 for(const [k,x,y,o] of units)if(!seen||seen[y*W+x])drawUnit(ctx,k,(x-x0)*t,(y-y0)*t,t,ownerColor(o),false);
 return c.toDataURL('image/jpeg',.9);}finally{code.set(full);}
};
```

## 3. The timing script

```js
import {makeCampaignMap} from './engine/index.js';import {paintCells,setLook,stats} from './ui/painted-terrain.js';
const g=makeCampaignMap('continents',83,'ai-vs-ai',false,{algorithm:'organic-v1'}),W=100,H=60,code=Uint8Array.from(g.tiles,t=>t==='land'?1:2);
window.bench=async()=>{const {fields}=await import('./ui/painted-terrain.js');const o={},med=f=>{const a=[];for(let i=0;i<7;i++){const t=performance.now();f();a.push(performance.now()-t);}return +a.sort((x,y)=>x-y)[3].toFixed(1);};
 setLook({dark:[98,142,44],light:[146,184,62],dry:[186,192,84],dryness:.4,shade:[70,116,38],sandA:[216,190,130],sandB:[234,212,156],shoal:[96,190,190],mid:[24,106,152],deep:[13,70,122]});
 const l=document.createElement('canvas');l.width=3200;l.height=1920;const q=l.getContext('2d');paintCells(q,code,W,H,0,0,1,1,32);
 let F;o.fieldWholeMap=med(()=>{F=fields(code,W,H,0,0,W,H,true);});o.field9x9=med(()=>fields(code,W,H,5,41,14,50,true));
 o.whole32=med(()=>paintCells(q,code,W,H,0,0,W,H,32,0,0,F));
 let worst=0;o.wholeInBlocks=med(()=>{for(let y=0;y<H;y+=10)for(let x=0;x<W;x+=10){const t=performance.now();paintCells(q,code,W,H,x,y,x+10,y+10,32,x*32,y*32,F);worst=Math.max(worst,performance.now()-t);}});o.worstBlock=+worst.toFixed(1);
 o.coast9x9at32=med(()=>paintCells(q,code,W,H,5,41,14,50,32,0,0,F));
 const k=document.createElement('canvas');k.width=k.height=512;const kq=k.getContext('2d');
 o.tile64coast=med(()=>paintCells(kq,code,W,H,8,40,16,48,64,0,0,F));o.tile128coast=med(()=>paintCells(kq,code,W,H,8,42,12,46,128,0,0,F));
 o.tile256coast=med(()=>paintCells(kq,code,W,H,3,44,5,46,256,0,0,F));o.tile512coast=med(()=>paintCells(kq,code,W,H,4,44,5,45,512,0,0,F));
 o.tile128land=med(()=>paintCells(kq,code,W,H,85,8,89,12,128,0,0,F));o.tile128sea=med(()=>paintCells(kq,code,W,H,40,28,44,32,128,0,0,F));o.tile512land=med(()=>paintCells(kq,code,W,H,86,9,87,10,512,0,0,F));
 stats.fast=stats.general=0;paintCells(q,code,W,H,0,0,W,H,32,0,0,F);o.cells=stats.fast+' fast, '+stats.general+' general';return o;};
```
