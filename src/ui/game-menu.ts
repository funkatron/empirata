import type {AiPolicy,MapRecipe} from '../engine/index.js';
import {t} from './text.js';
import {PREVIEW_LOCALES} from '../i18n/catalog.js';
import {storeLocaleChoice,storedLocaleChoice,uiLocale,type LocaleChoice} from './locale.js';
import {DEFAULT_AI_POLICY,isCampaignLayout,isCityDensity,isMapAlgorithm,isMapSize,mapRecipeFromCampaign,parseCampaignSeed} from '../engine/index.js';

type SeedSource='custom'|'random';
const el=(id:string)=>document.getElementById(id)!;

export function seedSource():SeedSource{
  return (el('campaignSeedSource') as HTMLSelectElement).value==='custom'?'custom':'random';
}

export function syncCampaignSeedControls():void{
  const seedInput=el('campaignSeed') as HTMLInputElement;
  seedInput.readOnly=seedSource()==='random';
}

/** The value of the checked radio in a group, or '' when none is checked. */
function checkedValue(name:string):string{
  return document.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value??'';
}

/** The Play tab's Map choice (a layout id). */
export function layoutChoice():string{return checkedValue('campaignLayout');}

export function setLayoutChoice(layout:string):void{
  const radio=document.querySelector<HTMLInputElement>(`input[name="campaignLayout"][value="${CSS.escape(layout)}"]`);
  if(radio)radio.checked=true;
}

/** The Play tab's Opponent choice. */
/** Who plays Red, or `watch` for computer vs computer: both sides are the computer, and you watch. */
export function opponentChoice():'computer'|'human'|'watch'{
  const value=checkedValue('campaignOpponent');
  return value==='human'||value==='watch'?value:'computer';
}

/** The settings folded under More options, as the arguments of the `menu.moreSummary` message. */
export type MoreOptions={human:boolean;grade:number;size?:string;density:string;algorithm:string;limit:string;custom:boolean;seed:string};

/** The one line under "More options" that says what the folded settings are. */
export function moreOptionsSummary(options:MoreOptions):string{
  return t('menu.moreSummary',{
    human:options.human,
    grade:options.grade,
    size:options.size==='tiny'||options.size==='small'||options.size==='medium'?options.size:'standard',
    density:options.density==='sparse'||options.density==='tiny'?options.density:'standard',
    // A smaller map is always organic; a round limit is not used against another player.
    algorithm:options.algorithm==='ellipse-v1'&&options.density!=='tiny'&&(options.size??'standard')==='standard'?'ellipse':'organic',
    limit:options.human?'none':options.limit,
    custom:options.custom,
    seed:options.seed,
  });
}

/** Rewrites the More options summary from the controls. Grade is left out for another player: no computer plays. */
/** The chosen round limit, or null for none. */
export function roundLimitChoice():number|null{
  const value=Number((el('campaignRoundLimit') as HTMLSelectElement).value);
  return Number.isInteger(value)&&value>0?value:null;
}

export function syncMoreOptionsSummary():void{
  // Coastlines has no say on a smaller map. The control stays where it is and is switched off.
  (el('campaignAlgorithm') as HTMLSelectElement).disabled=(el('campaignSize') as HTMLSelectElement).value!=='standard';
  el('campaignMoreSummary').textContent=moreOptionsSummary({
    human:opponentChoice()==='human',
    grade:Number((el('campaignClassicGrade') as HTMLSelectElement).value)===2?2:1,
    size:(el('campaignSize') as HTMLSelectElement).value,
    density:(el('campaignDensity') as HTMLSelectElement).value,
    algorithm:(el('campaignAlgorithm') as HTMLSelectElement).value,
    limit:String(roundLimitChoice()??'none'),
    custom:seedSource()==='custom',
    seed:(el('campaignSeed') as HTMLInputElement).value,
  });
}

export function readCampaignAiPolicy():AiPolicy{
  const grade=Number((el('campaignClassicGrade') as HTMLSelectElement).value);
  if(grade===2)return {kind:'classic-dos',grade:2};
  return {kind:'classic-dos',grade:1};
}

