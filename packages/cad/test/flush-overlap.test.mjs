// Two parts of the same height side by side on one plane, run 5 mm into each other in x and y (250 mm³ shared), in a
// workspace without manifold-3d (a new workspace's default): JSCAD measures the shared volume and fit must agree that
// they overlap, so 'no parts overlap' fails. The same parts face to face still pass, and so does a screw's head, washer
// or nut seated on a large part's face.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import jscad from '@jscad/modeling';
import { workspace, object, write as put, testDesign, BOX } from './helpers.mjs';
import { named, unsnapped } from '../lib/parts.mjs';
import { byCode, absClose } from '../../../test/assert.mjs';

test('without manifold-3d, two equal-height parts on one plane overlapping 250 mm³ fail "no parts overlap"; face to face they pass', () => {
  const { ws, cad, done } = workspace(),
    write = (f, x) => put(ws, f, x);
  try {
    // manifold-3d is installed in this repository, so it is hidden from the check: importing it fails, as it does
    // where it was never installed
    write(
      'hooks.mjs',
      "export async function resolve(s, c, next) { if (s === 'manifold-3d' || s.startsWith('manifold-3d/')) throw Object.assign(new Error(`Cannot find package '${s}'`), { code: 'ERR_MODULE_NOT_FOUND' }); return next(s, c); }\n",
    );
    write(
      'hide-manifold.mjs',
      `import { register } from 'node:module';\nregister(${JSON.stringify(pathToFileURL(path.join(ws, 'hooks.mjs')).href)});\n`,
    );
    write('projects/home/project.json', { name: 'home', material: 'PLA', objects: ['block'] });
    write('projects/home/objects/block.json', {
      name: 'block',
      title: 'Block',
      version: '0.1.0',
      variables: { side: { value: 10, unit: 'mm', rule: 'A side' } },
    });
    write('projects/home/objects/block.js', testDesign('cube-from-corner'));
    const pair = (name, at) =>
      write(`projects/home/assemblies/${name}.json`, {
        title: name,
        items: [
          { id: 'a', object: 'block', at: [0, 0, 0] },
          { id: 'b', object: 'block', at },
        ],
      });
    pair('into', [5, 5, 0]);
    pair('beside', [10, 5, 0]);
    pair('twice', [0, 0, 0]);
    const hidden = cad.with({ node: ['--import', pathToFileURL(path.join(ws, 'hide-manifold.mjs')).href] });
    // overlapping, the check fails on its overlap; side by side it passes
    const check = (name, fails = true) =>
      (fails
        ? JSON.parse(hidden.refused('"overlap"', 'check', `home/${name}`, '--json'))
        : hidden.json('check', `home/${name}`, '--json')
      ).findings.filter((x) => x.code === 'overlap');
    const into = check('into');
    assert.deepEqual(
      into.map((x) => x.level),
      ['fail'],
      JSON.stringify(into),
    );
    assert.match(into[0].text, /a\.body and b\.body overlap by 250 mm³/);
    assert.deepEqual(
      check('twice').map((x) => x.level),
      ['fail'],
      'a part placed twice',
    );
    const beside = check('beside', false);
    assert.deepEqual(
      beside.map((x) => x.level),
      ['pass'],
      JSON.stringify(beside),
    );
    assert.match(beside[0].text, /no parts overlap/);
  } finally {
    done();
  }
});

// ---------- a head, a washer or a nut seated on a large part's face (issue #1001) ----------
// The faces a fasten reads were snapped to a grid that grows with the part, and the overlap check reads the solid as it
// was built. Each case is a plate w x d x t mm with its nut's face at `seat`, a bracket bolted to it, and what was found
const SEATED = [
  { w: 150, d: 100, t: 6, seat: 3 },
  { w: 150, d: 100, t: 16, seat: 10 },
  { w: 150, d: 100, t: 6, seat: 0.7651 },
  { w: 400, d: 300, t: 6, seat: 0.7651 },
  { w: 150, d: 100, t: 10, seat: 3.33347, bracket: { w: 150, d: 100, t: 5 } },
  { w: 400, d: 300, t: 10, seat: 3.33347, bracket: { w: 400, d: 300, t: 5.777 }, washer: true },
];
const bolted = (ws, cad, cases) => {
  const n = (value) => ({ value, unit: 'mm', rule: 'A figure of this test', tweak: { min: 0, max: 500 } });
  put(ws, 'projects/demo/project.json', { name: 'demo', material: 'PLA', objects: [] });
  object(
    ws,
    'demo/plate',
    {
      variables: { w: n(30), d: n(30), t: n(4), hole: n(6.6), seat: n(0), proud: n(0) },
      anchors: { h: { at: [0, 0, 't'], axis: [0, 0, -1] } },
    },
    testDesign('plate-nut-seat'),
  );
  // (each bolted pair 60 mm over the one before)
  put(ws, 'projects/demo/assemblies/a.json', {
    title: 'Plates bolted up',
    kind: 'fit',
    items: cases.flatMap(({ bracket, washer: _, ...set }, i) => [
      { id: `base${i}`, object: 'plate', set, at: [0, 0, 60 * i] },
      { id: `bracket${i}`, object: 'plate', ...(bracket ? { set: bracket } : {}), at: [0, 0, 60 * i + set.t] },
    ]),
    fasten: cases.map(({ washer }, i) => ({
      screw: 'M6 cap',
      through: [`bracket${i}`],
      into: `base${i}`,
      at: [`bracket${i}.h`],
      nut: true,
      ...(washer ? { washer: true } : {}),
    })),
  });
  return byCode(cad.findings('check', 'demo/a', '--json'), 'overlap');
};

