import {STATS,type FightRecord} from '../engine/index.js';

/** One picture of a replayed attack: what strength each side has left, and who has just been hit. */
export type ReplayFrame={attacker:number;defender:number|null;struck:'attacker'|'defender'|null;done:boolean};

/** An attack as pictures (manual p. 37, Combat Report): before it, each hit in order, and the outcome. */
export function replayFrames(fight:FightRecord):ReplayFrame[] {
  let attacker=STATS[fight.attacker.kind].hitPoints-fight.attacker.damage;
  let defender=fight.defender?STATS[fight.defender.kind].hitPoints-fight.defender.damage:null;
  const frames:ReplayFrame[]=[{attacker,defender,struck:null,done:false}];
  for(const hit of fight.hits){
    if(hit==='a'&&defender!==null)defender=Math.max(0,defender-STATS[fight.attacker.kind].hitDamage);
    if(hit==='d'&&fight.defender)attacker=Math.max(0,attacker-STATS[fight.defender.kind].hitDamage);
    frames.push({attacker,defender,struck:hit==='a'?'defender':'attacker',done:false});
  }
  frames.push({attacker:fight.attackerWon?attacker:0,defender,struck:null,done:true});
  return frames;
}
