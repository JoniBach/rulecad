// The finite-element solver's own warning, that a solve took the slow way, reaching a person as a note in what
// `cad check` says of a design (issue #880, Hardening 10.117): code fea.slow, from the joint checks of lib/loads.mjs
// (momentChecks). fe-odd-grid.test.mjs holds each step of the way there alone; this holds the whole of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, write, testDesign } from './helpers.mjs';
import { firstByCode } from '../../../test/assert.mjs';

const plate = (name, long, wide, thick) => ({
  name,
  title: name,
  version: '0.1.0',
  engine: 'manifold',
  anchors: { base: { at: [0, 0, 0], axis: [0, 1, 0] } },
  variables: {
    long: { value: long, unit: 'mm', rule: 'Long' },
    wide: { value: wide, unit: 'mm', rule: 'Wide' },
    thick: { value: thick, unit: 'mm', rule: 'Thick' },
  },
});

test("a joint held by a clip so long and thin that its FE is slow says so among the design's findings", () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/home/project.json', { name: 'home', material: 'PLA', objects: ['link', 'strip'] });
    // the strip, stood on its end: 1 × 15 × 1,900 cells of 0.5 mm
    for (const o of [plate('link', 60, 12, 8), plate('strip', 929.8, 7.4, 0.48)]) {
      write(ws, `projects/home/objects/${o.name}.json`, o);
      write(ws, `projects/home/objects/${o.name}.js`, testDesign('plate-wide'));
    }
    const assembly = (cell) => ({
      title: 'Arm',
      kind: 'fit',
      gravity: [0, 0, -1],
      items: [
        { id: 'link', object: 'link' },
        { id: 'c1', object: 'strip', at: [200, 0, 0], rotate: [0, -90, 0] },
        { id: 'm0', motor: { model: 'nema17', drives: 'shoulder', speed: 20 }, at: [0, 60, 0], rotate: [90, 0, 0] },
      ],
      joints: [
        {
          id: 'shoulder',
          type: 'revolute',
          parent: { at: [0, 0, 0], axis: [0, 1, 0] },
          child: 'link.base',
          min: -10,
          max: 10,
          support: { clips: ['c1'], pitch: 40, cell },
        },
      ],
      fits: [{ a: 'm0', b: 'link', overlap: 'allowed', silent: true }],
    });
    const findings = (cell) => {
      write(ws, 'projects/home/assemblies/arm.json', assembly(cell));
      return cad.findings('check', 'home/arm', '--json');
    };
    const found = findings(0.5),
      slow = firstByCode(found, 'fea.slow');
    assert.ok(slow, `no fea.slow among ${found.map((x) => x.code).join(', ')}`);
    assert.equal(slow.level, 'info');
    assert.equal(slow.refs.joint, 'shoulder');
    assert.equal(slow.refs.clip, 'c1');
    assert.match(slow.values.warning, /multigrid stopped at 1 × 15 × 1900 cells/);
    assert.match(slow.text, /"cell" on the joint's support \(0\.5 mm\)/);
    assert.ok(firstByCode(found, 'joint.moment'), 'and the clip is still checked');
    // larger cells, as the note says, and nothing is said
    assert.equal(firstByCode(findings(1), 'fea.slow'), undefined);
  } finally {
    done();
  }
});
