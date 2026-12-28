import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePlayability,
  cityRuleBreaks,
  generateEllipseCampaign,
  generateOrganicTerrain,
  giveLoneHomesCompany,
  lakesideTest,
  mainOceanLabel,
  makeCampaignMap,
  oceanConnectedStarts,
  placeCampaignCities,
  resolveMapgenOptions,
  settleHomes,
  settleSmallerHomes,
  startsHaveCompany,
  tilesToAscii,
  validateCities,
} from '../dist/engine/index.js';

test('mapgen ellipse-v1 stays deterministic and matches sequential legacy shape', () => {
  const a = generateEllipseCampaign('continents', 17, 12, 7);
  const b = generateEllipseCampaign('continents', 17, 12, 7);
  assert.deepEqual(a.tiles, b.tiles);
  assert.deepEqual(a.positions, b.positions);
  assert.deepEqual(a.pair, b.pair);
  const other = generateEllipseCampaign('continents', 83, 12, 7);
  assert.notDeepEqual(a.tiles, other.tiles);
});

test('mapgen makeCampaignMap ellipse-v1 tags metadata and places twelve sparse cities', () => {
  const g = makeCampaignMap('islands', 17, 'ai-vs-ai', false, {algorithm: 'ellipse-v1', density: 'sparse'});
  assert.equal(g.campaignMap.algorithm, 'ellipse-v1');
  assert.equal(g.campaignMap.density, 'sparse');
  assert.equal(g.cities.length, 12);
  assert.equal(g.cities.filter(c => c.owner === 'blue').length, 1);
  assert.equal(g.cities.filter(c => c.owner === 'red').length, 1);
  assert.deepEqual(
    makeCampaignMap('islands', 17, 'ai-vs-ai', false, {algorithm: 'ellipse-v1'}),
    g,
  );
});

test('a campaign map that names no generator is an Organic map', () => {
  const unnamed = makeCampaignMap('islands', 17, 'ai-vs-ai', false);
  assert.equal(unnamed.campaignMap.algorithm, 'organic-v1');
  assert.deepEqual(unnamed, makeCampaignMap('islands', 17, 'ai-vs-ai', false, {algorithm: 'organic-v1', density: 'sparse'}));
});

test('mapgen organic-v1 is deterministic and playable for study seeds', () => {
  for (const layout of ['continents', 'islands', 'archipelago']) {
    for (const seed of [17, 83, 211]) {
      const first = generateOrganicTerrain(layout, seed, 12);
      const second = generateOrganicTerrain(layout, seed, 12);
      assert.deepEqual(first.tiles, second.tiles);
      assert.equal(first.report.ok, true, `${layout}/${seed} ${first.report.reasons.join('; ')}`);
      const g = makeCampaignMap(layout, seed, 'ai-vs-ai', false, {algorithm: 'organic-v1', density: 'sparse'});
      assert.equal(g.campaignMap.algorithm, 'organic-v1');
      assert.equal(g.cities.length, 12);
      assert.deepEqual(
        makeCampaignMap(layout, seed, 'ai-vs-ai', false, {algorithm: 'organic-v1', density: 'sparse'}),
        g,
      );
    }
  }
});

test('mapgen organic standard density places about sixty cities', () => {
  const g = makeCampaignMap('continents', 83, 'user-vs-computer', false, {
    algorithm: 'organic-v1', density: 'standard',
  });
  assert.equal(g.campaignMap.density, 'standard');
  assert.ok(g.cities.length >= 40, `expected dense city count, got ${g.cities.length}`);
  assert.ok(g.cities.length <= 70, `expected classic-like density, got ${g.cities.length}`);
});

