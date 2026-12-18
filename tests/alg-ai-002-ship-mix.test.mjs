import test from 'node:test';
import assert from 'node:assert/strict';
import { dosShipMixChoice } from '../dist/engine/index.js';

// ALG-AI-002 `0x39A9` [D]: producer counts (`ES:1810`); each check overwrites the pick.
const producers = (changes = {}) => ({
  army: 0, fighter: 0, destroyer: 0, transport: 0, submarine: 0, cruiser: 0, carrier: 0, battleship: 0, ...changes,
});

test('0x39A9: with no ship cities the transport minimum wins on both grades', () => {
  assert.equal(dosShipMixChoice(producers(), 1), 'transport');
  assert.equal(dosShipMixChoice(producers(), 2), 'transport');
});

test('0x39A9: grade 2 destroyer check runs last and wins', () => {
  assert.equal(dosShipMixChoice(producers({ transport: 1 }), 2), 'destroyer');
  assert.equal(dosShipMixChoice(producers({ transport: 1 }), 1), 'transport');
});

test('0x39A9: carrier check overwrites the battleship check', () => {
  assert.equal(dosShipMixChoice(producers({ transport: 2, destroyer: 1 }), 2), 'carrier');
});

test('0x39A9: the scan takes the lowest type whose next type up has as many producers', () => {
  const p = producers({ destroyer: 5, transport: 4, submarine: 3, cruiser: 2, carrier: 1, battleship: 1 });
  assert.equal(dosShipMixChoice(p, 1), 'carrier');
  const strict = producers({ destroyer: 6, transport: 5, submarine: 4, cruiser: 3, carrier: 2, battleship: 1 });
  assert.equal(dosShipMixChoice(strict, 2), 'battleship');
});

test('0x39A9 rejects invalid counts and grade', () => {
  assert.throws(() => dosShipMixChoice(producers({ carrier: -1 }), 1));
  assert.throws(() => dosShipMixChoice(producers({ carrier: 1.5 }), 1));
  assert.throws(() => dosShipMixChoice(producers(), 3));
});
