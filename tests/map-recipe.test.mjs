import test from 'node:test';
import assert from 'node:assert/strict';
import {
  exportSave,
  formatMapSeedLine,
  importSave,
  makeCampaignMap,
  mapRecipeFromCampaign,
  parseCampaignSeed,
  parseMapRecipe,
  PLAY_ALGORITHM,
  playRecipe,
  randomCampaignSeed,
  serializeMapRecipe,
  wasEllipse,
} from '../dist/engine/index.js';

test('map recipe round-trips and rejects full saves', () => {
  const recipe = mapRecipeFromCampaign({
    layout: 'islands', seed: 384291, algorithm: 'organic-v1', density: 'standard',
  });
  const json = serializeMapRecipe(recipe);
  assert.deepEqual(parseMapRecipe(json), recipe);
  assert.match(formatMapSeedLine(recipe), /islands · organic-v1 · standard · seed 384291/);
  assert.throws(() => parseMapRecipe(JSON.stringify({schema: 1, ruleset: 'interstel-2.05'})), /Not an Empirata map recipe/);
  assert.throws(() => parseMapRecipe('{'), /not valid JSON/);
});

test('campaign seed parsing and random seed stay in range', () => {
  assert.equal(parseCampaignSeed(17), 17);
  assert.equal(parseCampaignSeed('211'), 211);
  assert.equal(parseCampaignSeed(0), null);
  assert.equal(parseCampaignSeed(1.5), null);
  assert.equal(parseCampaignSeed(''), null);
  for (let i = 0; i < 20; i++) {
    const seed = randomCampaignSeed();
    assert.ok(Number.isInteger(seed) && seed >= 1 && seed <= 0xffffffff);
  }
});

test('an Ellipse recipe still reads, and is played on the Organic generator with the same layout, seed, density and size', () => {
  const old = parseMapRecipe(JSON.stringify({
    kind: 'empirata-map-recipe', version: 1, layout: 'islands', seed: 211, algorithm: 'ellipse-v1', density: 'sparse', size: 'small',
  }));
  assert.equal(old.algorithm, 'ellipse-v1', 'the recipe is read as written');
  assert.deepEqual(playRecipe(old), {...old, algorithm: 'organic-v1'});
  assert.equal(PLAY_ALGORITHM, 'organic-v1');
  const organic = {...old, algorithm: 'organic-v1'};
  assert.deepEqual(playRecipe(organic), organic, 'an Organic recipe is played as it is');
});

test('a saved game that records no generator is still read as an Ellipse map', () => {
  const saved = JSON.parse(exportSave(makeCampaignMap('islands', 17, 'ai-vs-ai', false, {algorithm: 'ellipse-v1'})));
  const game = saved.game ?? saved;
  delete game.campaignMap.algorithm;
  const loaded = importSave(JSON.stringify(saved));
  assert.equal(loaded.campaignMap.algorithm, undefined, 'the save records no generator');
  assert.equal(mapRecipeFromCampaign(loaded.campaignMap).algorithm, 'ellipse-v1');
});

test('a map recorded without a generator, or with Ellipse, counts as Ellipse', () => {
  assert.equal(wasEllipse(undefined), true, 'older saves carry no field and were Ellipse');
  assert.equal(wasEllipse('ellipse-v1'), true);
  assert.equal(wasEllipse('organic-v1'), false);
});
