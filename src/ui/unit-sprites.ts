import type {UnitType} from '../engine/index.js';

// All rest poses share a 24 × 24 registration box. Mounts and running gear
// stay separate from the hull so later combat frames can move them alone.
interface SpriteParts {
  hull: Path2D;
  mount?: Path2D;
  runningGear?: Path2D;
  highlight: Path2D;
}

const path=(commands:string)=>new Path2D(commands);

const unitSprites:Record<UnitType,SpriteParts>={
  army:{
    hull:path('M2 12L6 9H16L21 13V16H4L2 15Z'),
    runningGear:path('M2 15H21L18 20H5L2 18Z'),
    mount:path('M7 11V8L9 6H14L16 8L22 6L23 8L15 11Z'),
    highlight:path('M5 16H8V18H5Z M10 16H13V18H10Z M15 16H18V18H15Z'),
  },
  fighter:{
    hull:path('M2 5L5 5L9 10L16 9L21 10L23 11L20 13L13 14L6 21H3L7 14L4 14L2 16H1L3 11Z'),
    runningGear:path('M2 10L5 11V13H2Z'),
    highlight:path('M13 10H17L19 11L16 12H12Z'),
  },
  destroyer:{
    hull:path('M2 15H7V12H9L8 8H11L13 12H15V14H22L18 18L6 19L2 17Z'),
    mount:path('M15 14V12H18L21 11V12L18 14Z'),
    highlight:path('M5 16H16L13 17H6Z'),
  },
  transport:{
    hull:path('M2 13H4V7H8V12H10V7L12 5H14L12 8V12H17V6L19 4H21L19 7V12H22L20 18L6 20L2 17Z'),
    highlight:path('M6 14H10V16H6Z M12 13H16V15H12Z'),
  },
  submarine:{
    hull:path('M2 13L5 15L9 14L10 10H13L14 13L19 13L22 14L23 15L19 17L7 19L3 18L1 19Z'),
    highlight:path('M7 16L15 14H19L15 15L8 17Z'),
  },
  cruiser:{
    hull:path('M1 15H5V13H8L6 8H9L11 13H13L11 7H14L16 12H18V13L23 12L20 17L6 20L2 18Z'),
    mount:path('M17 14V11H19L22 10V11L20 13Z'),
    highlight:path('M4 16H10L16 15L11 17L5 18Z'),
  },
  carrier:{
    hull:path('M1 14L16 6L22 7L23 10L8 20H4L1 17Z'),
    mount:path('M12 10V6L15 4L17 5V8Z'),
    highlight:path('M4 15L18 8L20 8L6 16Z M6 17L20 10L11 16L7 18Z'),
  },
  battleship:{
    hull:path('M1 14H4V12H8V10H10V7H12V4H14V7H16V11H18V13L23 12L21 17L17 19L5 21L1 18Z'),
    mount:path('M3 14V11H6L9 10V12L6 14Z M15 14V11H18L22 9V11L19 13Z'),
    highlight:path('M4 16H9L18 14L15 16L5 18Z M12 8H14V10H12Z'),
  },
};

export function paintUnitSprite(ctx:CanvasRenderingContext2D,kind:UnitType,ink:string):void {
  const sprite=unitSprites[kind];
  ctx.strokeStyle='#0b1b25';
  ctx.lineWidth=2;
  ctx.lineJoin='miter';
  ctx.fillStyle=ink;
  ctx.stroke(sprite.hull);
  ctx.fill(sprite.hull);
  if(sprite.runningGear){
    ctx.fillStyle='#172c37';
    ctx.fill(sprite.runningGear);
  }
  if(sprite.mount){
    ctx.lineWidth=1.5;
    ctx.stroke(sprite.mount);
    ctx.fillStyle=ink;
    ctx.fill(sprite.mount);
  }
  ctx.fillStyle='#b8c7c3';
  ctx.fill(sprite.highlight);
}
