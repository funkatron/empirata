import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicWarshipAttachTransport,
  classicWarshipComputerEscort,
  makeAiVsAiLab,
  playAiOpponent,
  updateAllKnowledge,
} from '../dist/engine/index.js';

function seaPool(g) {
  for (let y = 28; y <= 34; y++) {
    for (let x = 34; x <= 52; x++) g.tiles[y * g.width + x] = 'sea';
  }
}

function unit(id, owner, kind, x, y, order = { kind: 'none' }) {
  return {
    id, owner, kind, position: { x, y }, order,
    spent: 0, damage: 0, fuel: kind === 'fighter' ? 20 : null, aboard: null,
  };
}

function fleet(units, seed = 3) {
  const g = makeAiVsAiLab();
  seaPool(g);
  g.units = units;
  g.rng = { seed, draws: 0 };
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.active = 'blue';
  updateAllKnowledge(g);
  return g;
}

test('0x1DD44 takes the first sea-reachable own transport in slot order, not the nearest', () => {
  // seed 3 draws 48, and 48 % 4 === 0, so the scan starts at the land transport.
  // `1A9E:006C` reaches the goal square whatever its glyph (`0x1B01A`), so the land
  // transport sits inland, with no sea square beside it that a path could end next to.
  // Sight is one square, so both sea transports sit where the ships chart a path around each other.
  const g = fleet([
    unit('land', 'blue', 'transport', 40, 25),
    unit('far', 'blue', 'transport', 42, 30),
    unit('near', 'blue', 'transport', 41, 30),
    unit('dd', 'blue', 'destroyer', 40, 30),
  ]);
  const hit = classicWarshipAttachTransport(g, g.units[3], 1);
  assert.equal(hit.targetId, 'far');
  assert.equal(hit.game.rng.draws, 1);

  const enemy = fleet([
    unit('foe', 'red', 'transport', 42, 30),
    unit('dd', 'blue', 'destroyer', 40, 30),
  ], 2);
  const none = classicWarshipAttachTransport(enemy, enemy.units[1], 1);
  assert.equal(none.targetId, null);
  assert.equal(none.game.rng.draws, 1);
});

test('grade 1 re-picks an escort every activation; grade 2 keeps it until the transport is gone', () => {
  // Seed 2 draws 45, which is odd, so the reissue calls 0x1DC3C and finds no
  // known city. The next draw, 29216, is 2 mod 3, so the slot scan starts on
  // the destroyer and the first transport it keeps is b.
  const g = fleet([
    unit('b', 'blue', 'transport', 41, 30),
    unit('a', 'blue', 'transport', 40, 31),
    unit('dd', 'blue', 'destroyer', 40, 30, { kind: 'escort', targetId: 'a' }),
  ], 2);
  const grade1 = classicWarshipComputerEscort(g, g.units[2], 1);
  assert.equal(grade1.kind, 'attached');
  assert.equal(grade1.targetId, 'b');
  assert.equal(grade1.game.rng.draws, 2);

  const grade2 = classicWarshipComputerEscort(g, g.units[2], 2);
  assert.equal(grade2.kind, 'keep');
  assert.equal(g.rng.draws, 0);

  const gone = fleet([
    unit('b', 'blue', 'transport', 42, 30),
    unit('dd', 'blue', 'destroyer', 40, 30, { kind: 'escort', targetId: 'a' }),
  ]);
  const released = classicWarshipComputerEscort(gone, gone.units[1], 2);
  assert.equal(released.kind, 'release');
  assert.equal(gone.rng.draws, 0);
  const stillIdle = classicWarshipComputerEscort(
    { ...gone, units: gone.units.map(u => u.id === 'dd' ? { ...u, order: { kind: 'none' } } : u) },
    { ...gone.units[1], order: { kind: 'none' } },
    2,
  );
  assert.equal(stillIdle.kind, 'skip');
});

