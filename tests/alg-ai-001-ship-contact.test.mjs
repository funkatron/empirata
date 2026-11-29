import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLASSIC_DOS_DIRECTION_ORDER,
  classicResolveLegalDirection,
  classicShipContactStep,
  getPlayerView,
  makeAiVsAiLab,
  nextRandom15,
  playAiOpponent,
  updateAllKnowledge,
} from '../dist/engine/index.js';

function chartNear(g, owner, x, y, radius) {
  const known = g.knowledge[owner].terrain;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const px = x + dx;
      const py = y + dy;
      if (px < 0 || py < 0 || px >= g.width || py >= g.height) continue;
      known[py * g.width + px] = g.tiles[py * g.width + px];
    }
  }
}

function shipGame(kind, enemy, order = { kind: 'none' }) {
  const g = makeAiVsAiLab();
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) g.tiles[(30 + dy) * g.width + (40 + dx)] = 'sea';
  }
  const ship = {
    id: 's', owner: 'blue', kind, position: { x: 40, y: 30 },
    order, spent: 0, damage: 0, fuel: null, aboard: null,
  };
  const foe = {
    id: 'e', owner: 'red', kind: enemy.kind, position: enemy.position,
    order: { kind: 'none' }, spent: 0, damage: 0, fuel: enemy.kind === 'fighter' ? 20 : null, aboard: null,
  };
  g.units = [ship, foe];
  if (enemy.land) g.tiles[enemy.position.y * g.width + enemy.position.x] = 'land';
  updateAllKnowledge(g);
  chartNear(g, 'blue', 40, 30, 3);
  return g;
}

function veer(g, ship, threatDos, grade) {
  const draw = nextRandom15(g.rng);
  const dos = (threatDos + (draw.value % 3) + 3) & 7;
  const turned = classicResolveLegalDirection(
    { ...g, rng: draw.next },
    ship,
    CLASSIC_DOS_DIRECTION_ORDER[dos],
    grade,
  );
  return turned.step;
}

test('grade 1 destroyer attacks an adjacent transport and ignores a land fighter', () => {
  const attack = shipGame('destroyer', { kind: 'transport', position: { x: 41, y: 31 } });
  const planned = { x: 41, y: 30 };
  const hit = classicShipContactStep(attack, getPlayerView(attack, 'blue'), attack.units[0], 1, planned);
  assert.deepEqual(hit.step, { x: 41, y: 31 });
  assert.equal(hit.game.rng.draws, attack.rng.draws);

  const land = shipGame('destroyer', { kind: 'fighter', position: { x: 41, y: 31 }, land: true });
  const skip = classicShipContactStep(land, getPlayerView(land, 'blue'), land.units[0], 1, planned);
  assert.deepEqual(skip.step, planned);
  assert.equal(skip.game.rng.draws, land.rng.draws);

  const sea = shipGame('destroyer', { kind: 'fighter', position: { x: 41, y: 31 } });
  const seaHit = classicShipContactStep(sea, getPlayerView(sea, 'blue'), sea.units[0], 1, planned);
  assert.deepEqual(seaHit.step, { x: 41, y: 31 });
});

test('0x4A2A scans SE before E', () => {
  const g = makeAiVsAiLab();
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) g.tiles[(30 + dy) * g.width + (40 + dx)] = 'sea';
  }
  g.units = [
    { id: 's', owner: 'blue', kind: 'cruiser', position: { x: 40, y: 30 }, order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null },
    { id: 'se', owner: 'red', kind: 'army', position: { x: 41, y: 31 }, order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null },
    { id: 'e', owner: 'red', kind: 'army', position: { x: 41, y: 30 }, order: { kind: 'none' }, spent: 0, damage: 0, fuel: null, aboard: null },
  ];
  updateAllKnowledge(g);
  chartNear(g, 'blue', 40, 30, 3);
  const step = classicShipContactStep(g, getPlayerView(g, 'blue'), g.units[0], 1, { x: 40, y: 29 });
  assert.deepEqual(step.step, { x: 41, y: 31 });
});

test('turn-away adds rand%3+3 to the threat direction and legalizes', () => {
  const g = shipGame('destroyer', { kind: 'battleship', position: { x: 40, y: 31 } });
  const planned = { x: 41, y: 30 };
  const got = classicShipContactStep(g, getPlayerView(g, 'blue'), g.units[0], 1, planned);
  assert.equal(got.game.rng.draws, g.rng.draws + 1);
  assert.deepEqual(got.step, veer(g, g.units[0], 6, 1));
});

