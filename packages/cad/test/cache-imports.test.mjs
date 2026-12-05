// A kept build follows the files its design imports (issue #415). A design may import files of its own project: the
// starter template's lid.js imports ./box.js. The build cache's key held the design's own text but none of the files it
// imports, so after a helper was edited `cad check` and `cad export` served the part as it was before, from .cache/,
// until that was deleted by hand. A kept build now lists the files its design imported, with a hash of each, and is
// used only while each reads as it did; a design run in the tool's own process (a trusted workspace) is loaded afresh
// when a helper changes, where Node would otherwise keep the helper as first loaded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { workspace, object, CAD, remove } from './helpers.mjs';

const lib = (f) => JSON.stringify(pathToFileURL(fileURLToPath(new URL(`./lib/${f}`, CAD))).href);
const vars = { w: { value: 10, unit: 'mm', rule: 'Width' } };
// A design whose length comes from a helper, which takes it from another file in turn, and from a third file its main
// imports as it runs
function helped(ws) {
  object(
    ws,
    'demo/held',
    { variables: vars },
    `import jscad from '@jscad/modeling'
import { long } from './parts/helper.js'
export async function main (v) {
  const { pad } = await import('./parts/more.js')
  return jscad.primitives.cuboid({ size: [long + pad, v.w, v.w], center: [0, 0, v.w / 2] })
}
`,
  );
  const dir = path.join(ws, 'projects/demo/objects/parts');
  fs.mkdirSync(dir, { recursive: true });
  const helper = (n) =>
      fs.writeFileSync(
        path.join(dir, 'helper.js'),
        `import { extra } from './deep.js'\nexport const long = ${n} + extra\n`,
      ),
    deep = (n) => fs.writeFileSync(path.join(dir, 'deep.js'), `export const extra = ${n}\n`);
  helper(20);
  deep(0);
  fs.writeFileSync(path.join(dir, 'more.js'), 'export const pad = 0\n');
  return { helper, deep };
}

// Builds in one process, the files edited between them as `steps` says: each build's length, whether it was kept, and
// the files it says it imported
function builds(ws, steps, env = {}) {
  const r = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
      import fs from 'node:fs';
      const { build, locate } = await import(${lib('design.mjs')});
      const steps = ${JSON.stringify(steps)}, out = [];
      for (const s of steps) {
        for (const [f, text] of Object.entries(s)) fs.writeFileSync(f, text);
        const b = await build(locate('demo/held'));
        const xs = b.triangles.flat().map((p) => p[0]);
        out.push({ long: Math.round(Math.max(...xs) - Math.min(...xs)), cached: !!b.cached, imports: b.imports });
      }
      console.log(JSON.stringify(out));
    `,
    ],
    {
      cwd: ws,
      encoding: 'utf8',
      env: { ...process.env, CAD_WORKSPACE: ws, CAD_TRUSTED: path.join(ws, '.trusted.json'), ...env },
    },
  );
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim().split('\n').pop());
}

for (const [name, env] of [
  ['in the sandbox', {}],
  ["in the tool's own process (a trusted workspace)", { CAD_TRUST: '1' }],
]) {
  test(`cache imports: an edit to a file the design imports, or to one that file imports, rebuilds it (${name})`, () => {
    const { ws, done } = workspace();
    try {
      helped(ws);
      const dir = path.join(ws, 'projects/demo/objects/parts'),
        helper = path.join(dir, 'helper.js'),
        deep = path.join(dir, 'deep.js'),
        more = path.join(dir, 'more.js');
      const got = builds(
        ws,
        [
          {},
          {}, // nothing changed: kept
          { [helper]: "import { extra } from './deep.js'\nexport const long = 50 + extra\n" },
          { [deep]: 'export const extra = 5\n' },
          {}, // kept again, as it now is
          { [more]: 'export const pad = 3\n' },
        ],
        env,
      );
      const imports = ['deep.js', 'helper.js', 'more.js'].map((f) => `projects/demo/objects/parts/${f}`);
      assert.deepEqual(got, [
        { long: 20, cached: false, imports },
        { long: 20, cached: true, imports },
        { long: 50, cached: false, imports },
        { long: 55, cached: false, imports },
        { long: 55, cached: true, imports },
        { long: 58, cached: false, imports },
      ]);
    } finally {
      done();
    }
  });
}

test('cache imports: cad check and cad export of the starter lid follow an edit to box.js, which it imports', () => {
  const { ws, cad, done } = workspace();
  try {
    const template = fileURLToPath(new URL('../create-rulecad/template/', CAD));
    fs.cpSync(path.join(template, 'projects'), path.join(ws, 'projects'), { recursive: true });
    fs.copyFileSync(path.join(template, 'cad.config.json'), path.join(ws, 'cad.config.json'));
    const area = () => cad.findings('check', 'home/lid', '--json').find((f) => f.code === 'print.base').values.area;
    const exported = () => {
      cad('export', 'home/lid');
      const dir = path.join(ws, 'exports/home'),
        f = fs.readdirSync(dir).find((n) => n.startsWith('lid@') && n.endsWith('.3mf'));
      return fs.readFileSync(path.join(dir, f));
    };
    const before = area(),
      file = exported();
    // two screws, not four: the lid has two holes fewer, so more of it lies on the bed
    const box = path.join(ws, 'projects/home/objects/box.js');
    fs.writeFileSync(
      box,
      fs.readFileSync(box, 'utf8').replace('[[-1, -1], [1, -1], [1, 1], [-1, 1]]', '[[-1, -1], [1, 1]]'),
    );
    const after = area();
    assert.ok(after > before, `the lid's area on the bed grew with two holes fewer (${before} mm², then ${after} mm²)`);
    assert.equal(
      after,
      cad
        .with({ env: { CAD_NO_CACHE: '1' } })
        .findings('check', 'home/lid', '--json')
        .find((f) => f.code === 'print.base').values.area,
    );
    assert.ok(!exported().equals(file), 'the export is of the lid as box.js now makes it');
  } finally {
    done();
  }
});

