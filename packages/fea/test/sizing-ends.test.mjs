// Sizing with each design's own end springs (issue #361; the review's finding cad-frames-2). A join's spring follows
// the beams it joins: a frame's sizing that kept the drawn join's spring for every section it tried solved a light
// arm on a heavy arm's stiff join, chose it, and the frame then failed its check once the light arm was drawn.
// `ends(design)` gives each design the end springs its sections make.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frame, sizing } from '@rulecad/fea/frame';

const E = 70000,
  mat = { E, nu: 0.33, density: 0 };
// a square bar b mm across
const bar = (b) => ({
  name: `bar ${b}`,
  section: { A: b * b, Iy: b ** 4 / 12, Iz: b ** 4 / 12, J: 0.141 * b ** 4, cy: b / 2, cz: b / 2 },
  material: { ...mat, strength: 200 },
  mass: (b * b * 2.7) / 1000,
});
// an arm 300 mm long, held at a by a spring (a join), 2 N down at its tip b. The spring of a 20 mm bar's join is
// 1.5e6 N mm/rad, and it grows as the cube of the bar's size (a 10 mm bar's: 1.875e5)
const k20 = 1.5e6,
  springOf = (b) => k20 * (b / 20) ** 3,
  end = (k) => ({ rx: k, ry: k, rz: k });
const arm = (b = 20) => ({
  nodes: { a: [0, 0, 0], b: [300, 0, 0] },
  elements: [{ id: 'arm', a: 'a', b: 'b', section: bar(b).section, material: mat, ends: { a: end(springOf(b)) } }],
  supports: { a: 'fixed' },
});
const loads = [{ node: 'b', force: [0, 0, -2] }];
const size = (more = {}) =>
  sizing(arm(), {
    groups: { g: ['arm'] },
    choices: [bar(10), bar(20)],
    cases: [{ label: 'tip', loads }],
    limits: { deflection: [{ node: 'b', limit: 0.5, along: [0, 0, -1] }] },
    ...more,
  });
const sizeOf = (d) => Number(d.g.replace('bar ', ''));

test("sizing with ends solves each design on its own join's spring, and chooses the bar that meets the limit once drawn", () => {
  // Hand, the tip's drop: P L³ / 3 E I for the bar, and P L² / k for the spring at its root (a cantilever on a
  // rotational spring; Roark's, table 8.1, case 1a, plus the rigid turn of the arm about its root).
  // bar 10 (I 833.3 mm⁴) on its own spring, 1.875e5: 2 x (300³ / (3 x 70000 x 833.3) + 300² / 1.875e5) = 1.269 mm,
  // over the 0.5 mm limit; on the drawn 20 mm bar's spring, 1.5e6, 0.429 mm, under it. bar 20 (I 13 333 mm⁴) on its own,
  // 2 x (0.00964 + 0.06) = 0.139 mm
  const tip = (b, k) => 2 * (300 ** 3 / (3 * E * (b ** 4 / 12)) + 300 ** 2 / k);
  const solved = (b, k) =>
    -frame({
      ...arm(b),
      elements: [{ ...arm(b).elements[0], ends: { a: end(k) } }],
    }).statics({ loads }).displacements.b[2];
  for (const [b, k] of [
    [10, springOf(10)],
    [10, k20],
    [20, k20],
  ])
    assert.ok(
      Math.abs(solved(b, k) - tip(b, k)) / tip(b, k) < 0.01,
      `bar ${b} on ${k}: ${solved(b, k)} by hand ${tip(b, k)}`,
    );
  // without ends, the drawn spring is kept for the 10 mm bar, which seems to pass
  const kept = size();
  assert.equal(kept.groups[0].choice, 'bar 10');
  // with ends, the 10 mm bar is solved on its own soft spring and breaks the limit: the 20 mm bar is chosen, set by
  // the sag its lighter bar gives, 1.269 mm against 0.5
  const asked = [];
  const r = size({
    ends: (d) => {
      asked.push(d.g);
      return { arm: { a: end(springOf(sizeOf(d))) } };
    },
  });
  assert.equal(r.ok, true);
  assert.equal(r.groups[0].choice, 'bar 20');
  assert.equal(r.groups[0].governs.limit, 'deflection');
  assert.ok(Math.abs(r.groups[0].governs.broken - tip(10, springOf(10)) / 0.5) < 0.02, JSON.stringify(r.groups[0]));
  assert.ok(Math.abs(r.groups[0].margin - 0.5 / tip(20, k20)) < 0.05, JSON.stringify(r.groups[0]));
  // the chosen frame carries the chosen bar's spring, and each design's springs were asked for once
  assert.deepEqual(r.model.elements[0].ends, { a: end(k20) });
  assert.deepEqual([...asked].sort(), ['bar 10', 'bar 20']);
});

test('sizing with ends keeps the ends it is not given, and leaves the frames joined other ways as they are', () => {
  // the arm held at both ends by springs, ends giving only a's: b's stays the frame's own
  const two = arm();
  two.elements[0].ends.b = 'pinned';
  const r = sizing(two, {
    groups: { g: ['arm'] },
    choices: [bar(10), bar(20)],
    cases: [{ label: 'tip', loads }],
    limits: { deflection: [{ node: 'b', limit: 0.5, along: [0, 0, -1] }] },
    ends: (d) => ({ arm: { a: end(springOf(sizeOf(d))) } }),
  });
  assert.deepEqual(r.model.elements[0].ends, { a: end(k20), b: 'pinned' });
  // a second frame, its join rigid, is held to the stress limit as given: ends is never asked of it. Its stress is
  // the same whatever the spring (a cantilever's root moment is P L), so the result is the one frame's
  const rigid = arm();
  delete rigid.elements[0].ends;
  const seen = [];
  const s = sizing([arm(), rigid], {
    groups: { g: ['arm'] },
    choices: [bar(10), bar(20)],
    cases: [{ label: 'tip', loads }],
    limits: { deflection: [{ node: 'b', limit: 0.5, along: [0, 0, -1] }], stress: { margin: 2 } },
    ends: (d) => {
      seen.push(d.g);
      return { arm: { a: end(springOf(sizeOf(d))) } };
    },
  });
  assert.equal(s.groups[0].choice, 'bar 20');
  assert.equal(new Set(seen).size, seen.length, `asked once a design: ${seen.join(', ')}`);
});

test('sizing refuses ends that are not a function, or that name an element the frame does not have, by name', () => {
  const refused = (more, words) =>
    assert.throws(
      () => size(more),
      (e) => {
        assert.equal(e.code, 'fea.frame.input', e.message);
        assert.match(e.message, words);
        return true;
      },
    );
  refused({ ends: { arm: { a: 'pinned' } } }, /ends is a function of a design/);
  refused({ ends: () => ({ beam: { a: 'pinned' } }) }, /ends names element "beam", and the frame has no such element/);
  refused({ ends: () => [] }, /ends returns the end springs that change with the design/);
  refused({ ends: () => ({ arm: 'pinned' }) }, /ends\.arm is \{ a, b \}/);
  refused({ ends: () => ({ arm: { c: 'pinned' } }) }, /ends\.arm has no "c"/);
});
