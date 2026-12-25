import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import {
  advanceLabRound,
  endTurn,
  gameOutcome,
  shownRound,
  getPlayerView,
  exportSave,
  labRoundPhases,
  labRoundSteps,
  makeCampaignMap,
  setMoveTracer,
  mergeSpectatorPlayerViews,
} from '../dist/engine/index.js';
import { soundCues } from '../dist/ui/sound-cues.js';

const makeCampaignMapExport = makeCampaignMap;

const source = await readFile(new URL('../dist/ui/main.js', import.meta.url), 'utf8');
// The slice calls t() for its labels; give it the real catalog lookup.
const { t } = await import('../dist/ui/text.js');

function harness({ repeat = true, roundsPerAdvance = 1, finishRound = Infinity, now = () => 0 } = {}) {
  const nodes = new Map();
  const timers = new Map();
  let timerId = 0;
  let paints = 0;
  const saves = [];
  const el = key => {
    if (!nodes.has(key)) nodes.set(key, { textContent: '', hidden: true, disabled: false });
    return nodes.get(key);
  };
  let game = makeCampaignMap('continents', 77, 'ai-vs-ai', false, { algorithm: 'organic-v1', density: 'sparse' });
  const c = vm.createContext({
    t,
    game,
    liveMatch: null,
    observer: 'blue',
    spectatorMode: 'both',
    revealSpectatorTerrain: true,
    gameOutcome: g =>
      g.round >= finishRound ? { state: 'finished', winner: null } : gameOutcome(g),
    shownRound,
    el,
    document: { getElementById: el, hidden: false },
    getPlayerView,
    mergeSpectatorPlayerViews,
    endTurn,
    makeCampaignMap: makeCampaignMapExport,
    advanceLabRound,
    labRoundPhases,
    labRoundSteps,
    setMoveTracer,
    // The real cue choice runs on every change; the audio itself is not part of this harness.
    soundCues,
    playCues: () => {},
    refresh: () => {
      paints++;
    },
    saveLocally: g => {
      saves.push(g.round);
      return Promise.resolve();
    },
    setTimeout: fn => {
      timers.set(++timerId, fn);
      return timerId;
    },
    clearTimeout: key => timers.delete(key),
    window: { setTimeout: fn => { timers.set(++timerId, fn); return timerId; }, clearTimeout: key => timers.delete(key) },
    performance: { now },
    requestAnimationFrame: fn => fn(),
    cancelAnimationFrame: () => {},
  });
  vm.runInContext(source.slice(source.indexOf('let playback ='), source.indexOf('function resize()')), c);
  vm.runInContext(`roundsPerAdvance=${roundsPerAdvance}`, c);
  return {
    run: s => vm.runInContext(s, c),
    step: () => {
      const next = timers.entries().next().value;
      assert.ok(next, 'expected a pending playback timer');
      const [key, fn] = next;
      timers.delete(key);
      fn();
    },
    game: () => c.game,
    timers: () => timers.size,
    paints: () => paints,
    saves: () => [...saves],
  };
}

test('Classic campaign CvC survives through first production waves (seed 42)', () => {
  const h = harness({ repeat: true, roundsPerAdvance: 1 });
  h.run('game=makeCampaignMap("continents", 42, "ai-vs-ai", false, { algorithm: "organic-v1", density: "sparse" });');
  h.run('startRoundPlayback(true)');
  for (let i = 0; i < 200 && h.game().round < 10; i++) {
    if (h.timers() === 0) break;
    h.step();
  }
  assert.ok(h.game().round >= 10, `stopped early at round ${h.game().round}`);
  assert.ok(h.game().units.length > 0);
});

test('Classic campaign CvC repeat autoplay advances past round 2', () => {
  const h = harness({ repeat: true, roundsPerAdvance: 1 });
  h.run('startRoundPlayback(true)');
  const startRound = h.game().round;
  let steps = 0;
  while (steps < 80 && h.game().round < startRound + 3) {
    if (h.timers() === 0) break;
    h.step();
    steps++;
  }
  assert.ok(
    h.game().round >= startRound + 3,
    `expected ≥3 rounds advanced (started ${startRound}, now ${h.game().round}, steps ${steps}, timers ${h.timers()})`,
  );
  assert.equal(h.game().active, 'blue');
});

test('Classic campaign CvC repeat autoplay keeps scheduling timers', () => {
  const h = harness({ repeat: true, roundsPerAdvance: 1 });
  h.run('startRoundPlayback(true)');
  for (let i = 0; i < 12; i++) h.step();
  assert.ok(h.timers() > 0 || h.game().round > 2, 'playback should continue or advance multiple rounds');
});

