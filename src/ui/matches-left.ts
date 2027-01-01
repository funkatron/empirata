import type {MatchLeft} from '../multiplayer/multiplayer-match-page.js';
import {escapeHtml,formatSavedAt} from './saved-games.js';
import {t} from './text.js';

/** Names a match by what the player knows of it: their side, the opponent and, for Blue, the map. */
export function matchLeftTitle(match:Pick<MatchLeft,'you'|'opponent'|'layout'>):string{
  return t('matchesLeft.title',{you:match.you,opponent:match.opponent,layout:match.layout??'none'});
}

export interface MatchesLeftState {
  /** The match whose Remove is waiting for a second press. */
  confirmRemove?:string|null;
  format?:(ms:number)=>string;
}

/** The rows of Saved › Matches you left. Remove asks again on the same button, which has room for both texts. */
export function matchesLeftHtml(matches:readonly MatchLeft[],state:MatchesLeftState={}):string{
  const {confirmRemove=null,format=formatSavedAt}=state;
  return matches.map(match=>{
    const seen=format(match.seenAt),confirming=confirmRemove===match.id;
    const name={match:matchLeftTitle(match),round:match.round,when:seen};
    const when=t(match.finished?'matchesLeft.finished':'matchesLeft.when',{round:match.round,when:seen});
    const button=(action:string,label:string,text:string,className='')=>
      `<button type="button"${className?` class="${className}"`:''} data-match="${escapeHtml(`${action}:${match.id}`)}" aria-label="${escapeHtml(label)}">${text}</button>`;
    return `<li class="match-link"><span class="match-link-text"><b>${escapeHtml(name.match)}</b><small>${escapeHtml(when)}</small></span>`+
      button('open',t('matchesLeft.openLabel',name),t('matchesLeft.open'))+
      button('remove',t(confirming?'matchesLeft.confirmLabel':'matchesLeft.removeLabel',name),
        `<span>${t(confirming?'matchesLeft.confirm':'matchesLeft.remove')}</span><span class="match-left-room" aria-hidden="true">${t('matchesLeft.confirm')}</span>`,
        confirming?'match-left-remove danger':'match-left-remove')+`</li>`;
  }).join('');
}

export type MatchLeftAction={kind:'open'|'remove';id:string};
export function parseMatchLeftAction(value:string|undefined|null):MatchLeftAction|null{
  const m=/^(open|remove):(.+)$/.exec(value??'');
  return m?{kind:m[1] as MatchLeftAction['kind'],id:m[2]!}:null;
}
