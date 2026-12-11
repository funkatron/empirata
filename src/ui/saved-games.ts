import type {Game,SavedGameMeta} from '../engine/index.js';

/** How many kept games the device holds; the oldest drops when a new one would pass this. */
export const SAVED_GAMES_CAP=12;

const LAYOUT_NAMES:Record<string,string>={continents:'Continents',islands:'Islands',archipelago:'Archipelago'};

/** One line that names a game in the Saved games list. */
export function savedGameTitle(game:Game):string{
  const map=game.campaignMap;
  if(map){
    const kind=game.scenario==='ai-vs-ai'?'Computer vs computer':'Campaign';
    return `${kind} · ${LAYOUT_NAMES[map.layout]??map.layout} · seed ${map.seed}`;
  }
  if(game.scenario==='ai-vs-ai')return 'Computer vs computer · lab';
  if(game.scenario==='ai-invasion')return 'AI Invasion · lab';
  if(game.scenario==='close-quarters')return 'Close Quarters · lab';
  return 'Original test map · lab';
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

export function removeSavedGame(index:readonly SavedGameMeta[],id:string):SavedGameMeta[]{
  return index.filter(m=>m.id!==id);
}

const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);

export function formatSavedAt(ms:number):string{
  return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(ms);
}

export interface CurrentRow {title:string;round:number}

/** Rows shown in the list: the current game first, then kept games other than the current one. */
export function savedGamesRows(index:readonly SavedGameMeta[],currentSlot:string|null):SavedGameMeta[]{
  return index.filter(m=>m.id!==currentSlot);
}

export function savedGamesCount(index:readonly SavedGameMeta[],currentSlot:string|null,current:CurrentRow|null):number{
  return savedGamesRows(index,currentSlot).length+(current?1:0);
}

/**
 * The list markup. Each kept game has Load and Delete; Delete asks again on the same button
 * (`confirmDelete` names the slot waiting for the second press).
 */
export function savedGamesHtml(index:readonly SavedGameMeta[],currentSlot:string|null,current:CurrentRow|null,confirmDelete:string|null=null,format=formatSavedAt):string{
  const rows:string[]=[];
  if(current){
    rows.push(`<li class="saved-game saved-game--current"><span class="saved-game-text"><b>${escapeHtml(current.title)}</b><span>Round ${current.round} · playing now</span></span><span class="saved-game-tag">Current</span></li>`);
  }
  for(const m of savedGamesRows(index,currentSlot)){
    const confirming=confirmDelete===m.id;
    rows.push(`<li class="saved-game" data-slot="${escapeHtml(m.id)}"><span class="saved-game-text"><b>${escapeHtml(m.title)}</b><span>Round ${m.round} · ${escapeHtml(format(m.savedAt))}</span></span>`+
      `<button type="button" data-saved="load:${escapeHtml(m.id)}" aria-label="Load ${escapeHtml(m.title)}, round ${m.round}">Load</button>`+
      `<button type="button" class="${confirming?'danger':''}" data-saved="delete:${escapeHtml(m.id)}" aria-label="${confirming?'Confirm delete':'Delete'} ${escapeHtml(m.title)}, round ${m.round}">${confirming?'Delete?':'Delete'}</button></li>`);
  }
  if(!rows.length)rows.push('<li class="saved-game saved-game--empty">No saved games yet.</li>');
  return rows.join('');
}

export type SavedAction={kind:'load'|'delete';id:string};
export function parseSavedAction(value:string|undefined|null):SavedAction|null{
  const m=/^(load|delete):(.+)$/.exec(value??'');
  return m?{kind:m[1] as 'load'|'delete',id:m[2]!}:null;
}
