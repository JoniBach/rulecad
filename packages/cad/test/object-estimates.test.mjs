// cad's tests of what an object's check says rests on estimates (issue #421): a seat drawn with v.shapes
// (shaftBore, bearingSeat, plainBearing, pulleyBore) is reported with its rule and kind, built fresh and from the
// cache, in the sandbox and in the tool's own process; an object check warns rules.estimate as an assembly's does;
// and a reference object, which is never printed, has its v.fixings holes drawn without the printer's hole
// compensation. And of several estimates the riskiest is said first, beside the count of passes (issue #1190). The shared
// helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object, write } from './helpers.mjs';
import { estimatesFinding, testFirst, passesRest } from '../lib/estimates.mjs';

const mm = (value, rule = 'A size') => ({ value, unit: 'mm', rule });

// A plate with two press-fit bores for a 5 mm shaft (shaftBore), a bearing's seat, a plain bearing and a pulley's bore
function plate(ws) {
  object(
    ws,
    'winder/plate',
    {
      uses: ['x1c'],
      variables: {
        shaft: mm(5, 'The 5 mm shaft'),
        w: mm(60),
        d: mm(30),
        h: mm(8),
        pitch: mm(36, 'Between the bores'),
        bearing_od: mm(22, "A 608's outside"),
        bearing_id: mm(8, "A 608's bore"),
        bearing_w: mm(7, "A 608's width"),
        pulley_bore: mm(5, "The pulley's bore"),
        off: mm(8, 'The seats off the middle'),
      },
    },
    `import jscad from '@jscad/modeling'
const { cuboid, cylinder } = jscad.primitives
export function main (v) {
  const s = v.shapes, p = v.x1c
  const hole = (x) => cylinder({ radius: s.shaftBore(v.shaft, { fit: 'press', printer: p }).diameter / 2, height: v.h * 2, center: [x, 0, v.h / 2] })
  const seat = s.bearingSeat({ bore: v.bearing_id, outer_diameter: v.bearing_od, width: v.bearing_w }, { printer: p, at: [0, v.off, v.h] })
  const bush = s.plainBearing(v.shaft, { length: v.h, printer: p, at: [0, 0 - v.off, v.h] })
  const pulley = s.pulleyBore({ bore: v.pulley_bore }, { length: v.h, printer: p, at: [v.pitch / 2, v.off, v.h] })
  return v.ops.subtract(cuboid({ size: [v.w, v.d, v.h], center: [0, 0, v.h / 2] }), hole(0 - v.pitch / 2), hole(v.pitch / 2), seat, bush, pulley)
}
`,
  );
}

// A circuit board kept as a reference (never printed), its sizes from a rule set of estimates, its M2.5 holes drawn with
// v.fixings
function board(ws) {
  const est = (value, rule) => ({ value, unit: 'mm', rule, kind: 'estimate', source: 'Measured off a photograph' });
  write(ws, 'rules/devboard.json', {
    name: 'devboard',
    rules: {
      width: est(50, "The board's length"),
      depth: est(30, "The board's width"),
      thick: est(1.6, "The board's thickness"),
      hole_pitch: est(44, 'Between the mounting holes'),
    },
  });
  object(
    ws,
    'boardbox/board',
    {
      role: 'reference',
      uses: ['devboard'],
      variables: {},
    },
    `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  const b = v.devboard
  const hole = (x) => v.fixings.hole('M2.5', { depth: b.thick, at: [x, 0, b.thick] })
  return v.ops.subtract(cuboid({ size: [b.width, b.depth, b.thick], center: [0, 0, b.thick / 2] }), hole(0 - b.hole_pitch / 2), hole(b.hole_pitch / 2))
}
`,
  );
}

const seatsOf = (findings) => findings.filter((x) => x.code === 'seat.drawn');

