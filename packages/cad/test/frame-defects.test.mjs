// Seeded defects for frames, their profiles and guides (issue #390): a measured outline that does not match its
// schema, a frame no profile in its list can hold to its limits and one whose list names no profile there is, a
// printed beam held too hard for months, and a lead screw's coupler too short for the motor's shaft. Each gives its
// code at fail or warn; the same thing made right passes. scripts/check-codes.mjs lists every finding code cad gives
// that still has no such case. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, write } from './helpers.mjs';

const levels = (xs) => xs.map((x) => x.level);
// The findings of a run with --json, whatever its exit (a frame's other checks may fail beside the one held here)
const findings = (cad, ...args) => {
  const r = cad.run(...args, '--json');
  assert.ok(Array.isArray(r.json?.findings), r.out.slice(-1500));
  return r.json.findings;
};

test("a custom profile's measured outline that does not match its schema fails outline.schema; a sound one passes", () => {
  const { ws, cad, done } = workspace();
  try {
    const fig = (value, rule) => ({
      value,
      unit: 'mm',
      rule,
      kind: 'measured',
      source: 'my own bar',
      checked: '2026-12-01',
    });
    write(ws, 'rules/profile-hat.json', {
      name: 'profile-hat',
      part: 'profile',
      rules: {
        family: {
          value: 'custom',
          rule: 'A hat section, folded from 2 mm sheet',
          kind: 'measured',
          source: 'my own bar',
          checked: '2026-12-01',
        },
        width: fig(40, 'Across the section'),
        height: fig(20, 'Up the section'),
      },
    });
    const outline = { name: 'profile-hat', source: 'traced from my own bar', licence: 'my own measurement' };
    // its loops left out
    write(ws, 'rules/outlines/profile-hat.json', outline);
    const r = cad.run('rules', 'check', 'profile-hat', '--json');
    assert.equal(r.status, 1, r.out);
    const bad = JSON.parse(r.stdout)[0].findings.filter((x) => x.code === 'outline.schema');
    assert.deepEqual(levels(bad), ['fail'], r.stdout);
    assert.match(bad[0].text, /^outlines\/profile-hat\.json: /);
    // the hat's outline, as rules.test.mjs draws it
    write(ws, 'rules/outlines/profile-hat.json', {
      ...outline,
      loops: [
        [
          [-20, -10],
          [-10, -10],
          [-10, 8],
          [10, 8],
          [10, -10],
          [20, -10],
          [20, -8],
          [12, -8],
          [12, 10],
          [-12, 10],
          [-12, -8],
          [-20, -8],
        ],
      ],
    });
    assert.match(cad('rules', 'check', 'profile-hat'), /^1 of 1 rule sets pass\n$/);
  } finally {
    done();
  }
});

test('a frame no profile in its list can hold to its limits warns frame.size; a list with no such profile fails it; a light load is sized', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
    // a post 400 mm tall fixed at its foot and an arm 200 mm out from its face, joined blind, a mass at the arm's tip
    const arm = (mass, size) =>
      write(ws, 'projects/frame/assemblies/arm.json', {
        title: 'arm',
        kind: 'fit',
        items: [
          { id: 'z1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [0, 0, 400] },
          { id: 'y1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 10, 380], to: [0, 210, 380] },
        ],
        joins: [{ kind: 'blind', a: 'y1.a', b: 'z1.front@380' }],
        loads: [{ mass, at: 'y1.b' }],
        frame: { supports: { 'z1.a': 'fixed' }, size: { profiles: ['2020-misumi-hfs5'], ...size } },
      });
    const size = () => findings(cad, 'check', 'frame/arm').filter((x) => x.code === 'frame.size');
    arm(0.2, { limits: { deflection: 0.001 } }); // a thousandth of a millimetre: no 20 mm profile holds that
    assert.deepEqual(levels(size()), ['warn'], JSON.stringify(size()));
    arm(0.2, { profiles: ['no-such-profile'] });
    assert.deepEqual(levels(size()), ['fail'], JSON.stringify(size()));
    arm(0.2, {});
    assert.deepEqual(levels(size()), ['info'], JSON.stringify(size()));
  } finally {
    done();
  }
});

test('a printed beam held too hard for months fails beam.creep; lightly loaded it passes', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PETG', objects: [] });
    // a 300 mm beam printed in PETG lying down, held fixed at both ends, a mass hung at its middle
    const span = (mass) =>
      write(ws, 'projects/frame/assemblies/span.json', {
        title: 'span',
        kind: 'fit',
        items: [
          {
            id: 'x1',
            beam: { profile: 'profile-2020-printed', material: 'petg', printed: { pose: 'lying' } },
            from: [0, 0, 100],
            to: [300, 0, 100],
          },
        ],
        loads: [{ mass, at: 'x1.top@50%' }],
        frame: { supports: { 'x1.a': 'fixed', 'x1.b': 'fixed' }, limit: 50 },
      });
    const creep = () => findings(cad, 'check', 'frame/span').filter((x) => x.code === 'beam.creep');
    span(40);
    assert.deepEqual(levels(creep()), ['fail'], JSON.stringify(creep()));
    span(0.1);
    assert.deepEqual(levels(creep()), ['pass'], JSON.stringify(creep()));
  } finally {
    done();
  }
});

test("a lead screw's coupler too short for the motor's shaft warns guide.coupler; the kit's coupler passes", async () => {
  // (held where the guide's findings are made, on the motor plate @rulecad/frames draws: a guide reads its coupler from
  // the kit's sets only, so a short one is given to the plate as the guide would give it)
  const { motorPlateModel } = await import('@rulecad/frames');
  const { guideFindings } = await import('../lib/guides.mjs');
  const coupler = (c) => {
    const plate = motorPlateModel('2020-misumi-hfs5', { motor: '28byj48', ...(c ? { coupler: c } : {}) }),
      found = [];
    guideFindings(
      {
        guides: [
          {
            id: 'g2',
            kind: 'screw',
            guide: 'g1',
            motor: 'g2-motor',
            items: {},
            beam: 'x1',
            from: 10,
            length: 200,
            lead: 8,
            friction: 0.2,
            frictionKind: 'estimate',
            layout: {
              motor: { set: '28byj48', shaft: { d: 5 } },
              coupler: { set: 'coupler' },
              screw: { set: 'screw' },
              nut: { set: 'nut' },
            },
            plate,
          },
        ],
      },
      (level, text, card, extra = {}) => found.push({ level, text, ...extra }),
    );
    return found.filter((x) => x.code === 'guide.coupler');
  };
  // the kit's 5 to 8 mm coupler, 25 mm long: the 28BYJ-48's shaft goes 6 mm into it
  assert.deepEqual(levels(coupler()), ['pass'], JSON.stringify(coupler()));
  // one 4 mm long: the shaft goes only 2 mm in, under its 5 mm diameter
  const short = coupler({ length: 4, D: 18 });
  assert.deepEqual(levels(short), ['warn'], JSON.stringify(short));
  assert.deepEqual(short[0].values, { engaged: 2, want: 5 });
});
