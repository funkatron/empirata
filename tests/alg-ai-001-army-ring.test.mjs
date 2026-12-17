import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLASSIC_ARMY_RING_SLOTS,
  classicArmyActivation,
  classicArmyRingDestination,
  classicForgetArmyRingSquare,
  classicRememberArmyLocation,
  exportSave,
  getPlayerView,
  importSave,
  makeRulesLab,
  playAiOpponent,
  setOrder,
  updateAllKnowledge,
} from '../dist/engine/index.js';

function lab() {
  const g = makeRulesLab();
  g.tiles.fill('land');
  g.cities = [];
  g.units = [];
  g.active = 'blue';
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  return g;
}

function army(id, owner, x, y, extra = {}) {
  return {
    id, owner, kind: 'army', position: { x, y },
    order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null, ...extra,
  };
}

test('0x1EA94 fills the highest empty slot, ignores a duplicate, and shifts when full', () => {
  const g = lab();
  classicRememberArmyLocation(g, 'blue', { x: 4, y: 4 });
  classicRememberArmyLocation(g, 'blue', { x: 4, y: 4 });
  const slots = g.classicArmyRing.blue;
  assert.equal(slots.length, CLASSIC_ARMY_RING_SLOTS);
  assert.deepEqual(slots[19], { x: 4, y: 4 });
  assert.equal(slots[18], null);
  classicRememberArmyLocation(g, 'blue', { x: 6, y: 4 });
  assert.deepEqual(slots[18], { x: 6, y: 4 });
  assert.deepEqual(slots[19], { x: 4, y: 4 });

  for (let n = 0; n < 18; n++) classicRememberArmyLocation(g, 'blue', { x: 8 + n, y: 4 });
  assert.equal(slots.every(slot => slot), true);
  classicRememberArmyLocation(g, 'blue', { x: 30, y: 8 });
  assert.deepEqual(slots[0], { x: 30, y: 8 });
  assert.deepEqual(slots[1], { x: 25, y: 4 });
  assert.deepEqual(slots[19], { x: 6, y: 4 });
});

test('a sighted enemy army is stored, and a modern game does not grow the ring', () => {
  const g = lab();
  g.units = [army('blue', 'blue', 10, 25), army('red', 'red', 11, 25)];
  updateAllKnowledge(g);
  assert.deepEqual(g.classicArmyRing.blue[19], { x: 11, y: 25 });

  const modern = lab();
  modern.aiPolicy = { kind: 'modern-experimental' };
  modern.units = [army('blue', 'blue', 10, 25), army('red', 'red', 11, 25)];
  updateAllKnowledge(modern);
  assert.equal(modern.classicArmyRing, undefined);
});

test('0x499E clears the square a unit is standing on', () => {
  const g = lab();
  classicRememberArmyLocation(g, 'blue', { x: 10, y: 25 });
  classicForgetArmyRingSquare(g, 'blue', { x: 10, y: 25 });
  assert.equal(g.classicArmyRing.blue[19], null);
});

test('0x1F5F4 sends the army to the first slot within 12 that has a land path', () => {
  const g = lab();
  g.units = [army('a', 'blue', 10, 25)];
  g.classicArmyRing = { blue: Array.from({ length: 20 }, () => null) };
  g.classicArmyRing.blue[0] = { x: 23, y: 25 };
  g.classicArmyRing.blue[1] = { x: 12, y: 25 };
  const view = getPlayerView(g, 'blue');
  assert.deepEqual(classicArmyRingDestination(g, view, g.units[0]), { x: 12, y: 25 });

  let claims = 0;
  const act = classicArmyActivation(
    g, 'blue', 'a', 1,
    (gg, order) => setOrder(gg, 'a', order, true),
    () => { claims += 1; return { game: g, claimed: false }; },
  );
  assert.equal(claims, 0);
  assert.deepEqual(act.game.units.find(u => u.id === 'a').order, {
    kind: 'move-to', destination: { x: 12, y: 25 },
  });
  assert.ok(act.step);
  const turned = playAiOpponent(g, 'blue');
  const moved = turned.units.find(u => u.id === 'a');
  assert.ok(Math.abs(moved.position.x - 10) + Math.abs(moved.position.y - 25) > 0);
});

test('the army\'s own square is not an order; a sea square is one only with land beside it', () => {
  // `1A9E:004C` reaches the goal square whatever its glyph (`0x1B01A` [D]).
  const ring = (g, slots) => {
    g.classicArmyRing = { blue: Array.from({ length: 20 }, () => null) };
    slots.forEach((slot, i) => { g.classicArmyRing.blue[i] = slot; });
  };
  const activate = g => classicArmyActivation(
    g, 'blue', 'a', 1,
    (gg, order) => setOrder(gg, 'a', order, true),
    () => null,
  );
  const shore = lab();
  shore.units = [army('a', 'blue', 10, 25)];
  const sea = 25 * shore.width + 14;
  shore.tiles[sea] = 'sea';
  shore.knowledge.blue.terrain[sea] = 'sea';
  ring(shore, [{ x: 14, y: 25 }, { x: 10, y: 25 }]);
  const toShore = activate(shore);
  const walker = toShore.game.units.find(u => u.id === 'a');
  assert.equal(walker.order.kind, 'move-to');
  assert.deepEqual(walker.order.destination, { x: 14, y: 25 });
  assert.equal(toShore.game.classicArmyRing.blue[1], null);

  const open = lab();
  open.units = [army('a', 'blue', 10, 25)];
  for (let y = 24; y <= 26; y++) for (let x = 13; x <= 15; x++) {
    open.tiles[y * open.width + x] = 'sea';
    open.knowledge.blue.terrain[y * open.width + x] = 'sea';
  }
  ring(open, [{ x: 14, y: 25 }, { x: 10, y: 25 }]);
  const stays = activate(open);
  assert.equal(stays.game.units.find(u => u.id === 'a').order.kind, 'none');
  assert.equal(stays.game.classicArmyRing.blue[1], null);
});

test('the ring round-trips and a short list is rejected', () => {
  const g = lab();
  classicRememberArmyLocation(g, 'blue', { x: 4, y: 4 });
  const loaded = importSave(exportSave(g));
  assert.deepEqual(loaded.classicArmyRing.blue[19], { x: 4, y: 4 });
  loaded.classicArmyRing.blue = [null];
  assert.throws(() => importSave(exportSave(loaded)), /Invalid classic army ring/);
});
