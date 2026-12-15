import {STAT_KEYS,sideStats,statsSince,type Game} from '../engine/index.js';
import {t} from './text.js';

/**
 * Both sides' match statistics as a table, for a watched computer vs computer game. In a game with a human
 * these numbers would give away what the other side is doing, so the caller shows them only to an observer.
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
    `<tbody>${rows}</tbody></table>${note}`;
}
