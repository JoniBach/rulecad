// cad check holds a rods guide's rods to a sag limit (rods.span) and a screw guide's lead screw to Euler's buckling load
// and its critical speed (screw.buckling, screw.whip), issue #404. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, CAD } from './helpers.mjs';

test('cad check: a 500 mm rods axis reports its sag against a stated limit, and a 400 mm lead-2 T8 driven by a NEMA 17 fails on buckling', () => {
  const { ws, cad, done } = workspace();
  try {
    const at = (f) => path.join(ws, 'projects/axis', f);
    fs.mkdirSync(at('assemblies'), { recursive: true });
    fs.writeFileSync(at('project.json'), JSON.stringify({ name: 'axis', material: 'PLA', objects: [] }));
    // a T8 of lead 2 (the kit's t8-screw's lead-2 variant) as a rule set of the workspace's own
    const t8 = JSON.parse(
      fs.readFileSync(fileURLToPath(new URL('../rules/t8-screw.json', CAD)), 'utf8').replace(/^﻿/, ''),
    );
    delete t8.variants;
    t8.name = 't8-lead-2';
    t8.rules.lead = { ...t8.rules.lead, value: 2 };
    t8.rules.starts = { ...t8.rules.starts, value: 1 };
    t8.rules.thread = { ...t8.rules.thread, value: 'Tr8x2' };
    t8.rules.helix_angle = { ...t8.rules.helix_angle, value: 5.2 };
    fs.mkdirSync(path.join(ws, 'rules'), { recursive: true });
    fs.writeFileSync(path.join(ws, 'rules/t8-lead-2.json'), JSON.stringify(t8, null, 2));
    const write = (name, a) =>
      fs.writeFileSync(at(`assemblies/${name}.json`), JSON.stringify({ title: name, kind: 'fit', ...a }));
    const x1 = { id: 'x1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [600, 0, 0] };
    const check = (name) => cad.findings('check', `axis/${name}`, '--json'),
      of = (r, code) => r.filter((x) => x.code === code);
    // a level 500 mm rods axis with 2 kg on its carriage: its rods' sag is said against the 0.1 mm allowed
    write('rods', {
      items: [x1],
      guides: [{ kind: 'rods', on: 'x1.top', from: 50, length: 500 }],
      loads: [{ mass: 2, at: 'g1-carriage-1.top' }],
    });
    const [sag] = of(check('rods'), 'rods.span');
    assert.ok(sag, 'rods.span is reported');
    assert.equal(sag.level, 'fail', sag.text);
    assert.match(sag.text, /sags [\d.]+ mm at the middle of its 500 mm span .* past the 0\.1 mm allowed/);
    assert.equal(sag.values.limit, 0.1);
    assert.equal(sag.values.fixity, 'pinned');
    // a looser limit, or the rods clamped, as the guide says
    write('rods-loose', {
      items: [x1],
      guides: [{ kind: 'rods', on: 'x1.top', from: 50, length: 500, sag: 5, fixity: 'clamped' }],
      loads: [{ mass: 2, at: 'g1-carriage-1.top' }],
    });
    const [loose] = of(check('rods-loose'), 'rods.span');
    assert.equal(loose.level, 'pass', loose.text);
    assert.ok(Math.abs(loose.values.sag - sag.values.sag / 4) < 0.01 * sag.values.sag, 'clamped sags a quarter');
    // the lead-2 screw, 400 mm, a NEMA 17 at its holding torque: over 500 N of thrust against Euler's load near 500 N
    write('screw', {
      items: [x1],
      guides: [
        { kind: 'rods', on: 'x1.top', from: 60, length: 400 },
        { kind: 'screw', guide: 'g1', screw: 't8-lead-2', motor: { model: 'nema17' } },
      ],
    });
    const r = check('screw'),
      [b] = of(r, 'screw.buckling'),
      [w] = of(r, 'screw.whip');
    assert.ok(b, 'screw.buckling is reported');
    assert.equal(b.level, 'fail', b.text);
    assert.match(b.text, /buckles at [\d.]+ N on its 5\.5 mm root/);
    assert.ok(b.values.thrust > b.values.critical, b.text);
    assert.equal(b.values.fixity, 'pinned-pinned');
    assert.ok(w, 'screw.whip is reported');
    assert.notEqual(w.level, 'fail', w.text);
  } finally {
    done();
  }
});

test("the assembly schema takes a rods guide's sag and fixity, so cad set and cad add can write them", async () => {
  const { validate, schema } = await import('../lib/schema.mjs');
  const a = (g) => ({
    title: 't',
    kind: 'fit',
    items: [],
    guides: [{ kind: 'rods', on: 'x1.top', length: 500, ...g }],
  });
  assert.deepEqual(validate(a({ sag: 0.2, fixity: 'clamped' }), schema('assembly')), []);
  assert.deepEqual(validate(a({ sag: 'rod_sag', fixity: 'pinned' }), schema('assembly')), []);
  assert.match(validate(a({ fixity: 'glued' }), schema('assembly'))[0]?.message ?? '', /pinned/);
});
