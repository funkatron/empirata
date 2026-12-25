// How often a home city is the only city on its land, on Organic maps. Omniscient map diagnostics for
// evaluation only; never supplied to either computer player.
//
//   node scripts/diagnose-home-company.mjs                       one line per size, density and layout
//   node scripts/diagnose-home-company.mjs --seeds <layout>      one line per seed (standard size, sparse)
//   node scripts/diagnose-home-company.mjs --play <layout> <seed> <grade>   play 160 rounds, print both sides
import * as E from '../dist/engine/index.js';

const SEEDS = 60;
const PLAY_ROUNDS = 160;
const SIZES = ['standard', 'medium', 'small', 'tiny'];
const DENSITIES = ['sparse', 'standard'];
const LAYOUTS = ['continents', 'islands', 'archipelago'];

/** Each city's land (squares that are not sea, joined by any of the eight steps), as a label per city id. */
function cityLands(game) {
  const label = new Int32Array(game.tiles.length).fill(-1);
  let count = 0;
  for (let start = 0; start < game.tiles.length; start++) {
    if (game.tiles[start] === 'sea' || label[start] !== -1) continue;
    const queue = [start];
    label[start] = count;
    for (let at = 0; at < queue.length; at++) {
      for (const d of E.directions) {
        const x = queue[at] % game.width + d.x, y = Math.floor(queue[at] / game.width) + d.y;
        const next = y * game.width + x;
        if (x < 0 || y < 0 || x >= game.width || y >= game.height) continue;
        if (game.tiles[next] === 'sea' || label[next] !== -1) continue;
        label[next] = count;
        queue.push(next);
      }
    }
    count++;
  }
  return new Map(game.cities.map(city => [city.id, label[city.position.y * game.width + city.position.x]]));
}

/** The two homes, whether either is the only city on its land, and how far apart they are. */
function describe(game) {
  const lands = cityLands(game);
  const homes = ['blue', 'red'].map(side => game.cities.find(city => city.owner === side));
  const lone = homes.some(home => !game.cities.some(city => !city.owner && lands.get(city.id) === lands.get(home.id)));
  const [a, b] = homes.map(home => home.position);
  return {homes, lone, separation: Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))};
}

const build = (layout, seed, options) => E.makeCampaignMap(layout, seed, 'ai-vs-ai', false, {algorithm: 'organic-v1', ...options});
const median = values => [...values].sort((p, q) => p - q)[values.length >> 1];
const at = home => `(${home.position.x},${home.position.y})`;

const [mode, ...rest] = process.argv.slice(2);
if (mode === '--play') {
  const [layout, seed, grade] = rest;
  let game = build(layout, Number(seed), {density: 'sparse', aiPolicy: {kind: 'classic-dos', grade: Number(grade)}});
  const {homes, lone} = describe(game);
  console.log(`${layout} seed ${seed} grade ${grade}: Blue ${at(homes[0])}, Red ${at(homes[1])}, a home alone: ${lone}`);
  while (game.round < PLAY_ROUNDS && E.gameOutcome(game).state !== 'finished') game = E.advanceLabRound(game);
  for (const side of ['blue', 'red']) console.log(side, `round ${game.round}`, JSON.stringify(E.sideStats(game, side)));
} else if (mode === '--seeds') {
  const [layout] = rest;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const {homes, lone, separation} = describe(build(layout, seed, {density: 'sparse', size: 'standard'}));
    console.log(`${layout} ${seed}: Blue ${at(homes[0])} Red ${at(homes[1])} apart ${separation}${lone ? ' LONE' : ''}`);
  }
} else {
  console.log('size density layout: maps, a home alone, homes apart (median, minimum)');
  for (const size of SIZES) for (const density of DENSITIES) for (const layout of LAYOUTS) {
    let maps = 0, alone = 0;
    const apart = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const {lone, separation} = describe(build(layout, seed, {density, size}));
      maps++;
      if (lone) alone++;
      apart.push(separation);
    }
    console.log(`${size} ${density} ${layout}: ${maps}, ${alone}, ${median(apart)}, ${Math.min(...apart)}`);
  }
}
