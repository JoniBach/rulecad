// The published rule sets: every value traceable (what it is, how far to trust it, where it comes from, when it was
// checked), every set named for its file, and every set in the README's table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { checkRuleSet, resolve } from '@rulecad/variables';

const dir = fileURLToPath(new URL('.', import.meta.url));
const vocabulary = JSON.parse(fs.readFileSync(dir + 'vocabulary.json', 'utf8'));
const sets = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.json') && !['package.json', 'vocabulary.json'].includes(f))
  .map((f) => ({ file: f, name: f.replace(/\.json$/, ''), set: JSON.parse(fs.readFileSync(dir + f, 'utf8')) }));
const KINDS = ['measured', 'spec', 'community', 'default', 'derived', 'estimate']; // most to least trusted, as CONTRIBUTING.md and the README give them

test('every rule says what it is, how far to trust it, its source and when it was checked', () => {
  assert.ok(sets.length >= 20);
  for (const { file, name, set } of sets) {
    assert.equal(set.name, name, `${file}: its "name" is its file's`);
    assert.ok(Object.keys(set.rules || {}).length, `${file} has rules`);
    for (const [rule, r] of Object.entries(set.rules)) {
      const at = `${file}: ${rule}`;
      assert.ok(
        typeof r.value === 'number'
          ? Number.isFinite(r.value)
          : Array.isArray(r.value)
            ? r.value.length && r.value.every(Number.isFinite)
            : typeof r.value === 'string' && r.value,
        `${at} has a value`,
      );
      assert.ok(typeof r.rule === 'string' && r.rule.length > 5, `${at} says what it is`);
      assert.ok(KINDS.includes(r.kind), `${at}: kind "${r.kind}" is one of ${KINDS.join(', ')}`);
      assert.ok(typeof r.source === 'string' && r.source, `${at} has a source`);
      assert.match(String(r.checked), /^\d{4}-\d{2}-\d{2}$/, `${at}: checked is a date`);
    }
  }
});

test('the README lists every set', () => {
  const readme = fs.readFileSync(dir + 'README.md', 'utf8');
  for (const { name } of sets) assert.ok(readme.includes(`\`${name}\``), `${name} isn't in the README's table`);
});

test('rules check passes every published set, with a motor held to the shared names', () => {
  for (const { file, set } of sets) assert.deepEqual(checkRuleSet(set, vocabulary), [], file);
  const motors = sets
    .filter((s) => s.set.part === 'motor')
    .map((s) => s.name)
    .sort();
  assert.deepEqual(motors, ['28byj48', 'bldc2204', 'mg90s', 'n20', 'nema14', 'nema17', 'sg90']);
});

// (that a bearing's bore is inside its outside, a flange stands out and a thrust bearing's housing washer clears the
// shaft is held for every set, a maker's own too, by the vocabulary's checks: cad rules check)
test('every bearing is a real ring, and every radial one says its play class', () => {
  const bearings = sets.filter((s) => s.set.part === 'bearing');
  assert.deepEqual(bearings.map((b) => b.name).sort(), [
    'bearing-51104',
    'bearing-608',
    'bearing-625',
    'bearing-6800',
    'bearing-f623',
    'bearing-mr105',
  ]);
  for (const {
    name,
    set: { rules: r },
  } of bearings) {
    assert.ok(r.bore.value > 0 && r.width.value > 0, `${name}: bore > 0 and width > 0`);
    assert.ok(r.static_rating.value > 0 && r.dynamic_rating.value > 0, `${name}: rated`);
    if (r.type.value !== 'thrust') assert.ok(r.radial_play, `${name}: a radial bearing has a radial play class`);
    if (r.type.value === 'flanged') assert.ok(r.flange_diameter, `${name}: a flanged bearing gives its flange`);
    if (r.type.value === 'thrust')
      assert.ok(r.housing_washer_bore, `${name}: a thrust bearing gives its housing washer`);
  }
});

test('every driver turns Vref into amps as its own datasheet works it through', () => {
  const r = (name) => sets.find((s) => s.name === name).set.rules,
    amps = (name, vref) => vref * r(name).vref_gain.value;
  assert.ok(
    Math.abs(amps('a4988', 0.8) - 0.8 / (8 * r('a4988').sense_resistor.value)) < 1e-3,
    'A4988: Imax = Vref / (8 Rs)',
  );
  assert.ok(Math.abs(amps('a4988', 0.8) - 1.47) < 0.01, 'A4988 at 0.068 ohm: 0.8 V gives 1.47 A');
  assert.ok(Math.abs(amps('drv8825', 0.5) - 1) < 0.01, 'DRV8825: 0.5 V gives 1 A');
  assert.ok(Math.abs(amps('tmc2209', 1.2) - 0.9) < 0.06, 'TMC2209 at 0.11 ohm: 1.2 V gives about 0.9 A RMS');
  for (const name of ['a4988', 'drv8825', 'tmc2209'])
    assert.ok(
      r(name).current_cooled.value >= r(name).current_bare.value &&
        r(name).row_spacing.value === 12.7 &&
        r(name).pin_pitch.value === 2.54,
      name,
    );
  for (const [v, s] of Object.entries(sets.find((x) => x.name === 'a4988').set.variants))
    assert.ok(Math.abs(s.values.vref_gain - 1 / (8 * s.values.sense_resistor)) < 1e-3, `a4988 variant ${v}`);
});

test('a hobby part says it is community until measured', () => {
  for (const name of [
    'bearing-mr105',
    'endstop-10t85',
    'as5600',
    'tmc2209',
    'cnc-shield-v3',
    'supply-12v',
    'supply-24v',
    't8-screw',
    't8-nut',
    'rod-8',
    'lm8uu',
    'lm8luu',
    'coupler-5-8',
    'gt2-belt-6',
    'pulley-gt2-16',
    'pulley-gt2-20',
    'idler-gt2-toothed-20',
    'idler-gt2-smooth-20',
  ]) {
    const { set } = sets.find((s) => s.name === name);
    assert.match(set._doc, /community until measured/, `${name} says so in its _doc`);
    assert.ok(
      Object.values(set.rules).some((r) => r.kind === 'community'),
      `${name} has community figures`,
    );
  }
});

test("the motion parts: a lead screw's lead is pitch by starts, a pulley's pitch diameter is teeth by pitch over pi", () => {
  const r = (name) => sets.find((s) => s.name === name).set.rules;
  assert.equal(r('t8-screw').lead.value, r('t8-screw').pitch.value * r('t8-screw').starts.value);
  for (const [v, s] of Object.entries(sets.find((x) => x.name === 't8-screw').set.variants))
    assert.equal(s.values.lead, r('t8-screw').pitch.value * s.values.starts, `t8-screw variant ${v}`);
  for (const name of ['pulley-gt2-16', 'pulley-gt2-20']) {
    const p = r(name);
    assert.ok(
      Math.abs(p.pitch_diameter.value - (p.teeth.value * p.pitch.value) / Math.PI) < 0.03,
      `${name}: pitch diameter`,
    );
    assert.ok(
      Math.abs(p.pitch_diameter.value - p.tooth_diameter.value - 2 * r('gt2-belt-6').pitch_line_offset.value) < 0.03,
      `${name}: teeth inside the pitch circle by the belt's offset`,
    );
  }
  assert.ok(
    Math.abs(r('gt2-belt-6').stiffness.value - 6 * r('gt2-belt-6').stiffness_per_width.value) < 5,
    'belt stiffness per width',
  );
  for (const name of ['lm8uu', 'lm8luu'])
    assert.ok(
      r(name).outer_diameter.value > r(name).bore.value && r(name).length.value > 0 && r(name).static_rating.value > 0,
      name,
    );
  assert.equal(r('coupler-5-8').bore_a.value, 5);
  assert.equal(r('coupler-5-8').bore_b.value, 8);
});

