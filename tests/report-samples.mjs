// Every report code with sample arguments and the English it must render (not a test file).
import {cityRef,typeRef,unitRef} from '../dist/engine/reports.js';

const army=unitRef({id:'u1',owner:'blue',kind:'army'}),ship=unitRef({id:'u2',owner:'blue',kind:'transport'});
const fighter=unitRef({id:'u3',owner:'red',kind:'fighter'}),carrier=unitRef({id:'u4',owner:'red',kind:'carrier'});
const city=cityRef('c7');
const A='u1 (Blue 1st Mechanized Infantry Division)',T='u2 (BNS Zeilin (AP-2))',F='u3 (Red 3rd Fighter Squadron “Vipers”)',C='u4 (RNS Lexington (CV-4))';

/** The English every code must keep: these are the sentences the engine wrote before codes existed, with the army's
 *  name as it is since 0.13.29. */
export const ENGLISH=[
  ['lab.loaded',{},'Rules laboratory loaded. Manual-based combat and city assaults are active; cargo and autopilot orders are unfinished.'],
  ['lab.policy',{policy:'classic',grade:1},'Computer policy: Classic DOS · computer grade 1 (ALG-AI-003). Classic mode is staged; incompleteness is expected.'],
  ['lab.policy',{policy:'modern'},'Computer policy: Modern (experimental, frozen) (ALG-AI-003). Classic mode is staged; incompleteness is expected.'],
  ['lab.closeQuarters',{},'Close Quarters: select a blue unit, then an adjacent enemy or gold city. Combat and capture use the Interstel manual probabilities; Red responds during the next round using the same combat rules.'],
  ['lab.invasion',{},'AI Invasion demonstration: a loaded Red transport is approaching your Blue island outpost. End rounds to watch its naval approach and landing.'],
  ['lab.aiVsAi',{},'AI versus AI laboratory: both factions act automatically. Advance rounds to observe a deterministic skirmish.'],
  ['lab.cleanCampaign',{},'Clean computer campaign: one city each, no starting units. Production begins on each faction turn. Lab terrain; original DOS placement is not verified.'],
  ['lab.classicPass',{grade:2},'Classic DOS AI (grade 2): ALG-AI-002 production + ALG-AI-001 activation pass.'],
  ['production.set',{type:typeRef('battleship'),city},'Production set to Battleship at c7; previous progress discarded.'],
  ['production.completed',{city,type:typeRef('army'),unit:army},`c7 completed Army: ${A}.`],
  ['production.overpopulated',{},'The world is overpopulated. Production is temporarily halted.'],
  ['cargo.loaded',{cargo:army,ship},`${A} loaded aboard ${T}.`],
  ['cargo.ready',{ship,count:3},`${T}: 3 embarked units ready for individual landing orders.`],
  ['cargo.boarded',{army,ship,aboard:2,capacity:'6'},`${A} boarded ${T} (2/6).`],
  ['cargo.landed',{army,ship},`${A} landed from ${T}.`],
  ['cargo.lostOverCapacity',{cargo:army,ship},`${A} was lost when ${T} exceeded capacity.`],
  ['cargo.unloadedInPort',{cargo:army,city},`${A} unloaded in friendly port c7.`],
  ['fighter.landedAboard',{fighter,ship:carrier},`${F} landed aboard ${C} and refueled.`],
  ['fighter.launched',{fighter,carrier},`${F} launched from ${C}.`],
  ['fighter.noFuelAtLaunch',{fighter},`${F} ran out of fuel after launch.`],
  ['fighter.crashed',{unit:fighter},`${F} ran out of fuel and crashed.`],
  ['fighter.crashedAirborne',{unit:fighter},`${F} ran out of fuel while airborne and crashed.`],
  ['fighter.lostOverCity',{unit:fighter,city},`${F} was lost over c7.`],
  ['repair.done',{unit:carrier},`${C} repaired one damage point in port.`],
  ['order.escortUnavailable',{unit:army},`${A}: escort target unavailable.`],
  ['order.noRoute',{unit:army},`${A}: no safe route; standing order cleared.`],
  ['order.contact',{unit:army},`${A}: contact requires manual orders.`],
  ['order.interrupted',{unit:army},`${A}: route interrupted; standing order cleared.`],
  ['order.stoppedByUnit',{unit:army,enemy:fighter},`${A} stopped beside ${F}. It carries on when you end the turn.`],
  ['order.stoppedByCity',{unit:army,city},`${A} stopped beside c7. It carries on when you end the turn.`],
  ['order.stoppedForFuel',{unit:fighter,fuel:10},`${F} stopped with 10 fuel left. It flies on when you end the turn.`],
  ['order.woken',{unit:army,order:'sentry'},`${A}: sentry awakened by adjacent enemy contact.`],
  ['order.woken',{unit:army,order:'patrol'},`${A}: patrol interrupted by adjacent enemy contact.`],
  ['order.woken',{unit:army,order:'wait'},`${A}: wait order ended by adjacent enemy contact.`],
  ['combat.won',{winner:army,loser:fighter,advanced:true},`${A} defeated ${F} and advanced.`],
  ['combat.won',{winner:army,loser:fighter,advanced:false},`${A} defeated ${F}.`],
  ['combat.lost',{loser:fighter,winner:army},`${F} was destroyed in combat with ${A}.`],
  ['city.attackFailed',{army,city},`${A} was lost attacking c7.`],
  ['city.repelled',{city},'c7 repelled an attacking army.'],
  ['city.captured',{city,army},`c7 captured. ${A} joined its permanent garrison. Assign production.`],
  ['city.lost',{city},'c7 was captured by an enemy army.'],
  ['ai.objectivePaused',{ship,objective:city},`${T} paused stalled objective c7 for 12 rounds.`],
  ['ai.objectiveAssigned',{ship,objective:city},`${T} assigned city objective c7.`],
  ['ai.objectiveCleared',{ship},`${T} cleared its city objective.`],
  ['ai.assembling',{ship,objective:city},`${T} assembling for c7; wait limited to 12 rounds.`],
  ['ai.blocked',{ship,x:'12',y:'40'},`${T} blocked at (12, 40): no accessible adjacent sea or friendly port.`],
  ['resign.offered',{},'The computer wishes to resign! Accept or decline when prompted.'],
  ['resign.accepted',{cities:4,units:9},'You accepted the resignation. 4 cities and the remaining computer forces (9 units) are removed from play.'],
  ['resign.announced',{computer:'red',human:'blue'},'RED resigned; BLUE assumes their cities.'],
  ['resign.declined',{},'You declined the resignation. The computer will fight on.'],
];

