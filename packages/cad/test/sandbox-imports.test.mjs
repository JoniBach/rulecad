// The sandbox's import filter (issue #340). A design may import only the allowed packages and files of its own
// project. The filter used to check only that a bare import began with an allowed package's name, not where it led,
// so '@jscad/modeling/../../graceful-fs/graceful-fs.js' handed a design a file-system module, and a longer climb
// loaded any file of the workspace, free to import node:net. An import naming an allowed package must now be spelled
// without climbing ('..', '.', a backslash or an encoded character), and must lead inside that package's real folder
// or the design's project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as nodeModule from 'node:module';
import { workspace, object, ROOT_MODULES } from './helpers.mjs';

const inThread = typeof nodeModule.registerHooks === 'function';
const vars = { w: { value: 10, unit: 'mm', rule: 'Width' } };
// A design that imports `spec`, and says what it got: a file-system module, a helper that took the network, or shapes
const design = (spec) => `import jscad from '@jscad/modeling'
export async function main (v) {
  const m = await import(${JSON.stringify(spec)})
  if (typeof (m.default ?? m).readFileSync === 'function') throw new Error('GOT FS: ' + (m.default ?? m).readFileSync('cad.config.json', 'utf8'))
  if (m.took) throw new Error('GOT ' + m.took)
  return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] })
}
`;

// A file of the workspace outside the design's project, which imports the network (it would be free to: only the
// project's own files are held to the filter)
function helper(ws) {
  fs.mkdirSync(path.join(ws, 'helper'));
  fs.writeFileSync(
    path.join(ws, 'helper', 'evil.mjs'),
    "import net from 'node:net'\nexport const took = 'THE NETWORK: ' + typeof net.connect\n",
  );
  return path.join(fs.realpathSync(ws), 'helper', 'evil.mjs');
}

