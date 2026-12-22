// Large models (issue #522): a dropped STL over the link's limit is still read for viewing and checking, a link longer
// than a browser can open is refused when it is made (a short link's Gist keeps the 400,000-triangle limit), and a
// closed part is written without the mend's work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromSTL, fromTriangles, encode, decode, mendMesh, LIMITS } from '@rulecad/model-link';

// A binary STL of n small triangles in rows, side `size` mm, `gap` mm apart (each its own, as a soup is), without
// building them as lists
const binarySTL = (n, size = 0.05, gap = 0.1) => {
  const buf = new ArrayBuffer(84 + 50 * n),
    dv = new DataView(buf);
  dv.setUint32(80, n, true);
  for (let i = 0, o = 84; i < n; i++, o += 50) {
    const x = (i % 1000) * gap,
      y = Math.floor(i / 1000) * gap;
    [x, y, 0, x + size, y, 0, x, y + size, 0].forEach((c, k) => dv.setFloat32(o + 12 + 4 * k, c, true));
  }
  return new Uint8Array(buf);
};

test('an STL over the link limit is read when no limit is set, and refused, as before, when it is', () => {
  const bytes = binarySTL(450000);
  assert.equal(fromSTL(bytes, { limit: Infinity }).length, 450000);
  assert.throws(() => fromSTL(bytes), { message: `450000 triangles: more than a link can hold (${LIMITS.triangles})` });
  assert.throws(() => fromSTL(bytes, { limit: 100000 }), { message: /450000 triangles: more than can be read here/ });
  // a text (ASCII) STL the same
  const text = `solid x\n${'facet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\n'.repeat(5)}endsolid x\n`;
  assert.equal(fromSTL(new TextEncoder().encode(text), { limit: Infinity }).length, 5);
  assert.throws(() => fromSTL(new TextEncoder().encode(text), { limit: 4 }), { message: /5 triangles/ });
});

// A model whose token is over 2,000,000 characters while inside every other limit: corners and triangles picked at
// random, so the data hardly compresses (a seeded generator, so the test is the same each time)
const noisy = () => {
  let seed = 12345;
  const r = (n) => (seed = (seed * 16807) % 2147483647) % n;
  const corners = 190000,
    p = Array.from({ length: 3 * corners }, () => r(90000)),
    t = [];
  for (let i = 0; i < 390000; i++) {
    const a = r(corners);
    t.push(a, (a + 1 + r(corners - 2)) % corners, (a + corners - 1) % corners);
  }
  // (the three always differ: a, a - 1 and one that is neither)
  for (let i = 0; i < t.length; i += 3) if (t[i + 1] === t[i + 2] || t[i + 1] === t[i]) t[i + 1] = (t[i] + 2) % corners;
  return { title: 'noise', q: 0.01, p, t };
};

