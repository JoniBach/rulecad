// A placed part's faces, and an assembly's in another pose, are moved when first read, not when the pose is made
// (issue #517): a leg's gait poses the assembly a dozen times and most checks read only some of each pose's faces, so
// moving every face of every pose up front held hundreds of megabytes. Read, they are the faces moved as before; set,
// they keep what is set. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BIN, workspace, fastened, runNode } from './helpers.mjs';

test("a placed part's faces, and a pose's, are moved when first read, and read as they were moved before", () => {
  const { ws, done } = workspace();
  try {
    fastened(ws).write();
    const lib = pathToFileURL(path.join(path.dirname(BIN), '../lib/assembly.mjs')).href;
    const out = runNode(
      'the assembly built by the library, its faces looked at before and after they are read',
      [
        '--input-type=module',
        '-e',
        `
      import jscad from '@jscad/modeling';
      import { buildAssembly } from ${JSON.stringify(lib)};
      const s = await buildAssembly('demo/joint');
      const lazy = (o, k) => typeof Object.getOwnPropertyDescriptor(o, k)?.get === 'function';
      // the assembly in another pose (here its own, as it has no joints): no part's faces moved until read (the screws,
      // small, are moved as they are placed)
      const posed = s.at({}), placed = posed.parts.filter((p) => p.local && !p.hardware);
      const moved = (p) => p.local.map((f) => f.map((v) => jscad.maths.vec3.transform([0, 0, 0], v, p.m)));
      const poseBefore = lazy(posed, 'polygons') && lazy(posed, 'triangles');
      const before = placed.map((p) => lazy(p, 'polygons') && lazy(p, 'triangles'));
      const same = placed.map((p, i) => JSON.stringify(p.polygons) === JSON.stringify(moved(p)) && JSON.stringify(p.polygons) === JSON.stringify(s.parts.filter((q) => q.local && !q.hardware)[i].polygons));
      const after = placed.map((p) => lazy(p, 'polygons'));
      const spread = placed.map((p) => Array.isArray({ ...p }.triangles));
      const poseSame = posed.triangles.length === posed.parts.reduce((n, p) => n + p.triangles.length, 0);
      placed[0].polygons = [];
      const set = placed[0].polygons.length === 0;
      const fresh = s.at({});
      fresh.polygons = []; // (set before it is ever read)
      console.log(JSON.stringify({ parts: placed.length, before, same, after, spread, set, poseBefore, poseSame, poseSet: fresh.polygons.length === 0 }));`,
      ],
      { cwd: ws, encoding: 'utf8', env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') } },
    );
    const r = JSON.parse(out.trim().split('\n').pop());
    assert.ok(r.parts >= 2, out);
    const all = Array(r.parts).fill(true);
    assert.deepEqual(r.before, all, 'not moved until read');
    assert.deepEqual(r.same, all, 'read: the faces moved to where the part stands');
    assert.deepEqual(r.after, Array(r.parts).fill(false), 'moved once, then kept');
    assert.deepEqual(r.spread, all, 'a copy of the part carries its faces');
    assert.equal(r.set, true, 'faces set are kept');
    assert.equal(r.poseBefore, true, "a pose's faces not moved until read");
    assert.equal(r.poseSame, true, "a pose's faces: every part's together");
    assert.equal(r.poseSet, true, "a pose's faces set are kept");
  } finally {
    done();
  }
});
