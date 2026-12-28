// cad's tests of what a fasten must not pass (issue #359): parts held apart by air along the screw (fasten.stack), too
// little plastic round the far hole (fasten.wall), and a slot nut that runs past a beam's end or into another nut
// (fasten.slot, frame.nut). The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, fastened, write } from './helpers.mjs';
import { CODES } from '../lib/fasten.mjs';

// The bracket placed `air` mm over the base, the fits replaced by `fits` (none where not given)
const lifted = (file, write0, air, fits) => {
  write0();
  const a = JSON.parse(fs.readFileSync(file, 'utf8'));
  a.items[1].at = [0, 0, `base.tall + ${air}`];
  if (fits) a.fits = fits;
  else delete a.fits;
  fs.writeFileSync(file, JSON.stringify(a));
};

test('fasten.stack: a bracket 20 mm or 3 mm over its base fails, naming both parts and the gap; on the base it passes', () => {
  const { ws, done } = workspace();
  try {
    const { file, write: put, check } = fastened(ws);
    lifted(file, put, 20);
    let r = check();
    assert.equal(r.status, 1);
    assert.deepEqual(
      r.of('fasten.stack').map((x) => x.level),
      ['fail'],
    );
    assert.match(r.of('fasten.stack')[0].text, /bracket and base are 20 mm apart along the screw/);
    assert.deepEqual(r.of('fasten.stack')[0].values, { gap: 20, between: ['bracket', 'base'] });
    lifted(file, put, 3);
    r = check();
    assert.equal(r.status, 1);
    assert.match(
      r.of('fasten.stack')[0].text,
      /bracket and base are 3 mm apart along the screw: the screw would be lengthened across the air/,
    );
    // a fit that says the parts touch is no gap declared: still a failure
    lifted(file, put, 3, [{ a: 'bracket', b: 'base', min: 0, max: 0.05, note: 'The bracket sits on the base' }]);
    assert.equal(check().of('fasten.stack')[0].level, 'fail');
    // a fit whose range holds the gap declares it: a warning that names the fit
    lifted(file, put, 3, [{ a: 'bracket', b: 'base', min: 2.9, max: 3.1, note: 'An air gap kept for a cable' }]);
    r = check();
    assert.equal(r.of('fasten.stack')[0].level, 'warn');
    assert.match(
      r.of('fasten.stack')[0].text,
      /3 mm apart along the screw, as the fit "An air gap kept for a cable" allows/,
    );
    // on the base: face to face
    put();
    r = check();
    assert.equal(r.status, 0);
    assert.deepEqual(
      r.of('fasten.stack').map((x) => [x.level, x.text]),
      [
        [
          'pass',
          'bracket to base, 2 M3 cap screws: bracket, base lie face to face along the screw, nothing between them more than 0.05 mm apart',
        ],
      ],
    );
  } finally {
    done();
  }
});

test('fasten.wall: a pilot with 0.15 mm walls and an insert with 0.5 mm walls warn with the thin side; a solid base passes', () => {
  const { ws, done } = workspace();
  try {
    const { write: put, check } = fastened(ws);
    const bj = path.join(ws, 'projects/demo/objects/base.json'),
      base = JSON.parse(fs.readFileSync(bj, 'utf8'));
    base.variables.depth.tweak = { min: 2, max: 40 }; // (the base made narrow across the screws, to thin their walls)
    fs.writeFileSync(bj, JSON.stringify(base));
    put({ base: { depth: 3.2 } });
    let r = check();
    let w = r.of('fasten.wall');
    // (each screw is as thin on both its sides, so the two say the same, once, and both are named: read off faces snapped
    // to a grid, one was a hair thinner on -y and the other on +y, and each was said apart)
    assert.deepEqual(
      w.map((x) => [x.level, x.refs.screws]),
      [['warn', ['bracket.h1', 'bracket.h2']]],
    );
    assert.match(w[0].text, /base has only 0\.15 mm of plastic round its pilot on its [+-]y side/);
    assert.match(
      w[0].text,
      /fixings\.boss_diameter asks a boss 2 diameters across, 6 mm, so 1\.55 mm round its 2\.9 mm hole/,
    );
    assert.equal(w[0].values.least, 1.55);
    put({ base: { depth: 5, end: 'insert' } });
    w = check().of('fasten.wall');
    assert.deepEqual(
      w.map((x) => [x.level, x.refs.screws]),
      [['warn', ['bracket.h1', 'bracket.h2']]],
    );
    assert.match(
      w[0].text,
      /only 0\.5\d? mm of plastic round its heat-set insert's hole on its [+-]y side.*m3\.insert_wall asks 1\.6 mm/,
    );
    put();
    r = check();
    assert.equal(r.status, 0);
    w = r.of('fasten.wall');
    assert.deepEqual(
      w.map((x) => [x.level, x.refs.screws]),
      [['pass', ['bracket.h1', 'bracket.h2']]],
      'a 20 mm deep base has walls enough, said once for both screws',
    );
    assert.match(w[0].text, /base has at least 1\.55 mm of plastic round its pilot on every side/);
  } finally {
    done();
  }
});

