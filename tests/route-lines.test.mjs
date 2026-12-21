import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceLabRound,
  classicComputerMoves,
  classicDosPlayerIndex,
  classicRoutePath,
  classicRouteStep,
  getPlayerView,
  knowledgeRoutePath,
  makeCampaignMap,
  makeRulesLab,
  runMoveToOrders,
  unitOrderPath,
  updateAllKnowledge,
} from '../dist/engine/index.js';

// A route line is drawn by the rules that move the unit
// (`agents/route-lines-trace-2026-12-20.md`).

const CLASSIC = { kind: 'classic-dos', grade: 1 };

test('the classic executor moves the computer sides only', () => {
  const cvc = makeCampaignMap('continents', 7, 'ai-vs-ai', false, { size: 'small', aiPolicy: CLASSIC });
  assert.equal(classicComputerMoves(cvc, 'blue'), true);
  assert.equal(classicComputerMoves(cvc, 'red'), true);
  const campaign = makeCampaignMap('continents', 7, 'user-vs-computer', false, { size: 'small', aiPolicy: CLASSIC });
  assert.equal(classicComputerMoves(campaign, 'blue'), false);
  assert.equal(classicComputerMoves(campaign, 'red'), true);
  const modern = makeCampaignMap('continents', 7, 'ai-vs-ai', false, { size: 'small', aiPolicy: { kind: 'modern' } });
  assert.equal(classicComputerMoves(modern, 'blue'), false);
});

test("a person's Move To into unexplored land draws the route its unit will follow", () => {
  const g = makeCampaignMap('continents', 7, 'user-vs-computer', false, { size: 'small', aiPolicy: CLASSIC });
  const city = g.cities.find(c => c.owner === 'blue');
  const view = getPlayerView(g, 'blue');
  const base = { id: 'probe', kind: 'army', owner: 'blue', position: { ...city.position }, order: { kind: 'none' }, spent: 0, aboard: null, hits: 1, fuel: null };
  g.units.push(base);
  let fog = 0;
  for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
    const d = { x: city.position.x + dx, y: city.position.y + dy };
    if (d.x < 1 || d.y < 1 || d.x >= g.width - 1 || d.y >= g.height - 1) continue;
    if (g.tiles[d.y * g.width + d.x] !== 'land') continue;
    if (view.cells[d.y * g.width + d.x]?.terrain !== null) continue;
    const unit = { ...base, order: { kind: 'move-to', destination: d } };
    const line = unitOrderPath(g, unit);
    assert.deepEqual(line, knowledgeRoutePath(g, unit, d), `${d.x},${d.y}`);
    assert.ok(line, `a line to ${d.x},${d.y}`);
    fog++;
  }
  assert.ok(fog > 20, `${fog} goals in the fog`);
});

test("a computer unit's line starts with the step the computer takes, and is never missing", () => {
  let g = makeCampaignMap('continents', 101, 'ai-vs-ai', false, { size: 'small', aiPolicy: CLASSIC });
  let checked = 0;
  for (let round = 1; round <= 100; round++) {
    g = advanceLabRound(g);
    if (round % 5) continue;
    for (const unit of g.units) {
      if (unit.aboard || unit.order.kind !== 'move-to') continue;
      const d = unit.order.destination;
      if (unit.position.x === d.x && unit.position.y === d.y) continue;
      const step = classicRouteStep(g, unit, d, CLASSIC.grade);
      const line = unitOrderPath(g, unit);
      assert.deepEqual(line?.[1] ?? null, step, `${unit.id} to ${d.x},${d.y}`);
      checked++;
    }
  }
  assert.ok(checked > 10, `${checked} computer orders`);
});

test("a live match's Red seat is a person: its line follows routeStep", () => {
  const g = makeCampaignMap('continents', 7, 'user-vs-computer', false, { size: 'small', aiPolicy: CLASSIC });
  const city = g.cities.find(c => c.owner === 'red');
  const d = { x: city.position.x + 6, y: city.position.y };
  const unit = { id: 'seat', kind: 'army', owner: 'red', position: { ...city.position }, order: { kind: 'move-to', destination: d }, spent: 0, aboard: null, hits: 1, fuel: null };
  g.units.push(unit);
  assert.deepEqual(unitOrderPath(g, unit, false), knowledgeRoutePath(g, unit, d));
  assert.deepEqual(unitOrderPath(g, unit), classicRoutePath(g, unit, d, CLASSIC.grade));
});

test("a third player's army gets a route line over land", () => {
  // The rows deleted in 0.13.2 let no land glyph through for the third player.
  const g = makeRulesLab();
  g.tiles.fill('land');
  const city = g.cities.find(c => c.id === 'c-blue');
  const army = { ...g.units.find(u => u.kind === 'army' && u.owner === 'blue'), position: { ...city.position } };
  g.units = [army];
  updateAllKnowledge(g, false);
  g.knowledge.blue.terrain.fill('land');
  const first = g.players[0];
  g.players.unshift({ ...first, id: 'p-a' }, { ...first, id: 'p-b' });
  assert.equal(classicDosPlayerIndex(g, 'blue'), 2);
  const goal = { x: city.position.x + 3, y: city.position.y };
  assert.equal(classicRoutePath(g, army, goal, 1)?.length, 4);
  assert.equal(knowledgeRoutePath(g, army, goal)?.length, 4);
});

test("a person's escort draws the route to its station near its target, and sails it", () => {
  const g = makeCampaignMap('islands', 7, 'user-vs-computer', false, { size: 'small', aiPolicy: CLASSIC });
  g.tiles.fill('sea');
  g.cities = [];
  const base = { owner: 'blue', spent: 0, aboard: null, hits: 1, fuel: null, order: { kind: 'none' } };
  const transport = { ...base, id: 't1', kind: 'transport', position: { x: 20, y: 15 } };
  const escort = { ...base, id: 'd1', kind: 'destroyer', position: { x: 14, y: 15 }, order: { kind: 'escort', targetId: 't1' } };
  g.units = [transport, escort];
  updateAllKnowledge(g, false);
  const line = unitOrderPath(g, escort);
  assert.ok(line, 'a line is drawn');
  assert.deepEqual(line[0], escort.position);
  const end = line.at(-1);
  const gap = Math.max(Math.abs(end.x - 20), Math.abs(end.y - 15));
  assert.ok(gap >= 1 && gap <= 2, 'it ends one or two squares from the transport (manual p. 39)');
  const moved = runMoveToOrders(g).units.find(u => u.id === 'd1');
  const at = line.findIndex(p => p.x === moved.position.x && p.y === moved.position.y);
  assert.ok(at > 0, `the escort moved along its line to ${moved.position.x},${moved.position.y}`);
  // On station near its target, an escort stays: no line.
  const beside = { ...escort, position: { x: 19, y: 15 } };
  g.units = [transport, beside];
  assert.equal(unitOrderPath(g, beside), null);
});
