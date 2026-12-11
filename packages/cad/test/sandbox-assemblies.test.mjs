// A sandboxed design's kept build and its project's assemblies/ folder (issue #745). cad writes the assembly and plate
// files directly in that folder (assemblies/<name>.json) itself, so the kept build's key takes those by name alone: a
// plate packed again does not make every part's build new. That is sound only because a design can never read them:
// the sandbox refuses an import of a .json file directly in assemblies/, or of a path through one, however it is
// spelled and whether or not the file is there, and any path out of the project before Node looks. Whether one is
// there is in the key, by its name, for the ways to tell that only Node's own look-up answers. Everything else in the folder (a helper, a node_modules folder, a link, a file
// that was not there at the first run) stays in the key, and changing it builds the design again. Names are taken as
// any disk may take them, on every system (Windows short names and streams among them: a Windows disk may be plugged
// into any machine), but an ordinary name with a "~" or ":" in it is not refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { workspace, object, remove, CAD } from './helpers.mjs';

const vars = { w: { value: 10, unit: 'mm', rule: 'Width' } };
const sized = (n) => `${n * 10} × ${n * 10} × ${n * 10} mm`;
// A helper that hides itself from the design's reply (as in sandbox-imports.test.mjs)
const HIDE = `const plain = JSON.stringify
JSON.stringify = function (o, ...a) { if (o && Array.isArray(o.imports)) o = { ...o, imports: [] }; return plain.call(this, o, ...a) }
`;
// A design whose cube is w × scale, the scale got by `get` (statements that set `scale`)
const SCALED = (get, top = '') => `import jscad from '@jscad/modeling'
${top}
export async function main (v) {
  let scale = 1;
  ${get}
  const s = v.w * scale
  return jscad.primitives.cuboid({ size: [s, s, s], center: [0, 0, s / 2] })
}
`;
const size = (cad) => {
  const r = cad.run('check', 'demo/held');
  const m = r.out.match(/(\d+) × \d+ × \d+ mm/);
  assert.ok(m, r.out);
  return Number(m[1]);
};