test("fasten.wall: a pilot that runs on into a bore across it is measured where its thread is, not in the bore's air", () => {
  const { ws, done } = workspace();
  try {
    const { write: put, check } = fastened(ws);
    put();
    // the base's pilots, 9 mm deep from its 12 mm top, run down into a 6 mm bore along x through both (z 2.5 to 8.5), as a set
    // screw's hole runs through a wall into the bore of what it clamps: the middle of the hole's whole depth is in the
    // bore, its thread in the 3.5 mm of plastic above it
    fs.writeFileSync(
      path.join(ws, 'projects/demo/objects/base.js'),
      `import jscad from '@jscad/modeling'
const { cuboid, cylinder } = jscad.primitives
const { rotateY, translate } = jscad.transforms
export function main (v) {
  const f = v.fixings, block = cuboid({ size: [v.width, v.depth, v.tall], center: [0, 0, v.tall / 2] })
  const bore = translate([0, 0, 5.5], rotateY(Math.PI / 2, cylinder({ radius: 3, height: v.width + 2, segments: 48 })))
  const cut = (x) => f.hole('M3', { kind: 'pilot', depth: v.hole_depth, at: [x, 0, v.tall] })
  return v.ops.subtract(block, ...[-1, 1].map((s) => cut(s * v.pitch / 2)), bore)
}
`,
    );
    const w = check().of('fasten.wall');
    assert.deepEqual(
      w.map((x) => x.level),
      ['pass'],
      w.map((x) => x.text),
    );
    assert.ok(w[0].values.depth < 3.5, `measured ${w[0].values.depth} mm down, in the plastic above the bore`);
  } finally {
    done();
  }
});

test('fasten.slot: a 10 mm slide-in nut at 299 mm on a 300 mm beam fails, naming the end it runs past; at 150 mm it passes', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', { name: 'frame', title: 'A beam', material: 'PLA', objects: [] });
    const one = (at) =>
      write(ws, 'projects/frame/assemblies/one.json', {
        title: 'One beam',
        kind: 'fit',
        items: [
          { id: 'x1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [300, 0, 0] },
          { id: 'gp', fitting: { kind: 'gusset', profile: '2020-misumi-hfs5', count: 1 }, at: `x1.top@${at}` },
        ],
        fasten: [{ screw: 'M5 cap', through: ['gp'], into: 'x1.top', at: ['gp.b1'], note: 'one screw' }],
      });
    one(277);
    let f = cad.findings('check', 'frame/one', '--json');
    const slot = f.filter((x) => x.code === 'fasten.slot');
    assert.deepEqual(
      slot.map((x) => x.level),
      ['fail'],
    );
    assert.deepEqual([slot[0].code, slot[0].values.along, slot[0].values.length], ['fasten.slot', 299, 10]);
    assert.deepEqual([slot[0].values.end, slot[0].values.past], ['b', 4], 'it runs 4 mm past end b');
    assert.match(
      slot[0].text,
      /its nut, slot-nut-6-misumi-m5-slide-in, is 10 mm long along the slot: it runs 4 mm past/,
    );
    assert.deepEqual(slot[0].values.span, [294, 304]);
    assert.equal(slot[0].values.end, 'b');
    one(150);
    f = cad.findings('check', 'frame/one', '--json');
    assert.deepEqual(
      f.filter((x) => x.code === 'fasten.slot').map((x) => x.level),
      ['pass'],
    );
    assert.ok(!f.some((x) => x.code === 'frame.nut' && x.level === 'fail'));
  } finally {
    done();
  }
});

