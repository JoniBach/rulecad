// cad's tests of a beam's own sag (issue #385): frame.deflection holds every beam's worst sag along its length to its
// span over 360, loaded or not; the sag picture's 'at most' figure is the worst along any beam, not at a node; and a
// rail guide's error budget quotes the beam sag frame.deflection solves. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { workspace, write, BIN } from './helpers.mjs';

const lib = (name) => JSON.stringify(pathToFileURL(path.join(path.dirname(BIN), `../lib/${name}`)).href);
const PROJECT = { name: 'frame', material: 'PLA', objects: [] };

test('frame.deflection: a 3 m rail of 2020 on its own weight alone fails its span over 360, and the sag picture says the same figure', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', PROJECT);
    // one rail held at its ends, carrying nothing: by hand, 5 w L⁴ / (384 E I) with w its own weight, 0.49 kg/m of 2020
    // (182.5 mm² of 2.7 g/cm³), L 3000 mm, E 69,972 MPa, I 7420 mm⁴: about 9.8 mm (Roark, table 8.1, case 2e), against
    // 3000 / 360 = 8.33 mm
    write(ws, 'projects/frame/assemblies/rail.json', {
      title: 'One long rail',
      kind: 'fit',
      items: [{ id: 'x1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [3000, 0, 0] }],
      frame: { supports: { 'x1.a': 'pinned', 'x1.b': 'resting' } },
    });
    const sag = cad.findings('check', 'frame/rail', '--json').filter((x) => x.code === 'frame.deflection');
    assert.equal(sag.length, 1);
    assert.equal(sag[0].level, 'fail');
    assert.equal(sag[0].refs.beam, 'x1');
    assert.equal(sag[0].values.limit, 8.333);
    assert.ok(sag[0].values.sag > 9.5 && sag[0].values.sag < 10.2, `${sag[0].values.sag} mm`);
    assert.match(sag[0].text, /^x1 along its length, at its worst 1500 mm from its end a, sags [\d.]+ mm/);
    // the picture's figure: the worst movement along the beam, from its elements' stations, not its two end nodes
    const shape = JSON.parse(
      execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `
          const { buildAssembly } = await import(${lib('assembly.mjs')});
          const { frameShape } = await import(${lib('framecheck.mjs')});
          const { placeItems, jointValues, mul } = await import('@rulecad/model-link');
          const sh = frameShape(await buildAssembly('frame/rail'), { placeItems, jointValues, mul });
          console.log(JSON.stringify({ most: sh.most, label: sh.label }));
        `,
        ],
        { cwd: ws, encoding: 'utf8', env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') } },
      )
        .trim()
        .split('\n')
        .at(-1),
    );
    assert.ok(Math.abs(shape.most - sag[0].values.sag) < 0.01, `${shape.most} against ${sag[0].values.sag}`);
    assert.match(shape.label, /: 9\.\d+ mm at most/);
  } finally {
    done();
  }
});

test('frame.deflection: a short box says only the beam nearest its span limit, as a pass', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', PROJECT);
    write(ws, 'projects/frame/assemblies/box.json', {
      title: 'Box frame',
      kind: 'fit',
      frame: { kind: 'box', inside: [300, 300, 350], profile: '2020-misumi-hfs5', join: 'blind' },
      items: [],
    });
    const sag = cad.findings('check', 'frame/box', '--json').filter((x) => x.code === 'frame.deflection');
    assert.equal(sag.length, 1);
    assert.equal(sag[0].level, 'pass');
    assert.match(sag[0].text, /^of the 12 beams, the nearest its limit is [xy]\d: along its length/);
  } finally {
    done();
  }
});

test("guide.budget: a rail's error budget quotes the beam sag frame.deflection solves under it, not the rail's estimate", () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', PROJECT);
    // the frames guide's box (section 4, bolted down) with section 8's rail on x3, and 5 kg on the middle of x3
    write(ws, 'projects/frame/assemblies/box.json', {
      title: 'Box frame',
      kind: 'fit',
      frame: {
        kind: 'box',
        inside: [300, 300, 350],
        profile: '2020-misumi-hfs5',
        join: 'blind',
        feet: 'levelling',
        supports: { 'z1.a': 'pinned', 'z2.a': 'pinned', 'z3.a': 'pinned', 'z4.a': 'pinned' },
      },
      loads: [{ mass: 5, at: 'x3.top@50%', note: '5 kg on the middle of the top front beam' }],
      guides: [
        { kind: 'rail', rail: 'rail-mgn12', carriage: 'MGN12H', on: 'x3.top', from: 25, length: 250, nut: 'drop-in' },
      ],
    });
    const f = cad.findings('check', 'frame/box', '--json'),
      under = f.find((x) => x.code === 'frame.deflection' && x.refs.where === 'g1'),
      budget = f.find((x) => x.code === 'guide.budget'),
      term = budget.values.terms.find((x) => x.term === 'beam sag');
    assert.ok(under.values.sag > 0.03, `${under.values.sag} mm under the rail`);
    assert.equal(term.value, under.values.sag);
    assert.equal(budget.refs.sag, 'frame');
    assert.match(budget.text, /beam sag 0\.0[45]\d* mm/);
    assert.match(budget.text, /The beam's sag is the frame's own, as frame\.deflection gives it/);
    // the budget is said after the frame's solve, so it can quote it
    assert.ok(f.indexOf(budget) > f.indexOf(under));
  } finally {
    done();
  }
});
