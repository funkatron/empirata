import {STATS,combatHitThreshold,type UnitType} from '../engine/index.js';

/** Draws are 15-bit (0..32767); the engine compares `value % m` (see `resolveCombat`, `resolveCityAssault`). */
const DRAWS=32768;
function countBelow(limit:number,m:number):number {
  // How many v in 0..32767 have v % m < limit.
  const l=Math.max(0,Math.min(m,limit));
  const full=Math.floor(DRAWS/m),rest=DRAWS%m;
  return full*l+Math.min(rest,l);
}

/** Chance that one exchange is a hit by the attacker: `threshold > value % 200`. */
export function attackerHitChance(threshold:number):number {
  return countBelow(threshold,200)/DRAWS;
}

/** Chance the attacker lands `need` hits before the defender lands `against`. */
export function winChance(p:number,need:number,against:number):number {
  if(need<=0)return 1;
  if(against<=0)return 0;
  const q=1-p;
  let total=0,coef=1;
  for(let k=0;k<against;k++){
    // C(need-1+k, k)
    if(k>0)coef=coef*(need-1+k)/k;
    total+=coef*p**need*q**k;
  }
  return Math.min(1,Math.max(0,total));
}

export type OddsBand='Likely'|'Even'|'Unlikely';
/** Even covers 40–60 %; the bands are words so the card does not promise a precise figure. */
export function oddsBand(win:number):OddsBand {
  return win>=.6?'Likely':win<=.4?'Unlikely':'Even';
}

export interface Side {kind:UnitType;damage:number;efficiency:number}
export interface UnitOdds {win:number;band:OddsBand;yours:{strength:number;of:number;hitsFor:number};theirs:{strength:number;of:number;hitsFor:number}}

/** Odds for a unit against a unit, from the same rules as `resolveCombat`. */
export function unitOdds(attacker:Side,defender:Side):UnitOdds {
  const a=STATS[attacker.kind],d=STATS[defender.kind];
  const threshold=combatHitThreshold(attacker.kind,defender.kind,attacker.efficiency,defender.efficiency);
  const aLeft=Math.max(0,a.hitPoints-attacker.damage),dLeft=Math.max(0,d.hitPoints-defender.damage);
  const win=winChance(attackerHitChance(threshold),Math.ceil(dLeft/a.hitDamage),Math.ceil(aLeft/d.hitDamage));
  return {win,band:oddsBand(win),yours:{strength:aLeft,of:a.hitPoints,hitsFor:a.hitDamage},theirs:{strength:dLeft,of:d.hitPoints,hitsFor:d.hitDamage}};
}

/** An army takes a city when `efficiency >= value % 100` (`resolveCityAssault`). */
export function cityOdds(efficiency:number):{win:number;band:OddsBand} {
  const win=countBelow(Math.floor(efficiency)+1,100)/DRAWS;
  return {win,band:oddsBand(win)};
}
