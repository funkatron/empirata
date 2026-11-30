import type {UnitType} from '../engine/index.js';

const silhouettes: Record<Exclude<UnitType, 'fighter'>, Path2D> = {
  army: new Path2D('M2 12H5V8H12V5H22V8H16V12H22V19H2Z'),
  transport: new Path2D('M1 14H4V8H10V12H15V8H20V14H23L19 20H5Z'),
  destroyer: new Path2D('M2 14H7V11H11V6H14V11H18V14H22L18 19H6Z'),
  submarine: new Path2D('M2 15H9V11H13V8H16V15H22L19 19H5Z'),
  cruiser: new Path2D('M1 14H4V10H8V13H10V7H15V13H17V10H21V14H23L19 20H5Z'),
  carrier: new Path2D('M1 12H14V7H19V12H23V16L19 20H5L1 16Z'),
  battleship: new Path2D('M1 14H3V10H7V13H9V8H11V4H14V8H16V13H18V10H22V14H23L19 21H5Z'),
};

const smallFighter = new Path2D('M12 1L15 9L23 14V17L15 14V18L18 21V23L12 21L6 23V21L9 18V14L1 17V14L9 9Z');
const fighterHull = new Path2D('M12 1Q13.5 3 13.5 8L15 9L22.6 15.8L22 17L14 13.5V17L17.7 21V22L13 20.5L12 22L11 20.5L6.3 22V21L10 17V13.5L2 17L1.4 15.8L9 9L10.5 8Q10.5 3 12 1Z');
const fighterShadow = new Path2D('M11 15L12 13L13 15V20H11Z');
const fighterCanopy = new Path2D('M12 4Q13.2 6 12.8 9L12 10L11.2 9Q10.8 6 12 4Z');

export function paintUnitSprite(ctx: CanvasRenderingContext2D, kind: UnitType, ink: string, size: number): void {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0b1b25';
  ctx.fillStyle = ink;
  if (kind !== 'fighter') {
    const silhouette = silhouettes[kind];
    ctx.lineWidth = 2.6;
    ctx.stroke(silhouette);
    ctx.fill(silhouette);
    return;
  }

  if (size < 16) {
    ctx.lineWidth = 2;
    ctx.stroke(smallFighter);
    ctx.fill(smallFighter);
    return;
  }

  ctx.lineWidth = 1.65;
  ctx.stroke(fighterHull);
  ctx.fill(fighterHull);
  ctx.fillStyle = '#203543';
  ctx.fill(fighterShadow);
  ctx.fillStyle = '#d5dfd7';
  ctx.fill(fighterCanopy);
}
