import type {AiPolicy,MapRecipe} from '../engine/index.js';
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
  if(!isCampaignLayout(layoutRaw))throw new Error('Choose a valid layout.');
  if(!isMapAlgorithm(algorithmRaw))throw new Error('Choose a valid generator.');
  if(!isCityDensity(densityRaw))throw new Error('Choose a valid city density.');
  const seed=parseCampaignSeed((el('campaignSeed') as HTMLInputElement).value);
  if(seed===null)throw new Error('Enter a positive integer seed between 1 and 4294967295.');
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
  if(keep==='server')return `Round ${round} of this match stays on the server. Starting a new campaign does not delete it. Leave match shows the link that returns to it.`;
  if(keep==='device')return `Round ${round} stays on this device. Starting a new campaign does not delete it. Leave match returns to it.`;
  if(keep==='saved')return `Round ${round} stays in Saved games. Starting a new campaign does not delete it.`;
  return `Round ${round} is not kept in Saved games. Undo restores it until you give your first order.`;
}
