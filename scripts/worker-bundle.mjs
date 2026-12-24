#!/usr/bin/env node
// The Web Worker entries' bundle step (issue #510): a package's worker-body.mjs, what runs in its worker, and every
// module it imports, the other @rulecad packages' too, built by esbuild into one module, dist/worker.mjs, that loads
// as published with no import map (a module worker cannot use the page's, so a name such as '@rulecad/fea' would not
// load there). It is the one build output the kit ships (owner's decision, DECISIONS.md, 2026-12-24): made by each
// package's prepack, so `npm pack` and `npm publish` (the release workflow) make it fresh, never committed
// (.gitignore). The docs build and the viewer's build make it the same way for the pages they copy it into.
//   node ../../scripts/worker-bundle.mjs        from a package's folder, as its prepack runs it
//   node scripts/worker-bundle.mjs <folder>...  the packages named, from the repository's top folder
// It prints nothing but warnings and errors, on stderr, so that `npm pack --json` prints JSON alone.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** The packages that ship a worker entry, by folder name. */
export const WORKER_PACKAGES = ['fea', 'fit', 'printcheck', 'topopt'];

/**
 * Builds a package's worker: its worker-body.mjs and all it imports, as one module.
 * @param {string} dir the package's folder
 * @param {{ out?: string }} [o] out: where to write it (the package's dist/worker.mjs by default)
 * @returns {Promise<string>} the file written
 */
export async function bundleWorker(dir, { out = path.join(dir, 'dist', 'worker.mjs') } = {}) {
  const { build } = await import('esbuild');
  const entry = path.join(dir, 'worker-body.mjs');
  if (!fs.existsSync(entry)) throw new Error(`${dir} has no worker-body.mjs, the module its worker runs`);
  const { name, version } = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  await build({
    entryPoints: [entry],
    outfile: out,
    bundle: true,
    format: 'esm',
    // a browser's worker: an import of Node's own modules is an error here, not a module that fails in the page
    platform: 'browser',
    target: 'es2022',
    legalComments: 'inline',
    logLevel: 'warning',
    banner: {
      js: `// ${name}@${version}: what runs in its Web Worker (worker.mjs starts it), worker-body.mjs and all it imports in one\n// module, made by scripts/worker-bundle.mjs when the package is packed. Do not edit: the sources are beside this folder.`,
    },
  });
  return out;
}

const started = (() => {
  try {
    return !!process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
})();
if (started) {
  const named = process.argv.slice(2);
  const dirs = named.length ? named.map((d) => path.resolve(d)) : [process.cwd()];
  for (const dir of dirs) await bundleWorker(dir);
}
