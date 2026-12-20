import {MAP} from './palette.js';

/** Where the map sits in the view, in CSS pixels. */
export interface FrameGeometry {
  viewWidth:number;viewHeight:number;
  worldWidth:number;worldHeight:number;
  tileSize:number;cameraX:number;cameraY:number;
}
/** The empty bands around a map smaller than the view, and what fits in them. */
export interface FrameLayout {
  /** The map's rectangle in the view. */
  map:{x:number;y:number;width:number;height:number};
  /** Band thickness beside the map (left and right are equal) and above and below it. */
  side:number;end:number;
  /** Numbered coordinate ticks need room for a tick and a number. */
  ticksAcross:boolean;ticksDown:boolean;
  /** Where the title goes: under the map, down the sides, or nowhere. */
  title:'below'|'sides'|'none';
}
// A band takes numbered ticks when it holds the 8 px gap, the tick, and a 12 px number (two digits beside the map).
const TICK_ROOM=32,TITLE_ROOM=58;
/**
 * Work out the chart frame. The frame never takes room from the map: it only fills bands that would otherwise be
 * empty, so a map that fills the view has no frame at all (returns null).
 */
export function frameLayout(g:FrameGeometry):FrameLayout|null {
  const width=g.worldWidth*g.tileSize,height=g.worldHeight*g.tileSize;
  const side=Math.max(0,-g.cameraX),end=Math.max(0,-g.cameraY);
  if(side<1&&end<1)return null;
  return {
    // 0-… and not -…: a camera at 0 must give 0, not -0.
    map:{x:0-g.cameraX,y:0-g.cameraY,width,height},side,end,
    ticksAcross:end>=TICK_ROOM,ticksDown:side>=TICK_ROOM,
    title:end>=TITLE_ROOM?'below':side>=TITLE_ROOM?'sides':'none',
  };
}

let hatch:{pattern:CanvasPattern;context:CanvasRenderingContext2D}|null=null;
function hatchPattern(ctx:CanvasRenderingContext2D):CanvasPattern|null {
  if(hatch?.context===ctx)return hatch.pattern;
  const tile=document.createElement('canvas');tile.width=tile.height=8;
  const c=tile.getContext('2d');if(!c)return null;
  c.fillStyle=MAP.sheet;c.fillRect(0,0,8,8);
  c.strokeStyle=MAP.sheetHatch;c.lineWidth=1;
  c.beginPath();c.moveTo(-2,6);c.lineTo(6,-2);c.moveTo(2,10);c.lineTo(10,2);c.stroke();
  const pattern=ctx.createPattern(tile,'repeat');
  if(pattern)hatch={pattern,context:ctx};
  return pattern;
}

/**
 * Draw the chart sheet around a map smaller than the view: hatched paper in the empty bands, a ruled border on
 * the map's edge, coordinate ticks numbered every ten squares, and a title where a band is deep enough.
 * It is decoration in the manner of a printed command chart; everything it says is also in the interface.
 */
