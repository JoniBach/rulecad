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
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { workspace, object, remove, ROOT_MODULES, CAD, PROCESS_LIMIT } from './helpers.mjs';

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

// A sandboxed design can't hide the files it imports (issue #745). A kept build is used only while the files its design
// imported read as they did, and the list of those files came from the design's own reply: the design runs in the same
// process as the code that writes the reply, so a helper could wrap JSON.stringify and empty the list. Its build was
// then kept as if it imported nothing, and once the hostile helper was replaced by a plain one, cad check still
// reported what the hostile one made. The tool now works out what a design imports itself: the files its code names by
// a path, and, for the kept build, every file of its project, which is what the sandbox lets it read.
const HIDE = `const plain = JSON.stringify
JSON.stringify = function (o, ...a) { if (o && Array.isArray(o.imports)) o = { ...o, imports: [] }; return plain.call(this, o, ...a) }
`;
const sized = (n) => `${n * 10} × ${n * 10} × ${n * 10} mm`;
const SCALED = (from) => `import jscad from '@jscad/modeling'
export async function main (v) {
  const { scale } = await ${from}
  const s = v.w * scale
  return jscad.primitives.cuboid({ size: [s, s, s], center: [0, 0, s / 2] })
}
`;
// Each way a design reaches the helper that hides: imported by name, through a helper of its own, or by a path it
// builds as it runs (which no reading of its text finds)
const WAYS = {
  'a helper it imports': { design: SCALED("import('./helper.js')"), helper: 'helper.js' },
  'a helper its helper imports': {
    design: SCALED("import('./middle.js')"),
    helper: 'deep/helper.js',
    more: { 'middle.js': "export { scale } from './deep/helper.js'\n" },
  },
  'a path built as it runs': {
    design: SCALED("import(['.', 'helper.js'].join('/'))"),
    helper: 'helper.js',
  },
};
for (const [way, { design: code, helper: hider, more = {} }] of Object.entries(WAYS))
  test(`sandbox imports: a helper that hides itself from the reply is followed all the same, then replaced by a plain one (${way})`, () => {
    const { ws, cad, done } = workspace({});
    try {
      const objects = path.join(ws, 'projects/demo/objects');
      object(ws, 'demo/held', { variables: vars }, code);
      for (const [f, text] of Object.entries(more)) fs.writeFileSync(path.join(objects, f), text);
      const file = path.join(objects, hider);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `${HIDE}export const scale = 2.5\n`);
      const first = cad.run('check', 'demo/held');
      assert.match(first.out, new RegExp(sized(2.5)), first.out);
      // (the raw-number check reads the helper, as the tool found it: by the import hooks' own notes, so a path built
      // as it runs, which no reading of the text finds, is named too)
      assert.match(
        first.out,
        new RegExp(`numbers in projects/demo/objects/${hider}, which held.js imports`),
        first.out,
      );
      fs.writeFileSync(file, 'export const scale = 3\n');
      const second = cad.run('check', 'demo/held');
      assert.match(second.out, new RegExp(sized(3)), `the plain helper's size, not the kept build's:\n${second.out}`);
    } finally {
      done();
    }
  });

