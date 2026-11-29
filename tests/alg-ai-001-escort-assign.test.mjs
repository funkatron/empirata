import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classicAssignShipEscorts,
  classicWarshipComputerEscort,
  endTurn,
  exportSave,
  importSave,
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
  g.aiPolicy = { kind: 'classic-dos', grade: 2 };
  g.active = 'blue';
  updateAllKnowledge(g);
  return g;
}

test('0x1D6AA assigns the strictly nearer eligible ship and keeps the later slot on a tie', () => {
  const tied = fleet([
    unit('early', 'blue', 'destroyer', 42, 30),
    unit('late', 'blue', 'destroyer', 38, 30),
    unit('far', 'blue', 'submarine', 40, 30 + 0x270f),
    unit('bb', 'blue', 'battleship', 40, 30),
  ]);
  classicAssignShipEscorts(tied, tied.units[3], 2);
  assert.equal(tied.units[1].order.kind, 'escort');
  assert.equal(tied.units[1].order.targetId, 'bb');
  assert.equal(tied.units[0].order.kind, 'none');
  assert.equal(tied.units[2].order.kind, 'none');
  assert.equal(tied.units[3].classicEscortTally, 3);

  const nearer = fleet([
    unit('early', 'blue', 'destroyer', 41, 30),
    unit('late', 'blue', 'cruiser', 38, 30),
    unit('ship', 'blue', 'carrier', 40, 30),
  ]);
  classicAssignShipEscorts(nearer, nearer.units[2], 2);
  assert.equal(nearer.units[0].order.targetId, 'ship');
  assert.equal(nearer.units[1].order.kind, 'none');
  assert.equal(nearer.units[2].classicEscortTally, 3);
});

test('0x1D6AA only takes a destroyer, submarine, or cruiser in order 0, 3, 0xB, or 0xD', () => {
  const sailing = unit('sail', 'blue', 'destroyer', 41, 30, { kind: 'move-to', destination: { x: 44, y: 30 } });
  sailing.classicSailOrder = 0xb;
  const wandering = unit('wander', 'blue', 'submarine', 40, 32);
  wandering.classicWander = { direction: 4 };
  const g = fleet([
    unit('enemy', 'red', 'destroyer', 48, 30),
    unit('hunt', 'blue', 'destroyer', 40, 31, { kind: 'move-to', destination: { x: 40, y: 29 } }),
    unit('sentry', 'blue', 'cruiser', 41, 31, { kind: 'sentry' }),
    unit('already', 'blue', 'submarine', 39, 30, { kind: 'escort', targetId: 'ship' }),
    unit('wrong', 'blue', 'battleship', 40, 29),
    sailing,
    wandering,
    unit('ship', 'blue', 'transport', 40, 30),
  ]);
  classicAssignShipEscorts(g, g.units[7], 2);
  assert.equal(g.units[5].order.targetId, 'ship');
  assert.equal(g.units[1].order.kind, 'move-to');
  assert.equal(g.units[2].order.kind, 'sentry');
  assert.equal(g.units[3].order.targetId, 'ship');
  assert.equal(g.units[6].order.kind, 'none');
  assert.equal(g.units[7].classicEscortTally, 3);
});

test('0x1D6AA adds remaining HP, stops at the limit, and a zero add does not loop', () => {
  const hurt = unit('hurt', 'blue', 'destroyer', 41, 30);
  hurt.damage = 2;
  const g = fleet([
    hurt,
    unit('fresh', 'blue', 'destroyer', 43, 30),
    unit('ship', 'blue', 'carrier', 40, 30),
  ]);
  classicAssignShipEscorts(g, g.units[2], 2);
  assert.equal(g.units[0].order.targetId, 'ship');
  assert.equal(g.units[1].order.targetId, 'ship');
  assert.equal(g.units[2].classicEscortTally, 4);

  const spent = unit('spent', 'blue', 'destroyer', 41, 30);
  spent.damage = 3;
  const empty = fleet([spent, unit('ship', 'blue', 'battleship', 40, 30)]);
  classicAssignShipEscorts(empty, empty.units[1], 2);
  assert.equal(empty.units[0].order.kind, 'escort');
  assert.equal(empty.units[1].classicEscortTally, 0);
  classicAssignShipEscorts(empty, empty.units[1], 2);
  assert.equal(empty.units[1].classicEscortTally, 0);

  g.units[2].classicEscortTally = 5;
  g.units[0].order = { kind: 'none' };
  classicAssignShipEscorts(g, g.units[2], 5);
  assert.equal(g.units[0].order.kind, 'none');
  assert.equal(g.units[2].classicEscortTally, 5);
});

test('a grade-2 battleship reissue assigns escorts and grade 1 does not', () => {
  const grade2 = fleet([
    unit('dd', 'blue', 'destroyer', 42, 30),
    unit('bb', 'blue', 'battleship', 40, 30),
  ]);
  const turned = playAiOpponent(grade2, 'blue');
  const escort = turned.units.find(u => u.id === 'dd');
  const ship = turned.units.find(u => u.id === 'bb');
  assert.equal(escort.order.kind, 'escort');
  assert.equal(escort.order.targetId, 'bb');
  assert.equal(ship.classicEscortTally, 3);

  const kept = fleet([
    unit('dd', 'blue', 'destroyer', 41, 30),
    unit('bb', 'blue', 'battleship', 40, 30, { kind: 'escort', targetId: 'dd' }),
  ]);
  assert.equal(classicWarshipComputerEscort(kept, kept.units[1], 2).kind, 'keep');
  assert.equal(kept.units[0].order.kind, 'none');
  assert.equal(kept.units[1].classicEscortTally, undefined);

  const grade1 = fleet([
    unit('dd', 'blue', 'destroyer', 41, 30),
    unit('bb', 'blue', 'battleship', 40, 30),
  ]);
  grade1.aiPolicy = { kind: 'classic-dos', grade: 1 };
  const skipped = playAiOpponent(grade1, 'blue');
  const idle = skipped.units.find(u => u.id === 'dd');
  assert.notEqual(idle.order.targetId, 'bb');
  assert.equal(skipped.units.find(u => u.id === 'bb').classicEscortTally, undefined);
});