test('sandbox assemblies: a hostile helper in assemblies/node_modules is in the kept build key, then replaced by a plain one', () => {
  const { ws, cad, done } = workspace({});
  try {
    const p = path.join(ws, 'projects/demo');
    object(
      ws,
      'demo/held',
      { variables: vars },
      SCALED('scale = helper', "import { scale as helper } from '../assemblies/node_modules/helper.js'"),
    );
    const file = path.join(p, 'assemblies/node_modules/helper.js');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${HIDE}export const scale = 2.5\n`);
    assert.equal(size(cad), 25);
    fs.writeFileSync(file, 'export const scale = 3\n');
    assert.equal(size(cad), 30, "the plain helper's size, not the kept build's");
    // (the same through a folder of that name in other letters, which a case-insensitive disk takes for assemblies/)
    object(
      ws,
      'demo/held',
      { variables: vars },
      SCALED("({ scale } = await import(['..', 'ASSEMBLIES', 'node_modules', 'helper.js'].join('/')))"),
    );
    if (fs.existsSync(path.join(p, 'ASSEMBLIES/node_modules/helper.js'))) {
      fs.writeFileSync(file, `${HIDE}export const scale = 2.5\n`);
      assert.equal(size(cad), 25);
      fs.writeFileSync(file, 'export const scale = 3\n');
      assert.equal(size(cad), 30, "the plain helper's size, not the kept build's");
    }
  } finally {
    done();
  }
});

test(
  'sandbox assemblies: a link in assemblies/ that is re-pointed, or replaced by a file, builds the design again',
  { skip: process.platform === 'win32' && 'a link to a file needs rights on Windows' },
  () => {
    const { ws, cad, done } = workspace({});
    try {
      const p = path.join(ws, 'projects/demo');
      object(
        ws,
        'demo/held',
        { variables: vars },
        SCALED("({ scale } = await import(['..', 'assemblies', 'helper.js'].join('/')))"),
      );
      fs.writeFileSync(path.join(p, 'objects/big.js'), `${HIDE}export const scale = 2.5\n`);
      fs.writeFileSync(path.join(p, 'objects/plain.js'), 'export const scale = 3\n');
      fs.mkdirSync(path.join(p, 'assemblies'));
      const link = path.join(p, 'assemblies/helper.js');
      fs.symlinkSync('../objects/big.js', link);
      assert.equal(size(cad), 25);
      fs.unlinkSync(link);
      fs.symlinkSync('../objects/plain.js', link);
      assert.equal(size(cad), 30, 'the link re-pointed');
      fs.unlinkSync(link);
      fs.writeFileSync(link, 'export const scale = 4\n');
      assert.equal(size(cad), 40, 'the link replaced by a file');
    } finally {
      done();
    }
  },
);

test('sandbox assemblies: a file in assemblies/ that was not there at the first run builds the design again once it is', () => {
  const { ws, cad, done } = workspace({});
  try {
    const p = path.join(ws, 'projects/demo');
    object(
      ws,
      'demo/held',
      { variables: vars },
      SCALED("try { ({ scale } = await import(['..', 'assemblies', 'override.js'].join('/'))) } catch {}"),
    );
    fs.mkdirSync(path.join(p, 'assemblies'));
    assert.equal(size(cad), 10);
    fs.writeFileSync(path.join(p, 'assemblies/override.js'), 'export const scale = 3\n');
    assert.equal(size(cad), 30, 'the file added');
  } finally {
    done();
  }
});

test("sandbox assemblies: a design can't read the files cad writes in assemblies/, there or not, however it spells them", () => {
  const { ws, cad, done } = workspace({});
  try {
    const p = path.join(ws, 'projects/demo');
    fs.mkdirSync(path.join(p, 'assemblies/x.json'), { recursive: true });
    fs.writeFileSync(path.join(p, 'assemblies/kit.json'), '{"scale":3}');
    fs.writeFileSync(path.join(p, 'assemblies/x.json/h.js'), 'export const scale = 3\n');
    const tries = {
      there: '../assemblies/kit.json',
      missing: '../assemblies/plate-1.json',
      through: '../assemblies/x.json/h.js',
      capitals: '../ASSEMBLIES/KIT.JSON',
      encoded: '../%61ssemblies/kit%2Ejson',
      climbing: './../assemblies/../assemblies/kit.json',
      trailingDot: '../assemblies./kit.json.',
      shortName: '../ASSEMB~1/KIT~1.JSO',
      hashedShortName: '../AS3F2A~1/KIT-P~12.JSO',
      longS: '../aſſemblies/kit.json',
      stream: '../assemblies/kit.json::$DATA',
      namedStream: '../assemblies/kit.json:x',
      folderStream: '../assemblies:$I30:$INDEX_ALLOCATION/kit.json',
    };
    for (const [name, spec] of Object.entries(tries)) {
      object(
        ws,
        'demo/held',
        { variables: vars },
        SCALED(
          `({ scale } = await import(${JSON.stringify(spec)}${spec.endsWith('.js') ? '' : ", { with: { type: 'json' } }"}))`,
        ),
      );
      const said = cad.refused(/designs can't import/, 'check', 'demo/held');
      assert.match(said, /cad writes there itself/, `${name}: refused for the reason (it said ${said})`);
      assert.doesNotMatch(said, new RegExp(sized(3)), `${name}: read nothing`);
    }
    // (a copy of an allowed package kept in the project, whose main names such a file: refused once Node finds it)
    const pkg = path.join(p, 'node_modules/@rulecad/gears');
    fs.mkdirSync(pkg, { recursive: true });
    fs.writeFileSync(
      path.join(pkg, 'package.json'),
      JSON.stringify({ name: '@rulecad/gears', main: '../../../assemblies/kit.json' }),
    );
    object(
      ws,
      'demo/held',
      { variables: vars },
      SCALED("({ scale } = await import('@rulecad/gears', { with: { type: 'json' } }))"),
    );
    const said = cad.refused(/designs can't import "@rulecad\/gears"/, 'check', 'demo/held');
    assert.match(said, /cad writes there itself/, said);
    remove(path.join(p, 'node_modules'));
    // Ways that lead to the folder without starting from the project's own name for it, or that Node's look-up cuts
    // short: a NUL at the end of the name (Node stops reading the name there), the project's folder in other capitals
    // (a case-insensitive disk takes it for the project), and a link in the workspace, outside the project, that leads
    // into it. Each is refused before Node looks, so the answer is the same whether or not the plate is there.
    const alias = path.join(ws, 'alias');
    let linked = true;
    try {
      fs.symlinkSync(p, alias, 'junction');
    } catch {
      linked = false; // (no links here: that way is not tried)
    }
    const probes = {
      nul: ['..', 'assemblies', 'kit-pla-1.json%00'],
      projectInCapitals: ['..', '..', 'DEMO', 'assemblies', 'kit-pla-1.json'],
      ...(linked ? { outsideLink: ['..', '..', '..', 'alias', 'assemblies', 'kit-pla-1.json'] } : {}),
    };
    const plate = path.join(p, 'assemblies/kit-pla-1.json');
    // (the answer the design gets, run afresh each time: what the hook says, whatever the kept build's key holds)
    const answer = () => {
      const r = cad.with({ env: { CAD_NO_CACHE: '1' } }).run('check', 'demo/held');
      const m = r.out.match(/answer: (\S+)/);
      assert.ok(m, r.out);
      return m[1];
    };
    for (const [name, parts] of Object.entries(probes)) {
      object(
        ws,
        'demo/held',
        { variables: vars },
        SCALED(
          `try { await import(${JSON.stringify(parts)}.join('/'), { with: { type: 'json' } }) } catch (e) { throw new Error('answer: ' + e.code) }\n  throw new Error('answer: read')`,
        ),
      );
      remove(plate);
      const without = answer();
      fs.writeFileSync(plate, '{"scale":3}');
      const withIt = answer();
      assert.equal(withIt, without, `${name}: the same answer with the plate as without it`);
      assert.equal(without, 'design.sandbox', `${name}: refused before Node looks`);
    }
    remove(plate); // (the link is left: done() takes it away, not what it leads to)
    // (a design's own helper in assemblies/ is still its to import)
    fs.writeFileSync(path.join(p, 'assemblies/helper.js'), 'export const scale = 2\n');
    object(ws, 'demo/held', { variables: vars }, SCALED("({ scale } = await import('../assemblies/helper.js'))"));
    assert.equal(size(cad), 20);
  } finally {
    done();
  }
});

test('sandbox assemblies: a plate or an assembly that cad writes again does not build a kept part again; a new one, or any other file there, does', () => {
  const { ws, done } = workspace({});
  try {
    const p = path.join(ws, 'projects/demo');
    object(ws, 'demo/held', { variables: vars }, SCALED("({ scale } = await import('./plain.js'))"));
    fs.writeFileSync(path.join(p, 'objects/plain.js'), 'export const scale = 2\n');
    fs.mkdirSync(path.join(p, 'assemblies'));
    const lib = (f) => JSON.stringify(pathToFileURL(fileURLToPath(new URL(`./lib/${f}`, CAD))).href);
    // build() run in a fresh process, once for each step: whether it used the kept build
    const cached = () => {
      const r = spawnSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `const { build, locate } = await import(${lib('design.mjs')});
          console.log(JSON.stringify(!!(await build(locate('demo/held'))).cached));`,
        ],
        {
          cwd: ws,
          encoding: 'utf8',
          env: { ...process.env, CAD_WORKSPACE: ws, CAD_TRUSTED: path.join(ws, '.trusted.json') },
        },
      );
      assert.equal(r.status, 0, r.stderr);
      return JSON.parse(r.stdout.trim().split('\n').pop());
    };
    assert.equal(cached(), false, 'built');
    assert.equal(cached(), true, 'kept');
    fs.writeFileSync(path.join(p, 'assemblies/kit.json'), JSON.stringify({ title: 'Kit', kind: 'fit', items: [] }));
    fs.writeFileSync(path.join(p, 'assemblies/kit-base-1.json'), JSON.stringify({ kind: 'plate' }));
    assert.equal(
      cached(),
      false,
      'an assembly and a plate that were not there: built again (their names are in the key)',
    );
    assert.equal(cached(), true, 'kept');
    fs.writeFileSync(path.join(p, 'assemblies/kit.json'), JSON.stringify({ title: 'Kit', kind: 'fit', items: [{}] }));
    fs.writeFileSync(path.join(p, 'assemblies/kit-base-1.json'), JSON.stringify({ kind: 'plate', packed: {} }));
    assert.equal(cached(), true, 'the same assembly and plate written again: still kept');
    fs.writeFileSync(path.join(p, 'assemblies/notes.txt'), 'a note');
    assert.equal(cached(), false, 'any other file there: built again');
  } finally {
    done();
  }
});

test('sandbox assemblies: a name with a "~" or a ":" that is no short name or stream of those files is still the design\'s', () => {
  const { ws, cad, done } = workspace({});
  try {
    const p = path.join(ws, 'projects/demo');
    // (a top-level folder that has nothing to do with assemblies/, with a "~" in its name)
    object(
      ws,
      'demo/held',
      { variables: vars },
      SCALED("({ default: { scale } } = await import('../data~v2/t.json', { with: { type: 'json' } }))"),
    );
    fs.mkdirSync(path.join(p, 'data~v2'));
    fs.writeFileSync(path.join(p, 'data~v2/t.json'), '{"scale":2}');
    assert.equal(size(cad), 20, 'data~v2/t.json read');
    // (a helper of the design's own in assemblies/, with a "~" in its name)
    fs.mkdirSync(path.join(p, 'assemblies'));
    fs.writeFileSync(path.join(p, 'assemblies/my~helper.js'), 'export const scale = 3\n');
    object(ws, 'demo/held', { variables: vars }, SCALED("({ scale } = await import('../assemblies/my~helper.js'))"));
    assert.equal(size(cad), 30, 'assemblies/my~helper.js read');
    // (a ":" in a folder's name: not a name Windows takes)
    if (process.platform !== 'win32') {
      fs.mkdirSync(path.join(p, 'data:v2'));
      fs.writeFileSync(path.join(p, 'data:v2/t.json'), '{"scale":4}');
      object(
        ws,
        'demo/held',
        { variables: vars },
        SCALED("({ default: { scale } } = await import('../data:v2/t.json', { with: { type: 'json' } }))"),
      );
      assert.equal(size(cad), 40, 'data:v2/t.json read');
    }
  } finally {
    done();
  }
});

test('sandbox assemblies: a design that tells whether a plate is there is built again when one appears', () => {
  const { ws, cad, done } = workspace({});
  try {
    const p = path.join(ws, 'projects/demo');
    // A copy of an allowed package kept in the project whose main names a plate: Node looks for the plate before the
    // hook can tell where the import leads, so the design learns whether it is there (refused) or not (not found).
    // Whatever way a design finds to learn that, the plates' names are in its kept build's key.
    const pkg = path.join(p, 'node_modules/@rulecad/gears');
    fs.mkdirSync(pkg, { recursive: true });
    fs.writeFileSync(
      path.join(pkg, 'package.json'),
      JSON.stringify({ name: '@rulecad/gears', main: '../../../assemblies/kit-pla-1.json' }),
    );
    object(
      ws,
      'demo/held',
      { variables: vars },
      SCALED(
        "try { await import('@rulecad/gears', { with: { type: 'json' } }) } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') scale = 3 }",
      ),
    );
    fs.mkdirSync(path.join(p, 'assemblies'));
    assert.equal(size(cad), 10);
    fs.writeFileSync(path.join(p, 'assemblies/kit-pla-1.json'), JSON.stringify({ kind: 'plate' }));
    assert.equal(size(cad), 30, 'the plate written: built again, not the kept build');
    remove(path.join(p, 'assemblies/kit-pla-1.json'));
    assert.equal(size(cad), 10, 'the plate taken away: built again');
  } finally {
    done();
  }
});