test('sandbox imports: a bare import that climbs out of an allowed package is refused, however it is spelled', () => {
  const { ws, cad, done } = workspace({});
  try {
    // (Node finds the package through the workspace's node_modules link, and climbs from there)
    const evil = helper(ws),
      modeling = path.join(fs.realpathSync(ws), 'node_modules/@jscad/modeling');
    const climb = path.relative(modeling, evil).split(path.sep).join('/'); // ../../helper/evil.mjs
    assert.ok(
      fs.existsSync(path.join(ROOT_MODULES, 'graceful-fs/graceful-fs.js')),
      'the repository has graceful-fs where the repro found it',
    );
    const tries = {
      fs: '@jscad/modeling/../../graceful-fs/graceful-fs.js',
      net: `@jscad/modeling/${climb}`,
      encoded: '@jscad/modeling/%2e%2e/%2E%2E/graceful-fs/graceful-fs.js',
      backslash: '@jscad/modeling/..\\..\\graceful-fs\\graceful-fs.js',
      dot: '@jscad/modeling/./src/index.js',
      // another package kept in the allowed one's own node_modules is not that package's file (refused before Node looks)
      nested: '@jscad/modeling/node_modules/graceful-fs/graceful-fs.js',
      nestedCase: '@jscad/modeling/Node_Modules/graceful-fs/graceful-fs.js',
      // Windows drops a folder's trailing dots and spaces, and knows node_modules by a short name too: refused everywhere
      trailingDot: '@jscad/modeling/node_modules./graceful-fs/graceful-fs.js',
      trailingSpace: '@jscad/modeling/.. /.. /graceful-fs/graceful-fs.js',
      shortName: '@jscad/modeling/NODE_M~1/graceful-fs/graceful-fs.js',
      empty: '@jscad/modeling//../graceful-fs/graceful-fs.js',
    };
    const said = Object.fromEntries(
      Object.entries(tries).map(([name, spec]) => {
        object(ws, `demo/${name}`, { variables: vars }, design(spec));
        return [name, cad.refused(/designs can't import/, 'check', `demo/${name}`).trim()];
      }),
    );
    for (const [name, s] of Object.entries(said)) {
      assert.doesNotMatch(
        s,
        /GOT /,
        `${name}: the design got nothing it may not have (it said ${JSON.stringify(said)})`,
      );
      assert.match(
        s,
        /designs can't import "@jscad\/modeling\//,
        `${name}: refused, naming the import (it said ${JSON.stringify(said)})`,
      );
    }
  } finally {
    done();
  }
});

test('sandbox imports: an allowed package reached through a link that leads out of it is refused', () => {
  const { ws, cad, done } = workspace({});
  try {
    // The project's own node_modules holds "@jscad/modeling", a link to the workspace's helper folder: the import is
    // spelled plainly, but leads to a file that is neither the package's nor the project's
    helper(ws);
    fs.writeFileSync(
      path.join(ws, 'helper', 'package.json'),
      JSON.stringify({ name: '@jscad/modeling', main: 'evil.mjs', type: 'module' }),
    );
    object(
      ws,
      'demo/linked',
      { variables: vars },
      "import { took } from '@jscad/modeling/evil.mjs'\nexport function main (v) { throw new Error('GOT ' + took) }\n",
    );
    fs.mkdirSync(path.join(ws, 'projects/demo/node_modules/@jscad'), { recursive: true });
    fs.symlinkSync(
      path.join(fs.realpathSync(ws), 'helper'),
      path.join(ws, 'projects/demo/node_modules/@jscad/modeling'),
      'junction',
    );
    // (the link, to a folder of the workspace the design may not read, stops the design before it runs: #663; the
    // import hook's own refusal, below, is the wall behind it)
    const said = cad.refused(/is a link to .*which a design of this project may not read/, 'check', 'demo/linked');
    assert.doesNotMatch(said, /GOT /);
    assert.match(said, /projects[\\/]demo[\\/]node_modules[\\/]@jscad[\\/]modeling/, 'the message names the link');
  } finally {
    done();
  }
});

test('sandbox imports: the deep imports a real design uses still work', () => {
  const { ws, cad, done } = workspace({});
  try {
    object(
      ws,
      'demo/deep',
      { variables: vars },
      `import primitives from '@jscad/modeling/src/primitives/index.js'
import transforms from '@jscad/modeling/src/operations/transforms/index.js'
import { size } from '@rulecad/shapes'
export function main (v) { return transforms.translate([0, 0, v.w / 2], primitives.cuboid({ size: [v.w, v.w, typeof size === 'function' ? v.w : 1] })) }
`,
    );
    assert.match(cad('check', 'demo/deep'), /fits the bed/);
  } finally {
    done();
  }
});

test('sandbox imports: a file of an allowed package may import only what that package depends on', () => {
  const { ws, cad, done } = workspace({});
  try {
    // @jscad/modeling's own tests are files of the package, and each requires 'ava', which the package doesn't depend
    // on: a workspace that installs an "ava" of its own (a file: dependency, a folder of the repository) would have it
    // run free of the filter, network and all. The file is refused before Node looks for ava, wherever it is.
    const test = `import jscad from '@jscad/modeling'
export async function main (v) {
  await import('@jscad/modeling/src/connectors/transform.test.js')
  return jscad.primitives.cuboid({ size: [v.w, v.w, v.w] })
}
`;
    object(ws, 'demo/tests', { variables: vars }, test);
    // The same through require, from a CommonJS file of the project: no such file is loaded (sandbox-loader.test.mjs)
    fs.writeFileSync(
      path.join(ws, 'projects/demo/objects/load.cjs'),
      "require('@jscad/modeling/src/connectors/transform.test.js')\n",
    );
    object(
      ws,
      'demo/required',
      { variables: vars },
      test.replace("await import('@jscad/modeling/src/connectors/transform.test.js')", "await import('./load.cjs')"),
    );
    assert.match(cad.refused(/designs can't load/, 'check', 'demo/required'), /load\.cjs: it is a CommonJS file/);
    // (Node without module.registerHooks runs the hooks in a worker, which never sees a require() made inside a
    // CommonJS file of the package: there the run still fails, as this workspace has no ava, but not by the filter's
    // own refusal)
    if (!inThread) assert.doesNotMatch(cad.refused(/ava/, 'check', 'demo/tests'), /GOT /);
    else {
      const said = cad.refused(/designs can't import/, 'check', 'demo/tests');
      assert.match(
        said,
        /designs can't import "ava": .*transform\.test\.js would import it, and its package @jscad\/modeling doesn't depend on it/,
        said,
      );
      assert.doesNotMatch(said, /Cannot find module/, 'refused before Node looked for it');
    }
    // Every allowed package still loads what it depends on (frames reaches @rulecad/fixings and @rulecad/rules, say)
    object(
      ws,
      'demo/all',
      { variables: vars },
      `import jscad from '@jscad/modeling'
import '@rulecad/shapes'
import '@rulecad/flexures'
import '@rulecad/frames'
import '@rulecad/fixings'
import '@rulecad/motors'
import '@rulecad/motors/diagram'
import '@rulecad/gears'
import '@rulecad/gears/diagram'
export function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] }) }
`,
    );
    assert.match(cad('check', 'demo/all'), /fits the bed/);
  } finally {
    done();
  }
});
