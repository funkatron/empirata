// Which sounds a change of game state calls for. Pure: no audio and no page, so it can be tested directly.
import {gameOutcome,type FactionId,type Game,type GameEvent} from '../engine/index.js';

/** Every sound the game can make. A recording can replace any of them by name (sound.ts). */
export const CUES=['combat','combatWon','combatLost','cityCaptured','cityLost','unitBuilt','turnStart','victory','defeat'] as const;
export type Cue=typeof CUES[number];

/** Most important first. When several things happen at once the listener hears the top few, in this order. */
const PRIORITY:readonly Cue[]=['victory','defeat','cityCaptured','cityLost','combatWon','combatLost','combat','unitBuilt','turnStart'];
/** No more than this many sounds for one change, so a busy turn stays readable. */
export const MAX_CUES_PER_CHANGE=3;

const OWN:Partial<Record<string,Cue>>={
  'combat.won':'combatWon','city.repelled':'combatWon',
  'combat.lost':'combatLost','city.attackFailed':'combatLost','cargo.lostOverCapacity':'combatLost','fighter.lostOverCity':'combatLost',
  'city.captured':'cityCaptured','city.lost':'cityLost','production.completed':'unitBuilt',
};
/** An observer hears each fight and each capture once, not once per side's report. */
const WATCHED:Partial<Record<string,Cue>>={'combat.won':'combat','city.captured':'cityCaptured','production.completed':'unitBuilt'};

/**
 * The sounds for going from `before` to `after`, most important first, each at most once.
 * `listener` is the side at the screen, or null for an observer of a computer vs computer game.
 * A listener hears only reports addressed to their own side, so sound tells them nothing the Reports panel does not.
 */
export function soundCues(before:Game,after:Game,listener:FactionId|null):Cue[] {
  const heard=new Set<Cue>();
  for(let index=after.events.length-1;index>=0;index--){
    const event=after.events[index]!;
    if(event.id<before.nextEventId)break;
    if(!event.code)continue;
    const cue=listener===null?WATCHED[event.code]:event.recipient===listener?OWN[event.code]:undefined;
    if(cue)heard.add(cue);
  }
  const outcome=gameOutcome(after);
  if(outcome.state==='finished'&&gameOutcome(before).state!=='finished')
    heard.add(listener===null||outcome.winner===listener?'victory':'defeat');
  else if(listener!==null&&before.active!==listener&&after.active===listener)heard.add('turnStart');
  return PRIORITY.filter(cue=>heard.has(cue)).slice(0,MAX_CUES_PER_CHANGE);
}

/** What a seat in a live match knows at one moment: its own side's recent reports, whether it is its turn, and how the match ended for it. */
export type SeatMoment={events:readonly GameEvent[];yourTurn:boolean;result?:'won'|'lost'|null};
/**
 * The sounds for a live match going from one server update to the next. The server sends a seat only its own
 * side's reports, so every new one is the listener's. `before` is null for the first update after opening or
 * rejoining a match, which is silent: nothing just happened.
 */
export function seatSoundCues(before:SeatMoment|null,after:SeatMoment):Cue[] {
  if(!before)return [];
  const seen=before.events.reduce((latest,event)=>Math.max(latest,event.id),-1);
  const heard=new Set<Cue>();
  for(const event of after.events){
    const cue=event.id>seen&&event.code?OWN[event.code]:undefined;
    if(cue)heard.add(cue);
  }
  if(after.result&&!before.result)heard.add(after.result==='won'?'victory':'defeat');
  if(!before.yourTurn&&after.yourTurn)heard.add('turnStart');
  return PRIORITY.filter(cue=>heard.has(cue)).slice(0,MAX_CUES_PER_CHANGE);
}
