import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_SIZE, isMapCoordinate, isMovementWithinLimit, consumeWindowLimit } from './validation.js';

test('accepts valid map coordinates', () => {
  assert.equal(isMapCoordinate(0), true);
  assert.equal(isMapCoordinate(42.5), true);
  assert.equal(isMapCoordinate(MAP_SIZE - 0.001), true);
});

test('rejects coordinates outside the map', () => {
  assert.equal(isMapCoordinate(-0.01), false);
  assert.equal(isMapCoordinate(MAP_SIZE), false);
  assert.equal(isMapCoordinate(MAP_SIZE + 1), false);
});

test('rejects non-numeric and non-finite coordinates', () => {
  for (const value of [NaN, Infinity, -Infinity, '12', null, undefined, {}, true]) {
    assert.equal(isMapCoordinate(value), false);
  }
});

test('allows normal movement within the speed budget', () => {
  assert.equal(isMovementWithinLimit(10, 10, 13, 10, 1, 2.4), true);
});

test('rejects teleporting beyond the speed budget', () => {
  assert.equal(isMovementWithinLimit(10, 10, 40, 40, 0.1, 2.4), false);
});

test('rejects invalid movement parameters', () => {
  assert.equal(isMovementWithinLimit(0, 0, 1, 1, NaN, 2.4), false);
  assert.equal(isMovementWithinLimit(0, 0, 1, 1, 1, -1), false);
});

test('enforces a fixed-window action limit and resets it', () => {
  const bucket = {};
  assert.equal(consumeWindowLimit(bucket, 1000, 2, 5000), true);
  assert.equal(consumeWindowLimit(bucket, 1001, 2, 5000), true);
  assert.equal(consumeWindowLimit(bucket, 1002, 2, 5000), false);
  assert.equal(consumeWindowLimit(bucket, 6000, 2, 5000), true);
});

test('rejects invalid rate-limit settings', () => {
  assert.equal(consumeWindowLimit({}, 0, 0, 1000), false);
  assert.equal(consumeWindowLimit({}, NaN, 2, 1000), false);
});
