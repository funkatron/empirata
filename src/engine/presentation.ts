import type { Game, FactionId, UnitType } from './types.js';
import { localUnitName, unitName, unitTypeName } from './unit-names.js';
import { renderReport, type ReportArgs, type ReportCode } from './reports.js';
import type { Locale } from '../i18n/format.js';

const ROOTS=['Ash','Brook','Cedar','Dun','Elm','Fair','Glen','Hart','Kings','Lake','Marsh','North','Oak','Pine','Queens','River'];
const ENDS=['bridge','bury','dale','field','ford','haven','hurst','mere','mont','mouth','port','stead','stone','ton','vale','wick'];
/** Stable fictional place names: ownership and visibility never affect names. */
export function cityName(id:string):string {
  const fixed:Record<string,string>={'c-blue':'Port Victoria','c-red':'Fort Meridian','c-frontier':'Oakridge','invasion-outpost':'Greyhaven'};
  if(Object.hasOwn(fixed,id))return fixed[id]!;
  const match=/^c([1-9]\d*)$/.exec(id);
  let n=0;
  if(match)n=Number(match[1])-1;
  else for(const ch of id)n=(Math.imul(n,31)+ch.charCodeAt(0))>>>0;
  // 16×16 stems cover common maps; never append disambiguating numerals.
  return ROOTS[n%16]!+ENDS[Math.floor(n/16)%16]!;
}

export type GameOutcome = {state:'ongoing'} | {state:'finished';winner:FactionId|null;eliminated:FactionId[];byRoundLimit?:true};
/** Explicit lab elimination rule; unresolved DOS surrender heuristics are not guessed. */
export function gameOutcome(game:Game):GameOutcome {
  const survivors=game.players.filter(p=>game.cities.some(c=>c.owner===p.id)||game.units.some(u=>u.owner===p.id));
  if(survivors.length>1){
    // Lab round limit (not an Interstel rule): once the last allowed round is over, more cities wins, then more
    // units; level on both is a draw. Nobody is eliminated.
    if(game.roundLimit===undefined||game.round<=game.roundLimit)return {state:'ongoing'};
    const score=(id:FactionId)=>[game.cities.filter(c=>c.owner===id).length,game.units.filter(u=>u.owner===id).length] as const;
    const ranked=survivors.map(p=>({id:p.id,score:score(p.id)})).sort((a,b)=>b.score[0]-a.score[0]||b.score[1]-a.score[1]);
    const level=ranked[0]!.score[0]===ranked[1]!.score[0]&&ranked[0]!.score[1]===ranked[1]!.score[1];
    return {state:'finished',winner:level?null:ranked[0]!.id,eliminated:[],byRoundLimit:true};
  }
  return {state:'finished',winner:survivors[0]?.id??null,eliminated:game.players.filter(p=>p.id!==survivors[0]?.id).map(p=>p.id)};
}
/**
 * The round to show the player. A game ended by the round limit is over once the last allowed round is played,
 * and the engine's counter has moved on by one; the player is shown the round that was played last.
 */
export function shownRound(game:Game):number {
  const outcome=gameOutcome(game);
  return outcome.state==='finished'&&outcome.byRoundLimit&&game.roundLimit!==undefined?game.roundLimit:game.round;
}
/** Internal algorithm tags such as `(ALG-AI-003)` are for developers, not players. */
const ALGORITHM_TAG=/\s*\(ALG-[A-Z0-9-]+\)/g;
/** One piece of a player-facing report: plain text, or a named unit/city reference. */
export type ReportPart =
  | {text:string}
  | {unit:string;name:string}
  | {city:string;name:string};

/** Split an engine report into plain text and named unit/city references.
 * Engine messages carry `id (Name)` unit labels and raw city ids; players only
 * ever see names. Internal algorithm tags such as `(ALG-AI-003)` are dropped.
 */
