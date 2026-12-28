// Guides, drives and bought fittings on a frame read the workspace's own copies of their rule sets (issue #753): a rods
// guide its rod, linear bearing, lead nut, screw bearing, coupler, motor and switch; a bought fitting at a beam's address
// its set. Before, cad handed frames none of those sets, so the kit's figures were used and a fitting of one's own was
// refused. The findings name a set read from the workspace "(your own set)".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace } from './helpers.mjs';
import { byCode } from '../../../test/assert.mjs';

const KIT = fileURLToPath(new URL('../../rules/', import.meta.url));
// a kit set copied into the workspace's rules/ with some figures changed (as cad measured leaves a measured copy)
const copy = (ws, name, figures, rename) => {
  const s = JSON.parse(fs.readFileSync(path.join(KIT, `${name}.json`), 'utf8'));
  for (const [k, v] of Object.entries(figures)) s.rules[k].value = v;
  if (rename) s.name = rename;
  fs.mkdirSync(path.join(ws, 'rules'), { recursive: true });
  fs.writeFileSync(path.join(ws, 'rules', `${rename ?? name}.json`), JSON.stringify(s, null, 2));
};
const project = (ws) => {
  fs.mkdirSync(path.join(ws, 'projects/arm/assemblies'), { recursive: true });
  fs.writeFileSync(
    path.join(ws, 'projects/arm/project.json'),
    JSON.stringify({ name: 'arm', material: 'PLA', objects: [] }),
  );
};
const assembly = (ws, name, a) =>
  fs.writeFileSync(
    path.join(ws, `projects/arm/assemblies/${name}.json`),
    JSON.stringify({ title: name, kind: 'fit', ...a }),
  );
// a Z axis on a 2020 standing upright: two rods with a carriage, driven by a lead screw from a 28BYJ-48, homed on an endstop
const axis = (bearing) => ({
  items: [{ id: 'x1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [0, 0, 200] }],
  guides: [
    {
      kind: 'rods',
      on: 'x1.top',
      from: 60,
      length: 101,
      ...(bearing ? { bearing } : {}),
      endstop: { at: 'x1.front@84' },
    },
    { kind: 'screw', guide: 'g1', screw: 't8-screw', motor: { model: '28byj48', microsteps: 1 } },
  ],
});

test("a rods guide, its screw drive and its endstop read the workspace's own copies of their rule sets, and say so", () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    assembly(ws, 'z', axis());
    // (the kit's figures, where the workspace has no copies, are frames' guide-own-sets test's: a check here takes half
    // a minute)
    // a rod measured at 10 mm: the kit's lm8uu no longer runs on it, said by name (before, the kit's 8 mm rod was used)
    copy(ws, 'rod-8', { diameter: 10 });
    assert.match(
      cad.refused('does not run on', 'check', 'arm/z'),
      /lm8uu's 8 mm bore does not run on rod-8's 10 mm rod/,
    );
    // a linear bearing of the workspace's own reaches the guide (before: "bearing is a linear bearing's rule set, one of
    // lm8luu, lm8uu"), and copies of the nut, the screw's bearings, the coupler, the motor and the switch are read
    copy(ws, 'lm8uu', { bore: 10, outer_diameter: 19 }, 'lm10-mine');
    copy(ws, 't8-nut', { flange_diameter: 24 });
    copy(ws, 'bearing-608', { outer_diameter: 23 });
    copy(ws, 'coupler-5-8', { length: 30, outer_diameter: 20 });
    copy(ws, '28byj48', { shaft_length: 12 });
    copy(ws, 'endstop-10t85', { mount_hole_spacing: 10 });
    assembly(ws, 'z', axis('lm10-mine'));
    const own = cad.findings('check', 'arm/z', '--json'),
      text = (code) => byCode(own, code).map((x) => x.text);
    // the rod's 10 mm and the bearing's 19 mm
    assert.equal(byCode(own, 'rods.span')[0].values.diameter, 10);
    assert.match(text('rods.span')[0], /each rod-8 \(your own set\) rod sags/);
    assert.equal(byCode(own, 'guide.bearings')[0].values.pocket, 19);
    assert.match(text('guide.travel')[0], /two rod-8 \(your own set\) rods .* two lm10-mine \(your own set\)/);
    assert.match(text('guide.rating')[0], /each lm10-mine \(your own set\) is rated/);
    // the nut's 24 mm flange and the screw's bearings' 23 mm, in the parts drawn for them
    assert.match(text('guide.nut')[0], /^g1-carriage-1: t8-nut \(your own set\)'s body/);
    assert.deepEqual(
      byCode(own, 'guide.support').map((x) => x.values.pocket),
      [23, 23],
    );
    assert.match(text('guide.support')[0], /bearing-608 \(your own set\) pressed/);
    // the motor's 12 mm shaft into the 30 mm coupler; the drive names both as the workspace's
    assert.match(text('fitting.motor')[0], /^g2-plate: 28byj48 \(your own set\) on its mounting face/);
    const drive = byCode(own, 'guide.drive')[0];
    assert.match(drive.text, /through coupler-5-8 \(your own set\) to .* the t8-nut \(your own set\)/);
    assert.deepEqual(drive.refs.own.sort(), ['28byj48', 'bearing-608', 'coupler-5-8', 'lm10-mine', 'rod-8', 't8-nut']);
    assert.match(text('guide.coupler')[0], /into coupler-5-8 \(your own set\)/);
    // the switch's holes 10 mm apart, as the workspace's copy has them
    assert.match(text('fitting.device')[0], /^g1-endstop-mount: endstop-10t85 \(your own set\) by .* 10 mm apart/);
    assert.match(text('guide.endstop')[0], /\(endstop-10t85 \(your own set\)\) on its printed mount/);
  } finally {
    done();
  }
});

test("a bought fitting of the workspace's own at a beam's address is judged on its beam like the kit's", () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    copy(ws, 'fitting-motedis-end-cap-20-b6', {}, 'my-end-cap');
    copy(ws, 'fitting-motedis-end-cap-20-b6', { series: 30 }, 'my-big-cap');
    const caps = (other) =>
      assembly(ws, 'cap', {
        items: [
          { id: 'x1', beam: { profile: '2020-motedis-b6' }, from: [0, 0, 0], to: [200, 0, 0] },
          { id: 'cap', bought: 'my-end-cap', at: 'x1.a' },
          { id: 'cap2', bought: other, at: 'x1.b' },
        ],
      });
    caps('fitting-motedis-end-cap-20-b6');
    const fit = byCode(cad.findings('check', 'arm/cap', '--json'), 'fitting.fit');
    assert.deepEqual(
      fit.map((x) => [x.level, x.text]),
      [
        [
          'pass',
          "cap: my-end-cap (your own set) fits 2020-motedis-b6: made for 20 mm profiles with slot-6-motedis's slot",
        ],
        [
          'pass',
          "cap2: fitting-motedis-end-cap-20-b6 fits 2020-motedis-b6: made for 20 mm profiles with slot-6-motedis's slot",
        ],
      ],
    );
    // its own figures judged: a cap of one's own made for 30 mm profiles fails on a 20 mm beam
    caps('my-big-cap');
    const big = byCode(cad.findings('check', 'arm/cap', '--json'), 'fitting.fit').find((x) => x.refs.item === 'cap2');
    assert.equal(big.level, 'fail');
    assert.match(
      big.text,
      /^cap2: my-big-cap \(your own set\) is made for 30 mm profiles, and 2020-motedis-b6 is 20 mm/,
    );
  } finally {
    done();
  }
});