for (const [how, env] of [
  ['in the sandbox', {}],
  ["in the tool's own process", { CAD_TRUST: '1' }],
])
  test(`a seat drawn with v.shapes is reported with its rule and kind, built fresh and from the cache (${how})`, () => {
    const { ws, cad, done } = workspace();
    try {
      plate(ws);
      const run = cad.with({ env });
      for (const pass of ['fresh', 'cached']) {
        const findings = run.findings('check', 'winder/plate', '--json'),
          seats = seatsOf(findings);
        const press = seats.find((x) => x.refs?.helper === 'shaftBore');
        assert.ok(press, `${pass}: the press-fit bores are reported (${JSON.stringify(seats)})`);
        assert.equal(press.level, 'info');
        assert.equal(press.refs.kind, 'estimate', `${pass}: the press fit is an estimate`);
        assert.equal(press.refs.rule, 'SHAFT_FITS.press');
        assert.equal(press.values.diameter, 5.06);
        assert.equal(press.values.count, 2, `${pass}: both bores, said once`);
        assert.match(press.text, /5\.06 mm/);
        assert.match(press.text, /an estimate/);
        const bearing = seats.find((x) => x.refs?.helper === 'bearingSeat');
        assert.ok(bearing, `${pass}: the bearing's seat is reported`);
        assert.equal(bearing.refs.rule, 'x1c.press');
        assert.equal(bearing.refs.kind, 'estimate', "x1c.press is an estimate in the kit's x1c");
        const bush = seats.find((x) => x.refs?.helper === 'plainBearing');
        assert.ok(bush, `${pass}: the plain bearing is reported`);
        assert.equal(bush.refs.kind, 'derived');
        assert.equal(bush.refs.rule, 'x1c.fit');
        const pulley = seats.find((x) => x.refs?.helper === 'pulleyBore');
        assert.ok(pulley, `${pass}: the pulley's bore is reported`);
        assert.equal(pulley.refs.kind, 'measured');
        assert.equal(pulley.refs.rule, 'SHAFT_FITS.slide');
        // and the object's check warns that it rests on estimates, naming the seats
        const warn = findings.find((x) => x.code === 'rules.estimate');
        assert.ok(warn, `${pass}: the object check warns of its estimates`);
        assert.equal(warn.level, 'warn');
        assert.ok(
          warn.refs.seats.some((s) => s.helper === 'shaftBore' && s.rule === 'SHAFT_FITS.press'),
          JSON.stringify(warn.refs),
        );
        assert.ok(warn.refs.rules.includes('x1c.press'), JSON.stringify(warn.refs));
        assert.match(warn.text, /shaftBore's SHAFT_FITS\.press/);
        assert.doesNotMatch(
          warn.text,
          /bearingSeat's x1c\.press/,
          'a seat on a rule-set entry is named once, as the rule',
        );
        assert.deepEqual(
          findings.filter((x) => x.level === 'fail').map((x) => x.code),
          [],
        );
      }
    } finally {
      done();
    }
  });

test("an object's check warns that it uses estimates, as an assembly's does", () => {
  const { ws, cad, done } = workspace();
  try {
    board(ws);
    const findings = cad.findings('check', 'boardbox/board', '--json'),
      warn = findings.find((x) => x.code === 'rules.estimate');
    assert.ok(warn, 'the board, all estimates, is warned of');
    assert.equal(warn.level, 'warn');
    assert.deepEqual([...warn.refs.rules].sort(), [
      'devboard.depth',
      'devboard.hole_pitch',
      'devboard.thick',
      'devboard.width',
    ]);
    assert.match(
      warn.text,
      /cad measured <project>\/<assembly> <name>=<value>, from an assembly that holds boardbox\/board/,
    );
  } finally {
    done();
  }
});

test('a reference object, never printed, has its holes drawn without hole compensation', () => {
  const { ws, cad, done } = workspace();
  try {
    board(ws);
    const findings = cad.findings('check', 'boardbox/board', '--json'),
      holes = findings.filter((x) => x.code === 'hole.drawn');
    assert.ok(holes.length, 'the holes are reported');
    for (const h of holes) {
      assert.equal(h.values.diameter, 2.9, "m2_5.clearance as it stands: the board's holes are drilled");
      assert.equal(h.values.comp, 0);
      assert.doesNotMatch(h.text, /hole_comp/);
      assert.match(h.text, /not printed/);
    }
    // the same design printed (no longer a reference) gets its compensation back, rebuilt rather than taken from the cache
    const json = JSON.parse(fs.readFileSync(path.join(ws, 'projects/boardbox/objects/board.json'), 'utf8'));
    delete json.role;
    fs.writeFileSync(path.join(ws, 'projects/boardbox/objects/board.json'), JSON.stringify(json));
    const printed = cad.findings('check', 'boardbox/board', '--json').filter((x) => x.code === 'hole.drawn');
    assert.ok(printed.length);
    for (const h of printed) assert.equal(h.values.diameter, 3, 'printed, the hole has x1c.hole_comp added');
  } finally {
    done();
  }
});

test('a seat finding says a press plainly, and the estimate warning gives each seat the way it is settled', async () => {
  const shapes = await import('@rulecad/shapes'),
    { designShapes } = await import('../lib/designshapes.mjs');
  const x1c = JSON.parse(fs.readFileSync(new URL('../../rules/x1c.json', import.meta.url), 'utf8')),
    p = Object.fromEntries(Object.entries(x1c.rules).map(([k, r]) => [k, r.value])),
    ds = designShapes(shapes, { printer: { name: 'x1c', rules: x1c.rules } });
  ds.shapes.shaftBore(5, { fit: 'press', printer: p });
  ds.shapes.shaftBore(5, { fit: 'press', printer: p });
  ds.shapes.bearingSeat({ bore: 8, outer_diameter: 22, width: 7 }, { printer: p, fit: 0.1 });
  ds.shapes.bearingSeat({ bore: 8, outer_diameter: 22, width: 7 }, { printer: p });
  const [bore, given, pocket] = ds.found();
  assert.match(bore.text, /0\.02 mm of press each side/);
  assert.doesNotMatch(bore.text, /-0\.02/);
  assert.match(bore.text, /\(2 drawn\)\. Press a shaft/, 'the count comes with what was drawn, before the advice');
  assert.match(given.text, /rests on the fit the design gave/);
  assert.equal(pocket.refs.rule, 'x1c.press');
  // the printer's figures passed as a copy: x1c.press was never read as a rule, and is still named as one, to measure
  const warn = estimatesFinding([{ entries: [], seats: ds.found() }], { ref: 'winder/plate' });
  assert.deepEqual(warn.refs.rules, ['x1c.press']);
  assert.match(warn.text, /x1c\.press, shaftBore's SHAFT_FITS\.press\. Measure each and settle it with cad measured/);
  assert.doesNotMatch(warn.text, /bearingSeat's/);
});

// A build's entries as the checks are given them: each rule an estimate the design read
const entries = (rules) =>
  Object.entries(rules).map(([name, rule]) => ({ name, rule, kind: 'estimate', value: 1, used: true }));

test('the riskiest estimate is named first: a snap, another fit, a strength, then the rest', () => {
  const builds = [
    {
      entries: entries({
        'deck.lid_height': 'How tall the lid is, so that its press fit shows',
        'pla.poisson': "Poisson's ratio",
        'deck.hinge_strain': 'The strain the leaf may see',
        'x1c.line': 'Line width',
        'x1c.pin_press': 'How much smaller a hole is drawn than a pin pressed into it (a dowel). The pin grips',
        lip: "How far the lid's lip stands out, so that it clicks shut: a guess",
      }),
    },
  ];
  const est = estimatesFinding(builds, { ref: 'deck/lid' });
  assert.equal(est.level, 'warn');
  assert.match(est.text, /^uses estimates, not measurements: lip, x1c\.pin_press, deck\.hinge_strain and 3 more /);
  assert.match(est.text, /cad check deck\/lid --json lists them all/);
  assert.match(
    estimatesFinding(builds, { ref: 'deck/box', assembly: true }).text,
    /cad measured deck\/box --table lists them all/,
  );
  assert.equal(est.refs.rules.length, 6, 'a program still has every one');
  assert.deepEqual(est.refs.first, {
    name: 'lip',
    sort: 'snap',
    says: "How far the lid's lip stands out, so that it clicks shut",
  });
  assert.equal(
    testFirst([est]),
    "Test first, of the 6 estimates it rests on: lip, a snap (How far the lid's lip stands out, so that it clicks shut)" +
      '. Print a small test piece of that joint alone before the whole part',
  );
});

test("the line on what to test first names the kit's test print that measures it, where there is one", () => {
  const line = (rules) => testFirst([estimatesFinding([{ entries: entries(rules) }], { ref: 'deck/lid' })]);
  assert.match(
    line({ 'x1c.line': 'Line width', 'x1c.pin_press': 'How tight a pin is' }),
    /: x1c\.pin_press, a fit \(How tight a pin is\)\. Print the holds coupon, which measures it: npx cad coupons$/,
  );
  assert.match(
    line({ 'printer.thread_gap': 'The gap' }),
    /Print the fixings coupon, which measures it: npx cad coupons$/,
  );
  assert.match(line({ 'printer.press': 'The press' }), /Print the seats coupon.*examples\/bench\/projects\/benchmarks/);
  // a set that is no printer's has no coupon of the kit's, whatever its rule is called
  assert.match(line({ 'deck.press': 'The press' }), /Print a small test piece of that joint alone/);
  assert.equal(line({ 'petg.poisson': 'The ratio' }), 'Measure first: petg.poisson (The ratio)');
  assert.equal(testFirst([{ level: 'pass', text: 'sound' }]), null);
});

test('beside the passes: what names an estimate, and how many the design rests on, each counted once', () => {
  const est = estimatesFinding([{ entries: entries({ 'x1c.press': 'The press' }) }], { ref: 'a/b' }),
    screw = { level: 'pass', text: 'holds', refs: { rests: ['fixings.nut_factor'] } };
  assert.equal(passesRest([{ level: 'pass', text: 'sound', refs: {} }]), '');
  assert.equal(passesRest([est]), 'the design rests on 1 estimate');
  assert.equal(passesRest([est, est]), 'the design rests on 1 estimate', 'the same one in two poses');
  assert.equal(passesRest([est, screw, screw]), '2 say they rest on estimates, the design rests on 1 estimate');
  assert.equal(passesRest([{ ...screw, level: 'info' }]), '', 'a note is no pass');
});

test('the last lines of a check say what to test first and what the passes rest on, and the exit code stays', () => {
  const { ws, cad, done } = workspace();
  try {
    board(ws);
    const r = cad.run('check', 'boardbox/board'),
      lines = r.out.trimEnd().split('\n');
    assert.equal(r.code, 0, r.out);
    assert.match(lines.at(-2), /^ {2}Measure first, of the 4 estimates it rests on: devboard\.\w+ \(/);
    assert.match(lines.at(-1), /^ {2}\d+ pass \(the design rests on 4 estimates\), .*\d+ warnings$/);
    const fails = cad.run('check', 'boardbox/board', '--fails').out.trimEnd().split('\n');
    assert.deepEqual(fails.slice(-2), lines.slice(-2), 'and with --fails');
  } finally {
    done();
  }
});