export function reportParts(message:string,units:ReadonlyArray<{id:string;owner?:FactionId;kind?:UnitType}>,cities:ReadonlyArray<{id:string}>):ReportPart[] {
  const ids=new Set(units.map(u=>u.id));
  // Unwrap legacy production first so its type does not consume the unit label.
  let text=message.replace(/(completed (?:Army|Fighter|Destroyer|Transport|Submarine|Cruiser|Carrier|Battleship)) \((.+)\)\.$/,'$1: $2.');
  text=text.replace(ALGORITHM_TAG,'');
  type Hit={start:number;end:number;part:ReportPart};
  const hits:Hit[]=[];
  // Unit labels: `id (Name)`, retaining parentheses inside a naval name.
  for(const m of text.matchAll(/(^|[^\w-])([\w-]+) \(((?:[^()]|\([^()]*\))*)\)/g)){
    const [,prefix,id,name]=m;
    if(!(ids.has(id!)||/^u\d+$/.test(id!)))continue;
    const start=m.index!+prefix!.length;
    hits.push({start,end:m.index!+m[0].length,part:{unit:id!,name:name!}});
  }
  // Older saves start some movement reports with a bare id (`u104: no safe route; …`). Name the unit
  // when this faction still knows it; otherwise say "A unit" rather than show an internal id.
  const bare=/^(u\d+):/.exec(text);
  if(bare&&!hits.some(h=>h.start===0)){
    const unit=units.find(u=>u.id===bare[1]);
    if(unit?.owner&&unit.kind)hits.push({start:0,end:bare[1]!.length,part:{unit:unit.id,name:unitName({id:unit.id,owner:unit.owner,kind:unit.kind})}});
    else text='A unit'+text.slice(bare[1]!.length);
  }
  const covered=(i:number)=>hits.some(h=>i>=h.start&&i<h.end);
  for(const city of [...cities].sort((a,b)=>b.id.length-a.id.length)){
    const escaped=city.id.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    for(const m of text.matchAll(new RegExp(`(?<![\\w-])${escaped}(?![\\w-])`,'g'))){
      if(covered(m.index!))continue;
      hits.push({start:m.index!,end:m.index!+m[0].length,part:{city:city.id,name:cityName(city.id)}});
    }
  }
  hits.sort((a,b)=>a.start-b.start);
  const parts:ReportPart[]=[];
  let at=0;
  for(const hit of hits){
    if(hit.start<at)continue;
    if(hit.start>at)parts.push({text:text.slice(at,hit.start)});
    parts.push(hit.part);at=hit.end;
  }
  if(at<text.length)parts.push({text:text.slice(at)});
  return parts;
}

/** A report as stored: its English text, and its code and arguments when it has them. */
export type StoredReport={message:string;code?:ReportCode;args?:ReportArgs};

/** Marks where a named unit or city goes in rendered text, so it can become a link. */
const SLOT=/\u0000(\d+)\u0000/;

/** Split a report into plain text and named unit/city references, in `locale`.
 * A report with a code is rendered from the catalog; one from before codes falls back to
 * reading its English text (reportParts).
 */
export function eventParts(event:StoredReport,units:ReadonlyArray<{id:string;owner?:FactionId;kind?:UnitType}>,cities:ReadonlyArray<{id:string}>,locale:Locale='en'):ReportPart[] {
  if(!event.code)return reportParts(event.message,units,cities);
  const refs:ReportPart[]=[];
  const slot=(part:ReportPart)=>{refs.push(part);return `\u0000${refs.length-1}\u0000`;};
  const rendered=renderReport(event.code,event.args??{},locale,{
    unit:unit=>slot({unit:unit.id,name:localUnitName(unit,locale)}),
    city:id=>slot({city:id,name:cityName(id)}),
    type:kind=>unitTypeName(kind,locale),
  }).replace(ALGORITHM_TAG,'');
  const parts:ReportPart[]=[];
  rendered.split(SLOT).forEach((piece,i)=>{
    if(i%2)parts.push(refs[Number(piece)]!);
    else if(piece)parts.push({text:piece});
  });
  return parts;
}

/** A report as plain text in `locale`, with names instead of internal ids. */
export function readableEvent(event:StoredReport,units:ReadonlyArray<{id:string;owner?:FactionId;kind?:UnitType}>,cities:ReadonlyArray<{id:string}>,locale:Locale='en'):string {
  return eventParts(event,units,cities,locale).map(p=>'text' in p?p.text:p.name).join('');
}

/** Sanitize reports using only the supplied player view's known identities. */
export function readableReport(message:string,units:ReadonlyArray<{id:string}>,cities:ReadonlyArray<{id:string}>):string {
  return reportParts(message,units,cities).map(p=>'text' in p?p.text:p.name).join('');
}
