import type {UnitType} from '../engine/index.js';

// All rest poses share a 24 × 24 registration box. Mounts and deck shadows
// stay separate from the hull so later combat frames can move them alone.
interface SpriteParts {
  hull: Path2D;
  mount?: Path2D;
  shadow?: Path2D;
  highlight: Path2D;
}

const path=(commands:string)=>new Path2D(commands);

const unitSprites:Record<UnitType,SpriteParts>={
  army:{
    hull:path('M5 5L8 4H16L19 6V19L17 21H6L4 19V7Z'),
    shadow:path('M4 6H6V20H4Z M17 6H19V20H17Z M7 16H16V19H7Z'),
    mount:path('M8 9L10 7H11V1H13V7L16 9V13L13 15H9L8 13Z'),
    highlight:path('M9 9L11 8H14L13 9Z M8 17H15V17.8H8Z'),
  },
  fighter:{
    hull:path('M12 1Q13.5 3 13.5 8L15 9L22.6 15.8L22 17L14 13.5V17L17.7 21V22L13 20.5L12 22L11 20.5L6.3 22V21L10 17V13.5L2 17L1.4 15.8L9 9L10.5 8Q10.5 3 12 1Z'),
    shadow:path('M11 15L12 13L13 15V20H11Z'),
    highlight:path('M12 4Q13.2 6 12.8 9L12 10L11.2 9Q10.8 6 12 4Z'),
  },
  destroyer:{
    hull:path('M12 1Q15 5 16 11L15 19L13.5 22H10L8 19V13Q8 7 12 1Z'),
    shadow:path('M10 13L12 12L14 13V16H10Z'),
    mount:path('M10 8L12 6L14.5 8V11H10Z'),
    highlight:path('M12 3L13 5L12 6L11 5Z M10.5 18H13V19H10.5Z'),
  },
  transport:{
    hull:path('M12 1L17 5L18 9V20L16 22H8L6 20V8L8 4Z'),
    shadow:path('M8 7H16V10H8Z M8 12H16V15H8Z'),
    mount:path('M7 17H17V20H7Z'),
    highlight:path('M8 6H16V7H8Z M8 11H16V12H8Z M9 17H15V18H9Z'),
  },
  submarine:{
    hull:path('M12 1C15 1 16 5 16 9L15 15L13 20L15 21V22L12 21L9 22V21L11 20L9 15L8 9Q8 2 12 1Z'),
    shadow:path('M14 5Q16 8 14 14L12 18L13 12Z'),
    mount:path('M10.5 7L12 6L13 7V11L11 12Z'),
    highlight:path('M9 6Q9.5 3 12 2L10.5 5Z'),
  },
  cruiser:{
    hull:path('M12 1L16 6L17 10V17L15 21L12 23L9 21L7 17V10L8 6Z'),
    shadow:path('M10 10H14V12.5H10Z M10 14H14V16.5H10Z'),
    mount:path('M9 7L12 5L15 7V9H9Z'),
    highlight:path('M12 2.5L13 4.5H11Z M11 18H13V20H11Z'),
  },
  carrier:{
    hull:path('M8 2H16L17 5V8L19 10V14L16 15V21L14 23H7V18L4 15L7 10V4Z'),
    shadow:path('M7 17L14 5L15 5L8 18Z'),
    mount:path('M15 8H18V13H15Z'),
    highlight:path('M9 3H14V4H9Z M9 19H13V20H9Z M8 16L13 7L13.5 7L8.5 16Z'),
  },
  battleship:{
    hull:path('M12 1Q16 4 18 9V16L16 20L12 23L8 20L6 16V9Q8 4 12 1Z'),
    shadow:path('M10 8H14V16H10Z'),
    mount:path('M9 6L10 5V3H11V5H13V3H14V5L15 6V8H9Z M10 10L12 9L14 10V14L12 15L10 14Z M9 17H15V19L14 20V22H13V20H11V22H10V20L9 19Z'),
    highlight:path('M10 6H14V7H10Z M10 17H14V18H10Z'),
  },
};

export function paintUnitSprite(ctx:CanvasRenderingContext2D,kind:UnitType,ink:string,size:number):void {
  const sprite=unitSprites[kind];
  ctx.translate(12,12);
  ctx.rotate(32*Math.PI/180);
  ctx.translate(-12,-12);
  ctx.strokeStyle='#0b1b25';
  ctx.lineWidth=1.65;
  ctx.lineJoin='round';
  ctx.fillStyle=ink;
  ctx.stroke(sprite.hull);
  ctx.fill(sprite.hull);
  if(sprite.shadow){
    ctx.fillStyle='#203543';
    ctx.fill(sprite.shadow);
  }
  if(sprite.mount){
    ctx.lineWidth=1.25;
    ctx.stroke(sprite.mount);
    ctx.fillStyle=ink;
    ctx.fill(sprite.mount);
  }
  if(size>=16){
    ctx.fillStyle='#d5dfd7';
    ctx.fill(sprite.highlight);
  }
}
