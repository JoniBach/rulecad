// An assembly's expressions read a rule set whose name is not a plain name (28byj48, which starts with a digit, and
// pla-prusament, with hyphens), and an item whose id has hyphens, as a design's own variables read such a set (issue
// #867). Before, cad read "pla-prusament.density" as pla less prusament.density, and refused it. The same names in a
// problem and an object's anchors and analysis go through the one function, evaluateNamed (lib/expressions.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, object, write, testDesign } from './helpers.mjs';
import { buildAssembly } from '../lib/assembly.mjs';
import { evaluateNamed } from '../lib/expressions.mjs';
import { terms } from '../lib/task.mjs';
import { openWorkspace, withWorkspace } from '../lib/workspace.mjs';
import { absClose, firstByCode } from '../../../test/assert.mjs';

const SHAFT = 5, // 28byj48.shaft_diameter, mm (packages/rules/28byj48.json)
  mm = (value, rule) => ({ value, unit: 'mm', rule });

// where an item stands, from its placement (column-major 4 × 4)
const at = (s, id) => s.items.find((x) => x.id === id).m.slice(12, 15);
const fixture = (ws) =>
  object(
    ws,
    'home/post',
    {
      uses: ['28byj48'],
      variables: { w: mm(10, 'Wide'), h: mm(20, 'High') },
      anchors: { shaft: { at: [0, 0, 'h + 28byj48.shaft_diameter'] } },
    },
    testDesign('envelope-post'),
  );

test('an assembly reads 28byj48.<rule>, pla-prusament.<rule> and <hyphened-item>.<variable> in positions, fits, a pose and an anchor', async () => {
  const { ws, done } = workspace();
  try {
    fixture(ws);
    write(ws, 'projects/home/assemblies/pair.json', {
      title: 'pair',
      uses: ['28byj48', 'pla-prusament'],
      items: [
        { id: 'far-post', object: 'post', at: ['28byj48.shaft_diameter * 10', 0, 'near-post.h - far-post.w'] },
        { id: 'near-post', object: 'post' },
        { id: 'row', object: 'post', at: [0, 100, 0], repeat: { x: { count: 2, step: 30 } } },
        { id: 'top', object: 'post', at: [0, 200, 'row-1.h * 2'] },
        { id: 'on', object: 'post' },
      ],
      joints: [
        {
          id: 'slide',
          type: 'prismatic',
          parent: 'near-post.shaft',
          child: { item: 'on', at: [0, 0, 0] },
          min: 0,
          max: '28byj48.shaft_diameter * 2',
        },
      ],
      fits: [{ a: 'far-post.body', b: 'near-post.body', min: '28byj48.shaft_diameter', max: 60 }],
      poses: { up: { slide: '28byj48.shaft_diameter' } },
    });
    const s = await buildAssembly('home/pair', [], {}, { workspace: openWorkspace(ws) });
    assert.deepEqual(at(s, 'far-post'), [SHAFT * 10, 0, 20 - 10]);
    assert.deepEqual(at(s, 'top'), [0, 200, 40], "a repeat's copy, row-1");
    assert.deepEqual(at(s, 'on'), [0, 0, 20 + SHAFT + SHAFT], "the anchor's height, then the pose's slide");
    assert.equal(s.num(s.fits[0].min), SHAFT);
    assert.equal(s.num('28byj48.shaft_diameter - near-post.w'), SHAFT - 10, 'a minus with spaces is still a minus');
    absClose(s.num('pla-prusament.density'), 1.24, 0.05, "PLA's density, g/cm³");
    assert.throws(() => s.num('no-such.h'), /no item or rule set/);
  } finally {
    done();
  }
});

test('cad set takes such a name in an assembly, and still refuses a rule its set does not have', () => {
  const { ws, cad, done } = workspace();
  try {
    fixture(ws);
    write(ws, 'projects/home/assemblies/pair.json', {
      title: 'pair',
      uses: ['28byj48'],
      items: [
        { id: 'a-post', object: 'post' },
        { id: 'b-post', object: 'post', at: [40, 0, 0] },
      ],
    });
    cad('set', 'home/pair', 'b-post.at.0=28byj48.shaft_diameter * 8 + a-post.w');
    cad.refused('edit.rule', 'set', 'home/pair', 'b-post.at.0=28byj48.shaft_diametre * 8', '--json');
  } finally {
    done();
  }
});

test("a problem's figures and an object's analysis read such a set too", () => {
  const { ws, cad, done } = workspace();
  try {
    // the bar clamped at its left end and pushed 5 N at its tip; no 10 mm bar bends 5 mm under that
    write(ws, 'projects/home/problems/push.json', {
      title: 'push',
      uses: ['28byj48'],
      material: 'pla-prusament',
      space: { at: [30, 0], size: ['28byj48.shaft_diameter * 12', 10] },
      thickness: 4,
      supports: [{ at: [0.5, 0], size: [1, 10] }],
      loads: [{ at: [60, 0], r: 1, force: [0, '0 - 28byj48.shaft_diameter'], case: 'down' }],
      volume: 0.9,
      cell: 1,
    });
    const analysis = [
      { problem: 'push', max_deflection: '28byj48.shaft_diameter', cell: '28byj48.shaft_diameter / 5' },
    ];
    object(ws, 'home/bar', { uses: ['28byj48'], variables: {}, analysis }, testDesign('bar-60mm'));
    const { findings } = cad.run('check', 'home/bar', '--json').json;
    assert.equal(firstByCode(findings, 'fea.deflection')?.level, 'pass', JSON.stringify(findings));
  } finally {
    done();
  }
});

test('evaluateNamed reads the longest name that fits, and only names it is given', () => {
  const values = { 'pla-cf.e': 7, 'pla-cf-hf.e': 9, 'pla.e': 5, 'cf.e': 2 },
    look = (n) => values[n] ?? assert.fail(`asked for ${n}`);
  assert.equal(evaluateNamed('pla-cf-hf.e - pla-cf.e', look, ['pla-cf', 'pla-cf-hf']), 2);
  assert.equal(evaluateNamed('pla.e-cf.e', look, ['pla', 'cf']), 3);
  assert.equal(evaluateNamed(4, look, []), 4);
});

test("a joint's error that reads 28byj48.<rule> is of that rule's kind, from its specification, not an estimate", () => {
  const { ws, done } = workspace();
  try {
    const kind = (play) => {
      const joints = [{ id: 'hinge', errors: { play } }],
        a = { uses: ['28byj48', 'pla-prusament'], joints },
        s = { project: 'home', a, motion: { joints: [{ id: 'hinge', type: 'revolute' }], drives: [] }, num: () => 1 };
      return withWorkspace(openWorkspace(ws), () => terms(s, { names: ['hinge'] }))[0].terms[0].kind;
    };
    assert.equal(kind('28byj48.shaft_diameter / 10'), 'spec');
    assert.equal(kind('1-28byj48.shaft_diameter'), 'spec');
    assert.equal(kind('28byj48.shaft_diameter * 28byj48.mount_ear_thickness'), 'estimate');
    assert.equal(kind('0.1'), 'estimate');
  } finally {
    done();
  }
});
