import test from 'node:test';
import assert from 'node:assert/strict';
import {
  exportSave,
  gameOutcome,
  importSave,
  livingFactions,
  makeCampaignMap,
  makeRulesLab,
  playRedOpponent,
  respondClassicResign,
  shouldOfferClassicResign,
  classicResignCityTally,
} from '../dist/engine/index.js';
import {reportOf} from './report-match.mjs';
/** Any report about the computer's offer to resign. */
const resignation = reportOf(['resign.offered', 'resign.accepted', 'resign.announced', 'resign.declined']);

function classicCvC(round, redCities) {
  const g = makeRulesLab();
  g.round = round;
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.players = g.players.filter(p => p.id === 'blue' || p.id === 'red');
  g.active = 'red';
  let i = 0;
  for (const c of g.cities) {
    if (c.owner === 'red') {
      if (i >= redCities) c.owner = 'blue';
      i++;
    }
  }
  // Neutral cities count toward the computer's resign tally (0xDF58); keep them out of the base fixture.
  for (const c of g.cities) if (c.owner === null) c.owner = 'blue';
  return g;
}

test('shouldOfferClassicResign never applies to computer-vs-computer spectators', () => {
  const g = makeCampaignMap('continents', 17, 'ai-vs-ai', false, { algorithm: 'organic-v1', density: 'sparse' });
  g.round = 200;
  for (const c of g.cities) c.owner = 'blue';
  assert.equal(shouldOfferClassicResign(g, 'red'), false);
});

test('shouldOfferClassicResign enforces ALG-AI-004 threshold table', () => {
  assert.equal(shouldOfferClassicResign(classicCvC(50, 0), 'red'), false);
  const dominant = classicCvC(101, 0);
  for (const c of dominant.cities) c.owner = 'red';
  dominant.cities[0].owner = 'blue';
  dominant.cities[1].owner = 'blue';
  assert.equal(shouldOfferClassicResign(dominant, 'red'), false);
  const offer = classicCvC(101, 0);
  assert.equal(shouldOfferClassicResign(offer, 'red'), true);
  offer.classicResignOffered = { red: true };
  assert.equal(shouldOfferClassicResign(offer, 'red'), false);
});

test('ALG-AI-004 offers only after round 100, not on it', () => {
  assert.equal(shouldOfferClassicResign(classicCvC(100, 0), 'red'), false);
  assert.equal(shouldOfferClassicResign(classicCvC(101, 0), 'red'), true);
});

test('ALG-AI-004 offers only under the classic DOS policy', () => {
  const modern = classicCvC(101, 0);
  modern.aiPolicy = { kind: 'modern' };
  assert.equal(shouldOfferClassicResign(modern, 'red'), false);
});

test('ALG-AI-004 offers only with exactly one human player', () => {
  const g = classicCvC(101, 0);
  g.players.push({ id: 'green', label: 'Green', productionEfficiency: 50, combatEfficiency: 50 });
  assert.equal(shouldOfferClassicResign(g, 'red'), false);
});

test('ALG-AI-004 offers only when two sides are left', () => {
  const g = classicCvC(101, 0);
  const blueArmy = g.units.find(u => u.owner === 'blue' && u.kind === 'army' && !u.aboard);
  g.units.push({ ...structuredClone(blueArmy), id: 'green-army', owner: 'green' });
  assert.equal(livingFactions(g).length, 3);
  assert.equal(shouldOfferClassicResign(g, 'red'), false);
});

test('Classic turn emits one resign notice and persists classicResignOffered', () => {
  const g = classicCvC(101, 0);
  const next = playRedOpponent(g);
  assert.equal(next.classicResignOffered?.red, true);
  assert.ok(next.events.some(e => e.recipient === 'blue' && resignation(e)));
  assert.deepEqual(next.classicResignPending, { computer: 'red', human: 'blue', round: next.round });
  const again = playRedOpponent(next);
  assert.equal(again.events.filter(resignation).length, next.events.filter(resignation).length);
  assert.deepEqual(importSave(exportSave(next)).classicResignOffered, { red: true });
  assert.deepEqual(importSave(exportSave(next)).classicResignPending, next.classicResignPending);
});

test('respondClassicResign accept transfers cities and clears units', () => {
  const g = playRedOpponent(classicCvC(101, 0));
  const accepted = respondClassicResign(g, true);
  assert.equal(accepted.classicResignPending, undefined);
  assert.ok(accepted.cities.every(c => c.owner !== 'red'));
  assert.equal(accepted.units.filter(u => u.owner === 'red').length, 0);
});

test('respondClassicResign accept eliminates computer from living factions and finishes the game', () => {
  const g = playRedOpponent(classicCvC(101, 0));
  const accepted = respondClassicResign(g, true);
  assert.deepEqual(livingFactions(accepted), ['blue']);
  assert.deepEqual(gameOutcome(accepted), { state: 'finished', winner: 'blue', eliminated: ['red'] });
});

test('respondClassicResign decline keeps computer in play', () => {
  const base = classicCvC(101, 1);
  assert.ok(shouldOfferClassicResign(base, 'red'));
  const g = playRedOpponent(base);
  const declined = respondClassicResign(g, false);
  assert.equal(declined.classicResignPending, undefined);
  assert.ok(declined.cities.some(c => c.owner === 'red'));
  assert.ok(declined.units.some(u => u.owner === 'red'));
});
test('ALG-AI-004 resign tally counts neutral cities against floor(cities / 4)', () => {
  const g = classicCvC(101, 0);
  const threshold = g.cities.length >> 2;
  assert.ok(threshold >= 2);
  // Computer cities + neutral cities one below the threshold: offer.
  g.cities[0].owner = 'red';
  for (let i = 1; i < threshold - 1; i++) g.cities[i].owner = null;
  assert.deepEqual(classicResignCityTally(g, 'red'), { tally: threshold - 1, threshold });
  assert.equal(shouldOfferClassicResign(g, 'red'), true);
  // One more neutral city reaches the threshold: no offer, although red alone is far below a quarter.
  g.cities[threshold - 1].owner = null;
  assert.deepEqual(classicResignCityTally(g, 'red'), { tally: threshold, threshold });
  assert.equal(shouldOfferClassicResign(g, 'red'), false);
});