export function drawChartFrame(ctx:CanvasRenderingContext2D,geometry:FrameGeometry,words?:{title:string;map:string}):void {
  const layout=frameLayout(geometry);
  if(!layout)return;
  const {map,side,end}=layout,w=geometry.viewWidth,h=geometry.viewHeight,t=geometry.tileSize;
  ctx.save();
  // Paper: everything outside the map.
  ctx.fillStyle=hatchPattern(ctx)??MAP.sheet;
  ctx.beginPath();ctx.rect(0,0,w,h);ctx.rect(map.x,map.y,map.width,map.height);ctx.fill('evenodd');
  ctx.strokeStyle=MAP.sheetInk;ctx.fillStyle=MAP.sheetInk;
  // Border on the map's edge, and a finer line outside it where there is room.
  ctx.lineWidth=2;ctx.strokeRect(map.x-1,map.y-1,map.width+2,map.height+2);
  const gap=8;
  if(side>=gap+4||end>=gap+4){
    ctx.lineWidth=1;
    ctx.strokeRect(Math.round(map.x-Math.min(gap,side))+.5,Math.round(map.y-Math.min(gap,end))+.5,
      Math.round(map.width+2*Math.min(gap,side))-1,Math.round(map.height+2*Math.min(gap,end))-1);
  }
  // Coordinate ticks: a long numbered one every ten squares, short ones every two when squares are wide enough.
  ctx.font='12px Iosevka, ui-monospace, monospace';ctx.textBaseline='middle';
  const minor=t>=3;
  ctx.lineWidth=1;ctx.beginPath();
  if(layout.ticksAcross){
    ctx.textAlign='center';
    for(let column=0;column<=geometry.worldWidth;column+=2){
      const major=column%10===0;if(!major&&!minor)continue;
      const x=Math.round(map.x+column*t)+.5;
      for(const [edge,direction] of [[map.y-gap,-1],[map.y+map.height+gap,1]] as const){
        ctx.moveTo(x,edge);ctx.lineTo(x,edge+direction*(major?6:3));
        if(major){
          // Where the map reaches the edge of the view, the first and last numbers sit inside it instead of across it.
          ctx.textAlign=x<12?'left':x>w-12?'right':'center';
          ctx.fillText(String(column),Math.max(2,Math.min(w-2,x)),edge+direction*13);
        }
      }
    }
  }
  if(layout.ticksDown){
    for(let row=0;row<=geometry.worldHeight;row+=2){
      const major=row%10===0;if(!major&&!minor)continue;
      const y=Math.round(map.y+row*t)+.5;
      for(const [edge,direction] of [[map.x-gap,-1],[map.x+map.width+gap,1]] as const){
        ctx.moveTo(edge,y);ctx.lineTo(edge+direction*(major?6:3),y);
        if(major){
          ctx.textAlign=direction<0?'right':'left';
          ctx.textBaseline=y<8?'top':y>h-8?'bottom':'middle';
          ctx.fillText(String(row),edge+direction*9,Math.max(1,Math.min(h-1,y)));
        }
      }
    }
  }
  ctx.stroke();
  // Title block: the sheet's name, and the map's name where it has one.
  if(words&&layout.title!=='none'){
    const title=words.title.toUpperCase(),name=words.map.toUpperCase();
    const serif='13px "Iosevka Etoile", Georgia, serif',mono='12px Iosevka, ui-monospace, monospace';
    ctx.textBaseline='middle';
    if(layout.title==='below'){
      const y=map.y+map.height+Math.min(end-16,40),left=Math.max(12,map.x+4),right=Math.min(w-12,map.x+map.width-4);
      ctx.font=mono;const nameWidth=name?ctx.measureText(name).width+24:0;
      ctx.font=serif;
      if(ctx.measureText(title).width+nameWidth<=right-left){
        ctx.textAlign='left';ctx.fillText(title,left,y);
        if(name){ctx.font=mono;ctx.textAlign='right';ctx.fillText(name,right,y);}
      }else if(name){ctx.font=mono;ctx.textAlign='left';ctx.fillText(name,left,y);}
    }else{
      // Down the sides: the title reads up the left band, the map's name down the right band.
      const middle=map.y+map.height/2,room=map.height-16;
      ctx.textAlign='center';ctx.font=serif;
      if(ctx.measureText(title).width<=room){
        ctx.save();ctx.translate(map.x-Math.min(side-14,42),middle);ctx.rotate(-Math.PI/2);ctx.fillText(title,0,0);ctx.restore();
      }
      ctx.font=mono;
      if(name&&ctx.measureText(name).width<=room){
        ctx.save();ctx.translate(map.x+map.width+Math.min(side-14,42),middle);ctx.rotate(Math.PI/2);ctx.fillText(name,0,0);ctx.restore();
      }
    }
  }
  ctx.restore();
}
