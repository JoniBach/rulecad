// A fit holds two parts to a range: a gap from min to max (mm), or, where min is negative, an overlap no deeper than
// -min (a press fit). The overlap is measured as a depth in mm, so a knob pressed 1 mm or 8 mm into a block fails a
// fit whose min is -0.05, and the overlap check fails it too; 0.04 mm deep is a press fit and passes. A gap outside
// the range fails (cad check exits 1); a min above its max is refused, naming both; a gap at its bound passes within
// 1 µm. A pair that may overlap any amount says so with "overlap": "allowed", and a large negative min without it is
// refused, naming that form, on a fit of any kind. An overlap that puts a fit out of range but that only JSCAD
// measured, under 0.5 mm³, is in doubt (JSCAD can read a seam as that much), so the fit warns that the two "may
// overlap", as the overlap check does; measured by Manifold it fails. (Hardening 2.26, #383)
// The depth is right where faces of the two lie flush too: a boolean can leave films along such faces, whose area made
// the overlap read shallower (version 3 of manifold-3d, in nearly every pose) or many times deeper (version 4, in one
// pose in twenty) (#1049).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { workspace, write as put, object } from './helpers.mjs';

const CUBE = `import jscad from '@jscad/modeling'
export function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] }) }
`;
const BLOCK = `import jscad from '@jscad/modeling'
const { cuboid, cylinder } = jscad.primitives
export function main (v) {
  const block = cuboid({ size: [v.width, v.width, v.tall], center: [0, 0, v.tall / 2] })
  return v.hole ? v.ops.subtract(block, cylinder({ radius: v.hole / 2, height: v.tall * 3, segments: 48 })) : block
}
`;
const PIN = `import jscad from '@jscad/modeling'
export function main (v) { return jscad.primitives.cylinder({ radius: v.d / 2, height: v.l, center: [0, 0, v.l / 2], segments: 48 }) }
`;
const mm = (value) => ({ value, unit: 'mm', rule: 'A size' });

