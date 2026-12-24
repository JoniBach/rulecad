// cad's core set bundled for a browser, as a page's bundler would (issue #501): for test/browser-core.test.mjs, which
// reads the bundle for Node's modules, and the repository's test/cad-core.browser.mjs, which loads it in headless
// Chrome. Not a test itself (the test command takes only *.test.mjs).
import path from 'node:path';
import { builtinModules } from 'node:module';
import { fileURLToPath } from 'node:url';

/** The core set: cad's subpaths a page can import (package.json "exports"), each loaded with no Node. */
export const CORE = ['host', 'workspace', 'design', 'schema', 'edit', 'explain', 'links'];

const CAD = fileURLToPath(new URL('../', import.meta.url));
const NODE_NAMES = new Set(builtinModules.flatMap((m) => [m, m.split('/')[0]]));

// Files of other packages that name a Node module only behind a test of where they run (Emscripten's loader, which
// imports node:module only when it finds itself in Node): a browser never takes that path.
export const GUARDED = [/node_modules[\\/]manifold-3d[\\/]manifold\.js$/];

/**
 * Bundle the core set for a browser: the bundle's text and every import of a Node module, by the file that makes it.
 * @param {string[]} [names] subpaths of @rulecad/cad
 * @param {{ external?: string[], entry?: string }} [options] external: packages left for the page's import map;
 *   entry: the bundle's own module text (from packages/cad/), in place of one that exports each of `names`
 * @returns {Promise<{ text: string, node: { file: string, module: string }[], errors: string[] }>} errors: what
 *   stopped the bundle (a file a browser can't load, such as a native addon)
 */
export async function bundleCore(names = CORE, { external = [], entry } = {}) {
  const esbuild = await import('esbuild');
  const node = [];
  const r = await esbuild
    .build({
      stdin: {
        contents: entry ?? names.map((n) => `export * as ${n.replace(/\W/g, '_')} from './lib/${n}.mjs';`).join('\n'),
        resolveDir: CAD,
        loader: 'js',
      },
      bundle: true,
      write: false,
      platform: 'browser',
      format: 'esm',
      logLevel: 'silent',
      loader: { '.wasm': 'empty' },
      external,
      plugins: [
        {
          name: 'node-modules-named',
          setup(b) {
            b.onResolve({ filter: /.*/ }, (a) => {
              const bare = a.path.replace(/^node:/, '');
              if (!a.path.startsWith('node:') && !NODE_NAMES.has(bare)) return undefined;
              node.push({ file: path.relative(path.join(CAD, '..', '..'), a.importer), module: a.path });
              return { path: a.path, external: true };
            });
          },
        },
      ],
    })
    .catch((e) => ({ errors: e.errors }));
  const errors = (r.errors || []).map((e) => `${e.location?.file ?? ''}: ${e.text}`);
  return { text: r.outputFiles?.[0].text ?? '', node, errors };
}
