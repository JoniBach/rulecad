// Lengths inside an SVG's shapes: a figure in mm, cm or in is that size on paper, a percentage is of the width, the
// height or the diagonal by what it measures, and hidden shapes are not drawn (issue #548). Before, r="5mm" in a
// 100 mm page with a viewBox came out 18.9 mm, and every percentage was of the page's longer side.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { svgToStrokes } from '../robots.mjs';
import { absClose } from '../../../test/assert.mjs';

const TOLERANCE = 0.01;
const read = (attrs, body, opts) => svgToStrokes(`<svg ${attrs}>${body}</svg>`, { tolerance: TOLERANCE, ...opts });

// The one stroke's box, as its centre and its half sizes
function boxOf({ strokes }) {
  assert.equal(strokes.length, 1);
  const span = (k) => {
    const all = strokes[0].points.map((p) => p[k]);
    return [Math.min(...all), Math.max(...all)];
  };
  const [x0, x1] = span(0),
    [y0, y1] = span(1);
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rx: (x1 - x0) / 2, ry: (y1 - y0) / 2 };
}
function boxIs(drawing, want, what) {
  const got = boxOf(drawing);
  for (const k of Object.keys(want)) absClose(got[k], want[k], 1e-6, `${what}: ${k}`);
}

const PAGE = 'width="100mm" height="100mm" viewBox="0 0 100 100"';

test('a circle of r="5mm" is 5 mm in radius on paper, whatever the viewBox scale', () => {
  boxIs(read(PAGE, '<circle cx="50" cy="50" r="5mm"/>'), { cx: 50, cy: 50, rx: 5, ry: 5 }, 'one unit to the mm');
  const fine = 'width="100mm" height="100mm" viewBox="0 0 1000 1000"';
  boxIs(read(fine, '<circle cx="50mm" cy="5cm" r="0.5cm"/>'), { cx: 50, cy: 50, rx: 5, ry: 5 }, 'ten units to the mm');
  boxIs(read(fine, '<circle cx="1in" cy="1in" r="5mm"/>'), { cx: 25.4, cy: 25.4, rx: 5 }, 'inches');
  boxIs(read('width="100mm" height="100mm"', '<circle cx="50mm" cy="50mm" r="5mm"/>'), { cx: 50, rx: 5 }, 'no viewBox');
  boxIs(read('viewBox="0 0 9 9"', '<circle cx="5mm" cy="5mm" r="5mm"/>', { unit: 2 }), { cx: 5, rx: 5 }, 'unit given');
});

test('mm lengths keep their size where the page is stretched, and in a nested <svg>', () => {
  const stretched = 'width="200mm" height="100mm" viewBox="0 0 100 100" preserveAspectRatio="none"';
  boxIs(
    read(stretched, '<rect x="10mm" y="10mm" width="40mm" height="20mm"/>'),
    { cx: 30, cy: 20, rx: 20, ry: 10 },
    'stretched',
  );
  const nested = '<svg viewBox="0 0 10 10" width="50mm" height="50mm"><circle cx="5" cy="5" r="5mm"/></svg>';
  boxIs(read(PAGE, nested), { cx: 25, cy: 25, rx: 5, ry: 5 }, 'nested');
});

test('a percentage is of the width for an x, the height for a y, and the diagonal over the root of 2 for a radius', () => {
  const wide = 'width="200mm" height="100mm" viewBox="0 0 200 100"';
  const r = 0.1 * Math.sqrt((200 ** 2 + 100 ** 2) / 2); // SVG 1.1, 7.10
  boxIs(read(wide, '<circle cx="50%" cy="50%" r="10%"/>'), { cx: 100, cy: 50, rx: r, ry: r }, 'circle');
  boxIs(read(wide, '<ellipse cx="50%" cy="50%" rx="10%" ry="10%"/>'), { cx: 100, cy: 50, rx: 20, ry: 10 }, 'ellipse');
  boxIs(
    read(wide, '<rect x="10%" y="10%" width="50%" height="50%"/>'),
    { cx: 70, cy: 35, rx: 50, ry: 25 },
    'rectangle',
  );
  boxIs(read(wide, '<line x1="0%" y1="0%" x2="100%" y2="100%"/>'), { cx: 100, cy: 50, rx: 100, ry: 50 }, 'line');
  const nested = '<svg viewBox="0 0 40 20" width="200mm" height="100mm"><circle cx="50%" cy="50%" r="1"/></svg>';
  boxIs(read(wide, nested), { cx: 100, cy: 50 }, 'of the nested viewBox');
});

