import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicChartGlyphs,
  classicChartTable,
  classicLandTable2AD8Passable,
  classicRoutePath,
  classicRouteStep,
  getPlayerViewShared,
  labRoundPhases,
  makeCampaignMap,
  makeRulesLab,
  playable,
  updateAllKnowledge,
} from '../dist/engine/index.js';

// Glyphs as ALG-AI-001 writes them for player slot 1 (blue): 4 city, 5 army,
// 6 fighter over land, 7 fighter over sea, 8–13 destroyer … battleship. Red is
// slot 2 (14–23). 0 uncharted, 1 neutral city, 2 sea, 3 land.
const game = { width: 6, height: 3, players: [{ id: 'blue' }, { id: 'red' }] };
const unit = (id, owner, kind, x, y, aboard = null) => ({ id, owner, kind, position: { x, y }, aboard });
const cell = (terrain, city = null) => ({ terrain, visible: true, city });

/** One row of six squares. Row 1: uncharted, sea, land, neutral city, blue city, red city. */
function view(ownUnits = [], enemies = []) {
  const cells = Array.from({ length: 18 }, () => cell('sea'));
  cells[6] = { terrain: null, visible: false, city: null };
  cells[8] = cell('land');
  cells[9] = cell('land', { id: 'n', owner: null });
  cells[10] = cell('land', { id: 'b', owner: 'blue' });
  cells[11] = cell('land', { id: 'r', owner: 'red' });
  cells[13] = cell('land');
  cells[14] = cell('land');
  return { width: 6, height: 3, active: 'blue', round: 1, cells, ownUnits, enemies, events: [] };
}
const passes = (table, glyph) => table[glyph] === 1;

test('the chart shows uncharted, terrain, cities and units as DOS glyphs', () => {
  const glyphs = classicChartGlyphs(game, view(), 'blue');
  assert.deepEqual([...glyphs.slice(6, 12)], [0, 2, 3, 1, 4, 14]);

  const own = [
    unit('a', 'blue', 'army', 2, 1),
    unit('f', 'blue', 'fighter', 1, 2),
    unit('t', 'blue', 'transport', 0, 0),
    unit('c', 'blue', 'carrier', 1, 0),
    unit('in', 'blue', 'army', 4, 1),
    unit('on', 'blue', 'army', 2, 0, 't'),
  ];
  const enemies = [{ id: 'e', owner: 'red', kind: 'army', position: { x: 1, y: 2 }, observedRound: 1, stale: true },
    { id: 'd', owner: 'red', kind: 'destroyer', position: { x: 3, y: 0 }, observedRound: 1, stale: false }];
  const seen = classicChartGlyphs(game, view(own, enemies), 'blue');
  assert.equal(seen[8], 5, 'own army on land');
  assert.equal(seen[13], 6, 'own fighter over land shows over the red army sighting');
  assert.equal(seen[0], 9, 'own transport');
  assert.equal(seen[1], 12, 'own carrier');
  assert.equal(seen[10], 4, 'a city shows as the city whatever is inside');
  assert.equal(seen[2], 2, 'an army aboard does not show');
  assert.equal(seen[3], 18, 'red destroyer');
});

test('every DOS search table passes uncharted squares except the two city tables', () => {
  const army = unit('a', 'blue', 'army', 2, 1);
  const ship = unit('s', 'blue', 'destroyer', 1, 1);
  const fighter = unit('f', 'blue', 'fighter', 1, 1);
  for (const grade of [1, 2]) {
    for (const u of [army, ship, fighter]) assert.ok(passes(classicChartTable(game, u, grade, 'unit-mask'), 0), `${u.kind} grade ${grade}`);
  }
  assert.ok(passes(classicChartTable(game, ship, 1, 'sea-2b3e'), 0));
});

test('the army mask enters neutral and enemy cities and land units, not its own city or the sea', () => {
  const blue = classicChartTable(game, unit('a', 'blue', 'army', 2, 1), 1, 'unit-mask');
  for (const g of [1, 3, 5, 6, 14, 15, 16]) assert.ok(passes(blue, g), `glyph ${g}`);
  for (const g of [2, 4, 7, 8, 13, 17, 18]) assert.ok(!passes(blue, g), `glyph ${g}`);
  const red = classicChartTable(game, unit('a', 'red', 'army', 2, 1), 1, 'unit-mask');
  assert.ok(passes(red, 4) && !passes(red, 14), 'red enters blue cities, not its own');
});

test('grade 1 ships use mask A with their own ships; grade 2 ships, transports too, use mask B without', () => {
  for (const kind of ['destroyer', 'transport']) {
    const a = classicChartTable(game, unit('s', 'blue', kind, 1, 1), 1, 'unit-mask');
    const b = classicChartTable(game, unit('s', 'blue', kind, 1, 1), 2, 'unit-mask');
    assert.ok(passes(a, 2) && passes(b, 2), 'open sea, coastal or not');
    assert.ok(passes(a, 8) && !passes(b, 8), `${kind}: own destroyer`);
    assert.ok(passes(a, 18) && passes(b, 18), `${kind}: red destroyer`);
    for (const g of [1, 3, 4, 14]) assert.ok(!passes(a, g) && !passes(b, g), `${kind}: glyph ${g}`);
  }
});

test('the 006C sea table passes only uncharted, sea and fighters over sea', () => {
  const table = classicChartTable(game, unit('a', 'blue', 'army', 2, 1), 2, 'sea-2b3e');
  assert.deepEqual([...table.keys()].filter(g => table[g] === 1), [0, 2, 7, 17, 27]);
});

test("Empirata's 2AD8 army search agrees with the DOS table on every charted square of a late game", () => {
  // DS:2AD8: 0, 1, 3, 5, 6, 15, 16, 25, 26.
  const allowed = new Set([0, 1, 3, 5, 6, 15, 16, 25, 26]);
  let g = makeCampaignMap('continents', 17, 'ai-vs-ai', false, { algorithm: 'organic-v1', aiPolicy: { kind: 'classic-dos', grade: 2 } });
  for (let round = 0; round < 80; round++) for (const phase of labRoundPhases(g)) g = phase(g);
  let checked = 0;
  for (const faction of ['blue', 'red']) {
    const v = getPlayerViewShared(g, faction);
    const glyphs = classicChartGlyphs(g, v, faction);
    for (let i = 0; i < glyphs.length; i++) {
      const pos = { x: i % g.width, y: Math.floor(i / g.width) };
      if (!playable(g, pos)) continue;
      assert.equal(classicLandTable2AD8Passable(g, v, pos), allowed.has(glyphs[i]), `${faction} ${pos.x},${pos.y} glyph ${glyphs[i]}`);
      checked++;
    }
  }
  assert.ok(checked > 1000);
});

test("the computer's ship plans through uncharted water, and its route line does too", () => {
  const g = makeRulesLab();
  g.tiles.fill('sea');
  g.cities = [];
  const ship = { ...g.units.find(u => u.kind === 'destroyer'), position: { x: 10, y: 25 } };
  g.units = [ship];
  updateAllKnowledge(g, false);
  const goal = { x: 40, y: 25 };
  assert.equal(getPlayerViewShared(g, 'blue').cells[25 * g.width + 30].terrain, null, 'the water between is uncharted');
  const step = classicRouteStep(g, ship, goal, 2);
  assert.ok(step, 'the computer finds a step');
  assert.equal(step.x, 11);
  const line = classicRoutePath(g, ship, goal, 2);
  assert.ok(line, 'the route line is drawn');
  assert.deepEqual(line[1], step);
  assert.deepEqual(line.at(-1), goal);
});