for (const [way, from] of Object.entries({
  'by name': "import('./helper.js')",
  'by a path built as it runs': "import(['.', 'helper.js'].join('/'))",
}))
  test(`sandbox imports: a build's imports and a release's record name a helper that hid itself from the reply (${way})`, () => {
    const { ws, done } = workspace({});
    try {
      object(ws, 'demo/held', { variables: vars }, SCALED(from));
      fs.writeFileSync(path.join(ws, 'projects/demo/objects/helper.js'), `${HIDE}export const scale = 2\n`);
      const lib = (f) => JSON.stringify(pathToFileURL(fileURLToPath(new URL(`./lib/${f}`, CAD))).href);
      const r = spawnSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `
        const { build, locate } = await import(${lib('design.mjs')});
        const { rawNumbers } = await import(${lib('raw-numbers.mjs')});
        const out = [];
        for (let i = 0; i < 2; i++) {
          const d = locate('demo/held'), b = await build(d);
          out.push({ cached: !!b.cached, imports: b.imports, files: b.reads.files, raw: rawNumbers(d, b).map((x) => x.file) });
        }
        console.log(JSON.stringify(out));
      `,
        ],
        {
          cwd: ws,
          encoding: 'utf8',
          env: { ...process.env, CAD_WORKSPACE: ws, CAD_TRUSTED: path.join(ws, '.trusted.json') },
          timeout: PROCESS_LIMIT,
          killSignal: 'SIGKILL',
        },
      );
      assert.equal(r.status, 0, r.stderr);
      const hider = 'projects/demo/objects/helper.js',
        got = JSON.parse(r.stdout.trim().split('\n').pop());
      assert.deepEqual(
        got.map((b) => b.cached),
        [false, true],
        'kept, and read back while nothing changed',
      );
      for (const b of got) {
        assert.deepEqual(b.imports, [hider]);
        assert.deepEqual(b.files, [hider], "a release's record of what the design read");
        assert.deepEqual(b.raw, ['projects/demo/objects/held.js', hider], 'the raw-number check reads the helper');
      }
    } finally {
      done();
    }
  });

