// Figures held to their ranges (issue #524): a motor's, a load's, a wire's, the power's, a frame's and a problem's
// figures out of range are refused by their file and field, never carried into a confident nonsense finding (a lead
// screw of diameter 0 gave a torque of -1e18 N, a frame limit of 0 "Infinity times over"); a device mount at a
// percentage address builds; and refusals inside a generated frame number the user's entries by their place in the
// file and name the beam item, not the generator's twentieth entry or the profile every beam shares.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { workspace, object, write, CAD } from './helpers.mjs';
import { positive, within } from '../lib/ranges.mjs';

const FILE = 'projects/home/assemblies/a.json';
// FILE as a pattern that takes either folder separator (Windows prints backslashes)
const FILE_RE = 'projects.home.assemblies.a\\.json';
const slash = (s) => String(s).replaceAll('\\', '/');

// An arm turned by a motor, and a sled a motor slides, as the review's repros made them
const ARM = `import jscad from '@jscad/modeling'
export function main (v) { return jscad.primitives.cuboid({ size: [v.long, 10, 6], center: [v.long / 2, 0, 3] }) }
`;
const SLED = `import jscad from '@jscad/modeling'
export function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.w, 10], center: [0, 0, 5] }) }
`;
function parts(ws) {
  object(
    ws,
    'home/arm',
    {
      anchors: { axis: { at: [0, 0, 0], axis: [0, 0, 1] }, tip: { at: [100, 0, 0], axis: [0, 0, 1] } },
      variables: { long: { value: 110, unit: 'mm', rule: 'The arm' } },
    },
    ARM,
  );
  object(
    ws,
    'home/sled',
    {
      anchors: { axis: { at: [0, 0, 0], axis: [0, 0, 1] }, top: { at: [0, 0, 10], axis: [0, 0, 1] } },
      variables: { w: { value: 20, unit: 'mm', rule: 'The sled' } },
    },
    SLED,
  );
}
const arm = (motor = {}, more = {}) => ({
  title: 'Arm',
  kind: 'fit',
  items: [
    { id: 'm', motor: { model: 'nema17', drives: 'j', ...motor }, at: [0, 0, 0], rotate: [-90, 0, 0] },
    { id: 'arm', object: 'arm' },
  ],
  joints: [{ id: 'j', type: 'revolute', parent: { at: [0, 0, 0], axis: [0, 1, 0] }, child: 'arm.axis' }],
  loads: [{ mass: 0.15, at: 'arm.tip' }],
  ...more,
});
const slide = (motor) => ({
  title: 'Slide',
  kind: 'fit',
  items: [
    { id: 'm', motor: { model: 'nema17', drives: 's', ...motor }, at: [0, 0, 0] },
    { id: 'sled', object: 'sled' },
  ],
  joints: [
    { id: 's', type: 'prismatic', parent: { at: [0, 0, 30], axis: [0, 0, 1] }, child: 'sled.axis', min: 0, max: 100 },
  ],
  loads: [{ joint: 's', force: 12 }],
});

test('positive() and within() refuse a figure out of range by where it was read and its field', () => {
  assert.equal(positive(2, 'x.json: item m', 'current', 'the current', 'A'), 2);
  assert.throws(
    () => positive(-1, 'x.json: item m', 'current', 'the current', 'A'),
    /^Error: x\.json: item m: "current" is the current, above 0 A \(got -1\)$/,
  );
  assert.throws(() => positive(NaN, 'w', 'f', 'it'), /\(got NaN\)/);
  assert.throws(() => positive('3', 'w', 'f', 'it'), /\(got "3"\)/);
  assert.equal(within(1, [0, 1], 'w', 'duty', 'the share', { above: true }), 1);
  assert.throws(
    () => within(5, [0, 1], 'w', 'duty', 'the share', { above: true }),
    /"duty" is the share, above 0, up to 1 \(got 5\)/,
  );
  assert.throws(() => within(-1, [0, Infinity], 'w', 'load', 'the load', { unit: 'N' }), /0 N or more \(got -1\)/);
});

