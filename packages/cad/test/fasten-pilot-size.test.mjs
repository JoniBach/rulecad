// cad's tests of the hole a bought screw's thread is in (issue #710): a pilot's, a tapped hole's or a printed thread's
// size sets the depth of the tooth the screw meets, and with it the load that strips the thread, the most torque to
// tighten to and the joint's margin, as @rulecad/fixings' stripping and screwLoad work them with their `hole`. The
// shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, fastened, object } from './helpers.mjs';

// By hand. An M3 thread's standard tooth is (5/8)(√3/2) 0.5 = 0.271 mm deep on the radius (fixings rounds it to the
// thousandth); a hole D mm across, as printed, leaves (3 - D) / 2 of it. The thread strips at 0.875 π d Le, times that
// share, at pla.strength_z 35 MPa / √3 = 20.207 MPa. The most torque to tighten to keeps the preload to half that
// (fixings.load_margin 2), T = K d F with fixings.nut_factor 0.2, rounded down to the hundredth.
const SHEAR = 35 / Math.sqrt(3),
  stripAt = (major, pitch, hole, Le, standard = +((5 / 8) * (Math.sqrt(3) / 2) * pitch).toFixed(3)) =>
    0.875 * Math.PI * major * Le * Math.min(1, +((major - hole) / 2).toFixed(3) / standard) * SHEAR,
  mostFor = (strip) => Math.floor(((0.2 * 3 * strip) / 2 / 1000) * 100 + 1e-9) / 100;

// The base of helpers.mjs' fastened joint with its two holes drawn by hand, `bore` mm across (64 sides, sized so the
// hole measures about its own size) and 9 mm deep: 2.902 mm is x1c.pilot_m3 near enough, 2.955 mm a pilot drawn 0.053 mm wider and
// still taken for one (FASTEN.size 0.06 mm), and 2.6 mm M3's hole to tap (m3.tap_drill 2.5 mm and x1c.hole_comp)
const boredBase = (ws) =>
  object(
    ws,
    'demo/base',
    {
      uses: ['x1c'],
      variables: {
        width: { value: 40, unit: 'mm', rule: 'Room for two screws' },
        depth: { value: 20, unit: 'mm', rule: 'A screw and its walls' },
        pitch: { value: 24, unit: 'mm', rule: 'Between the screws' },
        tall: { value: 'x1c.layer * 60', unit: 'mm', rule: 'Whole layers' },
        bore: { value: 2.9, unit: 'mm', rule: 'The hole as drawn', tweak: { min: 2.5, max: 3 } },
        sides: { value: 64, unit: 'sides', rule: 'Enough that the hole measures about its own size' },
        hole_depth: { value: 9, unit: 'mm', rule: 'The thread engaged and room at the tip' },
      },
    },
    `import jscad from '@jscad/modeling'
const { cuboid, cylinder } = jscad.primitives
export function main (v) {
  const block = cuboid({ size: [v.width, v.depth, v.tall], center: [0, 0, v.tall / 2] })
  const r = v.bore / 2 / Math.cos(Math.PI / v.sides)
  return v.ops.subtract(block, ...[-1, 1].map((s) => cylinder({ radius: r, height: v.hole_depth, segments: v.sides, center: [s * v.pitch / 2, 0, v.tall - v.hole_depth / 2] })))
}
`,
  );

