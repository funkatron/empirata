import test from 'node:test';
import assert from 'node:assert/strict';
import { exceedsZoomThreshold } from '../dist/ui/gestures.js';

test('two fingers zoom only after their distance changes enough', () => {
  assert.equal(exceedsZoomThreshold(200, 210), false);
  assert.equal(exceedsZoomThreshold(200, 230), true);
  assert.equal(exceedsZoomThreshold(200, 170), true);
  assert.equal(exceedsZoomThreshold(0, 100), false);
});
