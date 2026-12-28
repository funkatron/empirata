// Shared golden-parity runner (not a test file itself).
//
// Performance work must not change gameplay: the same seed and rounds must give the
// same save bytes and the same number of RNG draws (docs/PERFORMANCE_AI_INTEGRATION.md).
// If a PR changes gameplay on purpose, update GOLDEN below in that PR and say why.
import { createHash } from 'node:crypto';
import * as engine from '../dist/engine/index.js';
import { makeCampaign } from '../scripts/campaign-maps.mjs';

export const ROUNDS = 150;
export const SEED = 17;

const POLICIES = {
  classic: { kind: 'classic-dos', grade: 1 },
  modern: { kind: 'modern-experimental' },
};

/** First 16 hex digits of SHA-256(exportSave) and rng.draws after ROUNDS rounds (v0.6.20). */
export const GOLDEN = {
  classic: {
    // v0.7.3: classic army activation (0x1F238 / 0x1F454 / 0x1F376) replaces the
    // BFS-to-any-hostile-city step; one rand per city task and wander heading.
    // v0.7.6: army boarding 0x1F6AA and loaded-transport reissue 0x1D114 each draw rands.
    // v0.7.7: 0x3E7C releases a boarding sentry when the transport is gone (extra
    // reissue draws) and 0x1E901 clears nearby explore orders when a foreign city
    // is first charted. Islands seed 17 keeps the same draw count; the save hash
    // still moves because claim and sail-order fields are stored.
    // v0.7.8: ship contact masks (0x4A2A) were checked on these two seeds. No
    // adjacent masked enemy changed a step, so the hash and draw count stay.
    // v0.7.9: grade-1 warship escort (0x1DD44) draws only when a destroyer,
    // submarine, cruiser, or battleship is reissued. Neither seed builds one
    // in 150 rounds, so the hash and draw count stay.
    // v0.7.10: a sighted enemy ship (classes 2–7) is stored on the save.
    // These seeds never sight one, and no warship is reissued, so the hash
    // and draw count stay. Modern games do not write the list.
    // v0.7.11: order 8 pins a repair city once a ship is at half HP. These
    // seeds never do that, so the hash and draw count stay.
    // v0.7.12: 0x1D6AA runs only on grade 2. These games are grade 1, so the
    // hash and draw count stay.
    // v0.7.13: a grade-1 carrier probes n=10 around a fighter city. Continents
    // never reaches that probe. Islands uses one fewer draw.
    // v0.7.14: a reissued fighter draws for homing (and a full tank draws
    // rand()%3). Continents uses 322 more draws. Islands uses 9 more.
    // v0.7.15: a warship whose hunt misses draws rand()%2 before it escorts.
    // Continents uses 25 more draws. Islands uses 4 more.
    // v0.7.16: a city stays unknown until its tally word is set, so ships
    // stop sailing to the player's own cities and a recaptured city can
    // reset nearby explore orders. Continents uses 14427 fewer draws.
    // Islands uses 493 more.
    // v0.7.17: a loaded transport that misses both targets draws a wander
    // heading (`0x1D16C`) and then the order-3 tick. These seeds always
    // find a city or an uncharted cell first, so the hash and draw count stay.
    // v0.7.18: a sighted enemy army is stored on the save. These seeds never
    // sight one, so the hash and draw count stay. Modern games do not write
    // the list.
    // v0.7.19: a carrier leaves its station unless a charted city is within 6.
    // These seeds do not park a carrier on that hold, so the hash and draw
    // count stay.
    // v0.7.20: an army that claimed a transport steps toward it, and drops
    // the wait when the land path fails. Continents uses 3679 more draws.
    // Islands uses 465 more.
    // v0.7.21: an empty transport searches for an inland army city and
    // otherwise rolls a fresh heading every activation. Continents uses
    // 3907 more draws. Islands uses 159 fewer.
    // v0.7.22: a failed land path toward a waiting transport takes the
    // 09C4 fallback step. Continents uses 1317 fewer draws. Islands uses
    // 128 more.
    // v0.7.26: a full tank can fly to a remembered army. These seeds keep
    // the same hash and draw count.
    // v0.7.27: an army standing on a transport drops the boarding wait.
    // Continents stays. Islands uses 151 fewer draws.
    // v0.7.28: a ship with a heading takes an uncharted two-step probe
    // before contact. Continents uses 1299 fewer draws. Islands uses 4 fewer.
    // v0.7.29: a loaded transport ranks cities by sea path length. These
    // seeds keep the same hash and draw count.
    // v0.7.30: an embarked army runs the class-3 chain and can step ashore.
    // Continents uses 1729 fewer draws. Islands uses 90 more.
    // v0.7.31: a grade 2 ship checks neighbor masks before the probe.
    // These seeds stay on grade 1, so the hash and draw count are unchanged.
    // v0.7.32: a city assault captures when combat efficiency is at least
    // rand % 100, without the grade factor. Continents uses 11218 more
    // draws. Islands uses 4 more.
    // v0.7.33: a fighter that moves or stays on a foreign city is removed.
    // These seeds keep the same hash and draw count.
    // v0.7.34: a launch onto a foreign city removes the fighter. These seeds
    // keep the same hash and draw count.
    // v0.7.35: classic AI charges unused fighter moves when an activation ends.
    // Continents uses 527 more draws. Islands hash changes; draw count is unchanged.
    // v0.7.37: each unit stores its DOS slot. These seeds keep the same draw count.
    // v0.7.38: a classic activation repeats the chosen step while move points
    // remain. Continents uses 653 more draws. Islands uses 130 more.
    // v0.7.39: a stay with move points left is activated once more. Continents
    // uses 8312 more draws. Islands uses 222 more.
    // v0.7.40: each successful step calls the order tick again. Continents
    // uses 6754 fewer draws. Islands uses 1030 more.
    // v0.7.41: every movement scan starts at rand() % high water. Continents
    // uses 700 more draws. Islands uses 385 fewer.
    // v0.7.58: standing-order movement reports name the unit (`u1 (Blue 1st …): no safe
    // route; …`) instead of a bare id. Report text only: the draw counts stay, and
    // turning those messages back into the old form restores the previous hashes
    // (2a1a2b13ecb11d8a, cab476351b6aa99c).
    // v0.8.11: each report also stores its message code and arguments (localization).
    // Report data only: the draw counts stay, and removing `code`/`args` from the
    // events restores the previous hashes exactly, so every English message is unchanged
    // (14514723ab385645, 0ee5199b46785542).
    // v0.12.9: the save also stores match statistics (`stats`). Counters only: the draw
    // counts stay, and removing `stats` restores the previous hashes exactly
    // (2d65896d01e8c6f4, 6ef8e9dd02cd0e3b).
    // v0.12.10: statistics also store one history point per round (`stats.history`).
    // Counters only: the draw counts stay, and removing `history` restores the previous
    // hashes exactly (fef4c883defa6a88, 9673f8c33d663282).
    // v0.12.25: the DOS path searches reach the goal square whatever its glyph (0x1B01A,
    // 0x1AD18), so an army walks onto its transport and a city task can name an enemy
    // city. An empty transport drops a boarding claim on its own army's square (0x4418)
    // and draws a fresh heading. A transport no longer puts its army ashore; the army
    // leaves on its own class-3 chain. Continents uses 3867 more draws. Islands uses 56 more.
    // v0.12.26: the computer's 006C and 014A searches read the real DOS tables
    // (DS:2B3E and the masks at DS:0618) on the chart glyph alone, so uncharted
    // squares pass and grade-1 ships pass their own ships. Continents uses 670
    // more draws. Islands uses 8 more.
    // v0.12.27: city production follows the traced 0x3490 tree. Cities decide only after
    // a unit, start a fresh decision from an army, and count producing cities (1810)
    // rather than living units. Continents uses 13072 fewer draws (it ends sooner).
    // Islands uses 7749 more.
    // v0.12.29: each turn 0x30EB sets every nonzero city tally back to 1 (0x31A4 loop) before
    // the standing scan adds live commitments. Same draws and moves on both seeds; only the
    // stored tallies differ (they never neared the cap in 150 rounds).
    // v0.12.29: a wandering fighter at or below its fuel threshold (10, or 14 when homed)
    // returns status 1 from 0x3F64 and is tasked again, so it heads for an own city.
    // Continents uses 52 more draws. Islands uses 1950 more.
    // v0.12.30: the computer's one-step probes (0x4C52, wander 0x4542, explore 0x485E,
    // 09C4) use the game's own move test 12C2:099C on the true map, and grade 2 adds the
    // ship danger probe 0x4B52. Continents uses 2963 more draws. Islands uses 466 fewer.
    // v0.13.21: golden parity moved from Ellipse to Organic maps (seed 17). A map change, not a
    // rule change: on the Ellipse maps the same engine still gives the previous values
    // (bfec0afbbd04070f with 17648 draws, 44cfa1f0a0285eb0 with 11605).
    // v0.13.29: armies are named "Mechanized Infantry Division". Reports store unit names, so the
    // save hash moves; the draw counts stay, and with the old name put back in the save the
    // hashes are the v0.13.21 ones (5f6c585fcc891eff, a93bea45041c7856). A name change, not a
    // gameplay change.
    // v0.13.30: a unit entering its own port goes ashore instead of boarding, or being refused by, a ship docked
    // there (manual p. 26, 12C2:099C). Continents uses 200 fewer draws. Islands does not change.
    // v0.13.31: armies attack cities, armies and fighters from a transport (0x1F376, mask 0xC0). Continents uses 944
    // fewer draws. Islands parts from v0.13.30 at round 131 and ends on the same draw count by chance.
    // v0.13.39: match statistics also count losses and kills by unit type (`stats.byType`), for the war report.
    // Counters only: the draw counts stay, and removing `byType` restores the previous hashes
    // (a9fb9e7c2ae96c3a, 98185079fecc1e64).
    // v0.13.43: neutral cities move where a map broke the manual's city rules (pp. 58, 63). Islands seed 17 changes,
    // Continents seed 17 does not. A map change, not a rule change.
    continents: { hash: '92ef29c4cbcf90c1', draws: 19424 },
    islands: { hash: 'cc75da128bee7e17', draws: 11810 },
  },
  modern: {
    // v0.7.32: the same shared conquest roll. Continents uses 2 more draws.
    // Islands uses 7 fewer.
    // v0.7.33: a foreign-city fighter is removed. These seeds keep the
    // same hash and draw count.
    // v0.7.34: a launch onto a foreign city removes the fighter. These seeds
    // keep the same hash and draw count.
    // v0.7.37: each unit stores its DOS slot. These seeds keep the same draw count.
    // v0.7.42: a ship that ends the phase in port repairs once. Draw counts stay.
    // v0.8.11: each report also stores its message code and arguments (localization).
    // Report data only: the draw counts stay, and removing `code`/`args` from the
    // events restores the previous hashes exactly, so every English message is unchanged
    // (3e8ac0137bceae76, d354314fb91da348).
    // v0.12.9: the save also stores match statistics (`stats`). Counters only: the draw
    // counts stay, and removing `stats` restores the previous hashes exactly
    // (37572b191b3b34c5, ce3bc45c2b2d26ea).
    // v0.12.10: statistics also store one history point per round (`stats.history`).
    // Counters only: the draw counts stay, and removing `history` restores the previous
    // hashes exactly (a22040d587b41aa1, a21358410629c875).
    // v0.13.21: golden parity moved from Ellipse to Organic maps (seed 17). A map change, not a
    // rule change: on the Ellipse maps the same engine still gives the previous values
    // (246472f2c0ae7329 with 90 draws, 3833fcb56c28b16f with 22).
    // v0.13.29: the same name change as classic. Draw counts stay; with the old name put back
    // the hashes are the v0.13.21 ones (1e72281c5c35ec4e, d965788e6af467d6).
    // v0.13.36: a report of an attack keeps how the fight went (`fight`), for the replay. Report data only: the draw
    // counts stay, and removing `fight` from the events restores the previous hashes (3fd9842ff995022d,
    // 9abfd4fd689f128b). The classic pair does not change: its last 300 reports hold no attack between the sides.
    // v0.13.39: match statistics also count losses and kills by unit type (`stats.byType`), for the war report.
    // Counters only: the draw counts stay, and removing `byType` restores the previous hashes
    // (1b57f351bec339fc, 75f8d48fa508cfcc).
    continents: { hash: '97389bf5e8b960ab', draws: 50 },
    // v0.13.30: the same port rule as classic. Draw counts stay.
    // v0.13.43: the same map change as classic. The draw count stays by chance.
    islands: { hash: '4f1dcdf48c81a999', draws: 38 },
  },
};

export function runGolden(policy, layout) {
  let g = makeCampaign(engine, layout, SEED, { algorithm: 'organic-v1', aiPolicy: POLICIES[policy], density: 'standard' });
  for (let r = 0; r < ROUNDS; r++) g = engine.advanceLabRound(g);
  return {
    hash: createHash('sha256').update(engine.exportSave(g)).digest('hex').slice(0, 16),
    draws: g.rng.draws,
  };
}
