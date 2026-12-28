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

test("a live match's Red seat is a person: its line follows a person's route", () => {
  const g = makeCampaignMap('continents', 7, 'user-vs-computer', false, { size: 'small', aiPolicy: CLASSIC });
  const city = g.cities.find(c => c.owner === 'red');
  const d = { x: city.position.x + 6, y: city.position.y };
  const unit = { id: 'seat', kind: 'army', owner: 'red', position: { ...city.position }, order: { kind: 'move-to', destination: d }, spent: 0, aboard: null, hits: 1, fuel: null };
  g.units.push(unit);
  assert.deepEqual(unitOrderPath(g, unit, false), knowledgeRoutePath(g, unit, d, true));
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

/** Open sea with one Blue destroyer, all of it explored, for looking at the shape of its route. */
function openSea(position, land = []) {
  const g = makeRulesLab();
  g.tiles.fill('sea');
  g.cities = [];
  for (const { x, y } of land) g.tiles[y * g.width + x] = 'land';
  const ship = { id: 'd1', kind: 'destroyer', owner: 'blue', position, order: { kind: 'none' }, spent: 0, aboard: null, damage: 0, fuel: null };
  g.units = [ship];
  updateAllKnowledge(g, false);
  g.knowledge.blue.terrain = g.tiles.map(tile => (tile === 'sea' ? 'sea' : 'land'));
  return { g, ship };
}
const stepsOf = path => path.slice(1).map((p, i) => `${p.x - path[i].x},${p.y - path[i].y}`);
const bendsIn = path => stepsOf(path).filter((step, i, all) => i > 0 && step !== all[i - 1]).length;
const chebyshev = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

test("a person's route on open ground is as short as can be and bends once at most", () => {
  const from = { x: 20, y: 15 };
  const { g, ship } = openSea(from);
  for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) {
    if (!dx && !dy) continue;
    const to = { x: from.x + dx, y: from.y + dy };
    if (to.x < 1 || to.y < 1 || to.x >= g.width - 1 || to.y >= g.height - 1) continue;
    const path = knowledgeRoutePath(g, ship, to);
    assert.equal(path.length - 1, chebyshev(from, to), `steps to ${to.x},${to.y}`);
    assert.ok(bendsIn(path) <= 1, `${dx},${dy}: ${stepsOf(path).join(' ')}`);
    // Never outside the box between the two squares: no swinging out and back.
    assert.ok(path.every(p => p.x >= Math.min(from.x, to.x) && p.x <= Math.max(from.x, to.x) &&
      p.y >= Math.min(from.y, to.y) && p.y <= Math.max(from.y, to.y)), `${dx},${dy}: ${stepsOf(path).join(' ')}`);
  }
});

test("a person's unit sails the line that was drawn, round land included", () => {
  const wall = Array.from({ length: 9 }, (_, i) => ({ x: 26, y: 11 + i }));
  const { g, ship } = openSea({ x: 20, y: 15 }, wall);
  const to = { x: 34, y: 16 };
  const line = knowledgeRoutePath(g, ship, to);
  assert.ok(line.every(p => !wall.some(w => w.x === p.x && w.y === p.y)));
  ship.order = { kind: 'move-to', destination: to };
  let game = g;
  const sailed = [];
  for (let round = 0; round < 10 && sailed.at(-1)?.x !== to.x; round++) {
    game = runMoveToOrders(game);
    sailed.push(game.units[0].position);
    game.units[0].spent = 0;
  }
  assert.deepEqual(sailed.at(-1), to);
  assert.ok(sailed.length > 2);
  for (const at of sailed) assert.ok(line.some(p => p.x === at.x && p.y === at.y), `${at.x},${at.y} is on the line`);
});

test('a computer under the modern policy keeps its own route, drawn and moved', () => {
  const { g, ship } = openSea({ x: 20, y: 15 });
  const to = { x: 32, y: 15 };
  g.scenario = 'ai-vs-ai';
  g.aiPolicy = { kind: 'modern-experimental' };
  ship.order = { kind: 'move-to', destination: to };
  const line = unitOrderPath(g, ship);
  assert.deepEqual(line, knowledgeRoutePath(g, ship, to, false));
  assert.notDeepEqual(line, knowledgeRoutePath(g, ship, to, true), 'this goal tells the two rules apart');
});