test('frame.nut: two slot nuts whose lengths overlap in one slot fail, naming both places', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', { name: 'frame', title: 'A beam', material: 'PLA', objects: [] });
    write(ws, 'projects/frame/assemblies/two.json', {
      title: 'Two plates crowded on one beam',
      kind: 'fit',
      items: [
        { id: 'x1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [300, 0, 0] },
        { id: 'g1', fitting: { kind: 'gusset', profile: '2020-misumi-hfs5', count: 1 }, at: 'x1.top@100' },
        { id: 'g2', fitting: { kind: 'gusset', profile: '2020-misumi-hfs5', count: 1 }, at: 'x1.top@106' },
      ],
      fasten: [
        { screw: 'M5 cap', through: ['g1'], into: 'x1.top', at: ['g1.b1'], note: 'first plate' },
        { screw: 'M5 cap', through: ['g2'], into: 'x1.top', at: ['g2.b1'], note: 'second plate' },
      ],
    });
    const f = cad.findings('check', 'frame/two', '--json'),
      crowd = f.filter((x) => x.code === 'frame.nut' && x.level === 'fail');
    assert.equal(crowd.length, 1, JSON.stringify(f.filter((x) => x.code === 'frame.nut')));
    assert.match(
      crowd[0].text,
      /^second plate: the nut at 128 mm in x1's top slot .*runs into the nut at 122 mm \(first plate\), by 4 mm/,
    );
  } finally {
    done();
  }
});

test("frame.nut: a slot nut that runs under a blind join's head fails, the head taken at its width, not as a point", () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', { name: 'frame', title: 'A tee', material: 'PLA', objects: [] });
    // y1's end is screwed to x1's back slot at 120 mm, the M5 button head (9.5 mm across) in the slot from 115.25 to
    // 124.75 mm; the gusset's nut, 10 mm long round its screw at 128 mm, takes 123 to 133 mm: 1.75 mm under the head,
    // though the head's middle is clear of the nut
    write(ws, 'projects/frame/assemblies/tee.json', {
      title: 'A plate by a blind join',
      kind: 'fit',
      items: [
        { id: 'x1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [300, 0, 0] },
        { id: 'y1', beam: { profile: '2020-misumi-hfs5' }, from: [120, 10, 0], to: [120, 210, 0] },
        { id: 'gp', fitting: { kind: 'gusset', profile: '2020-misumi-hfs5', count: 1 }, at: 'x1.back@106' },
      ],
      joins: [{ kind: 'blind', a: 'y1.a', b: 'x1.back@120' }],
      fasten: [{ screw: 'M5 cap', through: ['gp'], into: 'x1.back', at: ['gp.b1'], note: 'the plate' }],
    });
    const f = cad.findings('check', 'frame/tee', '--json'),
      crowd = f.filter((x) => x.code === 'frame.nut' && x.level === 'fail');
    assert.equal(crowd.length, 1, JSON.stringify(f.filter((x) => x.code === 'frame.nut')));
    assert.deepEqual([crowd[0].values.along, crowd[0].values.by, crowd[0].refs.place], [128, 1.75, 'back.1']);
    assert.match(
      crowd[0].text,
      /^the plate: the nut at 128 mm in x1's back slot .*runs into the head of the blind join of y1\.a/,
    );
    assert.match(crowd[0].text, /which sits in that slot at 120 mm \(9\.5 mm across\), by 1\.75 mm/);
  } finally {
    done();
  }
});

test('fasten: every code a screw is said under is in CODES, so none of its findings is dropped', () => {
  const src = fs.readFileSync(new URL('../../fixings/check.mjs', import.meta.url), 'utf8'),
    said = new Set([...src.matchAll(/\bsay\(\s*'(fasten\.[a-z]+)'/g)].map((m) => m[1]));
  for (const code of said) assert.ok(CODES.includes(code), `${code} is said but not in CODES`);
  for (const code of ['fasten.stack', 'fasten.wall']) assert.ok(said.has(code) && CODES.includes(code), code);
});