test('mapgen lake-port candidates are rejected for organic placement', () => {
  const width = 100;
  const height = 60;
  const tiles = Array.from({length: width * height}, () => 'sea');
  for (let y = 20; y <= 30; y++) for (let x = 20; x <= 40; x++) tiles[y * width + x] = 'land';
  // Enclosed lake in the middle of the landmass.
  for (let y = 24; y <= 26; y++) for (let x = 28; x <= 32; x++) tiles[y * width + x] = 'sea';
  // Open ocean on the west border side.
  for (let y = 0; y < height; y++) for (let x = 0; x < 5; x++) tiles[y * width + x] = 'sea';
  for (let y = 22; y <= 28; y++) tiles[y * width + 20] = 'land';
  tiles[25 * width + 19] = 'sea';
  const ocean = mainOceanLabel(tiles);
  assert.ok(ocean.oceanId >= 0);
  const {positions} = placeCampaignCities(tiles, 'continents', 99, {
    cityCount: 8, minSpacing: 3, requireOceanPorts: true,
  });
  for (const p of positions) {
    const world = {width, height, tiles};
    // Inland cells are allowed on continents; coastal ones must touch ocean.
    const coastal = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]
      .some(([dx, dy]) => tiles[(p.y + dy) * width + (p.x + dx)] === 'sea');
    if (!coastal) continue;
    const touchesOcean = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]
      .some(([dx, dy]) => {
        const x = p.x + dx;
        const y = p.y + dy;
        return tiles[y * width + x] === 'sea' && ocean.label[y * width + x] === ocean.oceanId;
      });
    assert.equal(touchesOcean, true, `coastal city at ${p.x},${p.y} must touch main ocean`);
  }
});

test('mapgen analyzePlayability reports failures for empty maps', () => {
  const tiles = Array.from({length: 6000}, () => 'sea');
  const report = analyzePlayability(tiles, 'continents', 12);
  assert.equal(report.ok, false);
  assert.ok(report.reasons.length > 0);
});

test('mapgen ascii preview contains land markers', () => {
  const {tiles} = generateOrganicTerrain('continents', 211, 12);
  const ascii = tilesToAscii(tiles);
  assert.ok(ascii.includes('#'));
  assert.ok(ascii.includes('.'));
  assert.equal(ascii.split('\n').length, 60);
});

test('both homes can reach a city on the same navigable ocean without crossing the enemy home', () => {
  for (const algorithm of ['organic-v1','ellipse-v1']) for (const layout of ['continents','islands','archipelago']) {
    for (const density of ['standard','sparse']) for (const seed of [927583556,1,17,83]) {
      const g = makeCampaignMap(layout,seed,'ai-vs-ai',false,{algorithm,density});
      const ix = p => p.y*g.width+p.x;
      function neighbors(i) {
        const out = [];
        for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
          const x=i%g.width+dx, y=Math.floor(i/g.width)+dy;
          if ((dx||dy) && x>0 && x<g.width-1 && y>0 && y<g.height-1) out.push(y*g.width+x);
        }
        return out;
      }
      function flood(start,terrain,blocked=-1) {
        const seen=new Set([start]);
        for (const i of seen) for (const j of neighbors(i)) if (j!==blocked && g.tiles[j]===terrain) seen.add(j);
        return seen;
      }
      let ocean=new Set();
      const visited=new Set();
      for (let y=1;y<g.height-1;y++) for (let x=1;x<g.width-1;x++) {
        const i=y*g.width+x;
        if (g.tiles[i]!=='sea'||visited.has(i)) continue;
        const sea=flood(i,'sea');
        for (const j of sea) visited.add(j);
        const reachesEdge=[...sea].some(j=>j%g.width===1 || j%g.width===g.width-2 ||
          Math.floor(j/g.width)===1 || Math.floor(j/g.width)===g.height-2);
        if (reachesEdge && sea.size>ocean.size) ocean=sea;
      }
      for (const owner of ['red','blue']) {
        const home=g.cities.find(c=>c.owner===owner), enemy=g.cities.find(c=>c.owner && c.owner!==owner);
        const land=flood(ix(home.position),'land',ix(enemy.position));
        assert.ok(g.cities.some(c=>land.has(ix(c.position)) && neighbors(ix(c.position)).some(i=>ocean.has(i))),
          JSON.stringify({algorithm,layout,density,seed,owner}));
      }
    }
  }
});

/** A hand-drawn map: '#' is land, '.' is sea, and a digit is land holding the city with that index. */
function drawnMap(rows) {
  const width = rows[0].length, height = rows.length;
  const tiles = [], positions = [];
  rows.forEach((row, y) => [...row].forEach((mark, x) => {
    tiles.push(mark === '.' ? 'sea' : 'land');
    if (mark >= '0' && mark <= '9') positions[Number(mark)] = {x, y};
  }));
  return {tiles, positions, width, height};
}
const company = (rows, pair) => {
  const map = drawnMap(rows);
  return startsHaveCompany(map.tiles, map.positions, pair, map.width, map.height);
};

