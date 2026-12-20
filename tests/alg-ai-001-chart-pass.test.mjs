import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicDosPlayerIndex,
  classicRoutePath,
  classicTilePassableChart,
  getPlayerView,
  makeRulesLab,
  updateAllKnowledge,
} from '../dist/engine/index.js';

test('unknown chart cells block classic chart passability', () => {
  const g = makeRulesLab();
  updateAllKnowledge(g);
  const view = getPlayerView(g, 'blue');
  const ship = g.units.find(u => u.kind === 'destroyer');
  const pos = { x: 50, y: 30 };
  g.knowledge.blue.terrain[pos.y * g.width + pos.x] = null;
  view.cells[pos.y * g.width + pos.x] = { terrain: null, visible: false, city: null };
  assert.equal(g.tiles[pos.y * g.width + pos.x], 'sea');
  assert.equal(classicTilePassableChart(g, view, 'blue', ship, pos), false);
});

test('chart passability uses city intel owner for glyph', () => {
  const g = makeRulesLab();
  updateAllKnowledge(g);
  const view = getPlayerView(g, 'blue');
  const redCity = g.cities.find(c => c.owner === 'red');
  const army = g.units.find(u => u.kind === 'army');
  assert.equal(classicTilePassableChart(g, view, 'blue', army, redCity.position), false);
  assert.equal(classicTilePassableChart(g, view, 'blue', army, g.cities.find(c => c.id === 'c-blue').position), true);
});

test('a third player\'s army gets a route over its own charted land', () => {
  // The old rows (image `0x2E410`) let no land glyph through for the third
  // player, so its armies never had a route drawn.
  const g = makeRulesLab();
  g.tiles.fill('land');
  const city = g.cities.find(c => c.id === 'c-blue');
  const army = { ...g.units.find(u => u.kind === 'army' && u.owner === 'blue'), position: { ...city.position } };
  g.units = [army];
  updateAllKnowledge(g, false);
  g.knowledge.blue.terrain.fill('land');
  // Blue becomes the third player slot; the two sides ahead of it take no part.
  const first = g.players[0];
  g.players.unshift({ ...first, id: 'p-a' }, { ...first, id: 'p-b' });
  assert.equal(classicDosPlayerIndex(g, 'blue'), 2);
  const view = getPlayerView(g, 'blue');
  const step = { x: city.position.x + 1, y: city.position.y };
  assert.equal(classicTilePassableChart(g, view, 'blue', army, step), true);
  const goal = { x: city.position.x + 3, y: city.position.y };
  assert.equal(classicRoutePath(g, army, goal, 1)?.length, 4);
});

test('a grade-2 destroyer\'s route may cross coastal water (DOS has no coastal rule)', () => {
  const g = makeRulesLab();
  g.tiles.fill('sea');
  g.tiles[30 * g.width + 50] = 'land';
  const dd = { ...g.units.find(u => u.kind === 'destroyer' && u.owner === 'blue'), position: { x: 49, y: 31 } };
  g.units = [dd];
  updateAllKnowledge(g, false);
  const view = getPlayerView(g, 'blue');
  const coastal = { x: 50, y: 31 };
  assert.equal(classicTilePassableChart(g, view, 'blue', dd, coastal), true);
  assert.equal(classicTilePassableChart(g, view, 'blue', dd, { x: 50, y: 30 }), false);
  const path = classicRoutePath(g, dd, coastal, 2);
  assert.ok(path);
  assert.deepEqual(path.at(-1), coastal);
});