test("fasten: a pilot drawn wider leaves a shallower tooth: its thread strips sooner, the most torque and the margin fall, and the finding names the hole's size", () => {
  const { ws, done } = workspace();
  try {
    const { write, check } = fastened(ws);
    boredBase(ws);
    const LOAD = { gravity: [0, 0, 1], loads: [{ mass: 0.2, at: 'bracket.h2' }] };
    const at = (bore) => {
      // a torque given, which fasten.torque holds against the thread's stripping load; then a load, which fasten.load
      // shares out and tightens against
      write({ base: { bore }, fasten: { torque: 0.05 } });
      const t = check();
      write({ base: { bore }, more: LOAD });
      const l = check();
      const end = t.of('fasten.end')[0],
        torque = t.of('fasten.torque')[0],
        load = l.of('fasten.load').find((x) => x.values?.margin != null);
      assert.ok(end && torque && load, JSON.stringify(t.findings.filter((x) => /^fasten/.test(x.code))));
      return { end, torque, load };
    };
    // (not 2.9 mm itself: there the torque to tighten to, rounded down to the hundredth, is 0.08 or 0.09 N·m by whether the
    // hole measures 2.904 or 2.903 mm, and at 0.09 the margin under a load is 2, the least any screw is given)
    const narrow = at(2.902),
      wide = at(2.955);
    // each read as a pilot, 5 mm of thread engaged (M3x10 cap under the bracket's 5 mm)
    for (const x of [narrow, wide]) {
      assert.match(x.end.text, /in a pilot the screw forms its own thread in/);
      assert.equal(x.end.level, 'pass', x.end.text);
    }
    // the hole as printed is the size drawn less x1c.hole_comp, 0.1 mm, an estimate: the finding names it
    const printed = (x) => x.end.values.hole;
    assert.ok(Math.abs(printed(narrow) - (narrow.end.values.diameter - 0.1)) < 1e-9, JSON.stringify(narrow.end.values));
    assert.ok(Math.abs(printed(wide) - (wide.end.values.diameter - 0.1)) < 1e-9, JSON.stringify(wide.end.values));
    assert.match(
      narrow.end.text,
      new RegExp(
        `The thread's strength is worked on its ${printed(narrow)} mm pilot as printed \\(${narrow.end.values.diameter} mm drawn less x1c\\.hole_comp 0\\.1 mm; x1c\\.hole_comp is a community figure, so the size printed is an estimate\\)$`,
      ),
    );
    // the stripping load and the most torque, by hand, on the hole as printed: lower for the wider pilot
    for (const x of [narrow, wide]) {
      const strip = stripAt(3, 0.5, printed(x), 5);
      assert.ok(Math.abs(x.torque.values.strip - strip) < 0.2, `${x.torque.values.strip} N, by hand ${strip} N`);
      assert.equal(x.torque.values.most, mostFor(strip), x.torque.text);
      assert.match(
        x.torque.text,
        new RegExp(`its thread in pla, in its ${printed(x)} mm pilot as printed, is estimated`),
      );
      assert.ok(Math.abs(x.load.values.strip - strip) < 0.2, `${x.load.values.strip} N, by hand ${strip} N`);
      assert.equal(x.load.values.hole, printed(x));
      assert.match(x.load.text, new RegExp(`Its thread's strength is worked on its ${printed(x)} mm pilot as printed`));
    }
    assert.ok(wide.torque.values.strip < narrow.torque.values.strip, 'the wider pilot strips sooner');
    assert.ok(wide.torque.values.most < narrow.torque.values.most, 'and is tightened less');
    assert.ok(wide.torque.values.margin < narrow.torque.values.margin, 'at the same torque, with less margin');
    assert.ok(wide.load.values.torque < narrow.load.values.torque, 'under a load, tightened less');
    assert.ok(wide.load.values.margin < narrow.load.values.margin, 'and holding the load with less margin');
    // the standard's full tooth, which the check took before whatever the pilot's size, strips far above either
    assert.ok(narrow.torque.values.strip < stripAt(3, 0.5, 0, 5) / 2);
  } finally {
    done();
  }
});

test('fasten: a hole to tap in a printed part is worked on the tap drill it prints to', () => {
  const { ws, done } = workspace();
  try {
    const { write, check } = fastened(ws);
    boredBase(ws);
    write({ base: { bore: 2.6 }, fasten: { torque: 0.05 } });
    const r = check(),
      end = r.of('fasten.end')[0],
      torque = r.of('fasten.torque')[0];
    assert.match(end.text, /in a hole to tap/);
    assert.ok(Math.abs(end.values.hole - (end.values.diameter - 0.1)) < 1e-9, JSON.stringify(end.values));
    assert.match(end.text, new RegExp(`its ${end.values.hole} mm hole to tap as printed`));
    // (a tapped hole in plastic asks engagement.plastic, 2.5 diameters: a longer screw, with more thread engaged)
    const engaged = r.of('fasten.engagement')[0].values.engaged,
      strip = stripAt(3, 0.5, end.values.hole, engaged);
    assert.ok(engaged > 5, `${engaged} mm`);
    assert.ok(Math.abs(torque.values.strip - strip) < 0.2, `${torque.values.strip} N, by hand ${strip} N`);
  } finally {
    done();
  }
});

