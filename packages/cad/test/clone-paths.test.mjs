// cad clone and a board's own 3D models (${KIPRJMOD}/...): a path that climbs out of the board's folder, or leads out
// of it through a link, is not followed, so a board from elsewhere can't copy a file of this computer into the
// workspace. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace } from './helpers.mjs';

const WRL =
  'Shape { geometry IndexedFaceSet { coordIndex [0,1,2,-1] coord Coordinate { point [0 0 0,0.2 0 0,0 0.2 0.1] } } }';
const pad = (n, x) => `(pad "${n}" smd rect (at ${x} 0) (size 0.6 0.5) (layers "F.Cu") (net ${n} "N${n}"))`;
const part = (ref, x, model) =>
  `(footprint "R" (layer "F.Cu") (at ${x} 5) (property "Reference" "${ref}") ${pad(1, -0.5)} ${pad(2, 0.5)} ` +
  `(model "${model}" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))))`;

test("cad clone refuses a board's model path that climbs out of the board's folder, and keeps one inside it", () => {
  const { ws, cad, done } = workspace();
  try {
    // the board in boards/, its own model beside it, and a file of this computer's one folder up
    fs.mkdirSync(path.join(ws, 'boards/lib'), { recursive: true });
    fs.writeFileSync(path.join(ws, 'boards/lib/r.wrl'), WRL);
    fs.writeFileSync(path.join(ws, 'secret.wrl'), WRL);
    const links = process.platform !== 'win32';
    if (links) fs.symlinkSync(path.join(ws, 'secret.wrl'), path.join(ws, 'boards/lib/link.wrl'));
    fs.writeFileSync(
      path.join(ws, 'boards/b.kicad_pcb'),
      `(kicad_pcb (version 20211014) (layers (0 "F.Cu" signal) (31 "B.Cu" signal))
      ${part('R1', 2, '${KIPRJMOD}/lib/r.wrl')}
      ${part('R2', 4, '${KIPRJMOD}/../secret.wrl')}
      ${part('R3', 6, `\${KIPRJMOD}/${path.join(ws, 'secret.wrl').replace(/\\/g, '/')}`)}
      ${links ? part('R4', 8, '${KIPRJMOD}/lib/link.wrl') : ''}
      (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts")))`,
    );
    const out = cad('clone', 'boards/b.kicad_pcb', 'b', '--licence', 'MIT');
    assert.match(out, /3D models: 1 as meshes/, 'only the model inside the folder');
    // (../secret.wrl and the path from the top of the disc: each named by its path, as the board gives it)
    const refused = (name) =>
      out.split('\n').filter((l) => l.includes(`note: no 3D model for ${name}: its path leaves the board's folder`));
    assert.equal(refused('../secret.wrl').length, 1, out);
    assert.equal(refused(path.join(ws, 'secret.wrl').replace(/\\/g, '/')).length, 1, out);
    if (links) assert.equal(refused('lib/link.wrl').length, 1, 'a link in the folder that leads out of it');
    const models = JSON.parse(fs.readFileSync(path.join(ws, 'rules/b.json'), 'utf8')).circuit.models;
    assert.equal(models['${KIPRJMOD}/lib/r.wrl'].mesh, 'models/source/r.json');
    assert.deepEqual(fs.readdirSync(path.join(ws, 'models/source')), ['r.json'], 'nothing from outside was copied in');
  } finally {
    done();
  }
});

test("cad clone refuses a remote model path that leads out of the board's repository or KiCad's library", async () => {
  const { modelSource } = await import('../lib/clone.mjs');
  const got = { github: { owner: 'o', repo: 'r', commit: 'abc', file: 'hw/board.kicad_pcb' }, licence: 'MIT' };
  // a web address reads %2e%2e as .. and a backslash as /: these climb to another repository under the board's licence
  for (const p of [
    '${KIPRJMOD}/%2e%2e/%2e%2e/%2e%2e/%2e%2e/evil/repo/main/x.wrl',
    '${KIPRJMOD}/..\\..\\..\\..\\evil\\repo\\main\\x.wrl',
  ])
    await assert.rejects(() => modelSource(p, got), /its path leaves the board's repository/, p);
  // and out of KiCad's library on gitlab.com, to be copied in under KiCad's licence
  for (const p of [
    '${KICAD6_3DMODEL_DIR}/../../../../../evil/x/-/raw/main/x.wrl',
    '${KICAD6_3DMODEL_DIR}/%2E%2E/%2e%2e/x.wrl',
  ])
    await assert.rejects(() => modelSource(p, got), /its path leaves KiCad's model library/, p);
  const ok = await modelSource('${KICAD6_3DMODEL_DIR}/Resistor_SMD.3dshapes/R_0603_1608Metric.wrl', got);
  assert.equal(
    ok.url,
    'https://gitlab.com/kicad/libraries/kicad-packages3D/-/raw/6.0.11/Resistor_SMD.3dshapes/R_0603_1608Metric.wrl',
  );
});