test('homes have company only when each home\'s land holds a city that is neither home', () => {
  const twoIslands = [
    '............',
    '.###...###..',
    '.#0#...#1#..',
    '.###...###..',
    '............',
    '.###...###..',
    '.#2#...#3#..',
    '............',
  ];
  assert.equal(company(twoIslands, [0, 1]), false, 'one city on each island');
  const secondCities = [
    '............',
    '.###...###..',
    '.#0#...#1#..',
    '.#2#...#3#..',
    '.###...###..',
    '............',
    '............',
    '............',
  ];
  assert.equal(company(secondCities, [0, 1]), true, 'each island has a second city');
  assert.equal(company(secondCities, [0, 2]), false, 'both homes alone on one island');
  const shared = [
    '............',
    '.#########..',
    '.#0##2##1#..',
    '.#########..',
    '............',
    '.###........',
    '.#3#........',
    '............',
  ];
  assert.equal(company(shared, [0, 1]), true, 'two homes on one land share one neutral city');
});

test('land that touches only at a corner counts as one land', () => {
  const corner = [
    '............',
    '.##.........',
    '.0#.........',
    '...#2.......',
    '...##.......',
    '.......###..',
    '.......1#3..',
    '............',
  ];
  assert.equal(company(corner, [0, 1]), true);
});

const START_LAYOUTS = ['continents', 'islands', 'archipelago'];
const chebyshev = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
/** The cities, homes and land labels of a new Organic map, worked out here and not by the engine's own helper. */
function readStarts(game) {
  const tiles = game.tiles.map(tile => (tile === 'sea' ? 'sea' : 'land'));
  const label = new Int32Array(tiles.length).fill(-1);
  let lands = 0;
  for (let start = 0; start < tiles.length; start++) {
    if (tiles[start] !== 'land' || label[start] !== -1) continue;
    const queue = [start];
    label[start] = lands;
    for (let at = 0; at < queue.length; at++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = queue[at] % game.width + dx, y = Math.floor(queue[at] / game.width) + dy;
      const next = y * game.width + x;
      if (x < 0 || y < 0 || x >= game.width || y >= game.height || tiles[next] !== 'land' || label[next] !== -1) continue;
      label[next] = lands;
      queue.push(next);
    }
    lands++;
  }
  const positions = game.cities.map(city => city.position);
  const land = positions.map(p => label[p.y * game.width + p.x]);
  const homes = ['blue', 'red'].map(side => game.cities.findIndex(city => city.owner === side)).sort((a, b) => a - b);
  const hasCompany = pair => pair.every(home => land.some((l, i) => i !== pair[0] && i !== pair[1] && l === land[home]));
  const connected = (a, b) => {
    const checked = oceanConnectedStarts(tiles, positions.map(p => ({...p})), [a, b], 2, game.width, game.height);
    return checked[0] === a && checked[1] === b;
  };
  return {positions, homes, hasCompany, connected};
}
function pairs(count) {
  const all = [];
  for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) all.push([a, b]);
  return all;
}

// The least distance between homes on a standard-size map (MIN_HOME_DISTANCE in src/engine/mapgen.ts).
const MIN_HOME_DISTANCE = 24;
const SPARSE = {algorithm: 'organic-v1', density: 'sparse'};

/** The cities and homes of a standard-size sparse Organic map before any city is moved for company. */
function startsBeforeMoves(layout, seed) {
  const {cityCount, minSpacing} = resolveMapgenOptions(SPARSE);
  const {tiles} = generateOrganicTerrain(layout, seed, cityCount);
  return placeCampaignCities(tiles, layout, seed, {cityCount, minSpacing, requireOceanPorts: true, settleHomes: false});
}

test('on a standard-size map the homes have company, are not close together and can reach each other by sea', () => {
  const unsettled = [];
  // Seeds past 30: Continents maps whose homes were 9 to 23 squares apart, and Archipelago maps with a lone home.
  const known = {continents: [37, 49, 88, 114, 156, 159, 178, 263], islands: [], archipelago: [47, 133, 154, 185, 287]};
  for (const layout of START_LAYOUTS) for (const seed of [...Array.from({length: 30}, (_, i) => i + 1), ...known[layout]]) {
    const {positions, homes, hasCompany, connected} = readStarts(makeCampaignMap(layout, seed, 'ai-vs-ai', false, SPARSE));
    const apart = chebyshev(positions[homes[0]], positions[homes[1]]);
    if (!hasCompany(homes) || apart < MIN_HOME_DISTANCE || !connected(...homes)) unsettled.push(`${layout} ${seed} (${apart})`);
  }
  assert.deepEqual(unsettled, []);
});

