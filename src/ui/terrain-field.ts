// Where the painted coast runs, without any drawing: for every point of the map, how far it is from the
// shore and how open the sea is. terrain-paint.ts turns these fields into pixels.
// Plan and case numbers (C1 and so on): agents/painted-terrain-ooda-plan.md.

/** Samples per square side while blurring. Blurring here and refining once costs far less than blurring at SAMPLES. */
export const COARSE=4;
/** Samples per square side in the result. */
export const SAMPLES=8;
/** A changed square changes nothing farther away than this many squares. */
export const DEPENDENCY_RADIUS=5;
/** The kept field is updated in blocks of this many squares a side. */
export const FIELD_BLOCK=10;
/** Terrain codes: the low two bits are the terrain (0 is unknown), and CITY is a flag beside them. */
export const LAND=1,SEA=2,CITY=4;
const TERRAIN_BITS=3;

/** Squares from (x0,y0) up to, not including, (x1,y1). */
export interface CellRect {x0:number;y0:number;x1:number;y1:number}
export interface TerrainFields {
  /** The square whose top left corner is sample 0. */
  x0:number;y0:number;
  /** Samples each way: squares × SAMPLES + 1, so the last border is included. */
  columns:number;rows:number;
  /** Distance to the coast in squares, cut off at -1 and 1; positive on land. */
  shore:Float32Array;
  /** 0 to 1, where 1 is open sea. */
  open:Float32Array;
}

/** Squares worked out around the asked rectangle. The blurs reach 2.25 squares, so its samples never see the edge. */
const MARGIN=3;
/** Reach, in squares, of the count that says how open the sea is. */
const OPEN_REACH=2;
const COAST_PASSES=7,OPEN_PASSES=4;
/** Blurring may not wash out a square: this close to its center, a sample keeps this much of its own terrain. */
const HOLD_RADIUS=.26,HOLD_LEVEL=.1;
/** Softens the distance where the blurred surface is nearly flat, far from any coast. */
const FLATNESS=.02;
/**
 * The center rule (C1): within 0.2 of the center of a known square, only its own terrain shows. Each known square
 * keeps at least a round patch of this radius, as a distance that falls evenly from the center outward. The extra 0.1
 * covers the painter's wobble and the samples between which a pixel is mixed. An even fall leaves no step, so the
 * coast stays smooth; a fixed distance inside a fixed radius shows as bumps.
 */
const CENTER_PATCH=.3;

/** The terrain of squares in a window around the map; off the map, the nearest square on it counts. */
interface Kinds {x0:number;y0:number;width:number;height:number;known:Uint8Array;filled:Uint8Array}

/**
 * Reads the squares of a window. `filled` also gives an unknown square beside known ones their majority terrain,
 * so that no coast is drawn along the edge of the unknown (C3); a tie counts as land.
 */
function readKinds(codes:Uint8Array,mapWidth:number,mapHeight:number,window:CellRect):Kinds {
  const {x0,y0}=window,width=window.x1-x0,height=window.y1-y0;
  const at=(x:number,y:number)=>
    codes[Math.min(mapHeight-1,Math.max(0,y))*mapWidth+Math.min(mapWidth-1,Math.max(0,x))]!&TERRAIN_BITS;
  const majority=(x:number,y:number)=>{
    let land=0,sea=0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const kind=at(x+dx,y+dy);
      if(kind===LAND)land++;else if(kind===SEA)sea++;
    }
    return land+sea===0?0:land>=sea?LAND:SEA;
  };
  const known=new Uint8Array(width*height),filled=new Uint8Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=y*width+x,kind=at(x0+x,y0+y);
    known[i]=kind;filled[i]=kind||majority(x0+x,y0+y);
  }
  return {x0,y0,width,height,known,filled};
}

/** A grid of COARSE samples per square. */
interface Grid {values:Float32Array;columns:number;rows:number}

/**
 * Spreads one value per square over a grid. A sample on a border takes the mean of the squares that meet there:
 * giving it to one of them would push every coast an eighth of a square to one side.
 */