test("a motor's, a load's, a wire's and the power's figures out of range are refused by file and field", () => {
  const { ws, cad, done } = workspace({ printer: 'x1c' });
  try {
    parts(ws);
    const put = (a) => write(ws, FILE, a);
    // As written, a number out of range fails the schema check, naming the file and the field
    const written = [
      [
        'a lead screw of diameter 0',
        slide({ leadscrew: { lead: 8, diameter: 0 } }),
        'items[0].motor.leadscrew.diameter',
      ],
      ['a belt of pitch -2', slide({ belt: { teeth: 20, pitch: -2 } }), 'items[0].motor.belt.pitch'],
      ['a current of -1 A', arm({ current: -1 }), 'items[0].motor.current'],
      ['a margin of -1', arm({ margin: -1 }), 'items[0].motor.margin'],
      ['a duty of 5', arm({ duty: 5 }), 'items[0].motor.duty'],
      ['a speed of -100 rpm', arm({ speed: -100 }), 'items[0].motor.speed'],
      ['a load of -1 kg', arm({}, { loads: [{ mass: -1, at: 'arm.tip' }] }), 'loads[0].mass'],
      [
        'a wire carrying -5 A',
        arm({}, { wires: [{ from: 'm.shaft', to: 'arm.tip', gauge: 'awg22', current: -5 }] }),
        'wires[0].current',
      ],
      ['a power margin of 0', arm({}, { power: { margin: 0 } }), 'power.margin'],
      // (a fasten at no anchors ended in "no holes found in undefined")
      [
        'a fasten at no anchors',
        arm({}, { fasten: [{ screw: 'M3 cap', through: ['arm'], into: 'm', at: [] }] }),
        'fasten[0].at',
      ],
    ];
    for (const [what, a, at] of written) {
      put(a);
      const fails = cad.findings('check', 'home/a', '--json').filter((x) => x.level === 'fail');
      assert.ok(
        fails.some((x) => x.code === 'schema' && slash(x.refs.file) === FILE && x.refs.path === at),
        `${what}: a schema fail at ${at}, got ${JSON.stringify(fails)}`,
      );
    }
    // Worked out from an expression, the figure is held to its range when it is read, the file and field named
    const worked = [
      ['a margin that comes to -1', arm({ margin: '1 - 2' }), /item m: motor: "margin" is .*above 0 \(got -1\)/],
      ['a duty that comes to 5', arm({ duty: '2.5 * 2' }), /item m: motor: "duty" is .*above 0, up to 1 \(got 5\)/],
      [
        'a lead screw diameter that comes to 0',
        slide({ leadscrew: { lead: 8, diameter: '8 - 8' } }),
        /item m: motor: "leadscrew\.diameter" is the lead screw's diameter, above 0 mm \(got 0\)/,
      ],
      [
        'belt teeth that come to 0',
        slide({ belt: { teeth: '20 - 20' } }),
        /item m: motor: "belt\.teeth" is .*above 0 \(got 0\)/,
      ],
      // (a deflection that does not read was checked against 0.2 mm without a word: an empty catch)
      ['a deflection of "oops"', arm({ deflection: 'oops' }), /item m: motor: deflection: "oops"/],
      [
        'gravity all naught',
        arm({}, { gravity: [0, 0, 0] }),
        /"gravity" is the way gravity pulls, a direction .*not all naught \(got \[0, 0, 0\]\)/,
      ],
      ['a load that comes to -1 kg', arm({}, { loads: [{ mass: '0 - 1', at: 'arm.tip' }] }), /load 1: "mass" is .*kg/],
    ];
    for (const [what, a, want] of worked) {
      put(a);
      const out = cad.refused(new RegExp(`${FILE_RE}: ${want.source}`), 'check', 'home/a');
      assert.doesNotMatch(out, /NaN|Infinity|-?\d{12,}/, what);
    }
    // A speed is an expression, as the schema types it: "300" is 300 rpm, not refused as a string
    put(arm({ speed: '300' }));
    const speed = cad.findings('check', 'home/a', '--json').find((x) => x.code === 'motor.speed');
    assert.match(speed.text, /with m at 300 rpm/);
  } finally {
    done();
  }
});

test('a printer rule set that does not resolve is refused, saying why, not taken for no printer', () => {
  const { ws, cad, done } = workspace({ printer: 'badp' });
  try {
    parts(ws);
    // the kit's x1c, with one rule reading a name the set does not have
    const kit = JSON.parse(fs.readFileSync(new URL('../rules/x1c.json', CAD), 'utf8'));
    const rules = Object.fromEntries(
      Object.entries(kit.rules).map(([k, r]) => [k, { ...r, value: k === 'line' ? 'nozzle * nope' : r.value }]),
    );
    write(ws, 'rules/badp.json', { name: 'badp', rules });
    cad.refused(
      /the printer's rule set "badp" \(rules.badp\.json\) does not resolve \("badp\.nope"/,
      'check',
      'home/arm',
    );
  } finally {
    done();
  }
});

test("a problem's zero force, a cell larger than the space and a zero stress are refused by file and field", () => {
  const { ws, cad, done } = workspace({ printer: 'x1c' });
  try {
    const P = 'projects/opt/problems/t.json',
      P_RE = 'projects.opt.problems.t\\.json';
    write(ws, 'projects/opt/project.json', { name: 'opt', material: 'PLA', objects: [] });
    const base = {
      title: 'Lever',
      material: 'pla',
      thickness: 4,
      cell: 2,
      volume: 0.5,
      space: { at: [30, 0], size: [60, 20] },
      supports: [{ at: [4, 0], r: 3 }],
      loads: [{ at: [56, 0], r: 2, force: [0, -10], case: 'down' }],
    };
    const put = (more) => {
      const p = { ...base, ...more };
      for (const k of Object.keys(p)) if (p[k] === undefined) delete p[k];
      write(ws, P, p);
    };
    // (each case was "cell 0's stiffness is NaN", or "(got undefined)" for the volume it did not need)
    const cases = [
      ['a cell of 500 mm', { cell: 500 }, /"cell" is 500 mm, more than the space is across \(60 by 20 mm\)/],
      ['a cell that comes to 500 mm', { cell: '250 * 2' }, /"cell" is 500 mm, more than the space is across/],
      [
        'a force of naught',
        { loads: [{ at: [56, 0], r: 2, force: [0, 0], case: 'down' }] },
        /"loads\[0\]\.force" is the force on it in N, .*not all naught \(got \[0, 0\]\)/,
      ],
      [
        'a stress limit that comes to 0',
        { volume: undefined, stress: '0 * 1' },
        /"stress" is the most stress allowed in any cell, above 0 MPa \(got 0\)/,
      ],
      ['a stress limit of 0', { volume: undefined, stress: 0 }, /stress: should be more than 0 \(got 0\)/],
    ];
    for (const [what, more, want] of cases) {
      put(more);
      const out = cad.refused(new RegExp(`${P_RE}: ${want.source}`), 'optimise', 'opt/t');
      assert.doesNotMatch(out, /NaN|undefined/, what);
    }
  } finally {
    done();
  }
});