test('a map whose homes already had company at a distance keeps its homes, and its cities where no rule was broken', () => {
  let kept = 0, untouched = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const before = startsBeforeMoves('continents', seed);
    const game = makeCampaignMap('continents', seed, 'ai-vs-ai', false, SPARSE);
    const {hasCompany, connected} = readStarts({...game, cities: before.positions.map(position => ({position, owner: null}))});
    let widest;
    for (const [a, b] of pairs(before.positions.length)) {
      if (!connected(a, b)) continue;
      if (!widest || chebyshev(before.positions[a], before.positions[b]) > chebyshev(before.positions[widest[0]], before.positions[widest[1]])) widest = [a, b];
    }
    if (!widest || !hasCompany(widest)) continue;
    if (chebyshev(before.positions[widest[0]], before.positions[widest[1]]) < MIN_HOME_DISTANCE) continue;
    kept++;
    const {positions, homes} = readStarts(game);
    assert.deepEqual(homes, widest, `continents seed ${seed}`);
    assert.deepEqual(homes.map(i => positions[i]), widest.map(i => before.positions[i]), `continents seed ${seed}`);
    if (brokenLands({...game, cities: before.positions.map(position => ({position}))}).length) continue;
    untouched++;
    assert.deepEqual(positions, before.positions, `continents seed ${seed}`);
  }
  assert.ok(kept >= 10, `only ${kept} of 20 maps had company at the widest pair`);
  assert.ok(untouched >= 5, `only ${untouched} of 20 maps already kept the city rules`);
});

const MOVE_MAP = [
  '........................',
  '........................',
  '..0###..........1###....',
  '..####..........####....',
  '........................',
  '........................',
  '........................',
  '........2#####..........',
  '........######..........',
  '........#####3..........',
  '........................',
  '........................',
];

test('a neutral city moves onto the land of a home that is alone there', () => {
  const map = drawnMap(MOVE_MAP);
  giveLoneHomesCompany(map.tiles, map.positions, [0, 1], 'islands', 3, map.width, map.height);
  assert.equal(map.positions.length, 4);
  assert.equal(startsHaveCompany(map.tiles, map.positions, [0, 1], map.width, map.height), true);
  // City 3 is the neutral city farthest from both homes, so it goes to the first home, at the far end of its island.
  assert.deepEqual(map.positions[3], {x: 5, y: 2});
  assert.deepEqual(map.positions[2], {x: 19, y: 2});
  assert.deepEqual(map.positions.slice(0, 2), [{x: 2, y: 2}, {x: 16, y: 2}]);
});

test('homes that already have company, and a home on a one-square island, are left as they are', () => {
  const settled = drawnMap(MOVE_MAP.map(row => row.replace('0###', '0##4').replace('1###', '1##5')));
  const before = structuredClone(settled.positions);
  giveLoneHomesCompany(settled.tiles, settled.positions, [0, 1], 'islands', 3, settled.width, settled.height);
  assert.deepEqual(settled.positions, before);

  const speck = drawnMap(MOVE_MAP.map(row => row.replace('0###', '0...').replace('..####....', '..........').replace('1###', '1##4')));
  const speckBefore = structuredClone(speck.positions);
  giveLoneHomesCompany(speck.tiles, speck.positions, [0, 1], 'islands', 3, speck.width, speck.height);
  assert.deepEqual(speck.positions, speckBefore);
});

test('a moved city keeps the city count, stays off lakes and keeps its distance from other cities', () => {
  let moved = 0;
  const lone = [];
  for (let seed = 1; seed <= 60; seed++) {
    const before = startsBeforeMoves('archipelago', seed);
    const game = makeCampaignMap('archipelago', seed, 'ai-vs-ai', false, SPARSE);
    const {positions, homes, hasCompany} = readStarts(game);
    assert.equal(positions.length, before.positions.length, `seed ${seed}`);
    if (!hasCompany(homes)) lone.push(seed);
    const lakeside = lakesideTest(game.tiles.map(tile => (tile === 'sea' ? 'sea' : 'land')), game.width, game.height);
    positions.forEach((p, i) => {
      if (p.x === before.positions[i].x && p.y === before.positions[i].y) return;
      moved++;
      assert.equal(game.cities[i].owner, null, `seed ${seed}: a home moved`);
      assert.equal(lakeside(p), false, `seed ${seed}: city ${i} is beside a lake`);
      assert.ok(positions.every((q, j) => j === i || chebyshev(p, q) >= 2), `seed ${seed}: city ${i} touches another city`);
    });
  }
  assert.deepEqual(lone, []);
  assert.ok(moved >= 5, `only ${moved} cities moved`);
});

