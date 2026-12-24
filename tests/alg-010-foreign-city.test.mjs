import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRulesLab, moveUnit, stayUnit, launchFighter} from '../dist/engine/index.js';
import {names} from './report-match.mjs';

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
  assert.ok(next.events.some(e => e.kind === 'combat' && names(e, 'c1')));
});

test('a fighter that stays on an enemy city is removed', () => {
  const g = makeRulesLab();
  fighterOn(g, 'jet', 80, 36);
  const next = stayUnit(g, 'jet');
  assert.equal(next.units.some(u => u.id === 'jet'), false);
  assert.equal(next.cities.find(c => c.id === 'c-red').owner, 'red');
});

test('a fighter that launches onto an empty foreign city is removed', () => {
  const g = makeRulesLab();
  const carrier = g.units.find(u => u.kind === 'destroyer');
  carrier.kind = 'carrier';
  carrier.position = {x: 19, y: 16};
  const jet = g.units.find(u => u.kind === 'army' && u.owner === 'blue');
  jet.kind = 'fighter';
  jet.fuel = 8;
  jet.position = {x: 19, y: 16};
  jet.aboard = carrier.id;
  const before = g.rng.draws;
  const next = launchFighter(g, jet.id, {x: 20, y: 16});
  assert.equal(next.units.some(u => u.id === jet.id), false);
  assert.equal(next.units.some(u => u.id === carrier.id), true);
  assert.equal(next.cities.find(c => c.id === 'c1').owner, null);
  assert.equal(next.rng.draws, before);
});

test('a launch onto an occupied foreign city is still refused', () => {
  const g = makeRulesLab();
  const carrier = g.units.find(u => u.kind === 'destroyer');
  carrier.kind = 'carrier';
  carrier.position = {x: 19, y: 16};
  const jet = g.units.find(u => u.kind === 'army' && u.owner === 'blue');
  jet.kind = 'fighter';
  jet.fuel = 8;
  jet.position = {x: 19, y: 16};
  jet.aboard = carrier.id;
  const red = g.units.find(u => u.owner === 'red');
  red.position = {x: 20, y: 16};
  assert.throws(() => launchFighter(g, jet.id, {x: 20, y: 16}), /occupied/);
  assert.equal(g.units.some(u => u.id === jet.id), true);
});

test('a fighter that enters an owned city refuels', () => {
  const g = makeRulesLab();
  fighterOn(g, 'jet', 9, 25, 4);
  const next = moveUnit(g, 'jet', {x: 8, y: 25});
  const jet = next.units.find(u => u.id === 'jet');
  assert.equal(jet.fuel, 20);
  assert.deepEqual(jet.position, {x: 8, y: 25});
});