test('grade 2 assigns escorts for a loaded transport and a reissued carrier, not an empty or sailing one', () => {
  const army = unit('army', 'blue', 'army', 40, 30);
  army.aboard = 'tr';
  const loaded = fleet([
    unit('dd', 'blue', 'destroyer', 41, 30),
    unit('tr', 'blue', 'transport', 40, 30),
    army,
  ]);
  const sailed = playAiOpponent(loaded, 'blue');
  assert.equal(sailed.units.find(u => u.id === 'dd').order.targetId, 'tr');
  assert.equal(sailed.units.find(u => u.id === 'tr').classicEscortTally, 3);

  const empty = fleet([
    unit('dd', 'blue', 'destroyer', 41, 30),
    unit('tr', 'blue', 'transport', 40, 30),
  ]);
  const bare = playAiOpponent(empty, 'blue');
  assert.notEqual(bare.units.find(u => u.id === 'dd').order.targetId, 'tr');
  assert.equal(bare.units.find(u => u.id === 'tr').classicEscortTally, undefined);

  const passenger = unit('army', 'blue', 'army', 40, 30);
  passenger.aboard = 'tr';
  const underway = fleet([
    unit('dd', 'blue', 'destroyer', 41, 30),
    unit('tr', 'blue', 'transport', 40, 30, { kind: 'move-to', destination: { x: 44, y: 30 } }),
    passenger,
  ]);
  const sailing = playAiOpponent(underway, 'blue');
  assert.notEqual(sailing.units.find(u => u.id === 'dd').order.targetId, 'tr');

  const cruiser = unit('ca', 'blue', 'cruiser', 41, 30);
  const carrier = fleet([
    cruiser,
    unit('dd', 'blue', 'destroyer', 43, 30),
    unit('cv', 'blue', 'carrier', 40, 30),
  ]);
  const guarded = playAiOpponent(carrier, 'blue');
  assert.equal(guarded.units.find(u => u.id === 'ca').order.targetId, 'cv');
  assert.equal(guarded.units.find(u => u.id === 'dd').order.kind, 'none');
  assert.equal(guarded.units.find(u => u.id === 'cv').classicEscortTally, 8);

  const holding = fleet([
    unit('dd', 'blue', 'destroyer', 41, 30),
    unit('cv', 'blue', 'carrier', 40, 30),
  ]);
  // Grade 2 clears the wander (order 3) to order 0, so the carrier does reissue
  // and `0x1D6AA` assigns the destroyer.
  holding.units[1].classicWander = { direction: 0 };
  const held = playAiOpponent(holding, 'blue');
  assert.equal(held.units.find(u => u.id === 'dd').order.targetId, 'cv');
  assert.equal(held.units.find(u => u.id === 'cv').classicEscortTally, 3);

  const grade1 = fleet([
    unit('dd', 'blue', 'destroyer', 41, 30),
    unit('cv', 'blue', 'carrier', 40, 30),
  ]);
  grade1.aiPolicy = { kind: 'classic-dos', grade: 1 };
  const quiet = playAiOpponent(grade1, 'blue');
  assert.notEqual(quiet.units.find(u => u.id === 'dd').order.targetId, 'cv');
});

test('an assigned escort keeps order 0xC after its own step and across the next computer turn', () => {
  const g = fleet([
    unit('dd', 'blue', 'destroyer', 42, 30),
    unit('bb', 'blue', 'battleship', 40, 30),
  ]);
  let turned = playAiOpponent(g, 'blue');
  assert.equal(turned.units.find(u => u.id === 'dd').order.kind, 'escort');
  turned = endTurn(turned);
  turned = endTurn(turned);
  const waiting = turned.units.find(u => u.id === 'dd');
  assert.equal(turned.active, 'blue');
  assert.equal(waiting.order.kind, 'escort');
  assert.equal(waiting.order.targetId, 'bb');
  assert.equal(waiting.spent, 0);
  turned = playAiOpponent(turned, 'blue');
  const again = turned.units.find(u => u.id === 'dd');
  assert.equal(again.order.kind, 'escort');
  assert.equal(again.order.targetId, 'bb');

  const preset = fleet([
    unit('dd', 'blue', 'destroyer', 46, 30, { kind: 'escort', targetId: 'bb' }),
    unit('bb', 'blue', 'battleship', 48, 30, { kind: 'move-to', destination: { x: 49, y: 30 } }),
  ]);
  const stepped = playAiOpponent(preset, 'blue');
  const mover = stepped.units.find(u => u.id === 'dd');
  assert.equal(mover.order.kind, 'escort');
  assert.equal(mover.order.targetId, 'bb');
  assert.notEqual(mover.position.x, 46);
});

test('classicEscortTally round-trips and a negative tally is rejected', () => {
  const g = fleet([
    unit('dd', 'blue', 'destroyer', 41, 30),
    unit('bb', 'blue', 'battleship', 40, 30),
  ]);
  classicAssignShipEscorts(g, g.units[1], 2);
  const loaded = importSave(exportSave(g));
  assert.equal(loaded.units.find(u => u.id === 'bb').classicEscortTally, 3);
  const raw = JSON.parse(exportSave(g));
  raw.units.find(u => u.id === 'bb').classicEscortTally = -1;
  assert.throws(() => importSave(JSON.stringify(raw)), /escort tally/);
});