test('pausePlayback normalizes an interrupted opponent turn back to blue', () => {
  const h = harness({ repeat: true, roundsPerAdvance: 1 });
  h.run('startRoundPlayback(true)');
  h.step();
  h.run('game.active="red";openRound=null;');
  assert.equal(h.game().active, 'red');
  h.run('pausePlayback()');
  assert.equal(h.game().active, 'blue');
  h.run('startRoundPlayback(true)');
  for (let i = 0; i < 20 && h.game().round < 2; i++) h.step();
  assert.ok(h.game().round >= 2);
  assert.equal(h.game().active, 'blue');
});

test('a round runs in slices, and Pause mid-round leaves the game as it was', () => {
  // A clock that jumps past the slice budget on every reading: one step per timer.
  let clock = 0;
  const h = harness({ repeat: false, roundsPerAdvance: 1, now: () => (clock += 1000) });
  const before = exportSave(h.game());
  let expected = h.game();
  for (const phase of labRoundPhases(expected)) expected = phase(expected);

  h.run('startRoundPlayback(false)');
  for (let i = 0; i < 3; i++) h.step();
  assert.equal(exportSave(h.game()), before, 'the game does not change while a round is being computed');
  assert.ok(h.timers() > 0, 'the round is still in progress after three slices');

  h.run('pausePlayback()');
  assert.equal(h.timers(), 0);
  assert.equal(exportSave(h.game()), before, 'Pause drops the partial round');

  h.run('startRoundPlayback(false)');
  let steps = 0;
  while (h.timers() > 0 && steps++ < 5000) h.step();
  assert.ok(steps > 3, `the round took several slices (${steps})`);
  assert.equal(exportSave(h.game()), exportSave(expected), 'the replayed round equals an uninterrupted one');
});


test("against the computer, its turn runs in slices and nothing can change the game meanwhile", () => {
  let clock = 0;
  const h = harness({ now: () => (clock += 1000) });
  // The slice under test draws through the real renderer and selection; stand those in.
  h.run('paint=()=>{};selectFirstAwaiting=()=>{};syncUndoButton=()=>{};');
  h.run('game=makeCampaignMap("continents", 11, "user-vs-computer", false, { algorithm: "organic-v1", aiPolicy: { kind: "classic-dos", grade: 1 } });');
  for (let i = 0; i < 40; i++) h.run('game=advanceLabRound(game)');
  const before = exportSave(h.game());
  const expected = exportSave(advanceLabRound(h.game()));

  h.run('computerTakesTurn()');
  h.step();
  h.step();
  assert.ok(h.timers() > 0, 'the turn is still being worked out after two slices');
  assert.equal(exportSave(h.game()), before, 'the game does not change during the turn');
  assert.equal(h.run('dispatch(()=>({...game,round:999}),true)'), false, 'a move is refused while the computer moves');
  assert.equal(exportSave(h.game()), before);
  h.run('computerTakesTurn()');
  assert.equal(h.timers(), 1, 'a second end of turn does not start a second computer turn');

  let steps = 0;
  while (h.timers() > 0 && steps++ < 5000) h.step();
  assert.equal(exportSave(h.game()), expected, 'the sliced turn equals advanceLabRound');
  assert.equal(h.run('dispatch(()=>game,true)'), true, 'moves are accepted again afterwards');
});

test("a computer turn in progress is dropped when the game is replaced", () => {
  let clock = 0;
  const h = harness({ now: () => (clock += 1000) });
  h.run('paint=()=>{};selectFirstAwaiting=()=>{};syncUndoButton=()=>{};');
  h.run('game=makeCampaignMap("continents", 11, "user-vs-computer", false, { algorithm: "organic-v1", aiPolicy: { kind: "classic-dos", grade: 1 } });');
  for (let i = 0; i < 40; i++) h.run('game=advanceLabRound(game)');
  h.run('computerTakesTurn()');
  h.step();
  h.run('game=makeCampaignMap("continents", 12, "user-vs-computer", false, { algorithm: "organic-v1", aiPolicy: { kind: "classic-dos", grade: 1 } });');
  const replaced = exportSave(h.game());
  h.step();
  assert.equal(h.timers(), 0, 'the old turn stops');
  assert.equal(exportSave(h.game()), replaced, 'the new game is untouched');
  assert.equal(h.run('dispatch(()=>game,true)'), true, 'the new game accepts moves');
});
