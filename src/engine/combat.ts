/**
 * Interstel 2.05 manual-based combat resolution.
 *
 * Verified by the Interstel IBM PC 2.05 manual, "Setting the efficiency ratings"
 * and "Combat": at ordinary 50% combat efficiency each combat hit is equally
 * likely to be delivered by either side. Combat efficiencies weight those
 * chances; hit strength is determined solely by unit type. Cities are captured
 * using the attacking faction's combat efficiency (50% in the default mode).
 *
 * The Interstel DOS 2.05C RNG recurrence has been recovered and is now used.
 * Exact original seeding and RNG call ordering remain unverified; outcomes
 * are deterministic for an Empirata seed, but DOS turn-for-turn parity is not claimed.
 */
import type {Game} from './types.js';
import {nextRandom15} from './rng.js';
import {STATS} from './units.js';
import {adjudicateCombat,adjudicateCityCapture,type HitBy} from './adjudication.js';
import {dosAiCombatFactor} from './ai/classic-grades.js';
import {resolveAiPolicy} from './ai/policy.js';

function baseCombatEfficiency(game:Game, owner:string):number {
  const p=game.players.find(x=>x.id===owner);
  if(!p||!Number.isFinite(p.combatEfficiency)||p.combatEfficiency<0||p.combatEfficiency>100){
    throw new Error('Combat efficiency must be between 0 and 100.');
  }
  return p.combatEfficiency;
}

/** ALG-AI-003 `0xDE40`: classic DOS scales efficiency by grade factor 4 or 5. */
export function combatEfficiency(game:Game, owner:string):number {
  const base=baseCombatEfficiency(game, owner);
  const policy=resolveAiPolicy(game);
  if(policy.kind!=='classic-dos') return base;
  return base*dosAiCombatFactor(policy.grade)/5;
}

/** DOS ALG-002: per-hit effective combat efficiencies, including integer SAR half-factors. */
export function combatHitThreshold(
  attackerKind: keyof typeof STATS, defenderKind: keyof typeof STATS,
  attackerEfficiency: number, defenderEfficiency: number
): number {
  let atk = attackerEfficiency, def = defenderEfficiency;
  if (STATS[attackerKind].domain === 'sea' && defenderKind === 'army') def >>= 1;
  if (attackerKind === 'transport' || attackerKind === 'carrier') atk >>= 1;
  if (defenderKind === 'transport' || defenderKind === 'submarine') def >>= 1;
  return atk - def + 100;
}

/** Resolve a one-against-one fight using the recovered DOS %200 hit threshold. */
export function resolveCombat(game:Game, attackerId:string, defenderId:string,mutable=false):Game {
  const attacker=game.units.find(u=>u.id===attackerId);
  const defender=game.units.find(u=>u.id===defenderId);
  if(!attacker||!defender)throw new Error('Both combatants must exist.');
  const attackRating=combatEfficiency(game,attacker.owner);
  const defendRating=combatEfficiency(game,defender.owner);
  const threshold=combatHitThreshold(attacker.kind,defender.kind,attackRating,defendRating);
  let attackDamage=attacker.damage,defendDamage=defender.damage;
  let random=game.rng;
  const hits:HitBy[]=[];
  // Every hit inflicts >=1 damage, so a legal fight should finish in <=24 hits;
  // this is a safety bound against corrupt saves, not a gameplay limitation.
  for(let i=0;i<100;i++){
    const {next,value}=nextRandom15(random);random=next;
    const by:HitBy=threshold>value%200?'attacker':'defender';
    hits.push(by);
    if(by==='attacker')defendDamage+=STATS[attacker.kind].hitDamage;
    else attackDamage+=STATS[defender.kind].hitDamage;
    if(defendDamage>=STATS[defender.kind].hitPoints||attackDamage>=STATS[attacker.kind].hitPoints)break;
  }
  if(attackDamage<STATS[attacker.kind].hitPoints&&defendDamage<STATS[defender.kind].hitPoints){
    throw new Error('Combat exceeded the safety limit.');
  }
  const result=adjudicateCombat(game,{attackerId,defenderId,hits},mutable);
  result.rng=random;
  return result;
}

/**
 * One city conquest roll per army assault (ALG-004, `0x19561`).
 * The stored combat-efficiency word is compared with `rand() % 100`.
 * Capture when the word is greater than or equal to that remainder.
 * The grade factor in `0xDE40` is not applied. A defeated army is lost.
 */
export function resolveCityAssault(game:Game, armyId:string, cityId:string,mutable=false):Game {
  const army=game.units.find(u=>u.id===armyId);
  if(!army)throw new Error('Attacking army does not exist.');
  const efficiency=baseCombatEfficiency(game,army.owner);
  const draw=nextRandom15(game.rng);
  let outcome:'captured'|'repelled'='repelled';
  if(efficiency>=draw.value%100) outcome='captured';
  const result=adjudicateCityCapture(game,{armyId,cityId,outcome},mutable);
  result.rng=draw.next;
  return result;
}
