import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceLabRound, gameOutcome, makeCampaignMap, sideStats} from '../dist/engine/index.js';

// Organic Islands seed 7: Blue's home used to be the only city on a 51-square island, and the classic computer
// built 29 armies and no transport in 160 rounds. With a neutral city on each home's land both sides expand.
test('on Organic Islands seed 7 both classic computers capture a city within 160 rounds', () => {
  let game = makeCampaignMap('islands', 7, 'ai-vs-ai', false,
    {algorithm: 'organic-v1', density: 'sparse', aiPolicy: {kind: 'classic-dos', grade: 2}});
  while (game.round < 160 && gameOutcome(game).state !== 'finished') game = advanceLabRound(game);
  for (const side of ['blue', 'red']) assert.ok(sideStats(game, side).citiesCaptured > 0, side);
});
