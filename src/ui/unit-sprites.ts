import type {UnitType} from '../engine/index.js';

const profiles: Record<Exclude<UnitType, 'fighter'>, {small: Path2D; large: Path2D; detail: Path2D}> = {
  army: {
    small: new Path2D('M1 12H4V9L6 6H10L12 8H23V10H12L11 12H16L20 14V16L16 20H5L1 17Z'),
    large: new Path2D('M1 12.5H3.5L4.4 10.9H5L4.8 9L6.1 7H7.1V5.8H9.6V6.8H10.8L12.8 8.1L22.8 7.7L23 9.3L12.8 10L11.8 11.6H15.4L19.8 13.5L21 15L18 18.8L16.3 20H5L1 17Z'),
    detail: new Path2D('M2.8 14.4H19.4L18.4 15.6H3.7Z M4.8 16.2A1.4 1.4 0 1 0 7.6 16.2A1.4 1.4 0 1 0 4.8 16.2Z M8.7 16.8A1.4 1.4 0 1 0 11.5 16.8A1.4 1.4 0 1 0 8.7 16.8Z M12.6 16.8A1.4 1.4 0 1 0 15.4 16.8A1.4 1.4 0 1 0 12.6 16.8Z M16.2 16.1A1.1 1.1 0 1 0 18.4 16.1A1.1 1.1 0 1 0 16.2 16.1Z'),
  },
  transport: {
    small: new Path2D('M1 13H3V9H5V6H7V9H15V11H19V13L23 12L21 20H3Z'),
    large: new Path2D('M1 13H3V10H4V8H5V5H7V8H13V7H14V9H16V11H19V13L23 12L21 20H3Z'),
    detail: new Path2D('M5 9H12V10H5Z M4 12H10L9 14H5Z M11 12H17L16 14H12Z M3 18H21L20 19H4Z'),
  },
  submarine: {
    small: new Path2D('M1 11H3L4 14Q7 13 10 13V8H14V13Q21 13 23 16Q21 19 13 19Q6 19 2 17L1 18Z'),
    large: new Path2D('M1 10H2.5L4 14Q7 13 10 13V8L11 7.5V5H12V7.5H13V4.5H14V8H15V13Q21 13 23 16Q22 18.5 17 19H7Q4 18.5 2.5 17L1 18Z'),
    detail: new Path2D('M3.5 16.5Q12 18.5 21.5 16.5Q18 19 9 18.5Q5 18 3.5 16.5Z M11 9H14V10H11Z'),
  },
  carrier: {
    small: new Path2D('M1 11H5V6H9V11H23V14H21L19 19H5L3 15H1Z'),
    large: new Path2D('M1 11H4.5V9H5.5V7H6V4H7.3V6.5H9V8H10V11H12L13 9L13.8 10.3H15V11H17L18 9L18.8 10.3H20V11H23V13.5H21.5L19 19H5L3 15H1Z'),
    detail: new Path2D('M5.5 8H9V9H5.5Z M2 13H21V14.2H2Z M5 17H19L18.3 18H5.5Z'),
  },
  destroyer: {
    small: new Path2D('M1 15H6V9H9V14H12V8H15V12H17V14L23 13L20 18H3Z'),
    large: new Path2D('M1 15H4V13H6V9H8.5V13H10V11H12V6H13V9H15V11H16V14H18V12H20V13L23 12.5L20.5 18H3Z'),
    detail: new Path2D('M6 9H8.5V10.5H6Z M11 11H15V12H11Z M3 16H18L17 17H4Z'),
  },
  cruiser: {
    small: new Path2D('M1 14H4V7H7V13H9V7H12V13H14V9H17V13L23 12L20 19H3Z'),
    large: new Path2D('M1 14H3V12H4V8H6.8V12H8.8V7H11.6V12H13V9H14V5H15.2V8H17V11H18V13H19V12L23 11.5L20.5 19H3Z'),
    detail: new Path2D('M4 8H6.8V9.4H4Z M8.8 7H11.6V8.4H8.8Z M13.5 10H17V11.1H13.5Z M3 17H19L18 18H4Z'),
  },
  battleship: {
    small: new Path2D('M1 14H3V10H4V7H5V3H8V7H9V11L15 5L17 7L12 12V14H15V12L21 7L23 9L18 14V15L23 14L20 20H3Z'),
    large: new Path2D('M1 14H3V12H5V10H6V7H7V5H8V2.5H9V5H11V7H12V10H12.5V12.5H13V10.5L17.6 6.9L18.8 8.4L15.4 11.1V13H17.5V12L21.9 8.8L23 10.3L19.8 12.6V14L23 13L20.5 20H3Z'),
    detail: new Path2D('M7 7H11V8H7Z M6.5 9H12V10H6.5Z M3 17.5H20L19 19H4Z'),
  },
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
    const sprite = profiles[kind];
    const small = size < 16;
    const profile = small ? sprite.small : sprite.large;
    ctx.lineWidth = small ? 2 : 1.65;
    ctx.stroke(profile);
    ctx.fill(profile);
    if (!small) {
      ctx.fillStyle = '#203543';
      ctx.fill(sprite.detail);
    }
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