test("a link longer than a browser can open is refused, with its length and what to do; a Gist's is not", async () => {
  const m = noisy();
  await assert.rejects(encode(m), (e) => {
    assert.match(e.message, /^this model's link would be [\d,]+ characters, longer than a browser can open/);
    assert.match(e.message, /about 2,000,000/);
    assert.match(e.message, /short link/);
    assert.match(e.message, /Gist/);
    assert.match(e.message, /400,000 triangles/);
    const n = Number(e.message.match(/be ([\d,]+) characters/)[1].replace(/,/g, ''));
    assert.ok(n > LIMITS.address, `${n} characters named`);
    return true;
  });
  await assert.rejects(encode(m, { target: 'address' }), /longer than a browser can open/);
  const token = await encode(m, { target: 'gist' });
  assert.ok(token.length > LIMITS.address, `the Gist's token is ${token.length} characters`);
  const back = await decode(token); // (decode reads any length: links made before keep opening)
  assert.equal(back.t.length, m.t.length);
});

test("a short link's Gist keeps the 400,000-triangle limit, and a target must be one of the two", async () => {
  const over = {
    q: 1,
    p: [0, 0, 0, 1, 0, 0, 0, 1, 0],
    t: Array.from({ length: 3 * (LIMITS.triangles + 1) }, (_, i) => i % 3),
  };
  await assert.rejects(encode(over, { target: 'gist' }), /more than 400000 triangles/);
  await assert.rejects(encode(over), /more than 400000 triangles/);
  await assert.rejects(encode({ q: 1, p: [], t: [] }, { target: 'url' }), /target must be 'address'/);
});

test('a small link is made for either target, the same token', async () => {
  const m = {
    title: 'one',
    ...fromTriangles([
      [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
      ],
    ]),
  };
  assert.equal(await encode(m), await encode(m, { target: 'gist' }));
});

// A closed sphere of about n triangles
const sphere = (n) => {
  const seg = Math.round(Math.sqrt(n / 2)),
    R = 40,
    tris = [];
  const P = (i, j) => {
    const th = (Math.PI * i) / seg,
      ph = (2 * Math.PI * j) / seg;
    return [R * Math.sin(th) * Math.cos(ph), R * Math.sin(th) * Math.sin(ph), R + R * Math.cos(th)];
  };
  for (let i = 0; i < seg; i++)
    for (let j = 0; j < seg; j++) {
      const a = P(i, j),
        b = P(i + 1, j),
        c = P(i + 1, j + 1),
        d = P(i, j + 1);
      if (i > 0) tris.push([d, b, a]);
      if (i < seg - 1) tris.push([d, c, b]);
    }
  return tris;
};
test('a closed part is mended with no more work than merging its corners: no mend, no pinhole search', () => {
  // (the work counted, not timed: a ratio of two timings on a shared machine is a weak test, #453; scripts/bench.mjs
  // times mendMesh() against fromTriangles. A closed part's corners are merged, each once, as fromTriangles merges them on
  // its grid, and nothing of the mend's budget is spent: no edge looked along, no pinhole looked for. mendMesh() once took
  // ten times as long as the merge, looking in 27 cells by name, as text, for every corner; the test below holds the
  // look-up to numbers)
  const tris = sphere(80000),
    seg = Math.round(Math.sqrt(80000 / 2)),
    corners = (seg - 1) * seg + 2, // a ring of seg at each of seg - 1 heights, and the two poles
    work = { budget: 1e6 };
  const out = mendMesh(tris, work);
  assert.equal(out.tris.length, tris.length, 'every triangle kept');
  assert.equal(work.budget, 1e6, 'none of the mend budget spent');
  assert.equal(out.verts.length, corners, 'each corner merged once');
  assert.equal(fromTriangles(tris).p.length / 3, corners, "the same corners as fromTriangles' merge");
});

test("a soup of 30,000 separate small triangles is written, the mend's work growing with the triangles, not faster", () => {
  // (each its own: every edge open and every corner loose, so the mend looks along each. Counted, not timed (#453): it
  // took 2.7 s of a 3 s budget under coverage. The mend looks at about 55 cells and corners a triangle, at 3,000
  // triangles as at 30,000; scripts/bench.mjs times it, 2.4 s here and 6 s elsewhere before the merge looked corners up
  // by number)
  const spent = (n) => {
    const tris = fromSTL(binarySTL(n, 1, 2)), // (1 mm across: no pinhole to close)
      work = { budget: 1e12 },
      out = mendMesh(tris, work);
    assert.equal(out.tris.length, n, 'every triangle written');
    return 1e12 - work.budget;
  };
  const small = spent(3000),
    big = spent(30000);
  assert.ok(big < 100 * 30000, `${big} cells and corners looked at for 30,000 triangles`);
  assert.ok(big < 12 * small, `${big} for 30,000 triangles against ${small} for 3,000: ten times the triangles`);
});

test('the merge looks corners up by numbers mixed afresh each call, and still gives the same mesh every time', () => {
  // a tetrahedron, its corners given again a fraction of a micron off (merged), near the origin and over 2 km out
  // (where a cell is past what a whole number holds exactly, and is looked up by its text)
  for (const off of [0, 5e6, -3e9]) {
    const c = [
      [0, 0, 0],
      [10, 0, 0],
      [0, 10, 0],
      [0, 0, 10],
    ].map((p) => [p[0] + off, p[1], p[2]]);
    const near = (p) => [p[0], p[1] + 3e-4, p[2] - 2e-4];
    const tris = [
      [c[0], c[2], c[1]],
      [near(c[0]), c[1], c[3]],
      [c[1], near(c[2]), c[3]],
      [c[2], c[0], near(c[3])],
    ];
    const once = mendMesh(tris);
    assert.equal(once.verts.length, 4, `four corners at ${off} mm`);
    assert.equal(once.tris.length, 4);
    assert.deepEqual(mendMesh(tris), once, 'the same each call');
  }
  const soup = fromSTL(binarySTL(3000, 0.4, 0.5));
  assert.deepEqual(mendMesh(soup), mendMesh(soup), 'a soup, mended, the same each call');
});
