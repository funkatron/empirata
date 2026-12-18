import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAP_SIZES,
  cityCountForSize,
  exportSave,
  importSave,
  makeCampaignMap,
  mapRecipeFromCampaign,
  parseMapRecipe,
  serializeMapRecipe,
} from '../dist/engine/index.js';

test('Smaller sizes build the grid at that size, with knowledge to match', () => {
  for (const size of ['tiny', 'small', 'medium']) {
    const g = makeCampaignMap('islands', 7, 'ai-vs-ai', false, { size, density: 'standard' });
    assert.equal(g.width, MAP_SIZES[size].width);
    assert.equal(g.height, MAP_SIZES[size].height);
    assert.equal(g.tiles.length, g.width * g.height);
    assert.equal(g.knowledge.blue.terrain.length, g.tiles.length);
    assert.equal(g.campaignMap.size, size);
    for (const c of g.cities) assert.ok(c.position.x > 0 && c.position.y > 0 && c.position.x < g.width - 1 && c.position.y < g.height - 1);
  }
});

test('The standard size is the original 100x60 and records no size', () => {
  const g = makeCampaignMap('islands', 7, 'ai-vs-ai', false, { size: 'standard', density: 'sparse' });
  assert.equal(g.width, 100);
  assert.equal(g.height, 60);
  assert.equal('size' in g.campaignMap, false);
});

test('Density is cities per area: fewer cities on a smaller grid, never fewer than 4', () => {
  assert.ok(cityCountForSize('standard', 'small').cityCount < 64);
  assert.ok(cityCountForSize('standard', 'medium').cityCount > cityCountForSize('standard', 'small').cityCount);
  assert.equal(cityCountForSize('sparse', 'tiny').cityCount, 4);
  assert.equal(cityCountForSize('standard', 'standard').cityCount, 64);
});

test('A smaller map saves and loads', () => {
  const g = makeCampaignMap('continents', 11, 'ai-vs-ai', false, { size: 'small', density: 'standard' });
  const back = importSave(exportSave(g));
  assert.equal(back.width, g.width);
  assert.deepEqual(back.tiles, g.tiles);
});

test('A save with an unknown grid size is refused', () => {
  const g = makeCampaignMap('continents', 11, 'ai-vs-ai', false, { size: 'small' });
  const bad = JSON.parse(exportSave(g));
  bad.width = 40;
  assert.throws(() => importSave(JSON.stringify(bad)));
});

test('A map recipe keeps a smaller size, and an older recipe reads as standard', () => {
  const recipe = mapRecipeFromCampaign({ layout: 'islands', seed: 7, algorithm: 'organic-v1', density: 'standard', size: 'medium' });
  assert.equal(parseMapRecipe(serializeMapRecipe(recipe)).size, 'medium');
  const older = mapRecipeFromCampaign({ layout: 'islands', seed: 7, algorithm: 'organic-v1', density: 'standard' });
  assert.equal('size' in parseMapRecipe(serializeMapRecipe(older)), false);
  assert.throws(() => parseMapRecipe(JSON.stringify({ ...older, size: 'huge' })));
});

test('On a smaller grid, land keeps away from the edge of the map', () => {
  // Measured: without the edge taper, squares within two of the frame were land as often as anywhere (20-42%).
  for (const size of ['tiny', 'small', 'medium']) for (const layout of ['continents', 'islands', 'archipelago']) {
    let edgeLand = 0, edge = 0, land = 0, all = 0;
    for (const seed of [7, 11, 2024, 556771287]) {
      const g = makeCampaignMap(layout, seed, 'ai-vs-ai', false, { size, density: 'standard' });
      for (let y = 1; y < g.height - 1; y++) for (let x = 1; x < g.width - 1; x++) {
        const isLand = g.tiles[y * g.width + x] === 'land';
        all++; if (isLand) land++;
        if (Math.min(x, y, g.width - 1 - x, g.height - 1 - y) <= 2) { edge++; if (isLand) edgeLand++; }
      }
    }
    assert.ok(edgeLand / edge < 0.5 * (land / all), `${size} ${layout}: edge ${edgeLand}/${edge}, all ${land}/${all}`);
  }
});