test("a supply's variants each carry their own current and case", () => {
  for (const name of ['supply-12v', 'supply-24v']) {
    const { set } = sets.find((s) => s.name === name);
    const vs = Object.values(set.variants);
    assert.ok(vs.length >= 6, `${name} has its range of currents`);
    assert.ok(
      vs.every(
        (v) =>
          v.values.output_current > 0 &&
          v.values.body_width > 0 &&
          v.values.output_voltage === set.rules.output_voltage.value,
      ),
      name,
    );
  }
});

test('rules check says what is wrong with a set: no source, a bad kind, a stray name, the wrong unit, a required rule missing', () => {
  const base = () => JSON.parse(JSON.stringify(sets.find((s) => s.name === 'nema17').set)),
    codes = (s) => checkRuleSet(s, vocabulary).map((x) => x.code);
  let s = base();
  delete s.rules.boss_height.source;
  assert.deepEqual(codes(s), ['rules.source']);
  s = base();
  s.rules.boss_height.kind = 'guess';
  assert.deepEqual(codes(s), ['rules.kind']);
  s = base();
  s.rules.boss_heigth = s.rules.boss_height;
  assert.deepEqual(codes(s), ['rules.name']);
  s = base();
  s.rules.boss_height.unit = 'in';
  assert.deepEqual(codes(s), ['rules.unit', 'rules.unit']);
  s = base();
  delete s.rules.shaft_length;
  assert.deepEqual(codes(s), ['rules.missing']);
  s = base();
  s.rules.body_shape.value = 'hexagon';
  assert.deepEqual(codes(s), ['rules.choice']);
  s = base();
  s.rules.boss_height.checked = 'soon';
  assert.deepEqual(codes(s), ['rules.checked']);
  assert.deepEqual(
    checkRuleSet(
      {
        name: 'x',
        interface: { body_size: 'length' },
        rules: { width: { value: 1, rule: 'a width', kind: 'spec', source: 's', checked: '2026-01-01' } },
      },
      vocabulary,
    ).map((x) => x.code),
    ['rules.name', 'rules.interface'],
  );
});

// ---------- threads ----------
const METRIC = ['m1_6', 'm2', 'm2_5', 'm3', 'm4', 'm5', 'm6', 'm8', 'm10', 'm12'],
  INCH = ['unc_4_40', 'unc_6_32', 'unc_8_32', 'unc_10_24', 'unf_10_32', 'unc_1_4_20', 'unc_5_16_18', 'unc_3_8_16'];
const PUBLISHED_PILOT = ['m2', 'm2_5', 'm3', 'm4']; // the threads Bambu Lab's guide gives a hole for
const rulesOf = (name) => sets.find((s) => s.name === name).set.rules;

test('the names designs read today keep their values: clearance, head, head_height, nut_flats, nut_height, insert_hole, insert_length', () => {
  const was = {
    // every thread rule as published in @rulecad/rules 0.3.9
    m1_6: { clearance: 1.8, head: 3, head_height: 1.6 },
    m2: { clearance: 2.4, head: 3.8, head_height: 2, insert_hole: 3.2, insert_length: 3 },
    m3: { clearance: 3.4, head: 5.5, head_height: 3 },
    m4: { clearance: 4.5, head: 7, head_height: 4, nut_flats: 7, nut_height: 3.2 },
    m5: { clearance: 5.5, head: 8.5, head_height: 5, nut_flats: 8, nut_height: 4.7 },
  };
  for (const [name, values] of Object.entries(was)) {
    const { set } = sets.find((s) => s.name === name);
    for (const [rule, value] of Object.entries(values)) {
      assert.equal(set.rules[rule]?.value, value, `${name}.${rule} is still ${value}`);
      assert.equal(set.rules[rule].unit, 'mm', `${name}.${rule} is still in mm`);
    }
    assert.deepEqual(
      set.interface,
      { screw_clearance: 'clearance', screw_head: 'head', screw_head_height: 'head_height' },
      `${name} still says which of its rules a motor's screw reads`,
    );
  }
});

test('every name a design reads of a thread set is kept: in the vocabulary, or an alias of its name there', () => {
  // the old names: each the vocabulary's own name for its figure, or listed in "interface" as the set's name for the
  // vocabulary's shared one (screw_clearance, what a motor's mount reads, is clearance)
  for (const { name, set } of sets.filter((s) => s.set.part === 'thread')) {
    for (const old of ['clearance', 'head', 'head_height', 'nut_flats', 'nut_height', 'insert_hole', 'insert_length'])
      if (set.rules[old]) assert.ok(vocabulary.fields[old], `${name}.${old} is a vocabulary name`);
    for (const [shared, own] of Object.entries(set.interface || {})) {
      assert.ok(vocabulary.fields[shared], `${name}: ${shared} is the vocabulary's`);
      assert.ok(set.rules[own], `${name}: ${shared} is an alias of ${own}, which it has`);
    }
  }
  // what the repository's designs read today (its examples, templates and worked examples, where this runs in the
  // repository): every name there is in the kit's set, so a design that reads it builds against the kit alone
  const repo = fileURLToPath(new URL('../../', import.meta.url)),
    threads = new Set(sets.filter((s) => s.set.part === 'thread').map((s) => s.name)),
    read = new Map();
  const reads = (text, where) => {
    for (const [, s, r] of text.matchAll(/\b([a-z]\w*)\.([a-z_]+)\b/g))
      if (threads.has(s) && r !== 'clearence') read.set(`${s}.${r}`, where);
  }; // (clearence: the tutorial's own misspelling, to show its error)
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = `${d}/${e.name}`;
      if (e.isDirectory() && !['node_modules', '.cache'].includes(e.name)) walk(p);
      else if (/\/objects\/[^/]+\.(json|js)$/.test(p)) reads(fs.readFileSync(p, 'utf8'), p.slice(repo.length));
    }
  };
  for (const d of ['examples', 'packages/create-rulecad/template', 'packages/create-rulecad/machines']) walk(repo + d);
  for (const f of ['packages/cad/EXAMPLES.md', 'packages/cad/TUTORIAL.md'])
    if (fs.existsSync(repo + f))
      for (const [, at, body] of fs
        .readFileSync(repo + f, 'utf8')
        .matchAll(/^```\w*[ \t]*(\S*\/objects\/\S+)[^\n]*\n([\s\S]*?)^```/gm))
        reads(body, `${f}: ${at}`);
  // the scan itself, on a sample: the migration to @rulecad/fixings takes the designs' own reads toward none, so the
  // scan is shown to find a read in a design's text, not by how many the repository still has
  const sample = new Map(),
    was = [...read];
  read.clear();
  reads('const hole = v.m3.clearance + v.x1c.hole_comp, nut = v.m4.nut_flats', 'sample');
  for (const k of read.keys()) sample.set(k, 1);
  assert.deepEqual(
    [...sample.keys()].sort(),
    ['m3.clearance', 'm4.nut_flats'],
    'the scan finds what a design reads of a thread set',
  );
  read.clear();
  for (const [k, w] of was) read.set(k, w);
  for (const [ref, where] of read) {
    const [s, r] = ref.split('.');
    assert.ok(rulesOf(s)[r], `${ref}, read in ${where}, is in the kit's ${s}`);
  }
});

