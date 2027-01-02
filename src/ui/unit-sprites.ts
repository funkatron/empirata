import type {UnitType} from '../engine/index.js';
import {MARK} from './palette.js';
import {OUTLINE,UNIT_PATHS} from './sprite-paths.js';
import type {DrawnForm} from './symbol-form.js';

const sprites=Object.fromEntries(Object.entries(UNIT_PATHS).map(([kind,paths])=>
  [kind,{small:new Path2D(paths.small),large:new Path2D(paths.large),detail:new Path2D(paths.detail)}])) as Record<UnitType,Record<'small'|'large'|'detail',Path2D>>;

/** Paints a unit on the 24-unit grid. `ctx` is already moved and scaled to it. */
export function paintUnitSprite(ctx:CanvasRenderingContext2D,kind:UnitType,ink:string,form:DrawnForm):void {
  const sprite=sprites[kind],tiny=form==='tiny',profile=tiny?sprite.small:sprite.large;
  ctx.lineJoin='round';
  ctx.strokeStyle=MARK.outline;
  ctx.lineWidth=tiny?OUTLINE.small:OUTLINE.unit;
  ctx.stroke(profile);
  ctx.fillStyle=ink;
  ctx.fill(profile);
  if(tiny)return;
  ctx.fillStyle=MARK.detail;
  ctx.fill(sprite.detail);
}