export function applyAiPolicyToMenu(policy:AiPolicy|undefined):void{
  const resolved=policy??DEFAULT_AI_POLICY;
  const grade=resolved.kind==='classic-dos'?resolved.grade:1;
  (el('campaignClassicGrade') as HTMLSelectElement).value=String(grade);
  syncMoreOptionsSummary();
}

/**
 * Shows a map in the Play fields and leaves the Seed setting as the player chose it: with Random the seed
 * shows read-only and Start still picks a new one.
 */
export function showRecipeInMenu(recipe:MapRecipe):void{
  setLayoutChoice(recipe.layout);
  (el('campaignAlgorithm') as HTMLSelectElement).value=recipe.algorithm;
  // An older recipe's Tiny density is the Tiny size now.
  (el('campaignSize') as HTMLSelectElement).value=recipe.size??(recipe.density==='tiny'?'tiny':'standard');
  (el('campaignDensity') as HTMLSelectElement).value=recipe.density==='tiny'?'sparse':recipe.density;
  (el('campaignSeed') as HTMLInputElement).value=String(recipe.seed);
  syncCampaignSeedControls();
  syncMoreOptionsSummary();
}

/** Fills the Play fields with a recipe to start from, seed included: Seed becomes Custom. */
export function applyRecipeToMenu(recipe:MapRecipe):void{
  (el('campaignSeedSource') as HTMLSelectElement).value='custom';
  showRecipeInMenu(recipe);
}

export function currentMenuRecipe():MapRecipe{
  const layoutRaw=layoutChoice();
  const algorithmRaw=(el('campaignAlgorithm') as HTMLSelectElement).value;
  const densityRaw=(el('campaignDensity') as HTMLSelectElement).value;
  if(!isCampaignLayout(layoutRaw))throw new Error(t('menu.error.layout'));
  if(!isMapAlgorithm(algorithmRaw))throw new Error(t('menu.error.generator'));
  if(!isCityDensity(densityRaw))throw new Error(t('menu.error.density'));
  const seed=parseCampaignSeed((el('campaignSeed') as HTMLInputElement).value);
  if(seed===null)throw new Error(t('menu.error.seed',{max:'4294967295'}));
  const sizeRaw=(el('campaignSize') as HTMLSelectElement).value;
  return mapRecipeFromCampaign({layout:layoutRaw,seed,algorithm:algorithmRaw,density:densityRaw,size:isMapSize(sizeRaw)?sizeRaw:'standard'});
}

/** Where the game in progress is kept when a new campaign starts. */
export type CurrentGameKeep='server'|'device'|'saved'|'undo';

/**
 * The sentence after "Current game:" in the Game menu. It says what is true today:
 * a live match stays on the server, a match started beside a local game leaves that game on the device,
 * a local game past round 1 moves to Saved games, and a round-1 game is only held by Undo until the first order.
 */
export function currentGameNote(round:number,keep:CurrentGameKeep):string{
  if(keep==='server')return t('menu.currentGame.server',{round});
  if(keep==='device')return t('menu.currentGame.device',{round});
  if(keep==='saved')return t('menu.currentGame.saved',{round});
  return t('menu.currentGame.undo',{round});
}

/**
 * The Game menu's language setting: shows the stored choice, notes a preview translation, and on a
 * change stores the new choice and reloads, since the page is translated once as it loads.
 * `reload` and `notSaved` are passed in so tests can drive it without a real page load.
 */
export function initLanguageMenu(reload:()=>void,notSaved:(message:string)=>void):void{
  const select=el('interfaceLanguage') as HTMLSelectElement;
  select.value=storedLocaleChoice();
  el('languagePreview').hidden=!PREVIEW_LOCALES.has(uiLocale());
  select.addEventListener('change',()=>{
    if(storeLocaleChoice(select.value as LocaleChoice))reload();
    else {select.value=storedLocaleChoice();notSaved(t('notice.languageNotSaved'));}
  });
}

/** The Game menu's tabs, first to last. Lab is last so that showing it moves no other tab. */
export const GAME_TABS=['Play','Saved','Settings','Lab'] as const;
export type GameTab=typeof GAME_TABS[number];