test('cache imports: a file from outside the workspace is never followed, so its build is not kept, nor one a cloned .cache lists', () => {
  const { ws, done } = workspace();
  const outside = fs.mkdtempSync(path.join(path.dirname(ws), 'rulecad-outside-'));
  try {
    helped(ws);
    const far = path.join(outside, 'far.js');
    fs.writeFileSync(far, 'export const far = 0\n');
    const script = (body) =>
      spawnSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `
          import fs from 'node:fs';
          import path from 'node:path';
          const { build, locate } = await import(${lib('design.mjs')});
          const out = [];
          ${body}
          console.log(JSON.stringify(out));
        `,
        ],
        {
          cwd: ws,
          encoding: 'utf8',
          env: { ...process.env, CAD_WORKSPACE: ws, CAD_TRUSTED: path.join(ws, '.trusted.json'), CAD_TRUST: '1' },
        },
      );
    const run = (body) => {
      const r = script(body);
      assert.equal(r.status, 0, r.stderr);
      return JSON.parse(r.stdout.trim().split('\n').pop());
    };
    // a kept build whose list a cloned .cache has added a file outside the workspace to (with that file's true hash):
    // the file is not read, and the build is made afresh. (Vouched for with the user's own key, as if whoever planted
    // it had the key, cache-file.mjs: so it is the list that is refused, not the file as a whole.)
    const kept = path.join(ws, '.cache/builds');
    assert.deepEqual(
      run(`
        const { sealKept, openKept } = await import(${lib('cache-file.mjs')});
        out.push(!!(await build(locate('demo/held'))).cached);
        for (const f of fs.readdirSync(${JSON.stringify(kept)})) {
          const p = path.join(${JSON.stringify(kept)}, f), name = '.cache/builds/' + f;
          const j = JSON.parse(openKept(name, fs.readFileSync(p, 'utf8')));
          j.imports[path.relative(${JSON.stringify(ws)}, ${JSON.stringify(far)}).split(path.sep).join('/')] =
            (await import('node:crypto')).createHash('sha256').update(fs.readFileSync(${JSON.stringify(far)})).digest('hex');
          fs.writeFileSync(p, sealKept(name, JSON.stringify(j)));
        }
        out.push(!!(await build(locate('demo/held'))).cached);
      `),
      [false, false],
    );
    // a trusted design that imports a file outside the workspace: built afresh each time, never kept
    const held = path.join(ws, 'projects/demo/objects/held.js');
    fs.writeFileSync(held, `import ${JSON.stringify(pathToFileURL(far).href)}\n${fs.readFileSync(held, 'utf8')}`);
    assert.deepEqual(run(`for (let i = 0; i < 2; i++) out.push(!!(await build(locate('demo/held'))).cached);`), [
      false,
      false,
    ]);
  } finally {
    remove(outside);
    done();
  }
});

test('cache imports: a reply from the sandbox may list only files of its project, and only as a list of names', async () => {
  const { checkReply } = await import(new URL('./lib/sandbox.mjs', CAD));
  assert.equal(checkReply({ parts: [], read: [], imports: ['file:///p/objects/box.js'] }), null);
  assert.match(checkReply({ parts: [], read: [], imports: 'file:///etc/passwd' }), /imported/);
  assert.match(checkReply({ parts: [], read: [], imports: [7] }), /imported/);
});
