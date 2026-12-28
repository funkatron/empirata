import {gameOutcome,resolveAiPolicy,type FactionId,type Game} from '../engine/index.js';
import {uiLocale} from './locale.js';
import {t} from './text.js';

// The service record (manual p. 37, Commanders): wars, wins and losses, kept on this device. The original averaged
// the difficulty of the opponents; here each kind of opponent has its own row.
export const OPPONENTS=['grade1','grade2','modern','human'] as const;
export type Opponent=typeof OPPONENTS[number];
export type WarResult='won'|'lost'|'draw';
export type War={id:string;opponent:Opponent;result:WarResult};

export const RECORD_KEY='empirata.record';
/** The oldest wars drop past this many. */
export const RECORD_CAP=1000;
const RESULTS:readonly WarResult[]=['won','lost','draw'];

/**
 * How a game stands for `you`, or null while it is too early to say. A finished game has its result. An unfinished
 * one counts once a side holds more cities than are still neutral (manual p. 37): the side with more cities wins.
 */
export function standing(game:Game,you:FactionId):WarResult|null {
  const outcome=gameOutcome(game);
  if(outcome.state==='finished')return outcome.winner===null?'draw':outcome.winner===you?'won':'lost';
  const held=(owner:FactionId|null)=>game.cities.filter(city=>city.owner===owner).length;
  const mine=held(you),theirs=Math.max(...game.players.filter(p=>p.id!==you).map(p=>held(p.id)));
  return Math.max(mine,theirs)<=held(null)||mine===theirs?null:mine>theirs?'won':'lost';
}
export function computerOpponent(game:Game):Opponent {
  const policy=resolveAiPolicy(game);
  return policy.kind==='classic-dos'?`grade${policy.grade}`:'modern';
}
/** The war a game would add for `you`, or null: only campaigns count, and only from the point `standing` can tell. */
export function warFor(game:Game,you:FactionId,opponent:Opponent=computerOpponent(game)):War|null {
  const map=game.campaignMap,result=map&&game.scenario!=='ai-vs-ai'?standing(game,you):null;
  // A game started before 0.13.41 has no id of its own; its map tells it apart.
  return map&&result?{id:`${game.playId??`${map.layout}-${map.seed}`}:${you}`,opponent,result}:null;
}
/** Adds a war, or replaces the same war's earlier result, as a resumed game does in the original (manual p. 39). */
export function withWar(wars:readonly War[],war:War,cap=RECORD_CAP):War[] {
  return [...wars.filter(w=>w.id!==war.id),war].slice(-cap);
}
export function readRecord(storage:Pick<Storage,'getItem'>|null=globalThis.localStorage??null):War[] {
  try{
    const wars:unknown=JSON.parse(storage?.getItem(RECORD_KEY)??'[]');
    return Array.isArray(wars)?wars.filter((w:War|null)=>!!w&&typeof w.id==='string'&&OPPONENTS.includes(w.opponent)&&RESULTS.includes(w.result)):[];
  }catch{return [];}
}
/** Records a war; a device that stores nothing keeps no record. */
export function recordWar(war:War|null):void {
  if(!war)return;
  try{localStorage.setItem(RECORD_KEY,JSON.stringify(withWar(readRecord(),war)));}catch{/* storage unavailable */}
}
export function serviceRecordHtml(wars:readonly War[]):string {
  if(!wars.length)return `<p class="menu-hint">${t('record.empty')}</p>`;
  const number=(value:number)=>value.toLocaleString(uiLocale());
  const row=(name:string,of:readonly War[])=>`<tr><th scope="row">${name}</th><td>${number(of.length)}</td>${RESULTS.map(result=>`<td>${number(of.filter(w=>w.result===result).length)}</td>`).join('')}</tr>`;
  const met=OPPONENTS.filter(opponent=>wars.some(w=>w.opponent===opponent));
  return `<table class="match-stats record-table"><thead><tr><td></td>${(['wars',...RESULTS] as const).map(key=>`<th scope="col">${t(`record.${key}`)}</th>`).join('')}</tr></thead>`+
    `<tbody>${met.map(opponent=>row(t('record.opponent',{opponent}),wars.filter(w=>w.opponent===opponent))).join('')}${met.length>1?row(t('record.total'),wars):''}</tbody></table>`;
}