test('a wandering warship keeps order 3, and an off-map heading reissues into an escort', () => {
  const holding = fleet([
    unit('t', 'blue', 'transport', 41, 30),
    unit('dd', 'blue', 'destroyer', 40, 30),
  ]);
  holding.units[1].classicWander = { direction: 4 };
  const held = classicWarshipComputerEscort(holding, holding.units[1], 1);
  assert.equal(held.kind, 'skip');
  assert.equal(holding.rng.draws, 0);

  const rim = fleet([
    unit('t', 'blue', 'transport', 4, 30),
    unit('dd', 'blue', 'destroyer', 1, 30),
  ]);
  for (let y = 28; y <= 32; y++) {
    for (let x = 1; x <= 8; x++) rim.tiles[y * rim.width + x] = 'sea';
  }
  updateAllKnowledge(rim);
  rim.units[1].classicWander = { direction: 0 };
  const reissued = classicWarshipComputerEscort(rim, rim.units[1], 1);
  assert.equal(reissued.kind, 'attached');
  assert.equal(reissued.targetId, 't');
});

test('only an idle destroyer, submarine, cruiser, or battleship attaches, and a move-to is left alone', () => {
  for (const kind of ['destroyer', 'submarine', 'cruiser', 'battleship']) {
    const g = fleet([
      unit('t', 'blue', 'transport', 41, 30),
      unit('s', 'blue', kind, 40, 30),
    ], 2);
    const hit = classicWarshipComputerEscort(g, g.units[1], 1);
    assert.equal(hit.kind, 'attached', kind);
    assert.equal(hit.targetId, 't');
  }
  for (const kind of ['carrier', 'transport', 'fighter', 'army']) {
    const g = fleet([
      unit('t', 'blue', 'transport', 41, 30),
      unit('s', 'blue', kind, 40, 30),
    ]);
    assert.equal(classicWarshipComputerEscort(g, g.units[1], 1).kind, 'skip', kind);
  }
  const tasked = fleet([
    unit('t', 'blue', 'transport', 41, 30),
    unit('dd', 'blue', 'destroyer', 40, 30, { kind: 'move-to', destination: { x: 40, y: 29 } }),
  ]);
  assert.equal(classicWarshipComputerEscort(tasked, tasked.units[1], 1).kind, 'skip');
});

test('a classic destroyer escorts a reachable transport for the turn, and grade 2 does not attach', () => {
  const g = fleet([
    unit('t', 'blue', 'transport', 41, 30),
    // Far enough that nobody sights it, so the hunt list stays empty and escort still runs.
    unit('foe', 'red', 'transport', 70, 30),
    unit('dd', 'blue', 'destroyer', 40, 30),
  ]);
  const next = playAiOpponent(g, 'blue');
  const ship = next.units.find(u => u.id === 'dd');
  assert.equal(ship.order.kind, 'escort');
  assert.equal(ship.order.targetId, 't');
  // The transport's slot is lower, and this seed starts the scan there. It
  // sails to the destroyer's shoulder, so the escort stays beside it.
  assert.deepEqual(ship.position, { x: 40, y: 30 });
  assert.equal(ship.spent, 0);
  assert.deepEqual(next.units.find(u => u.id === 't').position, { x: 39, y: 30 });

  const grade2 = fleet([
    unit('t', 'blue', 'transport', 41, 30),
    unit('dd', 'blue', 'destroyer', 40, 30),
  ]);
  grade2.aiPolicy = { kind: 'classic-dos', grade: 2 };
  const stayed = playAiOpponent(grade2, 'blue');
  const idle = stayed.units.find(u => u.id === 'dd');
  assert.notEqual(idle.order.kind, 'escort');

  const kept = fleet([
    unit('a', 'blue', 'transport', 40, 31),
    unit('b', 'blue', 'transport', 41, 30),
    unit('dd', 'blue', 'destroyer', 40, 30, { kind: 'escort', targetId: 'a' }),
  ]);
  kept.aiPolicy = { kind: 'classic-dos', grade: 2 };
  const still = playAiOpponent(kept, 'blue');
  const escort = still.units.find(u => u.id === 'dd');
  assert.deepEqual(escort.order, { kind: 'escort', targetId: 'a' });
});
