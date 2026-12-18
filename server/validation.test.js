import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_SIZE, isMapCoordinate } from './validation.js';

test('accepts valid map coordinates', () => {
  assert.equal(isMapCoordinate(0), true);
  assert.equal(isMapCoordinate(42.5), true);
  assert.equal(isMapCoordinate(MAP_SIZE - Number.EPSILON), true);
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