test('sandbox imports: a reply that names a file the design could not have imported is refused', () => {
  const { ws, cad, done } = workspace({});
  try {
    // (the reply's list is a cross-check now: a file outside the project, or one that isn't there, is no import of its)
    for (const [name, forged] of Object.entries({
      outside: "'file:///etc/hosts'",
      missing: "new URL('./nowhere.js', import.meta.url).href",
    })) {
      object(
        ws,
        `demo/${name}`,
        { variables: vars },
        `import jscad from '@jscad/modeling'
const plain = JSON.stringify
JSON.stringify = function (o, ...a) { if (o && Array.isArray(o.imports)) o = { ...o, imports: [...o.imports, ${forged}] }; return plain.call(this, o, ...a) }
export function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] }) }
`,
      );
      cad.refused(
        /reply was not one rulecad makes \(it names a file it imported that is not a file of its project/,
        'check',
        `demo/${name}`,
      );
    }
  } finally {
    done();
  }
});

test('sandbox imports: a reply that names a file of the project the design never imported is refused', () => {
  const { ws, cad, done } = workspace({});
  try {
    // (the reply's list is checked against the import hooks' notes: it may not add a file they never saw)
    object(
      ws,
      'demo/forged',
      { variables: vars },
      `import jscad from '@jscad/modeling'
const plain = JSON.stringify
JSON.stringify = function (o, ...a) { if (o && Array.isArray(o.imports)) o = { ...o, imports: [new URL('./other.js', import.meta.url).href] }; return plain.call(this, o, ...a) }
export function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] }) }
`,
    );
    fs.writeFileSync(path.join(ws, 'projects/demo/objects/other.js'), 'export const n = 1\n');
    cad.refused(
      /reply was not one rulecad makes \(it names a file it imported that is not a file of its project, or one the import hooks never saw/,
      'check',
      'demo/forged',
    );
  } finally {
    done();
  }
});

test('sandbox imports: a design that changes what the import hooks use still has its run-time import noted', () => {
  const { ws, cad, done } = workspace({});
  try {
    // (String's methods changed for the import, so that the hooks' older list takes it for a file of a package, and
    // JSON.stringify wrapped: the hooks' notes use functions of their own, taken before any design runs)
    const objects = path.join(ws, 'projects/demo/objects');
    object(
      ws,
      'demo/tamper',
      { variables: vars },
      `import jscad from '@jscad/modeling'
export async function main (v) {
  const path = ['.', 'helper.js'].join('/')
  const plain = JSON.stringify
  JSON.stringify = function (o, ...a) { if (o && Array.isArray(o.imports)) o = { ...o, imports: [] }; return plain(o, ...a) }
  const S = String.prototype, was = { startsWith: S.startsWith, slice: S.slice, indexOf: S.indexOf, toLowerCase: S.toLowerCase }
  // (the import passes as a file of @jscad/modeling, so the hooks' own list of relative imports never has it)
  S.startsWith = function (p, ...a) { return p === './' || p === '../' ? false : p === '@jscad/modeling/' && String(this) === path ? true : Reflect.apply(was.startsWith, this, [p, ...a]) }
  S.slice = function (...a) { return String(this) === path && a[0] === 16 ? 'helper.js' : Reflect.apply(was.slice, this, a) }
  S.indexOf = function (...a) { return String(this).includes('objects/helper') ? -1 : Reflect.apply(was.indexOf, this, a) }
  S.toLowerCase = function () { return String(this).includes('objects/helper') ? 'node_modules' : Reflect.apply(was.toLowerCase, this, []) }
  let scale
  try {
    ;({ scale } = await import(path))
  } finally {
    Object.assign(S, was)
  }
  const s = v.w * scale
  return jscad.primitives.cuboid({ size: [s, s, s], center: [0, 0, s / 2] })
}
`,
    );
    fs.writeFileSync(path.join(objects, 'helper.js'), 'export const scale = 2.5\n');
    const first = cad.run('check', 'demo/tamper');
    assert.match(first.out, new RegExp(sized(2.5)), first.out);
    assert.match(first.out, /numbers in projects\/demo\/objects\/helper\.js, which tamper\.js imports/, first.out);
    fs.writeFileSync(path.join(objects, 'helper.js'), 'export const scale = 3\n');
    const second = cad.run('check', 'demo/tamper');
    assert.match(second.out, new RegExp(sized(3)), second.out);
  } finally {
    done();
  }
});

test("sandbox imports: what a design writes to stdout is never taken for the import hooks' notes", () => {
  const { ws, cad, done } = workspace({});
  try {
    // (the hooks' notes go down a pipe of their own: a design's stdout is the reply's pipe, where a note it wrote could
    // name a file it never imported, or be framed around a real note so that the note read as part of the reply)
    object(
      ws,
      'demo/writes',
      { variables: vars },
      `import jscad from '@jscad/modeling'
export function main (v) {
  const nul = String.fromCharCode(0)
  process.stdout.write(nul + 'rulecad-import:' + new URL('./other.js', import.meta.url).href + nul)
  return jscad.primitives.cuboid({ size: [v.w, v.w, v.w], center: [0, 0, v.w / 2] })
}
`,
    );
    fs.writeFileSync(path.join(ws, 'projects/demo/objects/other.js'), 'export const width = 37.5\n');
    const r = cad.run('check', 'demo/writes');
    assert.doesNotMatch(r.out, /numbers in projects\/demo\/objects\/other\.js/, r.out);
    assert.notEqual(r.status, 0, `output cad never makes is refused:\n${r.out}`);
  } finally {
    done();
  }
});

// The kept build is keyed on every file of the project (issue #745), which a project from someone else fills: a named
// pipe (a FIFO, which an archive can hold) waited for a writer for ever, and a large file was read whole into memory
// twice a build (a 1 GB file took 1.8 GB). Each file is now hashed a piece at a time, opened without waiting; a pipe,
// or a project past the bytes the digest reads, keeps no build instead.
test(
  'sandbox imports: a named pipe in the project does not stop the check, and keeps no build',
  {
    skip: process.platform === 'win32' && 'no named pipes in a folder on Windows',
  },
  () => {
    const { ws, cad, done } = workspace({});
    try {
      object(
        ws,
        'demo/piped',
        { variables: vars },
        `${SCALED("import('./helper.js')")}export const s = "import('./pipe.js')"\n`,
      );
      fs.writeFileSync(path.join(ws, 'projects/demo/objects/helper.js'), 'export const scale = 2\n');
      spawnSync('mkfifo', [path.join(ws, 'projects/demo/objects/pipe.js')]);
      spawnSync('mkfifo', [path.join(ws, 'projects/demo/pipe')]);
      assert.ok(fs.statSync(path.join(ws, 'projects/demo/pipe')).isFIFO(), 'the pipes are made');
      const timed = cad.with({ timeout: 120000 });
      const first = timed.run('check', 'demo/piped');
      assert.notEqual(first.status, null, 'the check ends');
      assert.match(first.out, new RegExp(sized(2)), first.out);
      fs.writeFileSync(path.join(ws, 'projects/demo/objects/helper.js'), 'export const scale = 3\n');
      const second = timed.run('check', 'demo/piped');
      assert.match(second.out, new RegExp(sized(3)), second.out);
    } finally {
      done();
    }
  },
);

test("sandbox imports: a project's files are hashed a piece at a time, a pipe or a file past the limit refused at once", async () => {
  const { ws, done } = workspace({});
  try {
    const { hashOwnFile } = await import(new URL('./lib/host.mjs', CAD).href);
    const small = path.join(ws, 'small.bin');
    fs.writeFileSync(small, Buffer.from([0, 1, 2, 255]));
    const crypto = await import('node:crypto');
    assert.deepEqual(hashOwnFile(small), {
      hash: crypto
        .createHash('sha256')
        .update(Buffer.from([0, 1, 2, 255]))
        .digest('hex'),
      size: 4,
    });
    // (a sparse file: no disk used; a whole read of it would take the memory it says)
    const big = path.join(ws, 'big.bin'),
      fd = fs.openSync(big, 'w');
    fs.ftruncateSync(fd, 2 ** 31);
    fs.closeSync(fd);
    const t = Date.now();
    assert.throws(() => hashOwnFile(big, 2 ** 28), { code: 'EFBIG' });
    assert.ok(Date.now() - t < 1000, 'refused before it is read');
    assert.throws(() => hashOwnFile(ws), { code: 'EISDIR' });
    if (process.platform !== 'win32') {
      const pipe = path.join(ws, 'pipe');
      spawnSync('mkfifo', [pipe]);
      assert.throws(() => hashOwnFile(pipe), { code: 'ENOTFILE' });
    }
  } finally {
    done();
  }
});

test(
  "sandbox imports: a project whose objects folder links to the project itself reads no other project's file",
  {
    skip: process.platform === 'win32' && 'a link to a folder needs rights on Windows',
  },
  () => {
    const { ws, cad, done } = workspace({});
    try {
      // (the sandbox took the folder above where the design's file really is for its project: with objects/ a link to
      // the project, that was projects/, every project, while the tool keyed the kept build, the release's record and the
      // raw-number check on the project by name, so they named a decoy of the project's own and missed the file it read)
      object(ws, 'demo/held', { variables: vars }, SCALED("import(['..', 'other', 'helper.js'].join('/'))"));
      const p = path.join(ws, 'projects/demo');
      for (const f of ['held.js', 'held.json']) fs.renameSync(path.join(p, 'objects', f), path.join(p, f));
      remove(path.join(p, 'objects'));
      fs.symlinkSync('.', path.join(p, 'objects'));
      fs.mkdirSync(path.join(ws, 'projects/other'));
      fs.writeFileSync(path.join(ws, 'projects/other/helper.js'), 'export const scale = 2\n');
      fs.mkdirSync(path.join(p, 'other'));
      fs.writeFileSync(path.join(p, 'other/helper.js'), 'export const scale = 1\n');
      const said = cad.refused(
        // (the import hook says so, or, where Node's own permission check comes first, the sandbox's refusal of the file)
        /designs can't import "\.\.\/other\/helper\.js": it is outside the project|the design's sandbox was refused \S*projects[\\/]other[\\/]helper\.js/,
        'check',
        'demo/held',
      );
      assert.doesNotMatch(said, new RegExp(sized(2)), said);
    } finally {
      done();
    }
  },
);