// Two lands far apart. The left one has three inland cities and no port; the right one has two ports.
const PORTLESS_MAP = [
  '........................................',
  '........................................',
  '..#########..................#######....',
  '..#########..................4######....',
  '..##0###1##..................#######....',
  '..#########..................#######....',
  '..####2####..................######3....',
  '..#########..................#######....',
  '..#########..................#######....',
  '........................................',
  '........................................',
];

test('a land with cities but no port gets one, so the homes can be on different lands', () => {
  const map = drawnMap(PORTLESS_MAP);
  const before = structuredClone(map.positions);
  // Homes 3 and 4 share the right land, seven squares apart.
  const homes = settleHomes(map.tiles, map.positions, [3, 4], 'continents', 2, map.width, map.height);
  assert.deepEqual(homes, [0, 3]);
  assert.deepEqual(oceanConnectedStarts(map.tiles, structuredClone(map.positions), homes, 2, map.width, map.height), homes);
  const moved = map.positions.flatMap((p, i) => (chebyshev(p, before[i]) ? [[i, chebyshev(p, before[i])]] : []));
  // One city takes the shortest way to a shore; the homes stay where they were.
  assert.deepEqual(moved, [[1, 2]]);
});

/** One long island with a city at each of these columns, in this order. */
function islandRow(columns) {
  const width = Math.max(...columns) + 4;
  const sea = '.'.repeat(width);
  const land = `..${'#'.repeat(width - 4)}..`;
  const map = drawnMap([sea, sea, land, land, sea, sea]);
  return {...map, positions: columns.map(x => ({x, y: 2}))};
}

test('on a smaller map close homes give way to an even pair farther apart', () => {
  // Homes 0 and 1 are three squares apart; 0 and 3 are at the two ends, each with a neutral city three squares away.
  const map = islandRow([2, 5, 20, 23]);
  const before = structuredClone(map.positions);
  assert.deepEqual(settleSmallerHomes(map.tiles, map.positions, [0, 1], 'islands', 3, 8, map.width, map.height), [0, 3]);
  assert.deepEqual(map.positions, before, 'no city needs to move');
});

test('on a smaller map evenness comes before distance', () => {
  // Homes 0 and 1 are close and even. Every pair 12 or more apart includes the far city, which has no neighbour.
  const map = islandRow([10, 13, 7, 16, 30]);
  const before = structuredClone(map.positions);
  assert.deepEqual(settleSmallerHomes(map.tiles, map.positions, [0, 1], 'islands', 3, 12, map.width, map.height), [0, 1]);
  assert.deepEqual(map.positions, before);
});

test('homes stay as chosen where no pair can be settled', () => {
  const map = drawnMap(MOVE_MAP);
  // The map is 24 squares wide, so no pair is far enough apart. The lone homes still get company.
  const homes = settleHomes(map.tiles, map.positions, [0, 1], 'islands', 3, map.width, map.height);
  assert.deepEqual(homes, [0, 1]);
  assert.equal(startsHaveCompany(map.tiles, map.positions, homes, map.width, map.height), true);
});

test('on a small map a neutral city moves onto a lone home\'s land', () => {
  let lone = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const {homes, hasCompany} = readStarts(makeCampaignMap('archipelago', seed, 'ai-vs-ai', false, {...SPARSE, size: 'small'}));
    if (!hasCompany(homes)) lone++;
  }
  assert.ok(lone <= 1, `${lone} of 20 small maps have a lone home`);
});

/** Runs the city repair on a hand-drawn map; returns the cities after it and how many the repair says it moved. */
function repaired(rows, fixed = [], {layout = 'islands', minSpacing = 2} = {}) {
  const map = drawnMap(rows);
  const moved = validateCities(map.tiles, map.positions, fixed, layout, minSpacing, map.width, map.height);
  return {moved, cities: map.positions, breaks: cityRuleBreaks(map.tiles, map.positions, map.width, map.height)};
}