function seed(squares:Float32Array,width:number,height:number):Grid {
  const columns=width*COARSE+1,rows=height*COARSE+1,values=new Float32Array(columns*rows);
  for(let y=0;y<rows;y++){
    const below=Math.min(height-1,Math.floor(y/COARSE)),above=Math.max(0,Math.ceil(y/COARSE)-1);
    for(let x=0;x<columns;x++){
      const right=Math.min(width-1,Math.floor(x/COARSE)),left=Math.max(0,Math.ceil(x/COARSE)-1);
      values[y*columns+x]=((squares[above*width+left]!+squares[above*width+right]!)+
        (squares[below*width+left]!+squares[below*width+right]!))/4;
    }
  }
  return {values,columns,rows};
}

/** Blurs with the kernel 1-2-1, across and then down. `hold` has the sign that a sample must keep, or 0. */
function blur({values,columns,rows}:Grid,passes:number,hold:Int8Array|null):void {
  const across=new Float32Array(values.length);
  for(let pass=0;pass<passes;pass++){
    for(let y=0;y<rows;y++){
      const row=y*columns,last=row+columns-1;
      across[row]=(3*values[row]!+values[row+1]!)/4;
      for(let i=row+1;i<last;i++)across[i]=((values[i-1]!+values[i+1]!)+2*values[i]!)/4;
      across[last]=(3*values[last]!+values[last-1]!)/4;
    }
    for(let y=0;y<rows;y++){
      const up=y>0?-columns:0,down=y<rows-1?columns:0;
      for(let i=y*columns;i<(y+1)*columns;i++)values[i]=((across[i+up]!+across[i+down]!)+2*across[i]!)/4;
    }
    if(hold)for(let i=0;i<hold.length;i++){
      const sign=hold[i]!;
      if(sign&&values[i]!*sign<HOLD_LEVEL)values[i]=HOLD_LEVEL*sign;
    }
  }
}

/** Twice the samples on a smoother surface: one step of cubic B-spline subdivision, from COARSE to SAMPLES. */
function refine({values,columns,rows}:Grid):Grid {
  const wide=columns*2-1,tall=rows*2-1,across=new Float32Array(wide*rows),out=new Float32Array(wide*tall);
  for(let y=0;y<rows;y++)for(let x=0;x<columns;x++){
    const i=y*columns+x,to=y*wide+2*x,left=x>0?i-1:i,right=x<columns-1?i+1:i;
    across[to]=((values[left]!+values[right]!)+6*values[i]!)/8;
    if(x<columns-1)across[to+1]=(values[i]!+values[right]!)/2;
  }
  for(let y=0;y<rows;y++){
    const row=y*wide,up=y>0?row-wide:row,down=y<rows-1?row+wide:row,to=2*y*wide;
    for(let x=0;x<wide;x++){
      out[to+x]=((across[up+x]!+across[down+x]!)+6*across[row+x]!)/8;
      if(y<rows-1)out[to+wide+x]=(across[row+x]!+across[down+x]!)/2;
    }
  }
  return {values:out,columns:wide,rows:tall};
}

/** Turns the blurred surface into distance from its zero line, in squares. */
function toDistance({values,columns,rows}:Grid):Grid {
  const steep=new Float32Array(values.length),distance=new Float32Array(values.length);
  for(let y=0;y<rows;y++)for(let x=0;x<columns;x++){
    const i=y*columns+x;
    const dx=(values[x<columns-1?i+1:i]!-values[x>0?i-1:i]!)*SAMPLES/2;
    const dy=(values[y<rows-1?i+columns:i]!-values[y>0?i-columns:i]!)*SAMPLES/2;
    steep[i]=Math.max(-1,Math.min(1,values[i]!/Math.sqrt(dx*dx+dy*dy+FLATNESS)));
  }
  // The mean over 3 × 3 samples takes out the small kinks that the division leaves.
  for(let y=0;y<rows;y++)for(let x=0;x<columns;x++){
    let sum=0,count=0;
    for(let b=Math.max(0,y-1);b<=Math.min(rows-1,y+1);b++)for(let a=Math.max(0,x-1);a<=Math.min(columns-1,x+1);a++){
      sum+=steep[b*columns+a]!;count++;
    }
    distance[y*columns+x]=sum/count;
  }
  return {values:distance,columns,rows};
}

