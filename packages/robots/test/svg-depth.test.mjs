// An SVG nested far deeper than any drawing is refused in plain words, not by running out of stack.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { svgToStrokes } from '../robots.mjs';

const nested = (n) => `<svg viewBox="0 0 10 10">${'<g>'.repeat(n)}<path d="M0 0L1 1"/>${'</g>'.repeat(n)}</svg>`;

test('an SVG nested 20,000 deep is refused with svg.input, naming the limit', () => {
  assert.throws(
    () => svgToStrokes(nested(20000)),
    (e) => e.code === 'svg.input' && /nests its elements more than 256 deep/.test(e.message),
  );
});

test('a drawing nested as deep as the limit is still read', () => {
  // the <svg> itself, 254 groups and the path: 256 deep
  const { strokes } = svgToStrokes(nested(254));
  assert.equal(strokes.length, 1);
  assert.throws(() => svgToStrokes(nested(256)), /more than 256 deep/);
});
