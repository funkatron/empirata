import {requiredProductionTurns,type City,type FactionId,type UnitType} from '../engine/index.js';

/** What stands on a square; `label` is drawn at the top right in place of the stack count. */
export type MapFigure={id:string;kind:UnitType;position:{x:number;y:number};owner:FactionId;stale:boolean;label?:string};
/** A city as the unit it builds and the turns until it is done, or null when it builds nothing. */
export function productionFigure(city:City):MapFigure|null {
  if(!city.production||!city.owner)return null;
  const left=Math.max(0,requiredProductionTurns(city.production,city.firstCycle)-city.progress);
  return {id:`production-${city.id}`,kind:city.production,position:city.position,owner:city.owner,stale:false,label:String(left)};
}
