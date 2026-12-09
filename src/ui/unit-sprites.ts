import type {UnitType} from '../engine/index.js';
import {MARK} from './palette.js';
import {FIGHTER_PATHS,OUTLINE,UNIT_PATHS} from './sprite-paths.js';
import type {SpritePaths} from './sprite-paths.js';

const path=(paths:SpritePaths)=>({small:new Path2D(paths.small),large:new Path2D(paths.large),detail:new Path2D(paths.detail)});
const profiles=Object.fromEntries(Object.entries(UNIT_PATHS).map(([kind,paths])=>[kind,path(paths)])) as Record<keyof typeof UNIT_PATHS,ReturnType<typeof path>>;

const smallFighter = new Path2D(FIGHTER_PATHS.small);
const fighterHull = new Path2D(FIGHTER_PATHS.large);
const fighterShadow = new Path2D(FIGHTER_PATHS.detail);
const fighterCanopy = new Path2D(FIGHTER_PATHS.canopy);

export function paintUnitSprite(ctx: CanvasRenderingContext2D, kind: UnitType, ink: string, size: number): void {
  ctx.lineJoin = kind === 'army' ? 'miter' : 'round';
  ctx.strokeStyle = MARK.outline;
  ctx.fillStyle = ink;
  if (kind !== 'fighter') {
    const sprite = profiles[kind];
    const small = size < 16;
    const profile = small ? sprite.small : sprite.large;
    ctx.lineWidth = small ? OUTLINE.small : OUTLINE.unit;
    ctx.stroke(profile);
    ctx.fill(profile);
    if (!small) {
      ctx.fillStyle = MARK.detail;
      ctx.fill(sprite.detail);
    }
    return;
  }

  if (size < 16) {
    ctx.lineWidth = OUTLINE.small;
    ctx.stroke(smallFighter);
    ctx.fill(smallFighter);
    return;
  }

  ctx.lineWidth = OUTLINE.unit;
  ctx.stroke(fighterHull);
  ctx.fill(fighterHull);
  ctx.fillStyle = MARK.detail;
  ctx.fill(fighterShadow);
  ctx.fillStyle = MARK.detailLight;
  ctx.fill(fighterCanopy);
}