test('a screw, a washer and a nut seated on the faces of large parts overlap none of them, with Manifold or JSCAD', () => {
  for (const config of [{ engine: 'manifold' }, undefined]) {
    const { ws, cad, done } = workspace(config);
    try {
      const found = bolted(ws, cad, SEATED);
      assert.deepEqual(
        found.map((x) => x.level),
        ['pass'],
        found.map((x) => x.text).join('\n'),
      );
    } finally {
      done();
    }
  }
});

test('a nut drawn a few hundredths of a millimetre into its large part still fails', () => {
  const { ws, cad, done } = workspace({ engine: 'manifold' });
  try {
    const proud = [0.05, 0.02],
      found = bolted(
        ws,
        cad,
        proud.map((p) => ({ w: 400, d: 300, t: 10, seat: 3.33347, proud: p })),
      );
    assert.deepEqual(
      found.map((x) => x.level),
      ['fail'],
    );
    for (const i of [1, 2]) assert.match(found[0].text, new RegExp(`fasten-${i}-nut-1`));
  } finally {
    done();
  }
});

// The nut stands on the plate's face all round and in the pad at one side: the two share the pad's block and, all over the
// face, a sheet of no thickness, which was taken into the overlap's place and size (issue #1096)
test('an overlap is placed and sized by what the two parts share, not by the face they also meet on', () => {
  for (const config of [{ engine: 'manifold' }, undefined]) {
    const { ws, cad, done } = workspace(config);
    try {
      const cases = [
          { w: 30, d: 30, t: 10, seat: 3.33347, proud: 0.05 },
          { w: 400, d: 300, t: 10, seat: 3.33347, proud: 0.05 },
          { w: 30, d: 30, t: 10, seat: 3.33347, proud: 1 },
        ],
        // (JSCAD's own, under 0.5 mm³, are in doubt: a warning beside the failure)
        overlaps = bolted(ws, cad, cases)
          .flatMap((x) => x.refs.overlaps)
          .sort((a, b) => a.centre[2] - b.centre[2]);
      assert.equal(overlaps.length, cases.length, JSON.stringify(overlaps));
      for (const [i, { proud }] of cases.entries()) {
        const o = overlaps[i];
        // the pad runs 3.7 to 5.7 mm out and 6 mm wide, and the nut's flat stands at 5 mm: 1.3 x 6 mm of it is shared
        const size = [0, 1, 2].map((k) => o.box.hi[k] - o.box.lo[k]);
        for (const [k, want] of [1.3, 6, proud].entries())
          absClose(size[k], want, 0.0015, `${i}: ${JSON.stringify(o)}`);
        absClose(o.centre[0], 4.35, 0.0015, `${i}: ${JSON.stringify(o)}`);
        absClose(o.centre[1], 0, 0.0015, `${i}: ${JSON.stringify(o)}`);
        absClose(o.centre[2], 60 * i + 3.33347 - proud / 2, 0.0015, `${i}: ${JSON.stringify(o)}`);
        // (the volume is what it was: the pad's block less the two corners the hexagon cuts off it)
        absClose(o.volume, 1.3 * 6 * proud, 0.03 * proud, `${i}: ${JSON.stringify(o)}`);
      }
    } finally {
      done();
    }
  }
});