// A box frame of 2020 profile on levelling feet: the generator adds its beams, its joins and the feet's fastens first
const box = (more = {}) => ({
  title: 'Box frame',
  kind: 'fit',
  frame: { kind: 'box', inside: [300, 300, 350], profile: '2020-misumi-hfs5', join: 'blind', feet: 'levelling' },
  ...more,
});

test('a frame option names its field, and frame.limit is held above 0', () => {
  const { ws, cad, done } = workspace({ printer: 'x1c' });
  try {
    write(ws, 'projects/home/project.json', { name: 'home', material: 'PLA', objects: [] });
    const loads = [{ mass: 5, at: 'x3.top@50%' }];
    // ("abc" ended the check with '"abc": no item or rule set "abc"', and no field)
    write(ws, FILE, box({ loads, frame: { ...box().frame, limit: 'abc' } }));
    cad.refused(new RegExp(`${FILE_RE}: frame\\.limit: "abc"`), 'check', 'home/a');
    // (0 gave "Infinity times over", -1 a negative margin)
    write(ws, FILE, box({ loads, frame: { ...box().frame, limit: '1 - 1' } }));
    cad.refused(new RegExp(`${FILE_RE}: frame: "limit" is the sag allowed, above 0 mm \\(got 0\\)`), 'check', 'home/a');
    write(ws, FILE, box({ loads, frame: { ...box().frame, limit: -1 } }));
    const fails = cad.findings('check', 'home/a', '--json').filter((x) => x.level === 'fail');
    assert.ok(
      fails.some((x) => x.code === 'schema' && slash(x.refs.file) === FILE && x.refs.path === 'frame.limit'),
      JSON.stringify(fails),
    );
  } finally {
    done();
  }
});

test("refusals inside a generated frame number the user's own entries and name the beam item", () => {
  const { ws, cad, done } = workspace({ printer: 'x1c' });
  try {
    write(ws, 'projects/home/project.json', { name: 'home', material: 'PLA', objects: [] });
    // The user's only join, to an item that is not there: it was "join 17"
    write(ws, FILE, box({ joins: [{ kind: 'blind', a: 'x3.a', b: 'nope.top@10' }] }));
    const join = cad.refused(
      /join 1: b is on a beam item of this assembly, and nope is not an item/,
      'check',
      'home/a',
    );
    assert.doesNotMatch(join, /join 17/);
    // The user's only fasten, into a place past the end of a 300 mm beam: it was 'fasten 5: "top.1@400" is past the end
    // of profile-2020-misumi-hfs5 x 300'
    write(ws, FILE, box({ fasten: [{ screw: 'M5 cap', through: ['x1'], into: 'x3.top@400', note: 'past the end' }] }));
    const end = cad.refused(
      /fasten 1: "x3\.top\.1@400" is past the end of x3 \(profile-2020-misumi-hfs5 x 300\): it is 300 mm long/,
      'check',
      'home/a',
    );
    assert.doesNotMatch(end, /fasten 5/);
  } finally {
    done();
  }
});

test('a device mount at a percentage address builds, at the same place as in mm', () => {
  const { ws, cad, done } = workspace({ printer: 'x1c' });
  try {
    write(ws, 'projects/home/project.json', { name: 'home', material: 'PLA', objects: [] });
    const rack = (on) => ({
      title: 'Rack',
      kind: 'fit',
      items: [
        { id: 'rail', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [400, 0, 0] },
        { id: 'psu', bought: 'supply-24v', variant: 'LRS-50-24', mount: { on } },
      ],
    });
    // what the check finds, each finding with the address as written taken out
    const mounted = (on) => {
      write(ws, FILE, rack(on));
      // (a mount at 50% stopped the check with "can't read %", naming neither the item nor its mount)
      const found = cad.findings('check', 'home/a', '--json');
      assert.ok(found.length && found.every((x) => x.level !== 'fail'), JSON.stringify(found));
      return JSON.stringify(found).replaceAll(on, 'ON');
    };
    const mm = mounted('rail.front@200'),
      share = mounted('rail.front@50%'),
      back = mounted('rail.front@-200');
    assert.equal(share, mm);
    assert.equal(back, mm);
  } finally {
    done();
  }
});
