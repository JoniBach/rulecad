// A built-in breakaway support is not a loose piece (#587). A pad one gap under a flat underside is not joined to it, so
// the same report passed the support and warned that a piece was loose: a warning nobody could clear.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { check, meshPieces, triangles } from '@rulecad/printcheck';
import { box } from '../../../test/box.mjs';
import { firstByCode } from '../../../test/assert.mjs';

const printer = { bed: 256, overhang: 45, layer: 0.2, support_gap: 0.2, bridge: 5, line: 0.42 };
const look = (mesh, options) => check(mesh, printer, { slice: false, ...options });
const said = (found) => found.map((x) => `${x.level} ${x.code}: ${x.text}`).join('\n');
const slab = box([-20, -20, 10], [20, 20, 12]);
const pad = box([-20, -20, 0], [20, 20, 9.8]); // (heavier than the slab: which is the support is not told by size)
const bit = box([40, 0, 0], [42, 2, 2]);

test('a slab on a breakaway pad is one piece, and the pass counts the support', () => {
  const found = look([...slab, ...pad]);
  assert.equal(firstByCode(found, 'print.breakaway')?.level, 'pass', said(found));
  const pieces = firstByCode(found, 'print.pieces');
  assert.equal(pieces.level, 'pass', said(found));
  assert.deepEqual(pieces.values, { pieces: 1, supports: 1 });
  assert.match(pieces.text, /1 breakaway support to snip off/);
});

test('two pads under it are two supports', () => {
  const pads = [...box([-20, -20, 0], [-1, 20, 9.8]), ...box([1, -20, 0], [20, 20, 9.8])];
  const pieces = firstByCode(look([...slab, ...pads]), 'print.pieces');
  assert.equal(pieces.level, 'pass');
  assert.deepEqual(pieces.values, { pieces: 1, supports: 2 });
});

test('a loose bit beside the slab and its pad still warns, and only the bit is called loose', () => {
  const found = look([...slab, ...pad, ...bit]);
  assert.equal(firstByCode(found, 'print.breakaway')?.level, 'pass', said(found));
  const pieces = firstByCode(found, 'print.pieces');
  assert.equal(pieces.level, 'warn', said(found));
  assert.equal(pieces.values.pieces, 2);
  assert.equal(pieces.values.supports, 1);
  assert.equal(pieces.values.loose.length, 1);
  assert.ok(Math.abs(pieces.values.loose[0] - 8) < 1e-6);
  assert.deepEqual(pieces.box, { lo: [40, 0, 0], hi: [42, 2, 2] });
});

test('a pad too far below to be a support is a loose piece', () => {
  const found = look([...slab, ...box([-20, -20, 0], [20, 20, 9.4])]);
  assert.equal(firstByCode(found, 'print.breakaway'), undefined, said(found));
  assert.equal(firstByCode(found, 'print.pieces').level, 'warn', said(found));
});

// two solids meant to be one, left a hair apart: nothing would snip off there, and the loose piece is the only clue
test('a cap drawn a hair above its post is loose, not a part on a support', () => {
  const post = box([0, 0, 0], [10, 10, 10]);
  for (const gap of [0.01, 0.05, 0.09]) {
    const found = look([...post, ...box([0, 0, 10 + gap], [10, 10, 14])]);
    assert.equal(firstByCode(found, 'print.pieces').level, 'warn', `${gap} mm apart\n${said(found)}`);
  }
  for (const gap of [0.1, 0.2, 0.3]) {
    const found = look([...post, ...box([0, 0, 10 + gap], [10, 10, 14])]);
    assert.equal(firstByCode(found, 'print.pieces').level, 'pass', `${gap} mm apart\n${said(found)}`);
  }
});

test('a post beside the pad that only grazes the slab is loose, not a second support', () => {
  const found = look([...slab, ...pad, ...box([19.9999, 0, 0], [24, 2, 9.8])]);
  const pieces = firstByCode(found, 'print.pieces');
  assert.equal(pieces.level, 'warn', said(found));
  assert.equal(pieces.values.supports, 1);
});

test('a small foot on a small pad is held, though it is under half a square millimetre', () => {
  const part = [...box([0, 0, 0], [0.6, 0.6, 4.8]), ...box([0, 0, 5], [0.6, 0.6, 8])];
  assert.deepEqual(firstByCode(look(part), 'print.pieces').values, { pieces: 1, supports: 1 });
});