// The same on faces turned out of square with the axes: what tells a sheet from a solid is a small move, and a sheet that
// lay nearly along the move was kept, so a pad on a part turned 39 degrees was given 20 mm (issue #1096)
test('an overlap on a turned face is placed and sized by what the two parts share, whichever way the face looks', () => {
  const { ws, cad, done } = workspace({ engine: 'manifold' });
  try {
    const n = (value) => ({ value, unit: 'mm', rule: 'A figure of this test' });
    put(ws, 'projects/demo/project.json', { name: 'demo', material: 'PLA', objects: [] });
    object(ws, 'demo/plate', { variables: { w: n(26), t: n(10), proud: n(0.05) } }, testDesign('plate-pad-on-top'));
    object(ws, 'demo/block', { variables: { w: n(20), d: n(20), h: n(5) } }, BOX);
    // each pair stood on its side and turned about z, or tipped about y or x, 60 mm along from the one before
    const turns = [
        ...[39, 40, 40.5, 45, -135, -140].map((a) => [90, 0, a]),
        ...[40, 130, 135].map((a) => [0, a, 0]),
        ...[35, 45].map((a) => [a, 0, 0]),
      ],
      turned = ([rx, ry, rz]) => {
        const [x, y, z] = [rx, ry, rz].map((a) => (a * Math.PI) / 180);
        return ([a, b, c]) => {
          [b, c] = [b * Math.cos(x) - c * Math.sin(x), b * Math.sin(x) + c * Math.cos(x)];
          [a, c] = [a * Math.cos(y) + c * Math.sin(y), c * Math.cos(y) - a * Math.sin(y)];
          return [a * Math.cos(z) - b * Math.sin(z), a * Math.sin(z) + b * Math.cos(z), c];
        };
      };
    put(ws, 'projects/demo/assemblies/a.json', {
      title: 'Blocks pressed on plates',
      kind: 'fit',
      items: turns.flatMap((rotate, i) => {
        const [x, y, z] = turned(rotate)([0, 0, 10]);
        return [
          { id: `plate${i}`, object: 'plate', at: [0, 60 * i, 0], rotate },
          { id: `block${i}`, object: 'block', at: [x, y + 60 * i, z], rotate },
        ];
      }),
    });
    const overlaps = byCode(cad.findings('check', 'demo/a', '--json'), 'overlap')
      .flatMap((x) => x.refs.overlaps)
      .sort((a, b) => a.centre[1] - b.centre[1]);
    assert.equal(overlaps.length, turns.length, JSON.stringify(overlaps));
    for (const [i, turn] of turns.entries()) {
      const o = overlaps[i],
        said = `turned ${turn}: ${JSON.stringify(o)}`,
        // the pad's corners: 1.35 to 2.65 mm along, 0 to 6 mm across, 0.05 mm into the block
        corners = [1.35, 2.65].flatMap((x) =>
          [0, 6].flatMap((y) =>
            [10, 10.05].map((z) => turned(turn)([x, y, z]).map((v, k) => v + (k === 1 ? 60 * i : 0))),
          ),
        );
      for (const k of [0, 1, 2]) {
        const at = corners.map((p) => p[k]);
        absClose(o.box.lo[k], Math.min(...at), 0.002, said);
        absClose(o.box.hi[k], Math.max(...at), 0.002, said);
      }
      // (the volume is Manifold's of all they share, the sheet too, a thousandth of a millimetre or less over the face)
      absClose(o.volume, 1.3 * 6 * 0.05, 0.01, said);
    }
  } finally {
    done();
  }
});

test("a part's triangles go back on its solid's faces, edge to edge, also where the part is several solids", () => {
  const { cuboid, cylinder } = jscad.primitives,
    plate = jscad.booleans.subtract(
      cuboid({ size: [400, 300, 10], center: [0, 0, 5] }),
      cylinder({ radius: 9, height: 10, center: [0, 0, -1.66653], segments: 48 }),
    ),
    block = cuboid({ size: [30, 20, 7.77777], center: [0, 250, 3.888885] });
  // the levels a design's flat faces lie at: the plate's three, and its block's top
  for (const [design, levels] of [
    [plate, [0, 3.33347, 10]],
    [
      [plate, block],
      [0, 3.33347, 7.77777, 10],
    ],
  ]) {
    const [part] = named({ body: design }, {}),
      back = unsnapped(part.geometry, part.triangles),
      flat = (tris) => tris.filter((t) => Math.abs(t[0][2] - t[1][2]) < 1e-3 && Math.abs(t[0][2] - t[2][2]) < 1e-3),
      off = (tris) =>
        Math.max(...flat(tris).flatMap((t) => t.map((v) => Math.min(...levels.map((z) => Math.abs(z - v[2]))))));
    assert.ok(off(part.triangles) > 5e-4, `snapped, a face lies ${off(part.triangles)} mm off the solid's`);
    assert.ok(off(back) < 1e-9, `put back, ${off(back)} mm`);
    // every edge still has its other side
    const edges = back.flatMap((t) => t.map((v, i) => [String(v), String(t[(i + 1) % 3])])),
      there = new Set(edges.map((e) => e.join('|')));
    assert.deepEqual(
      edges.filter(([p, q]) => !there.has(`${q}|${p}`)),
      [],
    );
  }
});
