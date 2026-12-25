// Two holes drilled into a beam from different faces that meet inside it (issue #588), as cad reads them. frames fails
// such a pair and says to give both cross: true where they are meant to meet; the assembly file must take that key, or
// the finding tells people to write what cad refuses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, write } from './helpers.mjs';
import { byCode } from '../../../test/assert.mjs';

const hole = (at, more = {}) => ({ op: 'drill', at, diameter: 5, through: 'beam', ...more });

test("an assembly's beam fails where holes from two faces meet, and takes cross: true on both", () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/rig/project.json', { name: 'rig', title: 'Rig', printer: 'x1c' });
    const beamOps = (ops) => {
      write(ws, 'projects/rig/assemblies/post.json', {
        title: 'Post',
        items: [{ id: 'z1', beam: { profile: '2020-misumi-hfs5', length: 300, ops } }],
      });
      const r = cad.run('check', 'rig/post', '--json');
      assert.ok(Array.isArray(r.json?.findings), r.out.slice(-1500));
      return r.json.findings;
    };
    const met = byCode(beamOps([hole('top@100'), hole('front@100')]), 'beam.op');
    assert.deepEqual(
      met.map((f) => f.level),
      ['fail'],
    );
    assert.match(met[0].text, /give both cross: true/);
    // what the finding says to write is taken, and passes
    const meant = beamOps([hole('top@100', { cross: true }), hole('front@100', { cross: true })]);
    assert.deepEqual(
      meant.filter((f) => f.level === 'fail').map((f) => `${f.code}: ${f.text}`),
      [],
    );
  } finally {
    done();
  }
});
