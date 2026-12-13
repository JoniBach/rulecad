// A new workspace builds its booleans with Manifold: its package.json installs manifold-3d and its cad.config.json
// asks for the engine, so a gear with a drum unioned on (which JSCAD can leave with seams that read as overlaps) sits
// on its shaft with no overlap. Where manifold-3d is missing, the designs are built with JSCAD and cad says once how to
// install it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

// cad's cache key (packages/cad/lib/cache-file.mjs) for every cad this starts: the tests' own, in the system's temporary
// folder, never the user's in ~/.config/rulecad (as scripts/test.mjs and packages/cad/test/helpers.mjs set it)
process.env.CAD_CACHE_KEY ||= path.join(os.tmpdir(), 'rulecad-test-key', 'cache-key');

const CREATE = fileURLToPath(new URL('../index.mjs', import.meta.url));
const CAD = fileURLToPath(new URL('../../cad/bin/cad.mjs', import.meta.url));
const MODULES = fileURLToPath(new URL('../../../node_modules', import.meta.url));

const write = (dir, f, x) => {
  fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
  fs.writeFileSync(path.join(dir, f), typeof x === 'string' ? x : `${JSON.stringify(x, null, 2)}\n`);
};

test('a new workspace lists manifold-3d, asks for the Manifold engine, and builds a wheel with a drum on its shaft with no overlap', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'create-')),
    dir = path.join(root, 'w');
  try {
    execFileSync(process.execPath, [CREATE, dir, '--no-install'], {
      encoding: 'utf8',
      timeout: 8 * 60_000,
      killSignal: 'SIGKILL',
      env: { ...process.env, RULECAD_LOCAL: '' },
    });
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    assert.match(pkg.dependencies['manifold-3d'] ?? '', /^\^3\./, JSON.stringify(pkg.dependencies));
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'cad.config.json'), 'utf8')).engine, 'manifold');
    fs.symlinkSync(MODULES, path.join(dir, 'node_modules'), 'junction'); // stands in for npm install

    // The wheel: a 36-tooth spur gear with a 5.5 mm bore, a drum and a flared flange unioned on, the bore cut through;
    // it says which engine its booleans ran in. The shaft, 5 mm, in its bore.
    write(dir, 'projects/winder/project.json', { name: 'winder', material: 'PLA', objects: ['wheel', 'shaft'] });
    write(dir, 'projects/winder/objects/wheel.json', {
      name: 'wheel',
      title: 'Wheel',
      version: '0.1.0',
      variables: {
        module: { value: 1.5, unit: 'mm', rule: 'Tooth size' },
        teeth: { value: 36, rule: 'Teeth' },
        width: { value: 6, unit: 'mm', rule: 'Face width' },
        bore: { value: 5.5, unit: 'mm', rule: 'Shaft bore' },
      },
    });
    write(
      dir,
      'projects/winder/objects/wheel.js',
      `import jscad from '@jscad/modeling'
const { cylinder, cylinderElliptic } = jscad.primitives
export function main (v) {
  console.log(\`booleans by \${v.ops.engine}\`)
  const g = v.gears.spur({ module: v.module, teeth: v.teeth, width: v.width, bore: v.bore })
  const drum = cylinder({ radius: 9, height: 12, center: [0, 0, v.width + 6] })
  const flange = cylinderElliptic({ startRadius: [9, 9], endRadius: [13, 13], height: 4, center: [0, 0, v.width + 14] })
  return v.ops.subtract(v.ops.union(g, drum, flange), cylinder({ radius: v.bore / 2, height: 80, center: [0, 0, 10] }))
}
`,
    );
    write(dir, 'projects/winder/objects/shaft.json', {
      name: 'shaft',
      title: 'Shaft',
      version: '0.1.0',
      role: 'reference',
      variables: { d: { value: 5, unit: 'mm', rule: 'Shaft' } },
    });
    write(
      dir,
      'projects/winder/objects/shaft.js',
      "import jscad from '@jscad/modeling'\nexport function main (v) { return jscad.primitives.cylinder({ radius: v.d / 2, height: 40, center: [0, 0, 20] }) }\n",
    );
    write(dir, 'projects/winder/assemblies/drive.json', {
      title: 'Drive',
      items: [
        { id: 'wheel', object: 'wheel', at: [0, 0, 0] },
        { id: 's', object: 'shaft', at: [0, 0, -5] },
      ],
    });
    const cad = (node = []) =>
      spawnSync(process.execPath, [...node, CAD, 'check', 'winder/drive', '--json'], {
        cwd: dir,
        encoding: 'utf8',
        timeout: 8 * 60_000,
        killSignal: 'SIGKILL',
        env: { ...process.env, CAD_ENGINE: '', CAD_WORKSPACE: '', CAD_TRUSTED: path.join(root, 'trusted.json') },
      });
    const overlap = (r) => {
      const j = JSON.parse(r.stdout || 'null');
      assert.ok(j, r.stdout + r.stderr);
      return j.findings.filter((x) => x.code === 'overlap').map((x) => `${x.level} ${x.text}`);
    };

    const r = cad();
    assert.match(r.stdout + r.stderr, /booleans by manifold/);
    assert.deepEqual(overlap(r), ['pass no parts overlap (2 object instances)']);

    // manifold-3d hidden, as where it was never installed: built with JSCAD, and said so once, with how to install it
    write(
      root,
      'hooks.mjs',
      "export async function resolve(s, c, next) { if (s === 'manifold-3d' || s.startsWith('manifold-3d/')) throw Object.assign(new Error(`Cannot find package '${s}'`), { code: 'ERR_MODULE_NOT_FOUND' }); return next(s, c); }\n",
    );
    write(
      root,
      'hide-manifold.mjs',
      `import { register } from 'node:module';\nregister(${JSON.stringify(pathToFileURL(path.join(root, 'hooks.mjs')).href)});\n`,
    );
    const hidden = cad(['--import', pathToFileURL(path.join(root, 'hide-manifold.mjs')).href]);
    assert.match(hidden.stdout + hidden.stderr, /booleans by jscad/);
    const told = (hidden.stderr.match(/manifold-3d isn't installed here[^\n]*npm install manifold-3d/g) || []).length;
    assert.equal(told, 1, hidden.stderr);
    assert.equal(overlap(hidden).filter((x) => x.startsWith('fail')).length, 0, overlap(hidden).join('\n'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