test('two cities alone on their islands are brought together on the larger one', () => {
  const {moved, cities, breaks} = repaired([
    '....................',
    '....................',
    '..0#####.....1##....',
    '..######.....###....',
    '....................',
    '....................',
  ]);
  // City 1 is on the smaller island; the nearest square of the larger one is its near end.
  assert.deepEqual(cities, [{x: 2, y: 2}, {x: 7, y: 2}]);
  assert.equal(moved, 1);
  assert.deepEqual(breaks, []);
});

test('a city alone on an island with no room for a second one leaves it', () => {
  const rows = [
    '........................',
    '........................',
    '..0#.....1#####...2###..',
    '..##.....######...####..',
    '........................',
    '........................',
  ];
  const {cities, breaks} = repaired(rows);
  assert.deepEqual(breaks, []);
  assert.ok(cities[0].x >= 9, 'the city on the two by two island moved off it');
  // Three lone cities: two share an island and the third joins them.
  assert.equal(new Set(cities.map(p => (p.x < 6 ? 'west' : p.x < 16 ? 'middle' : 'east'))).size, 1);
});

test('one-square island cities and empty islands are left alone', () => {
  const rows = [
    '....................',
    '....................',
    '..0.....1##2...###..',
    '........####...###..',
    '....................',
    '....................',
  ];
  const before = drawnMap(rows).positions;
  const {moved, cities, breaks} = repaired(rows);
  assert.equal(moved, 0);
  assert.deepEqual(cities, before);
  assert.deepEqual(breaks, []);
});

test('the repair gives a land without a port one by the shortest move, and does not move the fixed cities', () => {
  const map = drawnMap(PORTLESS_MAP);
  assert.deepEqual(cityRuleBreaks(map.tiles, map.positions, map.width, map.height).map(b => b.rule), ['no-port']);
  const free = repaired(PORTLESS_MAP, [], {layout: 'continents'});
  assert.deepEqual([free.moved, free.breaks], [1, []]);
  assert.deepEqual(free.cities.slice(1), map.positions.slice(1), 'city 0 is one of two equally near and has the lower index');
  const held = repaired(PORTLESS_MAP, [0, 1], {layout: 'continents'});
  assert.deepEqual([held.moved, held.breaks], [1, []]);
  assert.deepEqual(held.cities.slice(0, 2), map.positions.slice(0, 2));
});

test('a fixed city that is alone stays and another city comes to it', () => {
  const rows = [
    '....................',
    '....................',
    '..0####......1#####.',
    '..#####......######.',
    '....................',
    '....................',
  ];
  const {cities, breaks} = repaired(rows, [0]);
  assert.deepEqual(cities[0], {x: 2, y: 2});
  assert.deepEqual(breaks, []);
});

/** The lands of a finished map that break the manual's city rules, worked out here and not by the engine. */
function brokenLands(game) {
  const {width, height, tiles, cities} = game;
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

test('a standard-size map has no city alone on a bigger island and no land with cities but no port', () => {
  let repairs = 0;
  for (const density of ['standard', 'sparse']) for (const layout of START_LAYOUTS) for (let seed = 1; seed <= 20; seed++) {
    const label = `${density} ${layout} seed ${seed}`;
    const options = {algorithm: 'organic-v1', density};
    const game = makeCampaignMap(layout, seed, 'ai-vs-ai', false, options);
    assert.deepEqual(brokenLands(game), [], label);

    const {cityCount, minSpacing} = resolveMapgenOptions(options);
    const {tiles} = generateOrganicTerrain(layout, seed, cityCount);
    const placed = placeCampaignCities(tiles, layout, seed, {cityCount, minSpacing, requireOceanPorts: true, settleHomes: false});
    const positions = game.cities.map(city => city.position);
    assert.deepEqual(game.tiles, tiles, `${label}: the land is the generator's`);
    assert.equal(positions.length, placed.positions.length, `${label}: the city count stays`);
    const unmoved = {...game, cities: placed.positions.map(position => ({position}))};
    if (brokenLands(unmoved).length) repairs++;
    const lakeside = lakesideTest(tiles, game.width, game.height);
    positions.forEach((p, i) => {
      assert.equal(lakeside(p), false, `${label}: city ${i} is beside a lake`);
      assert.ok(positions.every((q, j) => j === i || chebyshev(p, q) >= 2), `${label}: city ${i} touches another city`);
    });
  }
  assert.ok(repairs >= 60, `only ${repairs} of 120 maps needed a repair`);
});
