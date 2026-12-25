// Input that ended in a bare TypeError or the wrong advice is refused by name, and an STL padded by the program that
// wrote it is read (issue #547; the review's findings viewer-links-14 and viewer-links-15, journey-libraries-10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  check,
  decode,
  encode,
  fromGist,
  fromParts,
  fromSTL,
  fromTriangles,
  partsOf,
  stl,
  threemf,
  triangles,
} from '@rulecad/model-link';
import { codes } from '@rulecad/model-link/codes';

const corner = [
  [0, 0, 0],
  [10, 0, 0],
  [0, 10, 0],
  [0, 0, 10],
];
const solid = [
  [0, 2, 1],
  [0, 1, 3],
  [1, 2, 3],
  [2, 0, 3],
].map((f) => f.map((i) => corner[i]));
const padded = (bytes, n) => {
  const out = new Uint8Array(bytes.length + n);
  out.set(bytes);
  return out;
};
const refused = (code, field, words) => (e) => {
  assert.equal(e.code, code, e.stack);
  assert.ok(codes[code], `${code} is listed`);
  assert.equal(e.field, field);
  assert.match(e.message, words);
  return true;
};

test('fromSTL reads a binary STL with a few bytes of padding after its last triangle', () => {
  const file = stl(fromTriangles(solid));
  for (const n of [1, 2, 49]) assert.deepEqual(fromSTL(padded(file, n)), fromSTL(file), `${n} bytes over`);
  // a header that starts with "solid", as some binary files' do, is no text STL either
  const named = padded(file, 2);
  named.set(new TextEncoder().encode('solid corner '));
  assert.equal(fromSTL(named).length, 4);
});

test('fromSTL says how many bytes are extra when the size does not fit', () => {
  const file = stl(fromTriangles(solid));
  assert.throws(
    () => fromSTL(padded(file, 50)),
    (e) =>
      refused('link.stl', 'bytes', /isn't an STL file.* 4 triangles in 284 bytes.* 50 bytes extra/)(e) &&
      e.extra === 50,
  );
  assert.throws(() => fromSTL(file.slice(0, 200)), refused('link.stl', 'bytes', /^this isn't an STL file$/));
});

test('fromParts, stl and threemf name what they were not given', async () => {
  assert.throws(() => /** @type {any} */ (fromParts)(), refused('link.input', 'list', /fromParts.*got nothing/));
  assert.throws(() => fromParts([]), refused('link.input', 'list', /got an empty list/));
  assert.throws(
    () => fromParts([{ name: 'a', triangles: solid }, /** @type {any} */ ({ name: 'b' })]),
    refused('link.input', 'list[1].triangles', /part 2 needs its triangles/),
  );
  const raw = /** @type {any} */ (solid);
  assert.throws(() => stl(raw), refused('link.input', 'm', /^stl: give a model.*got a list.*stlFile/));
  assert.throws(() => /** @type {any} */ (stl)(), refused('link.input', 'm', /got nothing/));
  await assert.rejects(threemf(raw), refused('link.input', 'm', /^threemf: give a model/));
});

test('a link that places no shapes is still a sound link, of no parts', async () => {
  const empty = /** @type {any} */ ({ title: 'nothing yet', shapes: [], place: [] });
  assert.deepEqual(check(empty), []);
  assert.deepEqual((await decode(await encode(empty))).parts, []);
});

test("a short link past GitHub's hourly limit says when to try again", async (t) => {
  const id = '0123456789abcdef0123',
    now = 1_800_000_000_000;
  t.mock.timers.enable({ apis: ['Date'], now });
  let answer;
  t.mock.method(globalThis, 'fetch', async () => new Response('', answer));
  const said = async (status, headers) => {
    answer = { status, headers };
    return fromGist(id).then(
      () => assert.fail('refused'),
      (e) => e,
    );
  };
  const reset = String(now / 1000 + 23 * 60 - 5);
  for (const status of [403, 429]) {
    const e = await said(status, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset });
    refused('link.limit', 'id', /in 23 minutes\.$/)(e);
    assert.equal(e.minutes, 23);
  }
  assert.equal((await said(429, { 'retry-after': '60', 'x-ratelimit-reset': reset })).minutes, 1);
  // refused for another reason than the hour's requests, or with no time given: no time is made up
  assert.equal((await said(403, { 'x-ratelimit-remaining': '12', 'x-ratelimit-reset': reset })).minutes, null);
  refused('link.limit', 'id', /Try again later\.$/)(await said(403, {}));
});

test('a part read back from a model is the part that went in, and q says how far a corner can have moved', () => {
  const far = solid.map((tri) => tri.map(([x, y, z]) => [x + 600.04, y, z]));
  const m = fromParts([
    { name: 'near', triangles: solid },
    { name: 'far', triangles: far },
  ]);
  assert.equal(m.q, 0.1);
  const [, back] = partsOf(m).map((part) => triangles(m, part));
  const off = back.flat(2).map((c, i) => Math.abs(c - far.flat(2)[i]));
  assert.ok(Math.max(...off) > 0.03 && Math.max(...off) <= m.q / 2 + 1e-9, `off by ${Math.max(...off)}`);
});
