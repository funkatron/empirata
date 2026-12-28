import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAP_SIZES,
  cityCountForSize,
  exportSave,
  importSave,
  makeCampaignMap,
  mapRecipeFromCampaign,
  oceanConnectedStarts,
  parseMapRecipe,
  serializeMapRecipe,
  startsHaveCompany,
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

test('on a smaller map a home has company where a fair pair allows it', () => {
  let possible = 0, maps = 0;
  for (const size of ['medium', 'small']) for (let seed = 1; seed <= 20; seed++) {
    const game = makeCampaignMap('islands', seed, 'ai-vs-ai', false, {algorithm: 'organic-v1', density: 'sparse', size});
    const tiles = game.tiles.map(tile => (tile === 'sea' ? 'sea' : 'land'));
    const positions = game.cities.map(city => city.position);
    const homes = ['blue', 'red'].map(side => game.cities.findIndex(city => city.owner === side));
    const company = pair => startsHaveCompany(tiles, positions, pair, game.width, game.height);
    const connected = (a, b) => {
      const checked = oceanConnectedStarts(tiles, positions.map(p => ({...p})), [a, b], 2, game.width, game.height);
      return checked[0] === a && checked[1] === b;
    };
    maps++;
    let allowed = false;
    for (let a = 0; a < positions.length && !allowed; a++) for (let b = a + 1; b < positions.length && !allowed; b++) {
      allowed = company([a, b]) && connected(a, b);
    }
    if (!allowed) continue;
    possible++;
    assert.ok(company(homes), `${size} islands seed ${seed}: a home is the only city on its land`);
  }
  assert.equal(maps, 40);
  assert.ok(possible >= 25, `only ${possible} of 40 maps had a pair with company`);
});

test('on a smaller map homes that would start close together start farther apart, with company', () => {
  // Maps whose homes were 3 to 16 squares apart, and where an even enough pair farther apart exists.
  const cases = [
    [{size: 'medium', density: 'sparse'}, 17, [['continents', 5], ['continents', 23], ['islands', 2], ['islands', 8]]],
    [{size: 'small', density: 'sparse'}, 8, [['continents', 14], ['continents', 18], ['archipelago', 57]]],
    [{size: 'tiny', density: 'sparse'}, 5, [['continents', 27], ['islands', 55], ['archipelago', 11]]],
    [{size: 'tiny', density: 'standard'}, 5, [['islands', 9], ['islands', 33], ['archipelago', 30]]],
  ];
  for (const [options, least, maps] of cases) for (const [layout, seed] of maps) {
    const label = `${options.size} ${options.density} ${layout} seed ${seed}`;
    const game = makeCampaignMap(layout, seed, 'ai-vs-ai', false, options);
    const tiles = game.tiles.map(tile => (tile === 'sea' ? 'sea' : 'land'));
    const positions = game.cities.map(city => city.position);
    const homes = ['blue', 'red'].map(side => game.cities.findIndex(city => city.owner === side));
    const [blue, red] = homes.map(home => positions[home]);
    const apart = Math.max(Math.abs(blue.x - red.x), Math.abs(blue.y - red.y));
    assert.ok(apart >= least, `${label}: homes ${apart} squares apart`);
    assert.ok(startsHaveCompany(tiles, positions, homes, game.width, game.height), `${label}: a home is alone`);
  }
});

/** The lands of a finished map that break the manual's city rules (pp. 58, 63), worked out here and not by the engine. */
function brokenLands({width, height, tiles, cities}) {
  const flood = start => {
    const sea = tiles[start] === 'sea', seen = new Set([start]);
    for (const i of seen) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = i % width + dx, y = Math.floor(i / width) + dy;
      if (x >= 0 && y >= 0 && x < width && y < height && (tiles[y * width + x] === 'sea') === sea) seen.add(y * width + x);
    }
    return seen;
  };
  // The corner square is open water of the main ocean.
  const ocean = flood(0);
  const index = city => city.position.y * width + city.position.x;
  const isPort = city => [-1, 0, 1].some(dy => [-1, 0, 1].some(dx => ocean.has(index(city) + dy * width + dx)));
  const problems = [], done = new Set();
  for (const city of cities) {
    if (done.has(index(city))) continue;
    const land = flood(index(city)), here = cities.filter(other => land.has(index(other)));
    here.forEach(other => done.add(index(other)));
    if (land.size === 1) continue;
    if (here.length === 1) problems.push(`city alone at ${city.position.x},${city.position.y}`);
    if (!here.some(isPort)) problems.push(`no port on the land of ${city.position.x},${city.position.y}`);
  }
  return problems;
}
const homeDistance = game => {
  const [a, b] = ['blue', 'red'].map(side => game.cities.find(city => city.owner === side).position);
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
};

test('a smaller map has no city alone on a bigger island and no land with cities but no port', () => {
  const settings = [
    ...['medium', 'small', 'tiny'].flatMap(size => ['standard', 'sparse'].map(density => ({size, density}))),
    {density: 'tiny'},
  ];
  // Archipelago maps where a home stood alone on an island with no room for a second city.
  const cramped = {'medium sparse': [16], 'small sparse': [43, 100], 'tiny sparse': [16, 81]};
  for (const options of settings) for (const layout of ['continents', 'islands', 'archipelago']) {
    const name = `${options.size ?? 'standard'} ${options.density}`;
    const seeds = Array.from({length: 20}, (_, i) => i + 1);
    if (layout === 'archipelago') seeds.push(...(cramped[name] ?? []));
    for (const seed of seeds) {
      assert.deepEqual(brokenLands(makeCampaignMap(layout, seed, 'ai-vs-ai', false, options)), [], `${name} ${layout} seed ${seed}`);
    }
  }
});

test('homes chosen again for the city rules do not come closer than the minimum where the first homes kept it', () => {
  // Both maps needed a repair, and their most even new pair is one or two squares under the minimum.
  for (const [size, layout, seed, least] of [['medium', 'islands', 24, 17], ['small', 'archipelago', 57, 8]]) {
    const game = makeCampaignMap(layout, seed, 'ai-vs-ai', false, {size, density: 'sparse'});
    assert.ok(homeDistance(game) >= least, `${size} ${layout} seed ${seed}: homes ${homeDistance(game)} squares apart`);
    assert.deepEqual(brokenLands(game), []);
  }
});