const signOf=(kind:number)=>kind===LAND?1:kind===SEA?-1:0;

/** The distance to the coast over the window, less its OPEN_REACH border. */
function shoreGrid(kinds:Kinds,width:number,height:number):Grid {
  const indexOf=(x:number,y:number)=>(y+OPEN_REACH)*kinds.width+x+OPEN_REACH;
  const signs=new Float32Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)signs[y*width+x]=signOf(kinds.filled[indexOf(x,y)]!);
  const coarse=seed(signs,width,height),hold=new Int8Array(coarse.values.length);
  const nearCenter=samplesAround(COARSE,coarse.columns,HOLD_RADIUS);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)
    for(const {offset} of nearCenter)hold[(y*coarse.columns+x)*COARSE+offset]=signs[y*width+x]!;
  blur(coarse,COAST_PASSES,hold);
  const shore=toDistance(refine(coarse));
  keepCenters(shore,kinds,width,height);
  return shore;
}

/** The samples within `radius` of a square's center, as offsets from the sample at its top left corner. */
function samplesAround(perSquare:number,columns:number,radius:number):{offset:number;fromCenter:number}[] {
  const found:{offset:number;fromCenter:number}[]=[],first=Math.ceil((.5-radius)*perSquare),last=perSquare-first;
  for(let j=first;j<=last;j++)for(let i=first;i<=last;i++){
    const fromCenter=Math.hypot(i/perSquare-.5,j/perSquare-.5);
    if(fromCenter<=radius)found.push({offset:j*columns+i,fromCenter});
  }
  return found;
}

/** Applies the center rule to the known squares that have other terrain beside them. */
function keepCenters(shore:Grid,kinds:Kinds,width:number,height:number):void {
  // The patch fades until it reaches the lowest distance there is, past the border of its own square.
  const around=samplesAround(SAMPLES,shore.columns,CENTER_PATCH+1);
  // The outermost squares are left out: their patches would leave the grid, and cannot reach the asked rectangle.
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const square=(y+OPEN_REACH)*kinds.width+x+OPEN_REACH,sign=signOf(kinds.known[square]!);
    if(!sign||!hasOtherBeside(kinds,square))continue;
    const corner=(y*shore.columns+x)*SAMPLES;
    for(const {offset,fromCenter} of around){
      const least=CENTER_PATCH-fromCenter;
      if(shore.values[corner+offset]!*sign<least)shore.values[corner+offset]=least*sign;
    }
  }
}

function hasOtherBeside(kinds:Kinds,square:number):boolean {
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)
    if(kinds.filled[square+dy*kinds.width+dx]!==kinds.known[square])return true;
  return false;
}

/** How open the sea is over the window, less its OPEN_REACH border: the share of sea in the squares around. */
function openGrid(kinds:Kinds,width:number,height:number):Grid {
  const shares=new Float32Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    let sea=0,filled=0;
    for(let dy=0;dy<=2*OPEN_REACH;dy++)for(let dx=0;dx<=2*OPEN_REACH;dx++){
      const kind=kinds.filled[(y+dy)*kinds.width+x+dx]!;
      if(kind)filled++;
      if(kind===SEA)sea++;
    }
    shares[y*width+x]=filled?sea/filled:1;
  }
  const coarse=seed(shares,width,height);
  blur(coarse,OPEN_PASSES,null);
  const open=refine(coarse);
  for(let i=0;i<open.values.length;i++)open.values[i]=Math.max(0,Math.min(1,open.values[i]!));
  return open;
}

/** The samples of `rect`, out of a grid that reaches MARGIN squares farther on every side. */
function cutMargin(grid:Grid,columns:number,rows:number):Float32Array {
  const out=new Float32Array(columns*rows),inset=MARGIN*SAMPLES;
  for(let y=0;y<rows;y++){
    const from=(y+inset)*grid.columns+inset;
    out.set(grid.values.subarray(from,from+columns),y*columns);
  }
  return out;
}