test('a fit holds an overlap to its depth and a gap to its range, and fails outside it', () => {
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'home/knob', { variables: { w: mm(10) } }, CUBE);
    object(ws, 'home/block', { variables: { width: mm(30), tall: mm(20), hole: mm(0) } }, BLOCK);
    object(ws, 'home/holed', { variables: { width: mm(30), tall: mm(20), hole: mm(4.8) } }, BLOCK);
    object(ws, 'home/pin', { variables: { d: mm(5), l: mm(10) } }, PIN);
    // the knob's foot `z` above the block's top (negative: pressed into it), against one fit
    const knob = (name, z, fit) =>
      put(ws, `projects/home/assemblies/${name}.json`, {
        title: name,
        kind: 'fit',
        items: [
          { id: 'block', object: 'block' },
          { id: 'knob', object: 'knob', at: [0, 0, `block.tall + ${z}`] },
        ],
        fits: [{ a: 'knob', b: 'block', note: 'The knob on the block', ...fit }],
      });
    const run = (name) => {
      const r = cad.run('check', `home/${name}`, '--json');
      const of = (code) => (r.json?.findings ?? []).filter((x) => x.code === code);
      return { status: r.status, fit: of('fit'), overlap: of('overlap'), range: of('fit.range'), out: r.out };
    };
    const press = { min: -0.05, max: 0.1 };
    knob('deep-1', -1, press);
    knob('deep-8', -8, press);
    knob('light', -0.04, press);
    knob('apart', 3, { min: 0, max: 0.1 });
    knob('upside-down', 3, { min: 5, max: 1 });
    // 0.2 mm wanted, placed 0.5 µm short of it: within the 1 µm a bound is held to
    knob('at-bound', 0.2 - 0.0000005, { min: 0.2, max: 1 });
    knob('allowed', -8, { overlap: 'allowed' });
    knob('switch', -8, { min: -5 });
    // the same switch on a fit that measures no gap (engage: how far one part is on the other): refused all the same
    knob('switch-engage', -8, { min: -1000, engage: 5 });
    knob('no-min', -1, { max: 0.1 }); // no min: no overlap at all, and nothing to refuse
    // a negative max: a press fit that must grip, at least 0.05 mm deep and no deeper than 0.1
    knob('grip-shallow', -0.03, { min: -0.1, max: -0.05 });
    knob('grip', -0.08, { min: -0.1, max: -0.05 });

    for (const [name, deep] of [
      ['deep-1', 1],
      ['deep-8', 8],
    ]) {
      const r = run(name);
      assert.equal(r.status, 1, r.out);
      assert.deepEqual(
        r.fit.map((x) => x.level),
        ['fail'],
        JSON.stringify(r.fit),
      );
      assert.match(r.fit[0].text, new RegExp(`overlap ${deep} mm deep`));
      assert.doesNotMatch(r.fit[0].text, /press fit/);
      assert.ok(Math.abs(r.fit[0].values.depth - deep) < 0.01, JSON.stringify(r.fit[0].values));
      assert.ok(r.fit[0].values.overlap > 0, 'the volume is kept beside the depth');
      assert.deepEqual(
        r.overlap.map((x) => x.level),
        ['fail'],
        `${name}: deeper than the fit allows, the overlap check holds it too: ${JSON.stringify(r.overlap)}`,
      );
    }
    {
      const r = run('light');
      assert.equal(r.status, 0, r.out);
      assert.deepEqual(
        [...r.fit, ...r.overlap].map((x) => x.level),
        ['pass', 'pass'],
      );
      assert.match(r.fit[0].text, /press fit, 0\.04 mm deep/);
    }
    {
      const r = run('apart');
      assert.equal(r.status, 1, r.out);
      assert.deepEqual(
        r.fit.map((x) => x.level),
        ['fail'],
      );
      assert.match(r.fit[0].text, /closest gap 3 mm, wanted 0 to 0\.1 mm/);
    }
    {
      const r = run('upside-down');
      assert.equal(r.status, 1, r.out);
      assert.equal(r.range.length, 1, r.out);
      assert.equal(r.range[0].level, 'fail');
      assert.match(r.range[0].text, /min \(5 mm\).*max \(1 mm\)/);
    }
    {
      const r = run('at-bound');
      assert.equal(r.status, 0, r.out);
      assert.deepEqual(
        r.fit.map((x) => x.level),
        ['pass'],
        JSON.stringify(r.fit),
      );
    }
    {
      const r = run('allowed');
      assert.equal(r.status, 0, r.out);
      assert.deepEqual(
        [...r.fit, ...r.overlap].map((x) => x.level),
        ['pass', 'pass'],
      );
      assert.match(r.fit[0].text, /overlap 8 mm deep, allowed/);
    }
    {
      const r = run('switch');
      assert.equal(r.status, 1, r.out);
      assert.equal(r.range[0]?.level, 'fail', r.out);
      assert.match(r.range[0].text, /"overlap": "allowed"/);
    }
    {
      const r = run('switch-engage');
      assert.equal(r.status, 1, r.out);
      assert.equal(r.range[0]?.level, 'fail', r.out);
      assert.match(r.range[0].text, /its min \(-1000 mm\).*"overlap": "allowed"/);
    }
    {
      const r = run('no-min');
      assert.equal(r.status, 1, r.out);
      assert.deepEqual(r.range, [], r.out);
      assert.equal(r.fit[0].level, 'fail', JSON.stringify(r.fit));
      assert.match(r.fit[0].text, /overlap 1 mm deep/);
    }
    {
      const r = run('grip-shallow');
      assert.equal(r.status, 1, r.out);
      assert.deepEqual(
        r.fit.map((x) => x.level),
        ['fail'],
        JSON.stringify(r.fit),
      );
      assert.match(r.fit[0].text, /overlap 0\.03 mm deep .*\(into each other 0\.05 to 0\.1 mm deep\)/);
    }
    {
      const r = run('grip');
      assert.equal(r.status, 0, r.out);
      assert.match(r.fit[0].text, /press fit, 0\.08 mm deep/);
    }

    // A pin 5 mm across pressed into a hole 4.8 mm across: 0.1 mm deep all round, however long the pin
    const pin = (name, min) =>
      put(ws, `projects/home/assemblies/${name}.json`, {
        title: name,
        kind: 'fit',
        items: [
          { id: 'block', object: 'holed' },
          { id: 'pin', object: 'pin', at: [0, 0, 5] },
        ],
        fits: [{ a: 'pin', b: 'block', min, max: 0.1, note: 'The pin pressed in' }],
      });
    pin('pin-snug', -0.15);
    pin('pin-tight', -0.05);
    {
      const r = run('pin-snug');
      assert.equal(r.status, 0, r.out);
      assert.ok(Math.abs(r.fit[0].values.depth - 0.1) < 0.01, JSON.stringify(r.fit[0].values));
      assert.equal(r.fit[0].level, 'pass');
    }
    {
      const r = run('pin-tight');
      assert.equal(r.status, 1, r.out);
      assert.equal(r.fit[0].level, 'fail');
    }
  } finally {
    done();
  }
});

// A tongue in a pocket: its two sides and its foot flush with the pocket's, its top flush with the block's, and 0.1 mm
// too long, so it runs into the end wall. Both are drawn where they meet, so one turn and move of the two keeps them so
const POCKET = `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  return v.ops.subtract(cuboid({ size: [30, 20, 10], center: [0, 0, 5] }), cuboid({ size: [25, v.w, 6], center: [-7.5, 0, 7] }))
}
`;
const TONGUE = `import jscad from '@jscad/modeling'
export function main (v) { return jscad.primitives.cuboid({ size: [v.l, v.w, 6], center: [5 - v.l / 2 + v.over, 0, 7] }) }
`;

