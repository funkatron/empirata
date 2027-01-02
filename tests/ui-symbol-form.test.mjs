import test from 'node:test';
import assert from 'node:assert/strict';
import {symbolForm} from '../dist/ui/symbol-form.js';

/** render.ts draws a unit that stands in a city at this share of its square. */
const IN_CITY=.66;

test('a unit alone in its square is tiny below 20 points, flat from 20 and close from 96',()=>{
  for(const [tile,form] of [[19.9,'tiny'],[20,'flat'],[95.9,'flat'],[96,'close']])assert.equal(symbolForm(tile,tile),form,`${tile}`);
});

test('a unit in a city is flat at the starting zoom, and tiny once it is drawn below 16 points',()=>{
  for(const [tile,form] of [[24,'tiny'],[24.3,'flat'],[30,'flat'],[95.9,'flat'],[96,'close']])assert.equal(symbolForm(tile,tile*IN_CITY),form,`${tile}`);
});