/** The fields over `rect`. They are the same numbers whatever larger rectangle they are worked out with (C4). */
export function terrainFields(codes:Uint8Array,mapWidth:number,mapHeight:number,rect:CellRect):TerrainFields {
  const columns=(rect.x1-rect.x0)*SAMPLES+1,rows=(rect.y1-rect.y0)*SAMPLES+1,around=MARGIN+OPEN_REACH;
  const kinds=readKinds(codes,mapWidth,mapHeight,
    {x0:rect.x0-around,y0:rect.y0-around,x1:rect.x1+around,y1:rect.y1+around});
  const base={x0:rect.x0,y0:rect.y0,columns,rows},first=kinds.filled[0]!;
  // With one terrain all around, the steps below give exactly these values.
  if(first&&kinds.filled.every(kind=>kind===first))return {...base,
    shore:new Float32Array(columns*rows).fill(signOf(first)),open:new Float32Array(columns*rows).fill(first===SEA?1:0)};
  const width=rect.x1-rect.x0+2*MARGIN,height=rect.y1-rect.y0+2*MARGIN;
  return {...base,shore:cutMargin(shoreGrid(kinds,width,height),columns,rows),
    open:cutMargin(openGrid(kinds,width,height),columns,rows)};
}

export interface FieldCache {
  /** The whole map. Only the squares asked for with `ensure` hold true values. */
  readonly fields:TerrainFields;
  /** Marks the blocks that `rect` touches as stale. Grow a changed square by DEPENDENCY_RADIUS first. */
  invalidate(rect:CellRect):void;
  /** Works out the stale blocks that `rect` touches. */
  ensure(codes:Uint8Array,rect:CellRect):void;
  /** Marks every block as stale. */
  clear():void;
}

/** One field for the whole map, worked out block by block as it is needed. */
export function createFieldCache(mapWidth:number,mapHeight:number):FieldCache {
  const columns=mapWidth*SAMPLES+1,rows=mapHeight*SAMPLES+1;
  const fields:TerrainFields={x0:0,y0:0,columns,rows,
    shore:new Float32Array(columns*rows),open:new Float32Array(columns*rows)};
  const blocksAcross=Math.ceil(mapWidth/FIELD_BLOCK),blocksDown=Math.ceil(mapHeight/FIELD_BLOCK);
  const stale=new Uint8Array(blocksAcross*blocksDown).fill(1);
  const eachBlock=(rect:CellRect,visit:(block:number,x:number,y:number)=>void)=>{
    const x1=Math.min(blocksAcross,Math.ceil(rect.x1/FIELD_BLOCK)),y1=Math.min(blocksDown,Math.ceil(rect.y1/FIELD_BLOCK));
    for(let y=Math.max(0,Math.floor(rect.y0/FIELD_BLOCK));y<y1;y++)
      for(let x=Math.max(0,Math.floor(rect.x0/FIELD_BLOCK));x<x1;x++)visit(y*blocksAcross+x,x,y);
  };
  // Neighboring blocks share the samples on their border, and both give the same values there (C4).
  const store=(block:TerrainFields)=>{
    for(let y=0;y<block.rows;y++){
      const from=y*block.columns,to=(block.y0*SAMPLES+y)*columns+block.x0*SAMPLES;
      fields.shore.set(block.shore.subarray(from,from+block.columns),to);
      fields.open.set(block.open.subarray(from,from+block.columns),to);
    }
  };
  return {
    fields,
    invalidate(rect){eachBlock(rect,block=>{stale[block]=1;});},
    ensure(codes,rect){
      eachBlock(rect,(block,x,y)=>{
        if(!stale[block])return;
        store(terrainFields(codes,mapWidth,mapHeight,{x0:x*FIELD_BLOCK,y0:y*FIELD_BLOCK,
          x1:Math.min(mapWidth,(x+1)*FIELD_BLOCK),y1:Math.min(mapHeight,(y+1)*FIELD_BLOCK)}));
        stale[block]=0;
      });
    },
    clear(){stale.fill(1);},
  };
}
