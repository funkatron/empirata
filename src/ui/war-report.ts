import {requiredProductionTurns,unitTypeName,UNIT_TYPES,type PlayerView,type UnitType} from '../engine/index.js';
import {gameIcon} from './icons.js';
import {uiLocale} from './locale.js';
import {t} from './text.js';

type WarReportView=Pick<PlayerView,'cells'|'ownCities'|'ownUnits'|'war'>;
const COLUMNS=['building','soonest','serving','destroyed','lost'] as const;

/** Whole percent of the map's squares charted. Rounded down, so 100% means all of them. */
export function exploredPercent(view:Pick<PlayerView,'cells'>):number {
  return Math.floor(100*view.cells.filter(cell=>cell.terrain!==null).length/view.cells.length);
}
/** One unit type's row (manual figure 15): cities building it, turns to the first, own units, enemies destroyed, own lost. */
export function warReportRow(view:WarReportView,kind:UnitType):Record<typeof COLUMNS[number],number|null> {
  const cities=view.ownCities.filter(city=>city.production===kind);
  const turns=cities.map(city=>Math.max(0,requiredProductionTurns(kind,city.firstCycle)-city.progress));
  return {building:cities.length,soonest:turns.length?Math.min(...turns):null,
    serving:view.ownUnits.filter(unit=>unit.kind===kind).length,
    destroyed:view.war?.destroyed[kind]??0,lost:view.war?.lost[kind]??0};
}
/** The war report (manual p. 51): the player's own side only, so it is safe to read during a game. */
export function warReportHtml(view:WarReportView):string {
  if(!view.war)return '';
  const locale=uiLocale(),owner=view.ownCities[0]?.owner??view.ownUnits[0]?.owner;
  const number=(value:number|null)=>value===null?`<span aria-label="${t('war.none')}">–</span>`:value.toLocaleString(locale);
  const rows=UNIT_TYPES.map(kind=>{
    const row=warReportRow(view,kind);
    return `<tr><th scope="row"><span class="war-type">${gameIcon(kind,owner,{size:16})}${unitTypeName(kind,locale)}</span></th>${COLUMNS.map(column=>`<td>${number(row[column])}</td>`).join('')}</tr>`;
  }).join('');
  return `<div class="kv-list"><div class="kv"><span>${t('war.cities')}</span><b>${t('war.citiesOf',{held:view.ownCities.length,total:view.war.cities})}</b></div>`+
    `<div class="kv"><span>${t('war.explored')}</span><b>${t('war.percent',{percent:exploredPercent(view)})}</b></div></div>`+
    `<table class="match-stats war-table"><thead><tr><td></td>${COLUMNS.map(column=>`<th scope="col">${t(`war.${column}`)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`+
    `<p class="match-stats-note">${t('war.note')}${view.war.since>1?` ${t('war.since',{round:view.war.since})}`:''}</p>`;
}
