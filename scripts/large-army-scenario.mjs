#!/usr/bin/env node
/**
 * A game with a lot of units, for timing. Not a CI gate.
 *
 * Plays a computer vs computer game until it holds the wanted number of units, and keeps the save under
 * data/ (not in git), so later runs start from the big army at once. A save made by another version of the
 * engine is played again: the file name carries the package version.
 *
 *   node scripts/large-army-scenario.mjs [layout] [seed] [units] [rounds]
 */
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';
import * as engine from '../dist/engine/index.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const {version} = JSON.parse(readFileSync(`${root}package.json`, 'utf8'));
const ROUND_CAP = 600;

/** The game at the first round with `units` units or more, or null when it never grows that large. */
export function largeArmyGame(layout = 'continents', seed = 17, units = 250) {
  const file = `${root}data/large-army-${layout}-${seed}-${units}-v${version}.json`;
  if (existsSync(file)) return engine.importSave(readFileSync(file, 'utf8'));
  let game = engine.makeCampaignMap(layout, seed, 'ai-vs-ai', false, {density: 'standard', aiPolicy: {kind: 'classic-dos', grade: 2}});
  while (game.units.length < units && game.round < ROUND_CAP && engine.gameOutcome(game).state !== 'finished') {
    game = engine.advanceLabRound(game);
  }
  if (game.units.length < units) return null;
  mkdirSync(`${root}data`, {recursive: true});
  writeFileSync(file, engine.exportSave(game));
  return game;
}

/** Milliseconds for each of `rounds` rounds played on from `game`. */
export function timeRounds(game, rounds) {
  const times = [];
  for (let i = 0; i < rounds && engine.gameOutcome(game).state !== 'finished'; i++) {
    const start = performance.now();
    game = engine.advanceLabRound(game);
    times.push(performance.now() - start);
  }
  return {times, game};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [layout = 'continents', seed = '17', units = '250', rounds = '25'] = process.argv.slice(2);
  const start = largeArmyGame(layout, Number(seed), Number(units));
  if (!start) {
    console.log(`${layout} seed ${seed} never reaches ${units} units in ${ROUND_CAP} rounds.`);
    process.exit(1);
  }
  const {times, game} = timeRounds(start, Number(rounds));
  const sorted = [...times].sort((a, b) => a - b);
  console.log(JSON.stringify({
    layout, seed: Number(seed), startRound: start.round, unitsAtStart: start.units.length, unitsAtEnd: game.units.length,
    rounds: times.length, medianMs: Math.round(sorted[sorted.length >> 1]), maxMs: Math.round(sorted.at(-1)),
    totalSeconds: +(times.reduce((a, b) => a + b, 0) / 1000).toFixed(1),
  }));
}
