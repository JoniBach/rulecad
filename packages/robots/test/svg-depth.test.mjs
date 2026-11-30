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

// Ways round, found after the limit above: a curve far off the page, a comment never closed, a transform made of
// openings. Each is refused, or read in one pass, rather than filling memory or taking minutes.
const page = (inside) => `<svg viewBox="0 0 10 10">${inside}</svg>`;

test('an SVG that flattens to more points than a drawing needs is refused with svg.input', () => {
  // one curve with its control points far out: 16 million points, 1.4 GB, before
  assert.throws(
    () => svgToStrokes(page('<path d="M0 0 C 1e300 0 0 1e300 10 10"/>'), { tolerance: 0.01 }),
    (e) => e.code === 'svg.input' && /flattens to more than 2,000,000 points/.test(e.message),
  );
  assert.equal(svgToStrokes(page('<path d="M0 0 C 5 0 0 5 10 10"/>')).strokes.length, 1, 'a curve on the page is read');
});

test('an SVG with a comment, CDATA or DOCTYPE never closed is refused at once', () => {
  for (const [bad, what] of [
    ['<!--', /a comment that is never closed/],
    ['<![CDATA[', /a CDATA section that is never closed/],
    ['<?', /an instruction \(<\?\) that is never closed/],
    ['<!DOCTYPE [', /a <!DOCTYPE that is never closed/],
  ]) {
    const t0 = Date.now();
    assert.throws(
      () => svgToStrokes(page(bad.repeat(40_000))),
      (e) => e.code === 'svg.input' && what.test(e.message),
    );
    assert.ok(Date.now() - t0 < 2000, `${bad} refused in ${Date.now() - t0} ms (it took 13 s)`);
  }
  // closed ones are skipped as before
  const { strokes } = svgToStrokes(
    '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "b">]><svg viewBox="0 0 10 10"><!-- <path d="M0 0L5 5"/> -->' +
      '<![CDATA[ <path/> ]]><path d="M0 0L1 1"/></svg>',
  );
  assert.equal(strokes.length, 1);
});

test('a transform of many openings is read in one pass', () => {
  const t0 = Date.now();
  const { strokes } = svgToStrokes(page(`<path transform="${'a('.repeat(40_000)}" d="M0 0L1 1"/>`));
  assert.equal(strokes.length, 1);
  assert.ok(Date.now() - t0 < 2000, `read in ${Date.now() - t0} ms (it took 6 s)`);
});
