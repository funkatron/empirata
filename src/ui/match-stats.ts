import {STAT_KEYS,sideStats,statsHistory,statsSince,type Game,type RoundPoint} from '../engine/index.js';
import {t} from './text.js';

/**
 * Both sides' match statistics as a table. In a running game with a human these numbers would give away what the
 * other side is doing, so the caller shows them only to an observer, or to anyone once the game is finished.
 */
export function matchStatsHtml(game:Game):string {
  const blue=sideStats(game,'blue'),red=sideStats(game,'red');
  const number=(value:number)=>value.toLocaleString(document.documentElement.lang||undefined);
  const rows=STAT_KEYS.map(key=>
    `<tr><th scope="row">${t(`stats.${key}`)}</th><td>${number(blue[key])}</td><td>${number(red[key])}</td></tr>`).join('');
  const since=statsSince(game);
  // A save from before statistics existed starts counting when it is loaded; say so.
  const note=since!==null&&since>1?`<p class="match-stats-note">${t('stats.since',{round:since})}</p>`:'';
  return `<table class="match-stats"><caption>${t('stats.title')}</caption>`+
    `<thead><tr><td></td><th scope="col" class="stat-blue">${t('spectator.viewing',{side:'blue'})}</th><th scope="col" class="stat-red">${t('spectator.viewing',{side:'red'})}</th></tr></thead>`+
    `<tbody>${rows}</tbody></table>${note}${historyHtml(game)}${seedHtml(game)}`;
}

/** The map's layout and seed, so a watched game can be played again. Lab fixtures have no map recipe and show nothing. */
function seedHtml(game:Game):string {
  const map=game.campaignMap;
  return map?`<p class="match-stats-note match-stats-seed">${t('stats.seed',{layout:map.layout,seed:String(map.seed)})}</p>`:'';
}

const CHART_WIDTH=240,CHART_HEIGHT=64;
/**
 * One line chart of a per-round number for Blue and Red. Red is dashed, so the lines differ by more than colour.
 * The spoken label carries the same facts as the picture: the rounds covered, and each side's latest and highest value.
 */
function chartHtml(points:readonly RoundPoint[],pick:'cities'|'units'):string {
  const value=(point:RoundPoint,side:'blue'|'red')=>point.sides[side]?.[pick]??0;
  const top=Math.max(1,...points.map(point=>Math.max(value(point,'blue'),value(point,'red'))));
  const first=points[0]!.round,last=points[points.length-1]!.round,span=Math.max(1,last-first);
  const line=(side:'blue'|'red')=>points.map(point=>
    `${(((point.round-first)/span)*CHART_WIDTH).toFixed(1)},${(CHART_HEIGHT-1-(value(point,side)/top)*(CHART_HEIGHT-2)).toFixed(1)}`).join(' ');
  const peak=(side:'blue'|'red')=>Math.max(...points.map(point=>value(point,side)));
  const latest=points[points.length-1]!;
  const label=t('stats.chart.label',{what:pick,first,last,blue:value(latest,'blue'),bluePeak:peak('blue'),red:value(latest,'red'),redPeak:peak('red')});
  return `<figure class="match-chart"><figcaption><span>${t('stats.chart.title',{what:pick})}</span><span>${t('stats.chart.scale',{top,first,last})}</span></figcaption>`+
    `<svg viewBox="0 0 ${CHART_WIDTH} ${CHART_HEIGHT}" preserveAspectRatio="none" role="img" aria-label="${label.replace(/"/g,'&quot;')}">`+
    `<polyline class="chart-blue" points="${line('blue')}"/><polyline class="chart-red" points="${line('red')}"/></svg></figure>`;
}
/** Cities and units held per round. Nothing until two rounds are recorded: one point is not a line. */
function historyHtml(game:Game):string {
  const points=statsHistory(game);
  if(points.length<2)return '';
  // The key shows each side's line style next to its name: Red is dashed as well as red.
  const key=(side:'blue'|'red')=>`<span><svg viewBox="0 0 24 8" aria-hidden="true"><polyline class="chart-${side}" points="0,4 24,4"/></svg>${t('spectator.viewing',{side})}</span>`;
  return `<div class="match-charts"><p class="match-chart-key">${key('blue')}${key('red')}</p>${chartHtml(points,'cities')}${chartHtml(points,'units')}</div>`;
}
