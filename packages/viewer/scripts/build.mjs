#!/usr/bin/env node
// Fills site/ with what the page loads beside its own modules: the link format, the print check and the kinematics
// (@rulecad/model-link, @rulecad/printcheck and @rulecad/robots, copied, so the site is plain files with nothing to
// install) and, with --three, the parts of three.js the page uses (site/three.min.js, MIT, site/three.LICENSE; rebuild
// it after adding a name to the list below).
//   node scripts/build.mjs [--three]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const SITE = fileURLToPath(new URL('../site/', import.meta.url));
fs.copyFileSync(require.resolve('@rulecad/printcheck'), path.join(SITE, 'printcheck.mjs')); // a dropped STL is checked here
// A package of several modules that import each other goes in a folder of its own, every module of it: model-link (the
// link's format and the file writers; site/model-link/model-link.mjs gathers the rest) and robots (a machine's link
// draws in the page). A module a package gains is copied with the rest; one it loses is taken out of the folder.
for (const [main, folder] of [
  [require.resolve('@rulecad/model-link'), 'model-link'],
  [require.resolve('@rulecad/robots'), 'robots'],
]) {
  const from = path.dirname(main),
    to = path.join(SITE, folder);
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from))
    if (f.endsWith('.mjs') && f !== 'test.mjs' && !f.endsWith('.d.mts'))
      fs.copyFileSync(path.join(from, f), path.join(to, f));
}
fs.rmSync(path.join(SITE, 'model-link.mjs'), { force: true }); // (model-link was one file, copied beside the page)

if (process.argv.includes('--three')) {
  const { build } = await import('esbuild');
  const names = [
    'WebGLRenderer',
    'Scene',
    'PerspectiveCamera',
    'BufferGeometry',
    'Float32BufferAttribute',
    'Mesh',
    'MeshLambertMaterial',
    'LineSegments',
    'EdgesGeometry',
    'LineBasicMaterial',
    'AmbientLight',
    'DirectionalLight',
    'Group',
    'WireframeGeometry',
    'Raycaster',
    'Vector2',
    'Vector3',
    'Box3',
    'Plane',
    'Points',
    'PointsMaterial',
  ];
  const three = path.resolve(path.dirname(require.resolve('three')), '..'); // (three/package.json isn't exported: its entry is build/three.cjs)
  await build({
    stdin: { contents: `export { ${names.join(', ')} } from 'three';`, resolveDir: three, loader: 'js' },
    bundle: true,
    minify: true,
    format: 'esm',
    legalComments: 'inline',
    outfile: path.join(SITE, 'three.min.js'),
  });
  fs.copyFileSync(path.join(three, 'LICENSE'), path.join(SITE, 'three.LICENSE'));
}
// To stderr: npm runs this before packing (prepack), and `npm pack --json` must print nothing but its JSON on stdout
console.error(`site/: ${fs.readdirSync(SITE).join(', ')}`);