test("fasten: a bought screw into a thread drawn to print is worked on that thread's drawn tips", () => {
  const { ws, cad, done } = workspace();
  try {
    // A bought M8 cap screw in an M8 thread printed in the base, drawn for a printed bolt (the default) and for a
    // bought screw (mate: 'bought'). M6 is the finest metric thread x1c prints, so M3 has no printed thread.
    object(
      ws,
      'pb/base',
      {
        uses: ['x1c'],
        variables: { mate: { value: 'printed', choice: ['printed', 'bought'], rule: 'What the thread is drawn for' } },
      },
      `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  const block = cuboid({ size: [40, 20, 24], center: [0, 0, 12] })
  return v.ops.subtract(block, ...[-12, 12].map((x) => v.fixings.hole('M8', { kind: 'thread', mate: v.mate, depth: 22, at: [x, 0, 24] })))
}
`,
    );
    object(
      ws,
      'pb/bracket',
      { uses: ['x1c'], anchors: { h1: { at: [-12, 0, 6], axis: [0, 0, 1] }, h2: { at: [12, 0, 6], axis: [0, 0, 1] } } },
      `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return v.ops.subtract(cuboid({ size: [40, 20, 6], center: [0, 0, 3] }), ...[-12, 12].map((x) => v.fixings.hole('M8', { depth: 6, at: [x, 0, 6] }))) }
`,
    );
    fs.writeFileSync(
      path.join(ws, 'projects/pb/project.json'),
      JSON.stringify({ name: 'pb', material: 'PLA', objects: ['base', 'bracket'] }),
    );
    const file = path.join(ws, 'projects/pb/assemblies/joint.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const at = (mate) => {
      fs.writeFileSync(
        file,
        JSON.stringify({
          title: 'A bracket on bought screws in a printed thread',
          kind: 'fit',
          gravity: [0, 0, 1],
          loads: [{ mass: 2, at: 'bracket.h2' }],
          items: [
            { id: 'base', object: 'base', set: { mate } },
            { id: 'bracket', object: 'bracket', at: [0, 0, 24] },
          ],
          fits: [{ a: 'bracket', b: 'base', min: 0, max: 0.05, note: 'The bracket sits on the base' }],
          fasten: [{ screw: 'M8x30 cap', through: ['bracket'], into: 'base', at: ['bracket.h1', 'bracket.h2'] }],
        }),
      );
      const f = cad.findings('check', 'pb/joint', '--json');
      return {
        end: f.find((x) => x.code === 'fasten.end'),
        load: f.find((x) => x.code === 'fasten.load' && x.values?.margin != null),
      };
    };
    // fixings' threadModel draws each thread's tips; the M8 thread's standard overlap, std.h, is 0.677 mm
    const F = { printed: 7.112, bought: 7.312 };
    for (const mate of ['printed', 'bought']) {
      const { end, load } = at(mate);
      assert.ok(end && load, mate);
      assert.match(end.text, /in a thread drawn to print/);
      assert.equal(end.values.hole, F[mate], end.text);
      assert.match(
        end.text,
        new RegExp(
          `worked on its thread's tips, ${F[mate]} mm across as drawn for ${mate === 'bought' ? 'a bought screw' : 'a printed bolt'} \\(threadModel\\)$`,
        ),
      );
      // M8x30 cap under the bracket's 6 mm: 24 mm into the thread, of which 22 mm is there
      const strip = stripAt(8, 1.25, F[mate], 22, 0.677);
      assert.ok(Math.abs(load.values.strip - strip) < 0.5, `${mate}: ${load.values.strip} N, by hand ${strip} N`);
      assert.ok(load.values.strip < stripAt(8, 1.25, 0, 22) * 0.7, 'less than the full tooth the check took before');
    }
  } finally {
    done();
  }
});

test("fasten: a thread drawn to print for a larger screw holds nothing: its tips stand clear of the screw's crests", () => {
  const { ws, cad, done } = workspace();
  try {
    // A bought M8 cap screw in an M10 thread printed in the base (tips 8.874 mm across as fixings draws them): the hole
    // passes for a thread drawn to print, and its teeth do not reach the M8 screw's 8 mm crests. Its twin, the M8
    // thread, holds.
    object(
      ws,
      'pw/base',
      {
        uses: ['x1c'],
        variables: { size: { value: 'M10', choice: ['M8', 'M10'], rule: 'The thread drawn' } },
      },
      `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  const block = cuboid({ size: [40, 20, 24], center: [0, 0, 12] })
  return v.ops.subtract(block, ...[-12, 12].map((x) => v.fixings.hole(v.size, { kind: 'thread', depth: 22, at: [x, 0, 24] })))
}
`,
    );
    object(
      ws,
      'pw/bracket',
      { uses: ['x1c'], anchors: { h1: { at: [-12, 0, 6], axis: [0, 0, 1] }, h2: { at: [12, 0, 6], axis: [0, 0, 1] } } },
      `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return v.ops.subtract(cuboid({ size: [40, 20, 6], center: [0, 0, 3] }), ...[-12, 12].map((x) => v.fixings.hole('M8', { depth: 6, at: [x, 0, 6] }))) }
`,
    );
    fs.writeFileSync(
      path.join(ws, 'projects/pw/project.json'),
      JSON.stringify({ name: 'pw', material: 'PLA', objects: ['base', 'bracket'] }),
    );
    const file = path.join(ws, 'projects/pw/assemblies/joint.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const at = (size) => {
      fs.writeFileSync(
        file,
        JSON.stringify({
          title: 'A bracket on bought screws in a printed thread',
          kind: 'fit',
          items: [
            { id: 'base', object: 'base', set: { size } },
            { id: 'bracket', object: 'bracket', at: [0, 0, 24] },
          ],
          fits: [{ a: 'bracket', b: 'base', min: 0, max: 0.05, note: 'The bracket sits on the base' }],
          fasten: [{ screw: 'M8x30 cap', through: ['bracket'], into: 'base', at: ['bracket.h1', 'bracket.h2'] }],
        }),
      );
      return cad.findings('check', 'pw/joint', '--json').find((x) => x.code === 'fasten.end');
    };
    const wide = at('M10');
    assert.equal(wide?.level, 'fail', JSON.stringify(wide));
    assert.match(
      wide.text,
      /a thread drawn to print whose tips are [\d.]+ mm across, as wide as the M8 screw \(8 mm\)/,
    );
    assert.match(wide.text, /v\.fixings\.hole\('M8', \{ kind: 'thread', mate: 'bought' \}\)/);
    const own = at('M8');
    assert.equal(own?.level, 'pass', JSON.stringify(own));
    assert.match(own.text, /in a thread drawn to print/);
  } finally {
    done();
  }
});
