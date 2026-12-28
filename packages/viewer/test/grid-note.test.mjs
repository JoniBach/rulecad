// The model page says how coarse a large model's link is beside its downloads (issue #547, the review's finding
// viewer-links-16): a 20 mm bracket from a 600 mm frame's link moved up to 0.05 mm, and nothing said so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromTriangles } from '@rulecad/model-link';
import { gridNote } from '../site/common.mjs';

const across = (mm) =>
  fromTriangles([
    [
      [0, 0, 0],
      [mm, 0, 0],
      [0, 10, 0],
    ],
  ]).q;

test('a grid over 0.01 mm is said, with how far a corner can be off', () => {
  assert.match(gridNote(across(600)), /grid of 0\.1 mm \(up to 0\.05 mm off\)/);
  assert.match(gridNote(across(5000)), /grid of 1 mm \(up to 0\.5 mm off\)/);
});

test('a grid of 0.01 mm or finer is not worth a line', () => {
  for (const mm of [20, 200, 499]) assert.equal(gridNote(across(mm)), '', `${mm} mm across`);
});
