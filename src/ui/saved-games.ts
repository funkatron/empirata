import type {Game,SavedGameMeta} from '../engine/index.js';
import {uiLocale} from './locale.js';
import {selectKey,t} from './text.js';

/** How many kept games the device holds; the oldest drops when a new one would pass this. */
export const SAVED_GAMES_CAP=12;

/**
 * One line that names a game in the Saved games list. It is stored with the save, so a game saved
 * in one language keeps that title (Edward 12-14: old text stays as it was).
 */
export function savedGameTitle(game:Game):string{
  const map=game.campaignMap;
  if(map)return t('saved.title.campaign',{cvc:game.scenario==='ai-vs-ai',layout:map.layout,seed:String(map.seed)});
  return t('saved.title.lab',{scenario:selectKey(game.scenario??'classic-lab')});
}

/** A game at round 1 with no slot is not kept: nothing has happened that a new start cannot repeat. */
export function shouldKeep(game:Game,slotId:string|null):boolean{
  return slotId!==null||game.round>1;
}

export function newSlotId(now:number,random:()=>number=Math.random):string{
  return `${now.toString(36)}-${Math.floor(random()*0x100000).toString(36)}`;
}

/**
 * Puts the entry first (replacing any entry with the same id) and trims the list to the cap.
 * Returns the new index and the ids that fell off the end.
 */
export function upsertSavedGame(index:readonly SavedGameMeta[],entry:SavedGameMeta,cap=SAVED_GAMES_CAP):{index:SavedGameMeta[];dropped:string[]}{
  const rest=index.filter(m=>m.id!==entry.id);
  const next=[entry,...rest];
  return {index:next.slice(0,cap),dropped:next.slice(cap).map(m=>m.id)};
}

/** Longest name a player can give a saved game. */
export const SAVED_NAME_MAX=60;

/** The name the list shows: the player's own name, else the automatic title. */
export function displayTitle(m:Pick<SavedGameMeta,'title'|'name'>):string{
  return m.name?.trim()||m.title;
}

/** Trims and shortens a typed name; an empty one means "use the automatic title". */
export function cleanSavedName(name:string):string|undefined{
  const clean=name.replace(/\s+/g,' ').trim().slice(0,SAVED_NAME_MAX).trim();
  return clean||undefined;
}

/** Sets or clears the player's name on one entry. Order and every other field stay as they were. */
export function renameSavedGame(index:readonly SavedGameMeta[],id:string,name:string):SavedGameMeta[]{
  const clean=cleanSavedName(name);
  return index.map(m=>{
    if(m.id!==id)return m;
    const next={...m};
    if(clean)next.name=clean;else delete next.name;
    return next;
  });
}

export function removeSavedGame(index:readonly SavedGameMeta[],id:string):SavedGameMeta[]{
  return index.filter(m=>m.id!==id);
}

const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);

export function formatSavedAt(ms:number):string{
  return new Intl.DateTimeFormat(uiLocale(),{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(ms);
}

export interface CurrentRow {title:string;round:number}

/** `renaming` value that means the current game's row is being renamed. */
export const CURRENT_ROW='current';

/** Rows shown in the list: the current game first, then kept games other than the current one. */
export function savedGamesRows(index:readonly SavedGameMeta[],currentSlot:string|null):SavedGameMeta[]{
  return index.filter(m=>m.id!==currentSlot);
}

export function savedGamesCount(index:readonly SavedGameMeta[],currentSlot:string|null,current:CurrentRow|null):number{
  return savedGamesRows(index,currentSlot).length+(current?1:0);
}

function renameForm(key:string,value:string,label:string):string{
  return `<form class="saved-game-rename" data-rename="${escapeHtml(key)}"><input name="name" type="text" maxlength="${SAVED_NAME_MAX}" value="${escapeHtml(value)}" aria-label="${escapeHtml(t('saved.nameFor',{game:label}))}" autocomplete="off" spellcheck="false"/>`+
    `<button type="submit">${t('saved.save')}</button><button type="button" data-saved="cancel:${escapeHtml(key)}">${t('saved.cancel')}</button></form>`;
}

/**
 * The list markup. Kept games have Load, Rename and Delete; the current game has Rename and Keep copy.
 * Delete asks again on the same button (`confirmDelete` names the slot waiting for the second press).
 * `renaming` names the row showing its name field: a slot id, or CURRENT_ROW.
 */
export function savedGamesHtml(index:readonly SavedGameMeta[],currentSlot:string|null,current:CurrentRow|null,confirmDelete:string|null=null,format=formatSavedAt,renaming:string|null=null):string{
  const rows:string[]=[];
  if(current){
    const label=t('saved.label',{title:current.title,round:current.round});
    const currentName=index.find(m=>m.id===currentSlot)?.name??'';
    rows.push(renaming===CURRENT_ROW
      ?`<li class="saved-game saved-game--current saved-game--renaming">${renameForm(CURRENT_ROW,currentName,t('saved.currentGame'))}</li>`
      :`<li class="saved-game saved-game--current"><span class="saved-game-text"><b>${escapeHtml(current.title)}</b><span>${t('saved.playingNow',{round:current.round})}</span></span><span class="saved-game-actions">`+
        `<button type="button" data-saved="rename:${CURRENT_ROW}" aria-label="${escapeHtml(t('saved.renameCurrent',{game:label}))}">${t('saved.rename')}</button>`+
        `<button type="button" data-saved="copy:${CURRENT_ROW}" aria-label="${escapeHtml(t('saved.keepCopyLabel',{game:label}))}">${t('saved.keepCopy')}</button></span></li>`);
  }
  for(const m of savedGamesRows(index,currentSlot)){
    const title=displayTitle(m),label=t('saved.label',{title,round:m.round});
    if(renaming===m.id){
      rows.push(`<li class="saved-game saved-game--renaming" data-slot="${escapeHtml(m.id)}">${renameForm(m.id,m.name??'',label)}</li>`);
      continue;
    }
    const confirming=confirmDelete===m.id;
    rows.push(`<li class="saved-game" data-slot="${escapeHtml(m.id)}"><span class="saved-game-text"><b>${escapeHtml(title)}</b><span>${escapeHtml(t('saved.when',{round:m.round,when:format(m.savedAt)}))}</span></span><span class="saved-game-actions">`+
      `<button type="button" data-saved="load:${escapeHtml(m.id)}" aria-label="${escapeHtml(t('saved.loadLabel',{game:label}))}">${t('saved.load')}</button>`+
      `<button type="button" data-saved="rename:${escapeHtml(m.id)}" aria-label="${escapeHtml(t('saved.renameLabel',{game:label}))}">${t('saved.rename')}</button>`+
      `<button type="button" class="${confirming?'danger':''}" data-saved="delete:${escapeHtml(m.id)}" aria-label="${escapeHtml(t(confirming?'saved.confirmDeleteLabel':'saved.deleteLabel',{game:label}))}">${t(confirming?'saved.confirmDelete':'saved.delete')}</button></span></li>`);
  }
  if(!rows.length)rows.push(`<li class="saved-game saved-game--empty">${t('saved.empty')}</li>`);
  return rows.join('');
}

export type SavedAction={kind:'load'|'delete'|'rename'|'cancel'|'copy';id:string};
export function parseSavedAction(value:string|undefined|null):SavedAction|null{
  const m=/^(load|delete|rename|cancel|copy):(.+)$/.exec(value??'');
  return m?{kind:m[1] as SavedAction['kind'],id:m[2]!}:null;
}
