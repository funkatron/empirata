import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicEmptyTransportReissue,
  getPlayerView,
  makeAiVsAiLab,
  playAiOpponent,
  updateAllKnowledge,
} from '../dist/engine/index.js';

function ship(x, y) {
  return {
    id: 't', owner: 'blue', kind: 'transport', position: { x, y },
    order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null,
  };
}

function city(id, x, y, production, owner = 'blue') {
  return { id, position: { x, y }, owner, production, progress: 1, firstCycle: false };
}

function landBlock(g) {
  for (let y = 20; y <= 24; y++) {
    for (let x = 30; x <= 34; x++) g.tiles[y * g.width + x] = 'land';
  }
}

function lab(units, cities) {
  const g = makeAiVsAiLab();
  landBlock(g);
  g.units = units;
  g.cities = cities;
  g.rng = { seed: 5, draws: 0 };
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.active = 'blue';
  updateAllKnowledge(g);
  return g;
}

test('0x1D92C sails to an own inland army city and skips the others', () => {
  const g = lab(
    [ship(30, 20)],
    [
      city('home', 30, 20, 'fighter'),
      city('army', 31, 20, 'army'),
      city('enemy', 32, 20, 'army', 'red'),
      city('fighters', 30, 21, 'fighter'),
    ],
  );
  const before = g.rng.draws;
  const hit = classicEmptyTransportReissue(g, getPlayerView(g, 'blue'), g.units[0], 1);
  assert.deepEqual(hit.destination, { x: 31, y: 20 });
  assert.equal(hit.sailOrder, 0xe);
  assert.equal(hit.wanderHeading, null);
  assert.equal(hit.game.rng.draws, before);
});

test('0x1D92C skips an army city that has charted sea beside it', () => {
  const g = lab([ship(40, 30)], [city('port', 42, 30, 'army')]);
  for (let y = 28; y <= 32; y++) {
    for (let x = 38; x <= 44; x++) {
      g.tiles[y * g.width + x] = 'sea';
      g.knowledge.blue.terrain[y * g.width + x] = 'sea';
    }
  }
  g.tiles[30 * g.width + 42] = 'land';
  g.knowledge.blue.terrain[30 * g.width + 42] = 'land';
  updateAllKnowledge(g);
  const issued = classicEmptyTransportReissue(g, getPlayerView(g, 'blue'), g.units[0], 1);
  assert.equal(issued.destination, null);
  assert.equal(issued.sailOrder, 0xe);
  assert.equal(typeof issued.wanderHeading, 'number');
  assert.equal(issued.game.rng.draws, g.rng.draws + 1);
});

test('0x1D92C skips a city a remembered army can reach and rolls again on the next miss', () => {
  const g = lab([ship(30, 20)], [city('home', 30, 20, 'fighter'), city('army', 31, 20, 'army')]);
  g.classicArmyRing = { blue: [] };
  for (let i = 0; i < 20; i++) g.classicArmyRing.blue.push(null);
  g.classicArmyRing.blue[0] = { x: 31, y: 21 };
  const blocked = classicEmptyTransportReissue(g, getPlayerView(g, 'blue'), g.units[0], 1);
  assert.equal(blocked.destination, null);
  assert.equal(blocked.game.rng.draws, 1);

  const again = classicEmptyTransportReissue(blocked.game, getPlayerView(blocked.game, 'blue'), blocked.game.units[0], 1);
  assert.equal(again.destination, null);
  assert.equal(again.game.rng.draws, 2);
});

test('an empty transport with nothing inland wanders under sail order 0xE', () => {
  const g = lab([ship(5, 2)], []);
  g.tiles[2 * g.width + 5] = 'sea';
  g.knowledge.blue.terrain[2 * g.width + 5] = 'sea';
  for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = 5 + d[0];
    const y = 2 + d[1];
    g.tiles[y * g.width + x] = 'sea';
    g.knowledge.blue.terrain[y * g.width + x] = 'sea';
  }
  const turned = playAiOpponent(g, 'blue');
  const moved = turned.units.find(u => u.id === 't');
  assert.equal(moved.classicSailOrder, 0xe);
  assert.notDeepEqual(moved.position, { x: 5, y: 2 });
  assert.ok(moved.classicWander);
  const again = playAiOpponent(turned, 'blue');
  assert.ok(again.rng.draws > turned.rng.draws);
});