/** Shows one tab's panel and marks its tab selected; the others are hidden and leave the Tab order. */
export function showGameTab(tab:GameTab,focus=false):void{
  for(const name of GAME_TABS){
    const button=el(`gameTab${name}`) as HTMLButtonElement;
    const selected=name===tab;
    button.setAttribute('aria-selected',String(selected));
    button.tabIndex=selected?0:-1;
    el(`gamePanel${name}`).hidden=!selected;
    if(selected&&focus)button.focus();
  }
}

/** The tabs a player can reach now: Lab only while lab tools are on. */
function reachableTabs():GameTab[]{
  return GAME_TABS.filter(name=>!(el(`gameTab${name}`) as HTMLButtonElement).hidden);
}

/** Click selects a tab; arrow keys, Home and End move between tabs and select them (WAI-ARIA tabs). */
export function initGameTabs():void{
  const list=document.querySelector<HTMLElement>('.game-tabs')!;
  for(const name of GAME_TABS)el(`gameTab${name}`).addEventListener('click',()=>showGameTab(name));
  list.addEventListener('keydown',event=>{
    const tabs=reachableTabs();
    const current=tabs.findIndex(name=>el(`gameTab${name}`)===document.activeElement);
    if(current<0)return;
    const last=tabs.length-1;
    const next=event.key==='ArrowRight'?(current===last?0:current+1)
      :event.key==='ArrowLeft'?(current===0?last:current-1)
      :event.key==='Home'?0:event.key==='End'?last:-1;
    if(next<0)return;
    event.preventDefault();
    showGameTab(tabs[next]!,true);
  });
}

/** Stored as 'on' while lab tools are shown; absent means off. */
export const LAB_TOOLS_KEY='empirata.labTools';

/** Whether lab tools are on. Storage that cannot be read counts as off. */
export function labToolsOn(storage:Pick<Storage,'getItem'>|null=globalThis.localStorage??null):boolean{
  try{return storage?.getItem(LAB_TOOLS_KEY)==='on';}catch{return false;}
}

/** Remembers the choice. Returns false when storage refuses it; the choice then lasts until the page reloads. */
export function storeLabTools(on:boolean,storage:Pick<Storage,'setItem'|'removeItem'>|null=globalThis.localStorage??null):boolean{
  try{
    if(!storage)return false;
    if(on)storage.setItem(LAB_TOOLS_KEY,'on');else storage.removeItem(LAB_TOOLS_KEY);
    return true;
  }catch{return false;}
}

/** Shows or hides the Lab tab. Hiding it while it is open returns to Settings, where the switch is. */
function applyLabTools(on:boolean):void{
  (el('gameTabLab') as HTMLButtonElement).hidden=!on;
  (el('showLabTools') as HTMLInputElement).checked=on;
  if(!on&&!el('gamePanelLab').hidden)showGameTab('Settings');
}

/** The Show lab tools switch in Settings. `notSaved` reports a choice storage refused. */
export function initLabTools(notSaved:(message:string)=>void):void{
  applyLabTools(labToolsOn());
  const input=el('showLabTools') as HTMLInputElement;
  input.addEventListener('change',()=>{
    applyLabTools(input.checked);
    if(!storeLabTools(input.checked))notSaved(t('notice.labToolsNotSaved'));
  });
}

export const WELCOMED_KEY='empirata.welcomed';

/**
 * Whether this is a first visit, when the Game menu opens on Play by itself: there is no game on this device
 * and the menu has not opened this way before. Storage that cannot be read counts as visited, so a browser
 * that keeps nothing does not get the menu on every load.
 */
export function firstVisit(hasGame:boolean,storage:Pick<Storage,'getItem'>|null=globalThis.localStorage??null):boolean{
  if(hasGame||!storage)return false;
  try{return storage.getItem(WELCOMED_KEY)===null;}catch{return false;}
}

/** Remembers that the first-visit menu has opened. */
export function storeWelcomed(storage:Pick<Storage,'setItem'>|null=globalThis.localStorage??null):void{
  try{storage?.setItem(WELCOMED_KEY,'1');}catch{/* the menu may open again on the next first load */}
}
