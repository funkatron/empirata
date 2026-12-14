import type {AiPolicy,MapRecipe} from '../engine/index.js';
import {t} from './text.js';
import {PREVIEW_LOCALES} from '../i18n/catalog.js';
import {storeLocaleChoice,storedLocaleChoice,uiLocale,type LocaleChoice} from './locale.js';
import {DEFAULT_AI_POLICY,isCampaignLayout,isCityDensity,isMapAlgorithm,mapRecipeFromCampaign,parseCampaignSeed} from '../engine/index.js';

type SeedSource='custom'|'random';
const el=(id:string)=>document.getElementById(id)!;

export function seedSource():SeedSource{
  return (el('campaignSeedSource') as HTMLSelectElement).value==='custom'?'custom':'random';
}

export function syncCampaignSeedControls():void{
  const seedInput=el('campaignSeed') as HTMLInputElement;
  seedInput.readOnly=seedSource()==='random';
}

export function syncCampaignClassicGrade():void{
  const classic=(el('campaignAiPolicy') as HTMLSelectElement).value==='classic-dos';
  (el('campaignClassicGrade') as HTMLSelectElement).disabled=!classic;
}

export function readCampaignAiPolicy():AiPolicy{
  const grade=Number((el('campaignClassicGrade') as HTMLSelectElement).value);
  if(grade===2)return {kind:'classic-dos',grade:2};
  return {kind:'classic-dos',grade:1};
}

export function applyAiPolicyToMenu(policy:AiPolicy|undefined):void{
  const resolved=policy??DEFAULT_AI_POLICY;
  (el('campaignAiPolicy') as HTMLSelectElement).value='classic-dos';
  const grade=resolved.kind==='classic-dos'?resolved.grade:1;
  (el('campaignClassicGrade') as HTMLSelectElement).value=String(grade);
  syncCampaignClassicGrade();
}

export function applyRecipeToMenu(recipe:MapRecipe):void{
  (el('campaignLayout') as HTMLSelectElement).value=recipe.layout;
  (el('campaignAlgorithm') as HTMLSelectElement).value=recipe.algorithm;
  (el('campaignDensity') as HTMLSelectElement).value=recipe.density;
  (el('campaignSeedSource') as HTMLSelectElement).value='custom';
  (el('campaignSeed') as HTMLInputElement).value=String(recipe.seed);
  syncCampaignSeedControls();
}

export function currentMenuRecipe():MapRecipe{
  const layoutRaw=(el('campaignLayout') as HTMLSelectElement).value;
  const algorithmRaw=(el('campaignAlgorithm') as HTMLSelectElement).value;
  const densityRaw=(el('campaignDensity') as HTMLSelectElement).value;
  if(!isCampaignLayout(layoutRaw))throw new Error(t('menu.error.layout'));
  if(!isMapAlgorithm(algorithmRaw))throw new Error(t('menu.error.generator'));
  if(!isCityDensity(densityRaw))throw new Error(t('menu.error.density'));
  const seed=parseCampaignSeed((el('campaignSeed') as HTMLInputElement).value);
  if(seed===null)throw new Error(t('menu.error.seed',{max:'4294967295'}));
  return mapRecipeFromCampaign({layout:layoutRaw,seed,algorithm:algorithmRaw,density:densityRaw});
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
