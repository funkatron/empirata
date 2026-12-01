/**
 * CLOSE QUARTERS: intentionally constructed QA encounter, never a claim about
 * authentic Empire openings, combat probabilities or autonomous AI.
 * Nearby threats are real on the map. Combat and conquest use documented
 * manual probabilities and the local seeded random stream, never hand-picked
 * results. Red opponent uses a preliminary rules-bound AI.
 */
import type { Game, Unit } from './types.js';
import { DEFAULT_AI_POLICY, formatAiPolicyLabel } from './ai/policy.js';
import {assignFreshDosSlot} from './cargo-overload.js';
import {makeRulesLab} from './game.js';
import {emptyKnowledge,updateAllKnowledge} from './knowledge.js';
import {
  applyCitiesToGame,
  generateEllipseCampaign,
  generateOrganicTerrain,
  placeCampaignCities,
  oceanConnectedStarts,
  resolveMapgenOptions,
  type CampaignLayout,
  type MapgenOptions,
} from './mapgen.js';

export type CampaignMode = 'user-vs-computer' | 'ai-vs-ai';
// CampaignLayout / MapAlgorithm / CityDensity / MapgenOptions live in mapgen.ts.

/** Reproducible clean-start maps shared with the campaign evaluation layouts. */
export function makeCampaignMap(
  layout: CampaignLayout,
  seed: number,
  mode: CampaignMode = 'user-vs-computer',
  swap = false,
  options: MapgenOptions = {},
): Game {
  if (!Number.isInteger(seed) || seed < 1) throw new Error('Campaign seed must be a positive integer.');
  const resolved = resolveMapgenOptions(options);
  const g = makeAiVsAiLab();
  let tiles;
  let positions;
  let pair: [number, number];
  if (resolved.algorithm === 'organic-v1') {
    const generated = generateOrganicTerrain(layout, seed, resolved.cityCount);
    tiles = generated.tiles;
    ({positions, pair} = placeCampaignCities(tiles, layout, seed, {
      cityCount: resolved.cityCount,
      minSpacing: resolved.minSpacing,
      requireOceanPorts: resolved.requireStartPortOpportunity,
    }));
  } else {
    ({tiles, positions, pair} = generateEllipseCampaign(
      layout, seed, resolved.cityCount, resolved.minSpacing,
    ));
    if (resolved.requireStartPortOpportunity) pair = oceanConnectedStarts(tiles, positions, pair, resolved.minSpacing);
  }
  g.tiles = tiles;
  applyCitiesToGame(g, positions, pair, swap);
  g.scenario = mode;
  g.campaignMap = {
    layout,
    seed,
    algorithm: resolved.algorithm,
    density: resolved.density,
  };
  g.aiPolicy = options.aiPolicy ?? DEFAULT_AI_POLICY;
  g.rng = {seed: (seed ^ 0x9e3779b9) >>> 0, draws: 0};
  g.events = [];
  g.nextEventId = 1;
  g.events.push({
    id: g.nextEventId++,
    round: g.round,
    recipient: null,
    kind: 'system',
    message: `Computer policy: ${formatAiPolicyLabel(g.aiPolicy)} (ALG-AI-003). Classic mode is staged; incompleteness is expected.`,
  });
  for (const faction of ['blue', 'red', 'green'] as const) g.knowledge[faction] = emptyKnowledge(g);
  updateAllKnowledge(g);
  return g;
}

export function makeCloseQuartersLab(): Game {
  const g = makeRulesLab();
  g.scenario = 'close-quarters';
  const blueArmy = g.units.find(u => u.id === 'u1')!;
  const blueDestroyer = g.units.find(u => u.id === 'u2')!;
  const redArmy = g.units.find(u => u.id === 'u3')!;
  redArmy.position = {x: 10, y: 25};
  const add = (base: Unit, changes: Partial<Unit>): void => {
    const unit: Unit = {...structuredClone(base), ...changes, id: `u${g.nextId++}`};
    delete unit.dosSlot;
    assignFreshDosSlot(g.units, unit);
    g.units.push(unit);
  };
  // Additional friendly armies make assaults repeatable without a reset even
  // when the first attacker is lost or absorbed as a city garrison.
  add(blueArmy, {position: {x: 9, y: 23}, damage: 0, spent: 0});
  add(blueArmy, {position: {x: 11, y: 23}, damage: 0, spent: 0});
  // Destroyer detects the submerged enemy immediately; both start in water.
  add(blueDestroyer, {owner: 'red', kind: 'submarine', position: {x: 6, y: 25}, damage: 0, spent: 0});
  // Adjacent transport/army pair for testing real embarkation and landings.
  add(blueDestroyer, {kind: 'transport', position: {x: 7, y: 26}, damage: 0, spent: 0});
  add(blueArmy, {kind: 'army', position: {x: 8, y: 26}, damage: 0, spent: 0});
  // Carrier/fighter pair in sheltered water for refueling and launch testing.
  add(blueDestroyer, {kind: 'carrier', position: {x: 4, y: 26}, damage: 0, spent: 0});
  add(blueArmy, {kind: 'fighter', position: {x: 5, y: 26}, fuel: 8, damage: 0, spent: 0});
  // Additional short-range land/air encounter, without stacking on another unit.
  add(blueArmy, {owner: 'blue', kind: 'fighter', position: {x: 9, y: 26}, damage: 0, spent: 0, fuel: 20});
  add(blueArmy, {owner: 'red', kind: 'fighter', position: {x: 10, y: 27}, damage: 0, spent: 0, fuel: 20});
  g.cities.push({id: 'c-frontier', position: {x: 10, y: 24}, owner: null, production: null, progress: 0, firstCycle: true});
  // The original distant player city and neutral cities are retained for
  // map/production testing. This is not a balanced historical setup.
  updateAllKnowledge(g);
  g.events.push({
    id: g.nextEventId++, round: 1, recipient: 'blue', kind: 'system',
    message: 'Close Quarters: select a blue unit, then an adjacent enemy or gold city. Combat and capture use the Interstel manual probabilities; Red responds during the next round using the same combat rules.',
  });
  return g;
}

