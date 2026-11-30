import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRulesLab, moveUnit, stayUnit} from '../dist/engine/index.js';

function fighterOn(g, id, x, y, fuel = 8) {
  const base = g.units.find(u => u.kind === 'army');
  g.units.push({
    ...structuredClone(base),
    id,
    kind: 'fighter',
    fuel,
    spent: 0,
    position: {x, y},
    aboard: null,
    order: {kind: 'none'},
  });
}

test('a fighter that moves onto a foreign city is removed and the city stays', () => {
  const g = makeRulesLab();
  fighterOn(g, 'jet', 19, 16);
  const before = g.rng.draws;
  const next = moveUnit(g, 'jet', {x: 20, y: 16});
  assert.equal(next.units.some(u => u.id === 'jet'), false);
  assert.equal(next.cities.find(c => c.id === 'c1').owner, null);
  assert.equal(next.rng.draws, before);
  assert.ok(next.events.some(e => e.kind === 'combat' && e.message.includes('c1')));
});

test('a fighter that stays on an enemy city is removed', () => {
  const g = makeRulesLab();
  fighterOn(g, 'jet', 80, 36);
  const next = stayUnit(g, 'jet');
  assert.equal(next.units.some(u => u.id === 'jet'), false);
  assert.equal(next.cities.find(c => c.id === 'c-red').owner, 'red');
});

test('a fighter that enters an owned city refuels', () => {
  const g = makeRulesLab();
  fighterOn(g, 'jet', 9, 25, 4);
  const next = moveUnit(g, 'jet', {x: 8, y: 25});
  const jet = next.units.find(u => u.id === 'jet');
  assert.equal(jet.fuel, 20);
  assert.deepEqual(jet.position, {x: 8, y: 25});
});
