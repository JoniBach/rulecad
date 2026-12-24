// The import map a page needs to load the kit's small packages by name, made from each package's exports: its main
// entry and every subpath (less the Node-only extras, test/browser-promise.mjs NODE_ONLY), the rule sets of
// @rulecad/rules under one prefix, JSCAD and Manifold. The docs site uses it for its own pages (docs/build.mjs) and
// publishes it, pointed at jsDelivr for the versions in the repository, as docs/importmap.json: the map the browser
// guide (docs/guides/browser.md) tells a reader to paste into a page. test/cdn.browser.mjs loads every package through
// it. A module or a subpath a package gains is in the map with nothing to add here.
//   node scripts/import-map.mjs [--base <url>]   prints the published map (base: https://cdn.jsdelivr.net/npm/)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, NODE_ONLY, smallPackages, entries, packageJson } from '../test/browser-promise.mjs';

/** Where jsDelivr serves npm's packages, file by file, as they were published. */
export const JSDELIVR = 'https://cdn.jsdelivr.net/npm/';

/**
 * The import map for the kit's small packages, each module where `lib` says it is.
 * @param {{ lib: (dir: string, file: string, name: string) => string, rules: string, jscad: string, manifold?: string }} at
 *   lib: the address of a package's module, given the package's folder name (fixings), the module's path in it
 *   (model.mjs) and the name it is imported by (@rulecad/fixings); rules: the folder the rule sets are in, ending in
 *   "/"; jscad: a module that is JSCAD (@jscad/modeling, default and named exports); manifold: Manifold's module
 * @returns {{ imports: Record<string, string> }}
 */
export function importMap({ lib, rules, jscad, manifold }) {
  const imports = { '@jscad/modeling': jscad, '@rulecad/rules/': rules };
  if (manifold) imports['manifold-3d'] = manifold;
  for (const dir of smallPackages())
    for (const { name, file } of entries(dir))
      if (!NODE_ONLY.includes(`${dir}/${file}`)) imports[name] = lib(dir, file, name);
  return { imports };
}

/** A package's version as installed for the repository. @param {string} name @returns {string} */
const installed = (name) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules', name, 'package.json'), 'utf8')).version;

/**
 * The map the docs site publishes: every package from a CDN that serves npm's files as published (jsDelivr by
 * default), at the version in the repository, which is the last one released; JSCAD as the CDN's own module build
 * (`+esm`, since JSCAD ships only CommonJS and a script for browsers) and Manifold at the versions the kit is tested
 * with.
 * @param {string} [base] the CDN's address for npm packages, ending in "/"
 * @returns {{ imports: Record<string, string> }}
 */
export function publishedImportMap(base = JSDELIVR) {
  const at = (name, version, file = '') => `${base}${name}@${version}/${file}`;
  return importMap({
    lib: (dir, file) => {
      const pj = packageJson(dir);
      return at(pj.name, pj.version, file);
    },
    rules: at('@rulecad/rules', packageJson('rules').version),
    jscad: at('@jscad/modeling', installed('@jscad/modeling'), '+esm'),
    manifold: at('manifold-3d', installed('manifold-3d'), 'manifold.js'),
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--base');
  process.stdout.write(`${JSON.stringify(publishedImportMap(i > 0 ? process.argv[i + 1] : JSDELIVR), null, 2)}\n`);
}
