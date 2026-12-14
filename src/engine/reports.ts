// Reports carry a message code and its arguments, so each player can read them in their own
// language. The engine also stores the English rendering in `message`: saves, logs and
// reports from before codes existed still read the same.
import {formatMessage,type Locale,type MessageValue} from '../i18n/format.js';
import {REPORTS_EN} from '../i18n/en/reports.js';
import type {FactionId,Game,GameEvent,UnitType} from './types.js';
import {unitLabel} from './unit-names.js';
import {STATS} from './units.js';

export type ReportCode=keyof typeof REPORTS_EN;
/** A unit as a report names it: enough to name it after it is gone. */
export type UnitRef={unit:{id:string;owner:FactionId;kind:UnitType}};
export type CityRef={city:string};
export type TypeRef={type:UnitType};
export type ReportArg=MessageValue|UnitRef|CityRef|TypeRef;
export type ReportArgs=Readonly<Record<string,ReportArg>>;

export const unitRef=(unit:{id:string;owner:FactionId;kind:UnitType}):UnitRef=>({unit:{id:unit.id,owner:unit.owner,kind:unit.kind}});
export const cityRef=(city:string):CityRef=>({city});
export const typeRef=(type:UnitType):TypeRef=>({type});

/** How a report shows the units, cities and unit types it names. */
export interface ReportNames {
  unit(unit:UnitRef['unit']):string;
  city(city:string):string;
  type(type:UnitType):string;
}
/** The names the engine has always written: `u3 (Blue 3rd Infantry Division)`, raw city ids. */
export const ENGINE_NAMES:ReportNames={unit:unitLabel,city:id=>id,type:type=>STATS[type].name};

/** The text of a report in `locale`, with names shown by `names`. */
export function renderReport(code:ReportCode,args:ReportArgs,locale:Locale,names:ReportNames,catalog:Readonly<Record<ReportCode,string>>=REPORTS_EN):string {
  const values:Record<string,MessageValue>={};
  for(const [name,arg] of Object.entries(args)){
    values[name]=typeof arg!=='object'?arg:'unit' in arg?names.unit(arg.unit):'city' in arg?names.city(arg.city):names.type(arg.type);
  }
  return formatMessage(locale,catalog[code],values);
}

/** Add a report for `recipient` (null: everyone). */
export function report(g:Game,recipient:FactionId|null,kind:GameEvent['kind'],code:ReportCode,args:ReportArgs={}):void {
  g.events.push({id:g.nextEventId++,round:g.round,recipient,kind,code,args,message:renderReport(code,args,'en',ENGINE_NAMES)});
}