test('a transport does not attack, and a grade-2 ship on go-home skips the attack mask', () => {
  const planned = { x: 41, y: 30 };
  const transport = shipGame('transport', { kind: 'army', position: { x: 40, y: 31 } });
  const fled = classicShipContactStep(transport, getPlayerView(transport, 'blue'), transport.units[0], 1, planned);
  assert.equal(fled.game.rng.draws, transport.rng.draws + 1);
  assert.deepEqual(fled.step, veer(transport, transport.units[0], 6, 1));

  const repair = shipGame('destroyer', { kind: 'transport', position: { x: 41, y: 31 } }, { kind: 'go-home' });
  const grade2 = classicShipContactStep(repair, getPlayerView(repair, 'blue'), repair.units[0], 2, planned);
  assert.deepEqual(grade2.step, planned);
  assert.equal(grade2.game.rng.draws, repair.rng.draws);
  const grade1 = classicShipContactStep(repair, getPlayerView(repair, 'blue'), repair.units[0], 1, planned);
  assert.deepEqual(grade1.step, { x: 41, y: 31 });
});

test('0x485E takes the first uncharted heading and the masks do not run', () => {
  const g = shipGame('destroyer', { kind: 'transport', position: { x: 41, y: 31 } });
  g.knowledge.blue.terrain[28 * g.width + 42] = null;
  const planned = { x: 41, y: 30 };
  const hit = classicShipContactStep(g, getPlayerView(g, 'blue'), g.units[0], 1, planned);
  assert.deepEqual(hit.step, { x: 41, y: 29 });
  assert.equal(hit.game.rng.draws, g.rng.draws);
});

test('order 8, a carrier with 180C still -1, and a transport on 0xB skip the probe', () => {
  const planned = { x: 41, y: 30 };
  const repair = shipGame('destroyer', { kind: 'transport', position: { x: 41, y: 31 } }, { kind: 'go-home' });
  repair.knowledge.blue.terrain[28 * repair.width + 42] = null;
  const home = classicShipContactStep(repair, getPlayerView(repair, 'blue'), repair.units[0], 1, planned);
  assert.deepEqual(home.step, { x: 41, y: 31 });

  const carrier = shipGame('carrier', { kind: 'carrier', position: { x: 39, y: 30 } });
  carrier.knowledge.blue.terrain[28 * carrier.width + 42] = null;
  const asleep = classicShipContactStep(carrier, getPlayerView(carrier, 'blue'), carrier.units[0], 1, planned);
  assert.deepEqual(asleep.step, planned);
  carrier.units[0].classicCarrierLink = 0;
  const awake = classicShipContactStep(carrier, getPlayerView(carrier, 'blue'), carrier.units[0], 1, planned);
  assert.deepEqual(awake.step, { x: 41, y: 29 });

  const transport = shipGame('transport', { kind: 'transport', position: { x: 39, y: 30 } });
  transport.units[0].classicSailOrder = 0xb;
  transport.knowledge.blue.terrain[28 * transport.width + 42] = null;
  const sailing = classicShipContactStep(transport, getPlayerView(transport, 'blue'), transport.units[0], 1, planned);
  assert.deepEqual(sailing.step, planned);
});

test('grade 2 attacks before the uncharted probe, and a miss still probes once', () => {
  const planned = { x: 41, y: 30 };
  const threatened = shipGame('destroyer', { kind: 'transport', position: { x: 41, y: 31 } });
  threatened.knowledge.blue.terrain[28 * threatened.width + 42] = null;
  const attack = classicShipContactStep(threatened, getPlayerView(threatened, 'blue'), threatened.units[0], 2, planned);
  assert.deepEqual(attack.step, { x: 41, y: 31 });
  assert.equal(attack.game.rng.draws, threatened.rng.draws);

  const clear = shipGame('destroyer', { kind: 'army', position: { x: 44, y: 30 } });
  clear.knowledge.blue.terrain[28 * clear.width + 42] = null;
  const probed = classicShipContactStep(clear, getPlayerView(clear, 'blue'), clear.units[0], 2, planned);
  assert.deepEqual(probed.step, { x: 41, y: 29 });
  assert.equal(probed.game.rng.draws, clear.rng.draws);
});

test('a grade 2 transport on order 0xE keeps its heading when the masks miss', () => {
  const g = shipGame('transport', { kind: 'transport', position: { x: 39, y: 30 } });
  g.units[0].classicSailOrder = 0xe;
  g.knowledge.blue.terrain[28 * g.width + 42] = null;
  const planned = { x: 41, y: 30 };
  const stayed = classicShipContactStep(g, getPlayerView(g, 'blue'), g.units[0], 2, planned);
  assert.deepEqual(stayed.step, planned);
  assert.equal(stayed.game.rng.draws, g.rng.draws);
});

test('a classic destroyer leaves its move-to to attack an adjacent transport', () => {
  const g = shipGame('destroyer', { kind: 'transport', position: { x: 41, y: 31 } });
  g.aiPolicy = { kind: 'classic-dos', grade: 1 };
  g.active = 'blue';
  g.units[0].order = { kind: 'move-to', destination: { x: 41, y: 30 } };
  const next = playAiOpponent(g, 'blue');
  assert.equal(next.units.some(u => u.id === 'e'), false);
  assert.ok(next.events.some(e => e.kind === 'combat'));
});