test('every thread from M1.6 to M12 and 4-40 to 3/8-16 is a thread set with the whole vocabulary, each figure a spec from a standard', () => {
  const threads = sets
    .filter((s) => s.set.part === 'thread' && s.set.rules.thread_form.value !== 'plastic')
    .map((s) => s.name)
    .sort();
  assert.deepEqual(threads, [...METRIC, ...INCH].sort());
  const every = [
    'thread_form',
    'thread',
    'major_diameter',
    'pitch',
    'tap_drill',
    'clearance_close',
    'clearance',
    'clearance_loose',
    'head',
    'head_height',
    'head_key',
    'nut_flats',
    'nut_height',
    'washer_bore',
    'washer_diameter',
    'washer_thickness',
    'set_screw_key',
    'lengths',
    'proof_stress',
    'pilot',
  ];
  for (const name of threads) {
    const r = rulesOf(name),
      metric = METRIC.includes(name);
    for (const k of every) assert.ok(r[k], `${name} has ${k}`);
    assert.equal(r.thread_form.value, metric ? 'metric' : 'unified', name);
    for (const [k, x] of Object.entries(r)) {
      assert.ok(vocabulary.fields[k], `${name}.${k} is a name in the vocabulary`);
      assert.match(x.source, /https:\/\//, `${name}.${k} names the page it was read on`);
      if (/^insert_/.test(k)) {
        assert.equal(x.kind, 'community', `${name}.${k} is its maker's figure, community until measured`);
        assert.match(x.source, /^CNC Kitchen/, `${name}.${k}: every insert from the one maker's sheet`);
      } else if (/^pilot/.test(k))
        assert.equal(
          x.kind,
          PUBLISHED_PILOT.includes(name) ? 'community' : 'estimate',
          `${name}.${k}: a published figure is community, one nobody publishes is an estimate`,
        );
      else if (!metric && /^(lock_nut_|lengths)/.test(k)) {
        assert.equal(x.kind, 'community', `${name}.${k} is from a distributor's list, and says so`);
        assert.match(x.source, /distributor/);
      } else if (!metric && k === 'tap_drill') {
        // no standard gives the inch tap drills: the chart they are read from is a widely used one, so community
        assert.equal(x.kind, 'community', `${name}.${k} is from a tap drill chart, not a standard`);
      } else {
        assert.equal(x.kind, 'spec', `${name}.${k} is a spec`);
        assert.match(x.source, /\b(ISO|DIN|ASME|ASTM) ?[A-Z]?\d/, `${name}.${k} names its standard`);
      }
      if (!metric && x.unit === 'mm' && !/^insert_/.test(k))
        assert.match(
          x.rule,
          /\d ?in\b|\d\/\d+ in|#\d+ drill|letter [A-Z] drill/,
          `${name}.${k} gives its inch figure in words: ${x.rule}`,
        );
    }
    // through the one grammar: a design reads numbers, a list as an array, and text as text
    const v = resolve(
      {
        uses: [name],
        variables: {
          hole: { value: `${name}.clearance + 0.1`, unit: 'mm' },
          shortest: { value: `min(${name}.lengths)`, unit: 'mm' },
        },
      },
      { sets: { [name]: sets.find((s) => s.name === name).set } },
    ).values;
    assert.ok(
      Array.isArray(v[name].lengths) && v[name].lengths.length >= 5 && v.shortest === v[name].lengths[0],
      `${name}.lengths is a list`,
    );
    assert.equal(typeof v[name].thread, 'string', `${name}.thread reads as text (${v[name].thread})`);
    assert.equal(v[name].stainless_class ?? 'text', r.stainless_class?.value ?? 'text');
    assert.ok(Math.abs(v.hole - r.clearance.value - 0.1) < 1e-12);
  }
  // what ISO says of every metric size: a cap head as tall as the thread is wide, one spanner for nut and hexagon head, the standard's own lengths
  for (const name of METRIC) {
    const r = rulesOf(name),
      d = r.major_diameter.value;
    assert.equal(r.head_height.value, d, `${name}: ISO 4762 k = d`);
    assert.equal(r.nut_flats.value, r.hex_head_flats.value, `${name}: one spanner`);
    assert.equal(r.thread.value, `M${d}`);
    assert.equal(r.property_class.value, 8.8);
    assert.equal(r.proof_stress.value, 580);
    assert.equal(r.stainless_class.value, 'A2-70');
    assert.ok(
      r.lengths.value.every((l) =>
        [2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120].includes(l),
      ),
      `${name}: ISO 4762 lengths`,
    );
  }
  for (const name of ['m3', 'm4', 'm5', 'm6', 'm8', 'm10', 'm12'])
    for (const k of [
      'button_head',
      'button_head_height',
      'button_key',
      'countersunk_head',
      'countersunk_angle',
      'countersunk_key',
      'hex_head_flats',
      'hex_head_height',
      'square_nut_flats',
      'lock_nut_height',
    ].filter((k) => !(name === 'm12' && k === 'square_nut_flats')))
      assert.ok(rulesOf(name)[k], `${name} has ${k}`);
  assert.ok(
    !rulesOf('m1_6').button_head && !rulesOf('m12').square_nut_flats,
    'a head or nut the standard does not make in a size is left out, not invented',
  );
  // where an older DIN and the current ISO disagree, the ISO figure, and the rule says so
  assert.equal(rulesOf('m10').nut_flats.value, 16);
  assert.match(rulesOf('m10').nut_flats.rule, /DIN 934 gave 17/);
  assert.equal(rulesOf('m12').hex_head_flats.value, 18);
  assert.match(rulesOf('m12').hex_head_flats.rule, /DIN 933 gave 19/);
  assert.equal(rulesOf('m3').countersunk_head.value, 6.72);
  assert.match(rulesOf('m3').countersunk_head.rule, /DIN 7991 gave 6/);
  // an inch thread is its own numbers in mm
  assert.equal(rulesOf('unc_6_32').major_diameter.value, 3.5052);
  assert.ok(Math.abs(rulesOf('unc_6_32').pitch.value - 25.4 / 32) < 1e-4);
  assert.equal(rulesOf('unc_1_4_20').major_diameter.value, 6.35);
  assert.equal(rulesOf('unc_1_4_20').pitch.value, 1.27);
  assert.equal(rulesOf('unc_6_32').countersunk_angle.value, 82);
  // each head's bearing face (dw, at least), from its standard, where the head bears on the part
  assert.equal(rulesOf('m3').hex_head_face.value, 4.57);
  assert.match(rulesOf('m3').hex_head_face.source, /ISO 4017/);
  assert.equal(rulesOf('m3').head_face.value, 5.07);
  assert.match(rulesOf('m3').head_face.source, /ISO 4762/);
  assert.equal(rulesOf('m3').button_head_face.value, 5);
  assert.match(rulesOf('m3').button_head_face.source, /ISO 7380/);
  for (const name of ['m1_6', 'm2', 'm2_5', 'm3', 'm4', 'm5', 'm6', 'm8', 'm10', 'm12'])
    for (const [face, head] of [
      ['head_face', 'head'],
      ['button_head_face', 'button_head'],
      ['hex_head_face', 'hex_head_flats'],
    ])
      if (rulesOf(name)[head]) assert.ok(rulesOf(name)[face]?.value < rulesOf(name)[head].value, `${name} ${face}`);
});

test('rules check holds a thread to sense: a head wider than its hole, a tap drill near the thread less its pitch, holes and lengths in order', () => {
  const base = () => JSON.parse(JSON.stringify(sets.find((s) => s.name === 'm3').set)),
    found = (s) => checkRuleSet(s, vocabulary).map((x) => `${x.code} ${x.rule}`);
  let s = base();
  s.rules.head.value = 3.5;
  assert.deepEqual(
    found(s),
    ['rules.order head', 'rules.order head'],
    'narrower than the loosest hole, and than the face under it',
  );
  s = base();
  s.rules.hex_head_face.value = 5.6;
  assert.deepEqual(found(s), ['rules.order hex_head_flats'], "a hexagon head's bearing face lies inside its flats");
  s = base();
  s.rules.tap_drill.value = 3.1;
  assert.deepEqual(found(s), ['rules.order major_diameter', 'rules.near tap_drill', 'rules.order pilot']);
  s = base();
  s.rules.tap_drill.value = 2.2;
  assert.deepEqual(found(s), ['rules.near tap_drill']);
  s = base();
  s.rules.clearance.value = 3.7;
  assert.deepEqual(found(s), ['rules.order clearance_loose']);
  s = base();
  s.rules.clearance_close.value = 2.9;
  assert.deepEqual(
    found(s),
    ['rules.order clearance_close', 'rules.order clearance_close'],
    'under the thread, and no wider than the pilot',
  );
  s = base();
  s.rules.lengths.value = [5, 8, 6, 10];
  assert.deepEqual(found(s), ['rules.order lengths']);
  s = base();
  s.rules.lengths.value = 10;
  assert.deepEqual(found(s), ['rules.list lengths']);
  s = base();
  s.rules.washer_diameter.value = 3;
  assert.deepEqual(found(s), ['rules.order washer_diameter', 'rules.order washer_diameter']);
  s = base();
  s.rules.pilot.value = 3.3;
  assert.deepEqual(found(s), ['rules.order clearance_close'], 'a pilot as wide as a clearance hole forms no thread');
  s = base();
  s.rules.insert_hole.value = 4.7;
  assert.deepEqual(found(s), ['rules.order insert_diameter'], 'an insert falls into a hole wider than its knurls');
  s = base();
  s.rules.head_hieght = s.rules.head_height;
  assert.deepEqual(found(s), ['rules.name head_hieght']);
  s = base();
  delete s.rules.pitch;
  assert.deepEqual(found(s), ['rules.missing pitch']);
  s = base();
  s.rules.thread_form.value = 'whitworth';
  assert.deepEqual(found(s), ['rules.choice thread_form']);
  s = base();
  s.rules.proof_stress.unit = 'psi';
  assert.deepEqual(found(s), ['rules.unit proof_stress', 'rules.unit proof_stress']);
});

test("what holds a screw in plastic: inserts from one maker, pilots as starting figures, the printer's measured pilot, and engagement by material", () => {
  for (const name of ['m2', 'm2_5', 'm3', 'm4', 'm5']) {
    const r = rulesOf(name);
    for (const k of ['insert_diameter', 'insert_length', 'insert_hole', 'insert_depth', 'insert_wall']) {
      assert.ok(r[k], `${name} has ${k}`);
      assert.equal(r[k].kind, 'community');
    }
    assert.ok(
      r.insert_diameter.value > r.insert_hole.value && r.insert_hole.value > r.major_diameter.value,
      `${name}: the knurls bite into a hole wider than the thread`,
    );
    assert.ok(
      Math.abs(r.insert_depth.value - r.insert_length.value - 1) < 1e-9,
      `${name}: a blind hole a millimetre deeper than the insert`,
    );
  }
  assert.deepEqual(
    [
      rulesOf('m3').insert_diameter.value,
      rulesOf('m3').insert_length.value,
      rulesOf('m3').insert_hole.value,
      rulesOf('m3').insert_wall.value,
    ],
    [4.6, 5.7, 4, 1.6],
    'CNC Kitchen M3 x 5.7',
  );
  assert.deepEqual(
    sets.find((s) => s.name === 'm3').set.variants['M3x5x4-voron'].values,
    { insert_length: 4, insert_depth: 5, insert_diameter: 5, insert_hole: 4.4 },
    'its other inserts are variants',
  );
  for (const name of [...METRIC, ...INCH]) {
    const r = rulesOf(name);
    assert.ok(
      r.pilot.value > r.tap_drill.value && r.pilot.value < r.clearance_close.value,
      `${name}: a pilot between the tap drill and the closest clearance hole`,
    );
  }
  assert.deepEqual(
    PUBLISHED_PILOT.map((n) => rulesOf(n).pilot.value),
    [2.1, 2.5, 2.9, 3.75],
    "Bambu Lab's figures for PLA, the hole upright",
  );
  assert.equal(
    rulesOf('m3').pilot.value,
    rulesOf('x1c').pilot_m3.value,
    'the published M3 figure is the one the fit bar measured',
  );
  const pilot = rulesOf('x1c').pilot_m3;
  assert.deepEqual([pilot.value, pilot.unit, pilot.kind, pilot.checked], [2.9, 'mm', 'measured', '2026-11-10']);
  assert.match(pilot.source, /fit bar, examples\/bench\/projects\/benchmarks\/MEASURE.md row 5, PLA/);
  assert.match(pilot.rule, /2\.9 mm and 3\.0 mm drawn both hold/);
  assert.ok(
    fs
      .readFileSync(dir + '../../examples/bench/projects/benchmarks/MEASURE.md', 'utf8')
      .includes('2.9 mm and 3.0 mm both good; smaller holes send the screw in at an angle (2026-11-10, PLA)'),
    'as the measuring sheet records it',
  );
  const e = rulesOf('engagement');
  assert.ok(
    e.steel.value < e.aluminium.value && e.aluminium.value < e.plastic.value,
    'the softer the material, the more thread a screw needs in it',
  );
  for (const k of ['steel', 'aluminium', 'plastic']) {
    assert.equal(e[k].unit, '');
    assert.match(e[k].source, /https:\/\//);
  }
  const plastic = sets.filter((s) => s.set.part === 'thread' && s.set.rules.thread_form.value === 'plastic');
  assert.ok(plastic.length >= 4, 'thread-forming screws for plastic are their own sets');
  assert.deepEqual(plastic.map((s) => s.name).sort(), ['pt_k22', 'pt_k25', 'pt_k30', 'pt_k35', 'pt_k40', 'pt_k50']);
  for (const {
    name,
    set: { rules: r, variants },
  } of plastic) {
    assert.ok(
      Math.abs(r.pilot.value - 0.8 * r.major_diameter.value) < 0.006 && r.pilot.kind === 'community',
      `${name}: its maker's pilot for ABS, 0.8 of its diameter, community until measured`,
    );
    assert.ok(
      r.pilot_depth.value === 2 * r.major_diameter.value && r.pilot_boss.value === 2 * r.major_diameter.value,
      `${name}: depth and boss twice its diameter`,
    );
    assert.ok(
      r.root_diameter.value < r.pilot.value &&
        r.pan_head.value > r.major_diameter.value &&
        /^PZ[12]$/.test(r.pan_head_drive.value) &&
        /^T\d+$/.test(variants.torx.values.pan_head_drive),
      name,
    );
    assert.ok(
      !r.tap_drill && !r.nut_flats && !r.clearance,
      `${name}: no tap, no nut, and no clearance hole its maker gives`,
    );
  }
});

test("the printer's pin, snap and magnet fits send the reader to the holds coupon's row that measures each, as the measuring sheet has it", () => {
  // These six were added with the holds coupon, which measures them; the fixings coupon has no pin, socket or magnet row.
  // Each source names the measuring sheet's row, and that row names the fit and the coupon rows the source names
  const sheet = fs.readFileSync(dir + '../../examples/bench/projects/benchmarks/MEASURE.md', 'utf8').split(/\r?\n/);
  const x1c = rulesOf('x1c'),
    rowOf = (n) => sheet.find((l) => l.startsWith(`| ${n} |`));
  const want = {
    snap_clearance: [41, ['S3', 'S4']],
    pin_press: [42, ['D3P', 'FP']],
    pin_slip: [43, ['D3S', 'FS']],
    magnet_press: [44, ['6x3', '8x3']],
    magnet_glue: [44, []],
    magnet_crush: [45, ['8x3R']],
  };
  for (const [k, [n, rows]] of Object.entries(want)) {
    const s = x1c[k].source;
    assert.doesNotMatch(s, /fixings coupon/, `${k} is measured on the holds coupon, not the fixings coupon`);
    assert.match(s, new RegExp(`examples/bench/projects/benchmarks/MEASURE\\.md row ${n}\\b`), k);
    const row = rowOf(n);
    assert.ok(row, `MEASURE.md has row ${n}`);
    assert.ok(row.includes(`x1c.${k}`), `row ${n} says how to measure x1c.${k}`);
    for (const r of rows) {
      assert.ok(s.includes(r), `${k}'s source names row ${r}`);
      assert.match(row, new RegExp(`\\b${r}\\b`), `row ${n} names ${r}`);
    }
    if (rows.length) assert.match(s, /holds coupon's/, k);
  }
  // the glued pocket is printed on no coupon, and its source says so, as row 44 does
  assert.match(x1c.magnet_glue.source, /No coupon prints a glued pocket/);
  assert.match(rowOf(44), /The glued fit is not printed here/);
});

// ---------- profiles, slots and the alloys they are made of ----------
test('profiles and slots: one maker one set, named for size and maker, every figure saying what it rests on', () => {
  // (plain sections and custom outlines have no maker and no sheet: they have their own test below)
  const slotted = (s) => ['t-slot', 'v-slot'].includes(s.set.rules.family?.value);
  const profiles = sets.filter((s) => s.set.part === 'profile' && slotted(s)),
    slots = sets.filter((s) => s.set.part === 'slot'),
    byName = Object.fromEntries(sets.map((s) => [s.name, s.set]));
  for (const { name } of profiles)
    assert.match(
      name,
      /^profile-\d{4}-(misumi|bosch|motedis|item|generic|openbuilds|makerbeam|openbeam|8020)(-[a-z0-9]+)?$/,
      `${name}: profile-<size>-<maker>[-<series>]`,
    );
  for (const { name } of slots)
    assert.match(name, /^slot-\d+(-[a-z0-9]+)*$/, `${name}: slot-<opening>[-<maker>][-<variant>]`);
  // three named makers each have a 20 mm and a 40 mm profile, and unbranded stock has generic ones
  for (const maker of ['misumi', 'bosch', 'motedis', 'generic'])
    for (const size of ['2020', '4040'])
      assert.ok(
        profiles.some((p) => p.name.startsWith(`profile-${size}-${maker}`)),
        `${maker} has a ${size}`,
      );
  for (const size of ['2020', '2040', '3030', '3060', '4040', '4080', '4545', '4590'])
    assert.ok(byName[`profile-${size}-misumi-hfs${{ 20: 5, 30: 6 }[size.slice(0, 2)] ?? 8}`], `MISUMI's ${size}`);
  for (const {
    name,
    set: { rules: r, _doc },
  } of profiles) {
    for (const k of [
      'family',
      'series',
      'cells_across',
      'cells_up',
      'width',
      'height',
      'slot',
      'bore_diameter',
      'alloy',
      'material',
    ])
      assert.ok(r[k], `${name} has ${k}`);
    // a maker's sheet gives the section's figures; where a maker publishes none, the set has none (they are worked out from the outline) and says so
    if (r.area || r.inertia_x || r.inertia_y)
      for (const k of ['area', 'inertia_x', 'inertia_y', 'mass_per_metre']) assert.ok(r[k], `${name} has ${k}`);
    else {
      assert.match(
        _doc,
        /publishes no area, second moments or mass/,
        `${name} says its maker gives no section figures`,
      );
      assert.ok(/-(openbuilds|makerbeam|openbeam)/.test(name), `${name}: a maker with a sheet has its figures`);
    }
    assert.equal(r.width.value, r.series.value * r.cells_across.value, `${name}: cells of its series across`);
    assert.equal(r.height.value, r.series.value * r.cells_up.value);
    assert.ok(
      r.cells_across.value >= r.cells_up.value && (!r.inertia_x || r.inertia_x.value <= r.inertia_y.value),
      `${name} lies flat: inertia_x is the smaller second moment`,
    );
    assert.equal(byName[r.slot.value]?.part, 'slot', `${name}.slot names a slot set`);
    assert.ok(
      byName[r.material.value]?.rules.density && byName[r.material.value].rules.modulus,
      `${name}.material names a material set`,
    );
    assert.match(_doc, /The drawn outline leaves out/, `${name} says what its drawing leaves out`);
    const generic = name.endsWith('-generic');
    for (const [k, x] of Object.entries(r)) {
      assert.ok(vocabulary.fields[k], `${name}.${k} is a name in the vocabulary`);
      if (generic) {
        assert.equal(x.kind, 'community', `${name}.${k}: unbranded stock is community until measured`);
        continue;
      }
      if (name.includes('-misumi-')) {
        assert.match(x.source, /MISUMI FA Mechanical Standard Components catalogue 2014, page 2-\d+, /, `${name}.${k}`);
        assert.match(
          x.source,
          /, https:\/\/my\.misumi-ec\.com\/pdf\/fa\/2014\/p2_\d+\.pdf/,
          `${name}.${k} names its page`,
        );
        assert.equal(x.kind, /scaled off/.test(x.source) ? 'estimate' : 'spec', `${name}.${k}`);
      }
      if (name.includes('-bosch')) {
        assert.match(
          x.source,
          /Bosch Rexroth, Basic Mechanic Elements MGE 14\.0 \(3 842 540 392, 2019-07\), page \d+-\d+/,
          `${name}.${k} names its page`,
        );
        assert.equal(x.kind, /scaled off/.test(x.source) ? 'estimate' : 'spec', `${name}.${k}`);
      }
      // the sheet's own figure, but where the sheet's cannot be (a misprint): then worked out from another of its figures, and the rule says so
      if (['area', 'inertia_x', 'inertia_y', 'mass_per_metre'].includes(k))
        assert.ok(
          x.kind === 'spec' || (x.kind === 'derived' && /misprint/.test(x.rule) && /prints/.test(x.rule)),
          `${name}.${k} is the sheet's own figure`,
        );
    }
    if (generic) assert.match(_doc, /until the bar in hand is measured/);
  }
  for (const {
    name,
    set: { rules: r },
  } of slots) {
    for (const k of ['opening', 'lip_thickness', 'cavity_width', 'cavity_depth', 'nut_family'])
      assert.ok(r[k], `${name} has ${k}`);
    // a floor narrower than the cavity with the flanks that reach it, or neither: straight walls
    assert.equal(!!r.floor_width, !!r.flank_angle, `${name}: floor_width and flank_angle go together`);
    assert.ok(
      r.opening.value < r.cavity_width.value &&
        r.lip_thickness.value < r.cavity_depth.value &&
        (!r.floor_width || r.floor_width.value < r.cavity_width.value),
      `${name} is a slot`,
    );
    if (r.groove_width)
      assert.ok(
        r.groove_depth.value > 0 && r.groove_width.value < (r.floor_width ?? r.cavity_width).value,
        `${name}: a groove is narrower than the floor it is in`,
      );
    assert.equal(byName[r.nut_family.value]?.part, 'slot', `${name}.nut_family names a slot set`);
    if (/-(misumi|bosch)/.test(name)) {
      for (const k of ['opening', 'lip_thickness', 'cavity_width', 'cavity_depth'])
        assert.equal(r[k].kind, 'spec', `${name}.${k} is printed on the maker's page`);
      assert.equal(r.floor_width.kind, 'estimate', `${name}.floor_width is scaled off the drawing, and says so`);
      assert.match(r.floor_width.rule, /Not dimensioned/);
    }
    if (/-printed-/.test(name))
      for (const x of Object.values(r)) {
        assert.equal(x.kind, 'derived', `${name}: a printed slot is worked out`);
        assert.match(
          x.source,
          /^worked out by @rulecad\/frames printedProfile from /,
          `${name}: it names what it is worked out from`,
        );
      }
    else if (!/-(misumi|bosch|motedis|item|openbuilds|makerbeam|openbeam|8020)/.test(name))
      for (const x of Object.values(r)) assert.equal(x.kind, 'community', `${name}: a generic slot is community`);
  }
  // two makers' 2020 differ where their slots do
  assert.notDeepEqual(
    ['lip_thickness', 'cavity_depth'].map((k) => rulesOf('slot-6-misumi')[k].value),
    ['lip_thickness', 'cavity_depth'].map((k) => rulesOf('slot-6-bosch')[k].value),
  );
  assert.notEqual(
    rulesOf('profile-2020-misumi-hfs5').bore_diameter.value,
    rulesOf('profile-2020-bosch').bore_diameter.value,
  );
  // a figure Motedis does not print is Rexroth's, and community
  assert.equal(rulesOf('slot-6-motedis').opening.kind, 'spec');
  assert.equal(rulesOf('slot-6-motedis').lip_thickness.kind, 'community');
  assert.match(rulesOf('slot-6-motedis').lip_thickness.rule, /Motedis prints none/);
  // through the one grammar: a design reads a profile's numbers, its sold lengths as a list and its slot's name as text
  const v = resolve(
    {
      uses: ['profile-2040-misumi-hfs5', 'slot-6-misumi'],
      variables: {
        pitch: { value: 'profile_2040_misumi_hfs5.width / profile_2040_misumi_hfs5.cells_across', unit: 'mm' },
        tongue: { value: 'slot_6_misumi.opening - 0.2', unit: 'mm' },
      },
    },
    {
      sets: {
        'profile-2040-misumi-hfs5': byName['profile-2040-misumi-hfs5'],
        'slot-6-misumi': byName['slot-6-misumi'],
      },
    },
  ).values;
  assert.equal(v.pitch, 20);
  assert.ok(Math.abs(v.tongue - 5.8) < 1e-12);
});

test('printed profiles: 15, 20, 30 and 40, each slotted on top only and every figure worked out from a nut and the printer', () => {
  const byName = Object.fromEntries(sets.map((s) => [s.name, s.set])),
    printed = sets.filter((s) => s.set.part === 'profile' && s.set.rules.family?.value === 'printed');
  assert.deepEqual(printed.map((s) => s.name).sort(), [
    'profile-1515-printed',
    'profile-2020-printed',
    'profile-3030-printed',
    'profile-4040-printed',
  ]);
  for (const {
    name,
    set: { rules: r, _doc },
  } of printed) {
    assert.match(name, /^profile-(\d\d)\1-printed$/, `${name}: profile-<size>-printed`);
    for (const [k, x] of Object.entries(r)) {
      assert.ok(vocabulary.fields[k], `${name}.${k} is a name in the vocabulary`);
      assert.equal(x.kind, 'derived', `${name}.${k} is worked out`);
      assert.match(x.source, /printedProfile/, `${name}.${k} says what works it out`);
    }
    // one slot, facing up as it prints; a side or the bed would print in mid-air or leave no room for an end's insert
    assert.equal(r.slot.value, 'closed');
    assert.equal(byName[r.slot_top.value]?.part, 'slot', `${name}.slot_top names a slot set`);
    for (const k of ['slot_bottom', 'slot_front', 'slot_back', 'bore_diameter', 'area', 'inertia_x', 'mass_per_metre'])
      assert.equal(r[k], undefined, `${name} has no ${k}: its figures come from its walls and infill`);
    assert.ok(byName[r.material.value]?.rules.softening, `${name}.material names a plastic`);
    assert.ok(
      byName[r.end_thread.value.toLowerCase().replace('.', '_')]?.rules.insert_hole,
      `${name}.end_thread names a thread with an insert`,
    );
    assert.match(_doc, /lying down/);
  }
});

test('plain sections: a base set to each family, ready sizes named for what they are, and no figure a sheet would have to give', () => {
  const byName = Object.fromEntries(sets.map((s) => [s.name, s.set])),
    plain = sets.filter(
      (s) => s.set.part === 'profile' && !['t-slot', 'v-slot', 'printed'].includes(s.set.rules.family?.value),
    );
  const families = ['tube', 'round-tube', 'angle', 'channel', 'bar', 'round-bar', 'custom'];
  for (const f of families)
    assert.equal(byName[`profile-${f}`]?.rules.family.value, f, `profile-${f} is the base set of the ${f} family`);
  assert.ok(plain.length >= families.length + 8, 'the families and a few ready sizes');
  for (const {
    name,
    set: { rules: r, _doc },
  } of plain) {
    const m = name.match(
      /^profile-(tube|round-tube|angle|channel|bar|round-bar|custom)(?:-(al|steel)-(\d+(?:\.\d+)?(?:x\d+(?:\.\d+)?){0,2}))?$/,
    );
    assert.ok(m, `${name}: profile-<family>, or profile-<family>-<al|steel>-<size>`);
    assert.equal(r.family.value, m[1], `${name} is of the family it is named for`);
    for (const k of ['width', 'height', 'material']) assert.ok(r[k], `${name} has ${k}`);
    assert.ok(
      byName[r.material.value]?.rules.density && byName[r.material.value].rules.modulus,
      `${name}.material names a material set`,
    );
    assert.equal(
      !!r.wall,
      ['tube', 'round-tube', 'angle', 'channel'].includes(m[1]),
      `${name}: a wall where the family has one`,
    );
    // its section figures are worked out from its outline: writing them here would be a second copy to go stale
    for (const k of ['area', 'inertia_x', 'inertia_y', 'torsion_constant', 'mass_per_metre', 'slot', 'bore_diameter'])
      assert.equal(r[k], undefined, `${name} has no ${k}`);
    for (const [k, x] of Object.entries(r)) {
      assert.ok(vocabulary.fields[k], `${name}.${k} is a name in the vocabulary`);
      assert.ok(
        ['default', 'estimate'].includes(x.kind),
        `${name}.${k}: a nominal size is a default, a guess an estimate (no sheet is behind either)`,
      );
    }
    assert.match(_doc, /The drawn outline leaves out/, `${name} says what its drawing leaves out`);
    if (m[3]) {
      // a ready size: the size in its name is the size in its rules, and its material the one named
      const size = m[3].split('x').map(Number),
        round = m[1].startsWith('round');
      assert.deepEqual(
        round
          ? [r.width.value, ...(r.wall ? [r.wall.value] : [])]
          : [r.width.value, r.height.value, ...(r.wall ? [r.wall.value] : [])],
        size,
        `${name}: named for its size`,
      );
      assert.equal(r.material.value.startsWith('al'), m[2] === 'al', `${name}: named for its material`);
    }
  }
  // the kit's own outlines: each beside a set of its name, with its source and licence, and nothing of a maker's
  // (their .json files: each .mjs beside one is made from it, test/modules.test.mjs)
  const outlines = fs.existsSync(dir + 'outlines')
    ? fs.readdirSync(dir + 'outlines').filter((f) => f.endsWith('.json'))
    : [];
  assert.ok(outlines.includes('profile-custom.json'));
  for (const file of outlines) {
    const o = JSON.parse(fs.readFileSync(`${dir}outlines/${file}`, 'utf8'));
    assert.equal(
      byName[file.replace(/\.json$/, '')]?.part,
      'profile',
      `outlines/${file} belongs to a profile set of its name`,
    );
    assert.match(o.source, /drawn for the kit/, `outlines/${file}: the kit holds only outlines drawn for it`);
    assert.equal(o.licence, 'CC0-1.0');
    assert.ok(
      Array.isArray(o.loops) &&
        o.loops.every((l) => l.length >= 3 && l.every((p) => p.length === 2 && p.every(Number.isFinite))),
    );
  }
});
test('the alloys profiles are made of: each temper its own set, strengths the least the standard or the maker gives', () => {
  for (const name of [
    'al6063-t5',
    'al6063-t6',
    'al6063-t66',
    'al6060-t66',
    'al6005a-t6',
    'al6n01-t5',
    'al6060-rexroth',
  ]) {
    const r = rulesOf(name);
    for (const k of ['modulus', 'poisson', 'strength', 'ultimate', 'density']) assert.ok(r[k], `${name} has ${k}`);
    assert.ok(
      r.modulus.value > 68000 &&
        r.modulus.value < 71000 &&
        r.density.value >= 2.69 &&
        r.density.value <= 2.72 &&
        r.ultimate.value > r.strength.value &&
        r.poisson.value > 0.3 &&
        r.poisson.value < 0.36,
      name,
    );
    assert.equal(r.modulus.unit, 'MPa');
    assert.equal(r.density.unit, 'g/cm³');
  }
  assert.ok(
    rulesOf('al6063-t5').strength.value < rulesOf('al6063-t6').strength.value &&
      rulesOf('al6063-t6').strength.value < rulesOf('al6063-t66').strength.value,
    'a harder temper is stronger',
  );
  assert.deepEqual(
    [
      rulesOf('al6063-t5').strength.value,
      rulesOf('al6063-t66').strength.value,
      rulesOf('al6n01-t5').strength.value,
      rulesOf('al6060-rexroth').strength.value,
    ],
    [130, 200, 205, 195],
  );
  assert.equal(rulesOf('al6n01-t5').poisson.kind, 'estimate', 'a figure the maker does not give says so');
});

test("miniature rails: MGN7 to MGN15 from HIWIN's catalogue, a long carriage as a variant rated above the standard one", () => {
  const rails = sets
    .filter((s) => s.set.part === 'rail')
    .map((s) => s.name)
    .sort();
  assert.deepEqual(rails, ['rail-mgn12', 'rail-mgn15', 'rail-mgn7', 'rail-mgn9']);
  const pitch = {
    'rail-mgn7': [15, 'M2'],
    'rail-mgn9': [20, 'M3'],
    'rail-mgn12': [25, 'M3'],
    'rail-mgn15': [40, 'M3'],
  };
  for (const name of rails) {
    const s = sets.find((x) => x.name === name).set,
      size = name.replace('rail-mgn', ''),
      R = s.rules;
    assert.deepEqual([R.rail_hole_pitch.value, R.rail_thread.value], pitch[name], `${name}: hole pitch and screw`);
    assert.deepEqual(
      Object.keys(s.variants),
      [`MGN${size}C`, `MGN${size}H`],
      `${name}: a standard and a long carriage`,
    );
    const H = s.variants[`MGN${size}H`].values;
    for (const k of ['carriage_length', 'static_rating', 'moment_roll', 'moment_pitch', 'moment_yaw'])
      assert.ok(H[k] > R[k].value, `${name}: the long carriage's ${k} is the larger`);
    assert.ok(
      R.rail_hole_end.value <= R.rail_hole_pitch.value / 2,
      `${name}: its standard end distance is no more than half its pitch`,
    );
    assert.ok(
      R.carriage_height.value > R.rail_height.value + R.carriage_clearance.value - 1e-9,
      `${name}: the carriage stands over its rail`,
    );
    for (const r of Object.values(R)) assert.match(r.source, /HIWIN MG Series catalogue 2025/);
  }
  const m12 = sets.find((x) => x.name === 'rail-mgn12').set.rules;
  assert.deepEqual(
    [m12.static_rating.value, m12.moment_roll.value, m12.moment_pitch.value, m12.moment_yaw.value],
    [3920, 25.48, 13.72, 13.72],
  );
});

test("V-wheels and eccentric spacers: OpenBuilds' solid and mini wheels read off its drawings, each naming its bearing and its eccentric", () => {
  const wheels = sets
    .filter((s) => s.set.part === 'wheel')
    .map((s) => s.name)
    .sort();
  assert.deepEqual(wheels, ['v-wheel-mini', 'v-wheel-solid']);
  const figures = {
    'v-wheel-solid': [23.9, 10.2, 5.9, 'bearing-625', 'eccentric-6-openbuilds', 39.7],
    'v-wheel-mini': [15.23, 8.8, 5.78, 'bearing-mr105', 'eccentric-mini-6-openbuilds', 31.9],
  };
  for (const name of wheels) {
    const R = sets.find((x) => x.name === name).set.rules,
      bearing = sets.find((x) => x.name === R.wheel_bearing.value)?.set,
      ecc = sets.find((x) => x.name === R.wheel_eccentric.value)?.set;
    assert.deepEqual(
      [
        R.wheel_diameter.value,
        R.wheel_width.value,
        R.wheel_flat.value,
        R.wheel_bearing.value,
        R.wheel_eccentric.value,
        R.wheel_plate_across.value,
      ],
      figures[name],
      name,
    );
    assert.ok(
      bearing?.part === 'bearing' && ecc?.part === 'eccentric',
      `${name}: its bearing and eccentric are sets of their own`,
    );
    // its bearings fit the wheel: their outside in its seats, their bores on its M5 screw, two of them and the lip no wider than the wheel by more than a race
    assert.equal(bearing.rules.bore.value, 5);
    assert.ok(2 * R.wheel_seat_depth.value + R.wheel_lip.value <= R.wheel_width.value + 1e-9);
    assert.ok(
      2 * bearing.rules.width.value + R.wheel_lip.value - R.wheel_width.value < 1,
      `${name}: its bearings stand less than 0.5 mm proud of each face`,
    );
    assert.ok(R.wheel_flat.value < R.wheel_width.value && R.wheel_angle.value === 90);
    assert.deepEqual(
      [ecc.rules.eccentric_offset.value, ecc.rules.eccentric_height.value, ecc.rules.eccentric_bore.value],
      [0.79, 6, 5],
    );
    assert.ok(
      ecc.rules.eccentric_rim_diameter.value < ecc.rules.eccentric_hole.value,
      `${ecc.name}: its rim turns in the plate's hole`,
    );
    // the plastic's figures say what they rest on
    assert.deepEqual(
      [R.wheel_modulus.kind, R.wheel_contact_stress.kind, R.wheel_poisson.kind],
      ['community', 'community', 'estimate'],
    );
  }
});

test("the printed plastics: stiffness and strength each way, with the data sheet's range; weaker across the layers than along them", () => {
  for (const name of ['pla', 'petg', 'abs', 'asa', 'pa_cf']) {
    const r = sets.find((s) => s.name === name).set.rules;
    for (const k of ['modulus', 'strength', 'poisson', 'density']) assert.ok(r[k], `${name} has ${k}`);
    for (const k of ['modulus', 'modulus_z'])
      assert.ok(r[k] && r[k].low < r[k].value && r[k].high > r[k].value, `${name}.${k} has a range round its value`);
    assert.ok(
      r.modulus_z.value < r.modulus.value && r.strength_z.value < r.strength.value,
      `${name} is weaker across its layers`,
    );
  }
  // PAHT-CF's sheet: 3860 ± 230 MPa along the layers, so 3630 to 4090
  const cf = sets.find((s) => s.name === 'pa_cf').set.rules.modulus;
  assert.deepEqual([cf.low, cf.value, cf.high], [3860 - 230, 3860, 3860 + 230]);
});

test("TPU: a rubber from its maker's sheet, with the strain a flexure in it is sized to marked an estimate", () => {
  const r = sets.find((s) => s.name === 'tpu').set.rules;
  // Bambu TPU 95A V3.0: 9.2 ± 0.4 MPa along the layers, 7.8 ± 0.5 across; 29.6 ± 0.6 and 23.2 ± 0.5 MPa strong
  assert.deepEqual([r.modulus.low, r.modulus.value, r.modulus.high], [8.8, 9.2, 9.6]);
  assert.deepEqual([r.modulus_z.low, r.modulus_z.value, r.modulus_z.high], [7.3, 7.8, 8.3]);
  assert.ok(r.modulus_z.value < r.modulus.value && r.strength_z.value < r.strength.value, 'weaker across its layers');
  assert.equal(r.density.value, 1.2);
  // strength over modulus is 29.6 / 9.2 = 3.22: no strain limit for a rubber. The flexure's limit is its own rule, an
  // estimate, well under the 100% where the second maker's curve bends over (15.5 MPa at 100%, 19.9 at 200%)
  assert.ok(Math.abs(r.strength.value / r.modulus.value - 3.217) < 1e-3);
  assert.equal(r.flex_strain.kind, 'estimate');
  assert.ok(r.flex_strain.value < 1 && r.flex_strain.value < r.elongation.value / 10);
  assert.equal(r.stress_100.kind, 'spec');
});

test("a second maker's sheet beside pla, petg and asa: the same rules with its range, weaker across the layers, read in an expression as either maker", () => {
  const second = { 'pla-prusament': 'pla', 'petg-polylite': 'petg', 'asa-polylite': 'asa' };
  for (const [name, first] of Object.entries(second)) {
    const r = sets.find((s) => s.name === name).set.rules,
      f = sets.find((s) => s.name === first).set.rules;
    assert.deepEqual(
      Object.keys(f)
        .filter((k) => k !== 'cost')
        .filter((k) => !r[k]),
      [],
      `${name} gives every rule ${first} does but its price`,
    );
    for (const k of ['modulus', 'modulus_z', 'strength', 'strength_z']) {
      assert.ok(r[k].low < r[k].value && r[k].high > r[k].value, `${name}.${k} has a range round its value`);
      assert.equal(r[k].unit, 'MPa');
      assert.equal(r[k].kind, 'spec');
    }
    assert.ok(r.strength_z.value < r.strength.value, `${name} is weaker across its layers`);
    assert.match(r.modulus.source, /https:\/\//, `${name} names where its sheet is`);
  }
  // Read off the sheets: Prusament PLA's standing specimen 37.6 ± 4.0 MPa; PolyLite PETG 42.8 ± 2.8 and ASA 32 ± 1.8 across the layers
  const r = resolve(
    {
      uses: Object.keys(second),
      variables: {
        pla: { value: 'pla_prusament.strength_z.low', unit: 'MPa' },
        petg: { value: 'petg_polylite.strength_z.low', unit: 'MPa' },
        asa: { value: 'asa_polylite.strength_z.high', unit: 'MPa' },
      },
    },
    { sets: Object.fromEntries(sets.map((s) => [s.name, s.set])) },
  );
  assert.deepEqual(
    [r.values.pla, r.values.petg, r.values.asa],
    [37.6 - 4, 42.8 - 2.8, 32 + 1.8].map((x) => +x.toFixed(4)),
  );
  // The makers differ: PolyLite ASA across the layers is 32 MPa, Bambu's 35; their ranges overlap (32 + 1.8 = 33.8 is above 35 - 4 = 31)
  const asa = sets.find((s) => s.name === 'asa').set.rules.strength_z,
    poly = sets.find((s) => s.name === 'asa-polylite').set.rules.strength_z;
  assert.ok(
    poly.value < asa.value && poly.high > asa.low,
    "PolyLite ASA is weaker across the layers than Bambu's, their ranges overlapping",
  );
});