/** Tiny, deterministic island assault demonstration; NOT an Interstel map. */
export function makeAiInvasionLab(): Game {
  const g = makeRulesLab();
  g.scenario = 'ai-invasion';
  g.rng = {seed: 1, draws: 0};
  for (let y = 28; y <= 32; y++) for (let x = 72; x <= 83; x++) g.tiles[y * g.width + x] = 'sea';
  for (const x of [74, 75]) g.tiles[29 * g.width + x] = 'land';
  g.cities.push({
    id: 'invasion-outpost', position: {x: 74, y: 29}, owner: 'blue',
    production: null, progress: 0, firstCycle: true,
  });
  const army = g.units.find(u => u.id === 'u3')!;
  army.position = {x: 81, y: 30};
  army.aboard = 'red-transport';
  const ship: Unit = {
    ...structuredClone(army), id: 'red-transport', kind: 'transport',
    position: {x: 81, y: 30}, aboard: null, fuel: null,
  };
  delete ship.dosSlot;
  assignFreshDosSlot(g.units, ship);
  g.units.push(ship);
  const scout: Unit = {...structuredClone(army), id: 'red-scout', aboard: null, position: {x: 74, y: 30}};
  delete scout.dosSlot;
  assignFreshDosSlot(g.units, scout);
  // Red knows the outpost from scouting, but gains no continuing omniscience.
  g.units.push(scout);
  updateAllKnowledge(g);
  g.units = g.units.filter(u => u.id !== 'red-scout');
  updateAllKnowledge(g);
  g.events.push({
    id: g.nextEventId++, round: 1, recipient: 'blue', kind: 'system',
    message: 'AI Invasion demonstration: a loaded Red transport is approaching your Blue island outpost. End rounds to watch its naval approach and landing.',
  });
  return g;
}

/** Two autonomous opponents, using the same provisional rules-bound strategy.
 * Uses a constructed skirmish so combat begins quickly; not a DOS AI claim. */
export function makeAiVsAiSkirmishLab(): Game {
  const g = makeCloseQuartersLab();
  g.scenario = 'ai-vs-ai';
  g.events.push({
    id: g.nextEventId++, round: g.round, recipient: null, kind: 'system',
    message: 'AI versus AI laboratory: both factions act automatically. Advance rounds to observe a deterministic skirmish.',
  });
  return g;
}

/** Clean production opening on the lab terrain; exact DOS placement is unverified. */
export function makeAiVsAiLab(): Game {
  const g = makeRulesLab();
  g.scenario = 'ai-vs-ai';
  g.units = [];
  g.nextId = 1;
  g.events = [];
  g.nextEventId = 1;
  // Mirror the home ports relative to their island centers (Blue: 24 - 8,
  // Red: 92 - 76). Give Red a short eastern harbor rather than the long
  // artificial channel in the general rules-lab fixture.
  const redHome = g.cities.find(city => city.id === 'c-red')!;
  redHome.position = {x: 92, y: 36};
  for (let x = 81; x <= 92; x++) g.tiles[36 * g.width + x] = 'land';
  for (let x = 93; x <= 94; x++) g.tiles[36 * g.width + x] = 'sea';
  for (const faction of ['blue', 'red', 'green'] as const) g.knowledge[faction] = emptyKnowledge(g);
  updateAllKnowledge(g);
  g.events.push({
    id: g.nextEventId++, round: 1, recipient: null, kind: 'system',
    message: 'Clean computer campaign: one city each, no starting units. Production begins on each faction turn. Lab terrain; original DOS placement is not verified.',
  });
  return g;
}
