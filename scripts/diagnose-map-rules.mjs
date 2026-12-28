// How often a new Organic map breaks the manual's rules for cities (pp. 58, 63): no city alone on land of two or
// more squares, and no land with cities but no port. Omniscient map diagnostics for evaluation only; never
// supplied to either computer player.
//
//   node scripts/diagnose-map-rules.mjs                    one line per size, density and layout
//   node scripts/diagnose-map-rules.mjs --json <file>      also write every map's land hash, cities and homes
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import * as E from '../dist/engine/index.js';

const SEEDS = 100;
const LAYOUTS = ['continents', 'islands', 'archipelago'];
const SETTINGS = [
  ...['standard', 'medium', 'small', 'tiny'].flatMap(size => ['standard', 'sparse'].map(density => ({size, density}))),
  {size: 'standard', density: 'tiny'},
];

/** Lands of a finished map, as {size, cities}, with a port test. Worked out here, not by the generator's helpers. */
function readMap(game) {
  const {tiles, width, height} = game;
  const flood = (start, isWanted, label, id) => {
    const queue = [start];
    label[start] = id;
    for (let at = 0; at < queue.length; at++) for (const d of E.directions) {
      const x = queue[at] % width + d.x, y = Math.floor(queue[at] / width) + d.y, next = y * width + x;
      if (x < 0 || y < 0 || x >= width || y >= height || label[next] !== -1 || !isWanted(tiles[next])) continue;
      label[next] = id;
      queue.push(next);
    }
    return queue.length;
  };
  const isLand = tile => tile !== 'sea';
  const label = new Int32Array(tiles.length).fill(-1);
  const lands = [];
  for (let i = 0; i < tiles.length; i++) {
    if (isLand(tiles[i]) && label[i] === -1) lands.push({size: flood(i, isLand, label, lands.length), cities: []});
  }
  for (const city of game.cities) lands[label[city.position.y * width + city.position.x]].cities.push(city.position);
  // The corner square is always open water of the main ocean.
  const ocean = new Int32Array(tiles.length).fill(-1);
  flood(0, tile => !isLand(tile), ocean, 0);
  const isPort = p => E.directions.some(d => ocean[(p.y + d.y) * width + p.x + d.x] === 0);
  return {lands: lands.filter(land => land.cities.length), isPort};
}

const cityDistance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const jsonAt = process.argv.indexOf('--json');
const maps = {};
for (const {size, density} of SETTINGS) for (const layout of LAYOUTS) {
  let broken = 0, alone = 0, portless = 0, settled = 0, imbalance = 0, touching = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const game = E.makeCampaignMap(layout, seed, 'ai-vs-ai', false, {algorithm: 'organic-v1', density, size});
    const {lands, isPort} = readMap(game);
    const big = lands.filter(land => land.size > 1);
    const lone = big.filter(land => land.cities.length === 1).length;
    const noPort = big.filter(land => !land.cities.some(isPort)).length;
    if (lone || noPort) broken++;
    alone += lone;
    portless += noPort;
    settled += lands.length;
    const positions = game.cities.map(city => city.position);
    const homes = ['blue', 'red'].map(side => game.cities.findIndex(city => city.owner === side));
    imbalance += E.startImbalance(positions, homes);
    touching += positions.filter((p, i) => positions.some((q, j) => j !== i && cityDistance(p, q) < 2)).length;
    maps[`${size} ${density} ${layout} ${seed}`] = {
      land: createHash('sha256').update(game.tiles.join()).digest('hex').slice(0, 16),
      cities: positions.map(p => `${p.x},${p.y}`), homes, breaks: lone + noPort, imbalance: E.startImbalance(positions, homes),
    };
  }
  console.log(`${size} size, ${density} density, ${layout}: ${broken} of ${SEEDS} maps break a rule; ` +
    `${alone} cities alone, ${portless} lands without a port, ${(settled / SEEDS).toFixed(1)} lands with cities per map, ` +
    `start imbalance ${(imbalance / SEEDS).toFixed(2)}, ${touching} cities touching another`);
}
if (jsonAt > 0) writeFileSync(process.argv[jsonAt + 1], JSON.stringify(maps));