test('a percentage of a page with no size is said, not guessed', () => {
  const { strokes, findings } = read('', '<line x1="0" y1="0" x2="50%" y2="10"/>');
  assert.equal(strokes[0].points[1][0], 0);
  assert.ok(findings.some((f) => f.code === 'svg.length' && f.level === 'warn' && /50%/.test(f.text)));
});

test('shapes hidden by visibility are not drawn, and one inside that says visible is', () => {
  const names = (body) => read(PAGE, body).strokes.map((s) => s.name);
  const line = (id, more = '') => `<line id="${id}" x2="10" y2="10" ${more}/>`;
  assert.deepEqual(names(line('a', 'visibility="hidden"') + line('b', 'visibility="collapse"') + line('c')), ['c']);
  assert.deepEqual(names(line('a', 'style="fill:none; visibility: hidden"') + line('b')), ['b']);
  const group = `<g visibility="hidden">${line('a')}${line('b', 'visibility="visible"')}<g>${line('c')}</g></g>`;
  assert.deepEqual(names(group), ['b']);
  assert.deepEqual(names(line('a', 'visibility="hidden" style="visibility:visible"')), ['a'], 'the style wins');
});

test('a transform in a style attribute is warned of, as it is not read', () => {
  const warned = (style) =>
    read(PAGE, `<line id="a" x2="10" y2="10" style="${style}"/>`).findings.filter((f) => f.code === 'svg.transform');
  const [f] = warned('stroke:black; transform: rotate(45deg)');
  assert.equal(f.level, 'warn');
  assert.match(f.text, /a: the transform "rotate\(45deg\)" is in a style attribute/);
  assert.equal(warned('stroke:black; transform:none').length, 0);
  assert.equal(warned('transform-origin: 5px 5px').length, 0);
});

test("a nested <svg>'s own place and size are read by the same rules, in its parent's units", () => {
  const fine = 'width="100mm" height="100mm" viewBox="0 0 1000 1000"';
  const inside = (attrs, opts, page = fine) =>
    boxOf(read(page, `<svg viewBox="0 0 10 10" ${attrs}><rect width="10" height="10"/></svg>`, opts));
  const is = (got, cx, rx, what) => {
    absClose(got.cx, cx, 1e-6, `${what}: centre`);
    absClose(got.rx, rx, 1e-6, `${what}: half width`);
  };
  is(inside('x="10mm" width="50mm" height="50mm"'), 35, 25, 'mm');
  is(inside('x="100" width="500" height="500"'), 35, 25, 'plain numbers, ten to the mm');
  is(inside('x="10%" width="50%" height="50%"'), 35, 25, 'percentages');
  is(inside('width="50" height="50"', { unit: 2 }, 'viewBox="0 0 100 100"'), 50, 50, 'unit given, once and not twice');
});

test('a percentage of a page sized in plain numbers is of that many units when unit is given', () => {
  const drawn = read('width="100" height="50"', '<line x1="0" y1="0" x2="100%" y2="100%"/>', { unit: 2 });
  boxIs(drawn, { cx: 100, cy: 50, rx: 100, ry: 50 }, 'whole page');
  assert.deepEqual([drawn.width, drawn.height], [200, 100]);
});

test('a page of no size draws nothing, and is not refused for a length in mm in it', () => {
  for (const width of ['0mm', '-5mm']) {
    const drawn = read(`width="${width}" height="10mm" viewBox="0 0 9 9"`, '<circle cx="1" cy="1" r="5mm"/>');
    assert.equal(drawn.strokes.length, 0, width);
  }
});

test('display and visibility are read as a browser reads them: the style wins, the last one said, in any case', () => {
  const names = (body, page = PAGE) => read(page, body).strokes.map((s) => s.name);
  const line = (id, more) => `<line id="${id}" x2="10" y2="10" ${more}/>`;
  assert.deepEqual(names(line('a', 'display="none" style="display:inline"')), ['a']);
  assert.deepEqual(names(line('a', 'style="visibility:hidden; visibility:visible"')), ['a']);
  assert.deepEqual(names(line('a', 'style="Display:NONE"') + line('b', 'style="VISIBILITY: Hidden !important"')), []);
  assert.deepEqual(names(line('a', ''), `${PAGE} display="none"`), [], 'the whole drawing');
});
