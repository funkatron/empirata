import type {Coord,Game,PlayerView} from '../engine/index.js';
import {eventParts,isCoastal,type ReportCode} from '../engine/index.js';
import {uiLocale} from './locale.js';
import {t} from './text.js';
import {coordinateChip,text} from './inspector-panel.js';
import {gameIcon} from './icons.js';

type ReportEvent=PlayerView['events'][number];

/** Cities whose identity this faction knows (its chart), for name lookup. */
function knownCities(view:PlayerView):Array<{id:string;position:Coord}> {
  const out:Array<{id:string;position:Coord}>=[];
  view.cells.forEach((cell,index)=>{
    if(cell?.city)out.push({id:cell.city.id,position:{x:index%view.width,y:Math.floor(index/view.width)}});
  });
  return out;
}

/** Where a named reference can be shown right now, or null when it is gone or hidden. */
export function referenceTarget(view:PlayerView,ref:{unit?:string;city?:string}):Coord|null {
  if(ref.unit){
    const own=view.ownUnits.find(u=>u.id===ref.unit);
    if(own){
      if(own.aboard)return view.ownUnits.find(u=>u.id===own.aboard)?.position??null;
      return own.position;
    }
    return view.enemies.find(u=>u.id===ref.unit&&!u.stale)?.position??null;
  }
  if(ref.city)return knownCities(view).find(c=>c.id===ref.city)?.position??null;
  return null;
}

/** Developer notes about the lab and computer-player internals, not game events. */
const LAB_CODES:ReadonlySet<ReportCode>=new Set<ReportCode>(['lab.classicPass','lab.loaded','lab.aiVsAi','lab.cleanCampaign',
  'ai.objectiveAssigned','ai.objectivePaused','ai.objectiveCleared','ai.assembling']);
/** The same notes in saves from before reports had codes. */
const LAB_MESSAGE=/^(Classic DOS AI \(grade|Rules laboratory loaded\.|AI versus AI laboratory:|Clean computer campaign:)|(assigned city objective|paused stalled objective|cleared its city objective|assembling for .+; wait limited)/;
export function isLabMessage(event:{kind:string;message:string;code?:ReportCode}):boolean {
  if(event.kind!=='system')return false;
  return event.code?LAB_CODES.has(event.code):LAB_MESSAGE.test(event.message);
}

/** Player names in report prose, shown bold in the player's colour. */
const PLAYER_WORD=/\b(Blue|Red|Green)\b/g;
function prose(value:string):string {
  return text(value).replace(PLAYER_WORD,(word)=>`<b class="pl pl-${word.toLowerCase()}">${word}</b>`);
}

/** The sprite for a named unit or city, in its owner's colour, when this faction knows it. */
function referenceIcon(view:PlayerView,game:Game,ref:{unit?:string;city?:string},at:Coord):string {
  if(ref.unit){
    const unit=view.ownUnits.find(u=>u.id===ref.unit)??view.enemies.find(u=>u.id===ref.unit);
    return unit?gameIcon(unit.kind,unit.owner,{size:16}):'';
  }
  const cell=view.cells[at.y*view.width+at.x];
  return gameIcon(isCoastal(game,at)?'port':'city',cell?.city?.owner??null,{size:16});
}

/**
 * Reports as HTML (rev 7): newest first, each with its round and kind, prose with player names in
 * colour, live units and known cities as name links with their sprites, and a coordinate chip for
 * the first place the report names that is still on this faction's map. Gone units are plain text.
 */
export function reportsHtml(view:PlayerView,game:Game,showLab=false,limit=40):string {
  const events=showLab?view.events:view.events.filter(e=>!isLabMessage(e));
  if(!events.length)return `<p>${t('reports.none')}</p>`;
  const units=[...view.ownUnits,...view.enemies];
  const cities=game.cities;
  return [...events].reverse().slice(0,limit).map(event=>{
    let place:Coord|null=null;
    const body=eventParts(event,units,cities,uiLocale()).map(part=>{
      if('text' in part)return prose(part.text);
      const attr='unit' in part?`data-unit="${text(part.unit)}"`:`data-city="${text(part.city)}"`;
      const ref='unit' in part?{unit:part.unit}:{city:part.city};
      const at=referenceTarget(view,ref);
      if(!at)return `<span class="report-gone">${prose(part.name)}</span>`;
      place??=at;
      return `<button type="button" class="report-link nm" ${attr}>${referenceIcon(view,game,ref,at)}<span>${text(part.name)}</span></button>`;
    }).join('');
    return `<article class="report"><time>${t('reports.heading',{round:event.round,kind:event.kind})}</time><p>${body}</p>${place?coordinateChip(place):''}</article>`;
  }).join('');
}

/** Map squares where combat reported since `sinceEventId` took place (best known position). */
export function combatSites(view:PlayerView,game:Game,sinceEventId:number):Coord[] {
  const units=[...view.ownUnits,...view.enemies];
  const sites=new Map<string,Coord>();
  for(const event of view.events as ReportEvent[]){
    if(event.id<sinceEventId||event.kind!=='combat')continue;
    for(const part of eventParts(event,units,game.cities,uiLocale())){
      if('text' in part)continue;
      const at=referenceTarget(view,'unit' in part?{unit:part.unit}:{city:part.city});
      if(at){sites.set(`${at.x},${at.y}`,at);break;}
    }
  }
  return [...sites.values()];
}
