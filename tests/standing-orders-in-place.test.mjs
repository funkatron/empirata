import test from 'node:test';
import assert from 'node:assert/strict';
import {launchFighter, makeRulesLab, moveUnit, runMoveToOrders} from '../dist/engine/index.js';

// Standing orders move units on one copy of the game and do not copy it again for each step. That is safe
// only while a refused step leaves the game exactly as it was. These tests hold that rule in place.

const at = (game, x, y) => game.tiles[y * game.width + x];
const cityOn = (game, x, y) => game.cities.some(city => city.position.x === x && city.position.y === y);
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];

/** A square of `from` terrain with a neighbour of `to` terrain, neither a city nor at the border. */
function border(game, from, to) {
  for (let y = 3; y < game.height - 3; y++) for (let x = 3; x < game.width - 3; x++) {
    if (at(game, x, y) !== from || cityOn(game, x, y)) continue;
    for (const [dx, dy] of STEPS) {
      if (at(game, x + dx, y + dy) === to && !cityOn(game, x + dx, y + dy)) return {here: {x, y}, there: {x: x + dx, y: y + dy}};
    }
  }
  throw new Error(`no ${from} square beside ${to}`);
}

/** The rules lab with only the units given, each made from the lab's own army. */
function labWith(units) {
  const game = makeRulesLab();
  const model = game.units.find(unit => unit.kind === 'army' && unit.owner === 'blue');
  game.units = units.map((unit, index) => ({...structuredClone(model), id: `t${index}`, fuel: unit.kind === 'fighter' ? 20 : null, aboard: null, ...unit}));
  return game;
}

function assertRefusedUntouched(game, step, expected) {
  const before = structuredClone(game);
  assert.throws(step, expected);
  assert.deepEqual(game, before, 'a refused step changed the game');
}

test('a refused move changes nothing, even on a game it may change in place', () => {
  const land = border(makeRulesLab(), 'land', 'land');
  const shore = border(makeRulesLab(), 'sea', 'land');
  const coast = border(makeRulesLab(), 'land', 'sea');

  const stacked = labWith([{kind: 'army', position: land.here}, {kind: 'army', position: land.there}]);
  assertRefusedUntouched(stacked, () => moveUnit(stacked, 't0', land.there, undefined, true), /friendly city ports/);

  const aground = labWith([{kind: 'destroyer', position: shore.here}]);
  assertRefusedUntouched(aground, () => moveUnit(aground, 't0', shore.there, undefined, true), /cannot cross this terrain/);

  const tired = labWith([{kind: 'army', position: land.here, spent: 99}]);
  assertRefusedUntouched(tired, () => moveUnit(tired, 't0', land.there, undefined, true), /No movement remaining/);

  const cargo = Array.from({length: 8}, () => ({kind: 'army', position: coast.there, aboard: 't1'}));
  const full = labWith([{kind: 'army', position: coast.here}, {kind: 'transport', position: coast.there}, ...cargo]);
  assertRefusedUntouched(full, () => moveUnit(full, 't0', coast.there, undefined, true), /Transport is full/);

  const sea = border(makeRulesLab(), 'sea', 'sea');
  const deck = labWith([
    {kind: 'carrier', position: sea.here}, {kind: 'fighter', position: sea.here, aboard: 't0'}, {kind: 'destroyer', position: sea.there},
  ]);
  assertRefusedUntouched(deck, () => launchFighter(deck, 't1', sea.there, true), /Launch square must be free/);
});

test('a standing order stopped by a refused step loses only its order', () => {
  const land = border(makeRulesLab(), 'land', 'land');
  const direction = {x: land.there.x - land.here.x, y: land.there.y - land.here.y};
  const game = labWith([{kind: 'army', position: land.here, order: {kind: 'go-direction', direction}}, {kind: 'army', position: land.there}]);
  const before = structuredClone(game);
  const after = runMoveToOrders(game);
  assert.deepEqual(game, before, 'the game passed in is not changed');
  assert.deepEqual(after.units[0].order, {kind: 'none'});
  assert.equal(after.events.length, before.events.length + 1);
  assert.equal(after.events.at(-1).code, 'order.interrupted');
  assert.deepEqual({...after, units: before.units, events: before.events, nextEventId: before.nextEventId}, before, 'nothing else changed');
  assert.deepEqual(after.units.map(unit => ({...unit, order: null})), before.units.map(unit => ({...unit, order: null})));
});

test('a standing order that can move does, and the game passed in stays as it was', () => {
  const land = border(makeRulesLab(), 'land', 'land');
  const direction = {x: land.there.x - land.here.x, y: land.there.y - land.here.y};
  const game = labWith([{kind: 'army', position: land.here, order: {kind: 'go-direction', direction}}]);
  const before = structuredClone(game);
  const after = runMoveToOrders(game);
  assert.deepEqual(game, before);
  assert.deepEqual(after.units[0].position, land.there);
});
