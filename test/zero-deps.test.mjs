// Every package runs anywhere with nothing else installed: no dependencies but each other, no Node built-ins, and no
// loop between packages. The one allowed exception is a CAD kernel the user already has, as a peer dependency (JSCAD
// for @rulecad/shapes; Manifold, an optional peer it loads only when asked for). What counts as a small package, the
// one list of Node-only extras and the pattern for Node are in test/browser-promise.mjs, which
// test/exports.browser.mjs shares: that test loads every entry and subpath in a real browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { shippedModules } from '../scripts/shipped.mjs';
import {
  ROOT as root,
  NODE_ONLY,
  smallPackages,
  packageJson,
  entries,
  reachesNode,
  nodeLines,
  findLoop,
} from './browser-promise.mjs';

const PEERS = ['@jscad/modeling', 'manifold-3d'];
const packages = smallPackages();
// The modules a source imports or exports from by name, its import list on one line or broken over several (as the
// formatter breaks a long one): between import or export and from only names, braces, commas, * and spaces may come
const importsOf = (src) =>
  [...src.matchAll(/^[ \t]*(?:import|export)\b[\w$*\s{},]*?\bfrom\s+'([^']+)'/gm)].map((m) => m[1]);

test('an import list broken over several lines is still seen', () => {
  const src =
    "import { a } from './one.mjs';\nimport {\n  b,\n  c as d,\n} from './two.mjs';\nexport * as e from 'three';\nexport {\n  f,\n} from './four.mjs';\nconst g = 'from';\n";
  assert.deepEqual(importsOf(src), ['./one.mjs', './two.mjs', 'three', './four.mjs']);
});

// The pattern for Node, held to lines it must catch and lines it must pass: each way of reaching for Node that a browser
// lacks, and the safe ways of asking whether there is a Node at all
test('the pattern for Node catches each way of reaching for it, and passes the safe ones', () => {
  const caught = [
    "import fs from 'node:fs';",
    "const { readFileSync } = await import('node:fs');",
    "const fs = require('fs');",
    'const home = process.env.HOME;',
    'const home = process?.env?.HOME;',
    'const { env } = process;',
    'const p = process;',
    'run(process, 1);',
    "const bytes = Buffer.from('x');",
    'if (Buffer.isBuffer(x)) {}',
    "const here = path.join(__dirname, 'data');",
    'const me = __filename;',
    "const at = import.meta.resolve('@rulecad/rules/pla.json');",
    'globalThis.process.exit(1);',
  ];
  const passed = [
    'const node = globalThis.process?.versions?.node;',
    "if (typeof process !== 'undefined') {}",
    "const at = new URL('./data.json', import.meta.url);",
    '// works out each step of the process in turn',
    'const processed = steps.map(processStep);',
    'const bufferSize = 4;',
    "const label = 'the node: a joint where beams meet';",
  ];
  assert.deepEqual(
    caught.filter((l) => !reachesNode(l)),
    [],
    'lines that reach for Node, which the pattern let through',
  );
  assert.deepEqual(
    passed.filter((l) => reachesNode(l)),
    [],
    'safe lines the pattern took for Node',
  );
});

// No two packages depend on each other, however far round: a loop between packages has no order to publish or install
// them in, and loads in a loop in a browser (test/import-loops.test.mjs holds the modules within each package to the
// same). Read from every package's dependencies and peer dependencies on another @rulecad package, the tools' too.
const graphOf = (folders) =>
  Object.fromEntries(
    folders.map((p) => {
      const pj = packageJson(p);
      return [
        pj.name,
        Object.keys({ ...pj.dependencies, ...pj.peerDependencies }).filter((d) => d.startsWith('@rulecad/')),
      ];
    }),
  );

