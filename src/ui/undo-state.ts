import {knowledgeRevealed} from '../engine/index.js';
import type {Game} from '../engine/index.js';

/** Why the Undo history was emptied by the last action, if it was (rev 7 plan 4.1). */
export type UndoCleared='combat'|'reveal'|null;

/**
 * Combat (an RNG draw) and scouting are final: what they showed cannot be taken back.
 * `drawsBefore` is `before.rng.draws`, read before the action ran.
 */
export function undoClearedBy(before:Game,after:Game,drawsBefore:number):UndoCleared {
  if(after.rng.draws!==drawsBefore)return 'combat';
  const mover=before.active;
  return knowledgeRevealed(before.knowledge[mover],after.knowledge[mover],mover)?'reveal':null;
}

const UNDO_UNAVAILABLE_REASON:Record<'combat'|'reveal'|'none',string>={
  reveal:': the last action showed something new',
  combat:': combat is final',
  none:': nothing to undo',
};

/**
 * The Undo button's accessible name. During the End turn grace period it undoes End turn;
 * otherwise it names the next undo, or says why there is none.
 */
export function undoButtonLabel(state:{graceActive:boolean;nextLabel:string|null;stackDepth:number;cleared:UndoCleared}):string {
  if(state.graceActive)return 'Undo end turn';
  if(state.nextLabel!==null)return state.stackDepth>0?`Undo ${state.nextLabel}`:'Undo: restore the previous game';
  return `Undo unavailable${UNDO_UNAVAILABLE_REASON[state.cleared??'none']}`;
}