test('an overlap is as deep where the faces beside it lie flush, however the two are turned', () => {
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'home/pocket', { engine: 'manifold', variables: { w: mm(10) } }, POCKET);
    object(ws, 'home/tongue', { variables: { w: mm(10), l: mm(20), over: mm(0.1) } }, TONGUE);
    const run = ([rotate, at], min) => {
      put(ws, 'projects/home/assemblies/flush.json', {
        title: 'flush',
        kind: 'fit',
        items: [
          { id: 'pocket', object: 'pocket', rotate, at },
          { id: 'tongue', object: 'tongue', rotate, at },
        ],
        fits: [{ a: 'tongue', b: 'pocket', min, max: 0.1, note: 'The tongue pressed against the end' }],
      });
      const r = cad.run('check', 'home/flush', '--json');
      return { fit: (r.json?.findings ?? []).filter((x) => x.code === 'fit'), out: r.out };
    };
    for (const pose of [
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
      [
        [68, 34, 83],
        [28, 4, 2],
      ],
      [
        [84, 42, 26],
        [54, 22, 46],
      ],
    ]) {
      const { fit, out } = run(pose, -0.15);
      assert.equal(fit.length, 1, out);
      assert.ok(Math.abs(fit[0].values.depth - 0.1) < 0.005, `turned and moved by ${pose.join('; ')}: ${fit[0].text}`);
      assert.equal(fit[0].level, 'pass', fit[0].text);
    }
    const still = [0, 0, 0];
    assert.equal(run([still, still], -0.09).fit[0]?.level, 'fail', 'deeper than the fit allows');
  } finally {
    done();
  }
});

test('a fit put out of range by a small overlap only JSCAD measured warns that the two may overlap; measured by Manifold it fails', () => {
  const { ws, cad, done } = workspace();
  try {
    // manifold-3d is installed in this repository, so it is hidden from a run: importing it fails, as it does where
    // it was never installed (as packages/cad/test/overlap-seams.test.mjs does)
    put(
      ws,
      'hooks.mjs',
      "export async function resolve(s, c, next) { if (s === 'manifold-3d' || s.startsWith('manifold-3d/')) throw Object.assign(new Error(`Cannot find package '${s}'`), { code: 'ERR_MODULE_NOT_FOUND' }); return next(s, c); }\n",
    );
    put(
      ws,
      'hide-manifold.mjs',
      `import { register } from 'node:module';\nregister(${JSON.stringify(pathToFileURL(path.join(ws, 'hooks.mjs')).href)});\n`,
    );
    const jscad = cad.with({ node: ['--import', pathToFileURL(path.join(ws, 'hide-manifold.mjs')).href] });
    object(ws, 'home/cube', { variables: { w: mm(10) } }, CUBE);
    // Two cubes into each other at a corner by 0.5 × 0.5 × 1 mm: 0.25 mm³, 0.2 mm deep (that volume over the
    // 1.25 mm² of either cube's faces inside the other), against a fit that allows no overlap
    put(ws, 'projects/home/assemblies/corner.json', {
      title: 'corner',
      kind: 'fit',
      items: [
        { id: 'c', object: 'cube' },
        { id: 'd', object: 'cube', at: [9.5, 9.5, 9] },
      ],
      fits: [{ a: 'c', b: 'd', min: 0, max: 1, note: 'The cubes side by side' }],
    });
    const fit = (c) => {
      const r = c.run('check', 'home/corner', '--json');
      return { status: r.status, out: r.out, fit: (r.json?.findings ?? []).find((x) => x.code === 'fit') };
    };

    const doubt = fit(jscad);
    assert.equal(doubt.fit?.level, 'warn', doubt.out);
    assert.equal(doubt.status, 0, doubt.out);
    assert.match(doubt.fit.text, /The cubes side by side: may overlap 0\.2 mm deep \(0\.25 mm³\), wanted 0 to 1 mm/);
    assert.match(doubt.fit.text, /"May overlap": under 0\.5 mm³, measured by JSCAD.*npm install manifold-3d/);
    assert.equal(doubt.fit.refs.seam, 'small');
    assert.ok(Math.abs(doubt.fit.values.depth - 0.2) < 0.001, JSON.stringify(doubt.fit.values));

    const exact = fit(cad);
    assert.equal(exact.fit?.level, 'fail', exact.out);
    assert.equal(exact.status, 1, exact.out);
    assert.match(
      exact.fit.text,
      /The cubes side by side: overlap 0\.2 mm deep \(0\.25 mm³\), wanted 0 to 1 mm \(no overlap\)/,
    );
    assert.doesNotMatch(exact.fit.text, /may overlap|press fit/);
    assert.equal(exact.fit.refs.seam, undefined);
  } finally {
    done();
  }
});