test('a loop in a graph of dependencies is found, however far round', () => {
  assert.equal(findLoop({ a: ['b'], b: ['c'], c: [] }), null);
  assert.equal(findLoop({ a: ['b', 'c'], b: ['c'], c: [] }), null, 'two ways to one package is not a loop');
  assert.deepEqual(findLoop({ a: ['b'], b: ['a'] }), ['a', 'b', 'a']);
  assert.deepEqual(findLoop({ a: ['b'], b: ['c'], c: ['a'] }), ['a', 'b', 'c', 'a']);
  assert.deepEqual(findLoop({ a: ['a'] }), ['a', 'a']);
  // as the packages' own graph would show one: gears made to depend on flexures, which depends on gears
  const graph = graphOf(fs.readdirSync(path.join(root, 'packages')).filter((p) => p !== 'create-rulecad'));
  graph['@rulecad/gears'] = [...graph['@rulecad/gears'], '@rulecad/flexures'];
  assert.ok(findLoop(graph)?.includes('@rulecad/gears'));
});

test('no @rulecad package depends on another in a loop', () => {
  const folders = fs
    .readdirSync(path.join(root, 'packages'))
    .filter((p) => fs.existsSync(path.join(root, 'packages', p, 'package.json')));
  const loop = findLoop(graphOf(folders));
  assert.equal(loop, null, `these packages depend on each other in a loop: ${loop?.join(' → ')}`);
});

for (const p of packages)
  test(`@rulecad/${p} needs nothing but other @rulecad packages`, () => {
    const pj = packageJson(p);
    for (const d of Object.keys(pj.dependencies || {})) assert.match(d, /^@rulecad\//, `${p} depends on ${d}`);
    for (const d of Object.keys(pj.peerDependencies || {})) assert.ok(PEERS.includes(d), `${p} needs ${d}`);
    // Every module the package ships, its subpaths too, not only its main entry. The exception is a Node-only extra
    // named in NODE_ONLY and offered under a path of its own (fea's ./threads): no module held to the browser may import
    // it, so the main entry never loads it. An extra that runs anywhere (fixings' ./internal, the helpers frames and
    // motors share with it) is a module like any other, held to the same.
    const extras = NODE_ONLY.filter((f) => f.startsWith(`${p}/`)).map((f) => f.slice(p.length + 1));
    for (const f of extras)
      assert.ok(
        entries(p).some((e) => e.file === f && e.name !== pj.name),
        `${p}/${f} is listed as a Node-only extra, but the package doesn't offer it under a path of its own`,
      );
    const modules = shippedModules(path.join(root, 'packages', p)).filter((f) => !extras.includes(f));
    assert.ok(modules.length, `${p} ships no module`);
    for (const { name, file } of entries(p))
      if (!extras.includes(file))
        assert.ok(modules.includes(file), `${name} points at ${file}, which ${p} doesn't ship`);
    for (const f of modules) {
      const src = fs.readFileSync(path.join(root, 'packages', p, f), 'utf8');
      for (const from of importsOf(src)) {
        if (from.startsWith('./'))
          assert.ok(
            modules.includes(from.slice(2)),
            `${p}/${f} imports ${from}, which the package doesn't ship (or is its Node-only extra)`,
          );
        else
          assert.ok(
            Object.keys({ ...pj.dependencies, ...pj.peerDependencies }).some(
              (d) => from === d || from.startsWith(`${d}/`),
            ),
            `${p}/${f} imports ${from} without depending on it`,
          ); // (a file of one, such as @rulecad/rules/nema17.json)
      }
      // (a peer may be loaded when it's asked for, as Manifold is; and a rule set's module, named in full as a string, as
      // the rule set indexes of fixings, frames and motors load each set when asked, issue #509: a bundler sees it as it
      // sees a static import. Any other import() could reach for anything; a type's import('./x.mjs') in a comment
      // loads nothing)
      for (const [, from] of src.replace(/^\s*(\*|\/\/).*$/gm, '').matchAll(/\bimport\(\s*([^)]*)\)/g))
        assert.ok(
          (PEERS.some((peer) => from === `'${peer}'`) && pj.peerDependencies?.[from.slice(1, -1)]) ||
            (/^'@rulecad\/rules\/[a-z0-9][\w.-]*\.mjs'$/.test(from) &&
              !from.includes('..') &&
              pj.dependencies?.['@rulecad/rules']),
          `${p}/${f} loads ${from} as it runs`,
        );
      // node: as a module name, not a property; asking whether there is a process at all (globalThis.process?.) is safe anywhere
      assert.ok(
        !reachesNode(src),
        `${p}/${f} reaches for Node, which a browser doesn't have:\n${nodeLines(src).join('\n')}`,
      );
    }
  });