// a base with a tower on it, and a bit hovering one gap over the base: the base's highest face is the tower's top, so
// the part is no support, and the bit is loose
test('a bit hovering over a lower ledge of the part is loose, and the part is not taken for its support', () => {
  const part = [...box([0, 0, 0], [30, 30, 5]), ...box([0, 0, 5], [5, 30, 20])];
  const found = look([...part, ...box([20, 10, 5.2], [22, 12, 7.2])]);
  const pieces = firstByCode(found, 'print.pieces');
  assert.equal(pieces.level, 'warn', said(found));
  assert.equal(pieces.values.supports, undefined);
});

// the same over the part's highest face (#1044): most of a pad lies under what it holds, and most of a part lies beside a
// bit over it
test('a bit one support gap over the highest face of a part is loose, and the part is not its support', () => {
  const block = box([-20, -20, 0], [20, 20, 10]);
  for (const gap of [0.1, 0.15, 0.2, 0.3, 0.4]) {
    const found = look([...block, ...box([-5, -5, 10 + gap], [5, 5, 11 + gap])]),
      pieces = firstByCode(found, 'print.pieces');
    assert.equal(pieces.level, 'warn', `${gap} mm over it\n${said(found)}`);
    assert.deepEqual([pieces.values.pieces, pieces.values.supports], [2, undefined]);
    assert.ok(Math.abs(pieces.values.loose[0] - 100) < 1e-6, said(found));
    assert.match(pieces.text, /6% of a piece's top .* role: 'support'/);
  }
});

test('a pad is a support while half of its top is under what it holds or it is the smaller, and as a support part at any size', () => {
  const pads = (half) => box([-half, -half, 0], [half, half, 9.8]);
  assert.equal(firstByCode(look([...slab, ...pads(28)]), 'print.pieces').level, 'pass'); // (51%)
  assert.equal(firstByCode(look([...slab, ...pads(29)]), 'print.pieces').level, 'warn'); // (48%)
  const parts = [{ triangles: slab }, { triangles: pads(60), role: 'support' }];
  assert.equal(firstByCode(look([...slab, ...pads(60)], { parts }), 'print.pieces').level, 'pass');
  // a foot 4 mm square and 4 tall on a thin pad 6 mm square, there to hold to the bed (44%)
  const foot = [...box([-2, -2, 1], [2, 2, 5]), ...box([-3, -3, 0], [3, 3, 0.8])];
  assert.deepEqual(firstByCode(look(foot), 'print.pieces').values, { pieces: 1, supports: 1 });
});

test('a part another part rests over is still said to be one piece, not a support', () => {
  const parts = [{ triangles: pad }, { triangles: slab }];
  const pieces = look([...pad, ...slab], { parts }).filter((x) => x.code === 'print.pieces');
  assert.deepEqual(
    pieces.map((x) => [x.level, x.values]),
    [
      ['pass', { pieces: 1 }],
      ['pass', { pieces: 1 }],
    ],
  );
});

test('a support within one of several parts is left out too, given as copies of the faces', () => {
  const held = [...slab, ...pad],
    parts = structuredClone([{ triangles: held }, { triangles: bit }]);
  const pieces = look([...held, ...bit], { parts }).filter((x) => x.code === 'print.pieces');
  assert.deepEqual(
    pieces.map((x) => [x.level, x.values]),
    [
      ['pass', { pieces: 1, supports: 1 }],
      ['pass', { pieces: 1 }],
    ],
  );
});

test('meshPieces still counts every piece, a support too', () => {
  const got = meshPieces([...slab, ...pad]);
  assert.equal(got.pieces.length, 2);
  assert.deepEqual(Object.keys(got), ['pieces', 'tips']);
});

// A support drawn nearer than half a support gap prints joined to what it holds: no printer can leave that gap. It was
// passed as a support to snip off, with the printer's gap in the words and not the one drawn (#1009).
const under = (gap) => box([-20, -20, 0], [20, 20, 10 - gap]);
const FORMS = {
  'in one mesh': (gap) => look([...slab, ...under(gap)]),
  'as a part of its own': (gap) =>
    look([...slab, ...under(gap)], {
      parts: [{ triangles: slab }, { triangles: under(gap), role: 'support' }],
    }),
};
for (const [how, given] of Object.entries(FORMS)) {
  test(`a support ${how}, nearer than half a gap, is no breakaway: one warning, with the gap drawn`, () => {
    for (const gap of [0.01, 0.02, 0.05, 0.09]) {
      const found = given(gap),
        what = `${gap} mm apart\n${said(found)}`,
        warned = found.filter((x) => x.level === 'warn' || x.level === 'fail');
      assert.ok(!found.some((x) => x.code === 'print.breakaway' && x.level === 'pass'), what);
      assert.equal(warned.length, 1, what);
      assert.ok(Math.abs(warned[0].values.drawn[0] - gap) < 1e-6, what);
      assert.ok(Math.abs(warned[0].values.drawn[1] - gap) < 1e-6, what);
      assert.ok(Math.abs(warned[0].values.area - 1600) < 0.5, what);
      assert.match(warned[0].text, new RegExp(`${gap} mm .*half the printer's 0\\.2 mm support gap \\(0\\.1 mm\\)`));
      assert.match(warned[0].text, /print joined/);
      for (const code of ['print.bridge', 'print.ledge', 'print.mid-air'])
        assert.equal(firstByCode(found, code), undefined, what);
    }
  });

  test(`a support ${how}, from half a gap to the limit, passes, and says the gap drawn and the printer's`, () => {
    for (const gap of [0.1, 0.2, 0.3, 0.4]) {
      const found = given(gap),
        held = firstByCode(found, 'print.breakaway');
      assert.deepEqual(
        found.filter((x) => x.level !== 'pass' && x.code !== 'print.unsliced').map((x) => x.text),
        [],
        `${gap} mm apart`,
      );
      assert.ok(Math.abs(held.values.drawn[0] - gap) < 1e-6 && Math.abs(held.values.drawn[1] - gap) < 1e-6);
      assert.equal(held.values.gap, 0.2);
      assert.match(held.text, new RegExp(`drawn ${gap} mm under it \\(the printer's gap is 0\\.2 mm\\)`));
    }
  });
}

test('the words give a figure, 0.05 mm, and the layers cut find nothing more to say', () => {
  for (const parts of [null, [{ triangles: slab }, { triangles: under(0.05), role: 'support' }]]) {
    const found = check([...slab, ...under(0.05)], printer, { parts });
    assert.equal(found.filter((x) => x.level === 'warn' || x.level === 'fail').length, 1, said(found));
  }
});

test('a support built into the part, joined to it lower down, is warned of the same way', () => {
  // (one block with a slit sawn into it 38 mm deep: what is over the slit rests on what is under it)
  const { primitives, booleans } = jscad,
    block = primitives.cuboid({ size: [40, 40, 12], center: [0, 0, 6] }),
    slit = primitives.cuboid({ size: [40, 42, 0.05], center: [-2, 0, 9.975] });
  const found = look(triangles(booleans.subtract(block, slit)));
  const warned = found.filter((x) => x.code === 'print.breakaway');
  assert.deepEqual(
    warned.map((x) => x.level),
    ['warn'],
    said(found),
  );
  assert.ok(Math.abs(warned[0].values.area - 38 * 40) < 0.5 && Math.abs(warned[0].values.drawn[0] - 0.05) < 1e-6);
  assert.match(firstByCode(found, 'print.pieces').text, /^one piece$/);
});

test('one support a full gap under the slab and one too near: a pass for the one and a warning for the other', () => {
  const found = look([...slab, ...box([-20, -20, 0], [-1, 20, 9.8]), ...box([1, -20, 0], [20, 20, 9.95])]);
  const held = firstByCode(found, 'print.breakaway');
  assert.equal(held.level, 'pass', said(found));
  assert.ok(Math.abs(held.values.area - 19 * 40) < 0.5, said(found));
  const pieces = found.filter((x) => x.code === 'print.pieces');
  assert.deepEqual(
    pieces.map((x) => [x.level, x.values.pieces, x.values.supports]),
    [['warn', 1, 1]],
  );
  assert.ok(Math.abs(pieces[0].values.area - 19 * 40) < 0.5, said(found));
});

test('a loose bit beside a support too near is still called loose, and only the bit', () => {
  const pieces = look([...slab, ...under(0.05), ...bit]).filter((x) => x.code === 'print.pieces');
  assert.deepEqual(
    pieces.map((x) => x.level),
    ['warn', 'warn'],
  );
  assert.match(pieces[0].text, /print joined/);
  assert.match(pieces[1].text, /^2 pieces: 1 loose from the main one \(8 mm³\)/);
});

test('supports too near that lie over each other are counted once in the area given', () => {
  const [left, right] = [box([-20, -20, 0], [10, 20, 9.95]), box([-10, -20, 0], [20, 20, 9.95])];
  const near = (supports, apart) => {
    const mesh = [slab, ...supports].flat(),
      found = look(
        mesh,
        apart && { parts: [slab, ...supports].map((t, i) => ({ triangles: t, role: i ? 'support' : 'part' })) },
      ),
      warned = found.filter((x) => x.level === 'warn');
    assert.equal(warned.length, 1, said(found));
    return [warned[0].values.area, firstByCode(found, 'print.breakaway')?.values.area];
  };
  const is = (got, expected) => assert.ok(Math.abs(got - expected) < 0.5, `${got} mm², not ${expected}`);
  is(near([left, right], false)[0], 1600);
  is(near([left, right], true)[0], 1600);
  // two over the same half, and a third a full gap under the other half: half is joined, and half is snipped off
  const half = box([-20, -20, 0], [0, 20, 9.95]),
    [joined, held] = near([half, half, box([0, -20, 0], [20, 20, 9.8])], true);
  is(joined, 800);
  is(held, 800);
});

test('what the warning says to do clears it: one solid, or the support a full gap away', () => {
  const { primitives, booleans } = jscad,
    block = (z0, z1) => primitives.cuboid({ size: [40, 40, z1 - z0], center: [0, 0, (z0 + z1) / 2] });
  for (const given of Object.values(FORMS)) {
    const [warned] = given(0.05).filter((x) => x.level === 'warn');
    assert.match(warned.text, /Join them into one solid .*, or draw .* a full gap/);
    assert.doesNotMatch(warned.text, /touching/);
    assert.deepEqual(
      given(0.2).filter((x) => x.level === 'warn'),
      [],
    );
  }
  const one = look(triangles(booleans.union(block(10, 12), block(0, 10))));
  assert.deepEqual(
    one.filter((x) => x.level === 'warn' || x.level === 'fail').map((x) => x.text),
    [],
  );
});

// A support drawn as its own solid and up against what it holds prints as one with it, as the same drawn as one solid
// does: it was not seen at all, and the slab on it was called a bridge (#1108)
const faults = (found) => found.filter((x) => x.level === 'warn' || x.level === 'fail').map((x) => x.code);
test('a slab on a pad that touches it is held by it, in one piece, and nothing is to snip off', () => {
  for (const pads of [[under(0)], [box([-20, -20, 0], [0, 20, 10]), box([0, -20, 0], [20, 20, 10])]]) {
    const found = check([slab, ...pads].flat(), printer);
    assert.deepEqual(faults(found), [], said(found));
    assert.deepEqual(firstByCode(found, 'print.pieces').values, { pieces: 1 });
    assert.equal(firstByCode(found, 'print.breakaway'), undefined, said(found));
  }
  assert.deepEqual(faults(look([...slab, ...under(0.01)])), ['print.pieces']); // (a hair apart it still warns: #1009)
});

test('what lies past a smaller pad that touches is measured from it: a rim hangs, a gap between two is bridged', () => {
  const rim = look([...slab, ...box([-14, -14, 0], [14, 14, 10])]);
  assert.deepEqual(faults(rim), ['print.ledge'], said(rim));
  assert.ok(Math.abs(firstByCode(rim, 'print.ledge').values.reach - Math.hypot(6, 6)) < 0.01, said(rim));
  const legs = look([...slab, ...box([-20, -20, 0], [-2, 20, 10]), ...box([2, -20, 0], [20, 20, 10])]);
  assert.deepEqual(faults(legs), [], said(legs));
  assert.ok(Math.abs(firstByCode(legs, 'print.bridge').values.span - 4) < 0.01, said(legs));
});

test("a top at an underside's height, off to the side of it, holds nothing of it", () => {
  // (a shelf 4 mm out from a wall, and a block 1 mm past its edge whose top is level with the shelf's underside)
  const shelf = [...box([0, 0, 0], [5, 20, 10]), ...box([0, 0, 10], [9, 20, 12])],
    beside = [...shelf, ...box([10, 0, 0], [30, 20, 10])];
  for (const mesh of [shelf, beside])
    assert.ok(Math.abs(firstByCode(look(mesh), 'print.ledge').values.reach - 4) < 0.01, said(look(mesh)));
});

test('a support that is a part of its own and touches what it holds is said to print joined to it', () => {
  const found = FORMS['as a part of its own'](0);
  assert.deepEqual(faults(found), ['print.breakaway'], said(found));
  assert.deepEqual(firstByCode(found, 'print.breakaway').values.drawn, [0, 0]);
});

test('two parts that are no support, touching or nearly, stay without a warning', () => {
  // (a legend let into a keycap)
  for (const gap of [0, 0.01, 0.02, 0.07]) {
    const found = look([...slab, ...under(gap)], {
      parts: [{ triangles: slab }, { triangles: under(gap), role: 'part' }],
    });
    assert.deepEqual(
      found.filter((x) => x.level === 'warn' || x.level === 'fail').map((x) => x.text),
      [],
      `${gap} mm apart`,
    );
    assert.ok(
      !found.some((x) => x.code === 'print.breakaway' && x.level === 'pass'),
      `${gap} mm apart\n${said(found)}`,
    );
  }
});
