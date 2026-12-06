// Seeded defects for an object's own check and the workspace commands (issue #390): a variable with no rule, an object
// with no name, a variable whose units do not agree, a design that names a variable it lacks or exports no main, a
// measured model with no source, coupons copied in twice, plates and a kit of nothing, a kit of a design that fails its
// check, and a released version read through a link. Each gives its code at warn or as a refusal; the same thing made
// right passes. Two refusals of cad kit no command line reaches (a build with no order, pictures with nothing to draw
// them) are held at the library itself. scripts/check-codes.mjs lists every finding code cad gives that still has no
// such case. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { workspace, object, write, remove, BOX, CAD } from './helpers.mjs';

// A run that must be refused, and its error as --json prints it ({ code, message })
const refused = (r) => {
  assert.notEqual(r.status, 0, `a run that should be refused went through:\n${r.out}`);
  assert.ok(r.json?.error, `the refusal printed no error:\n${r.out}`);
  return r.json.error;
};
const v = (rule, value = 10, unit = 'mm') => ({ value, unit, ...(rule ? { rule } : {}) });
// The block of the helpers, named, each variable with its rule, and more variables (or fields) over them
const block = (ws, more = {}, js = BOX) =>
  object(
    ws,
    'demo/block',
    {
      name: 'block',
      title: 'Block',
      ...more,
      variables: { w: v('Width'), d: v('Depth'), h: v('Height'), ...more.variables },
    },
    js,
  );

test("an object's check warns of a variable with no rule, an object with no name and units that do not agree; the design made right passes", () => {
  const { ws, cad, done } = workspace();
  try {
    block(ws);
    const clean = cad.findings('check', 'demo/block', '--json').filter((x) => x.level === 'warn' || x.level === 'fail');
    assert.deepEqual(
      clean.map((x) => x.code).filter((c) => ['var.no-rule', 'object.no-name', 'units'].includes(c)),
      [],
      JSON.stringify(clean),
    );
    // a width with no rule, no name (left out of the file), and an angle given a length
    object(
      ws,
      'demo/block',
      {
        name: undefined,
        title: 'Block',
        variables: { w: v(), d: v('Depth'), h: v('Height'), a: { value: 'w', unit: 'deg', rule: 'A turn' } },
      },
      BOX,
    );
    const f = cad.findings('check', 'demo/block', '--json');
    const of = (code) => f.find((x) => x.code === code);
    assert.equal(of('var.no-rule')?.level, 'warn', JSON.stringify(f));
    assert.deepEqual(of('var.no-rule').refs.variables, ['w']);
    assert.equal(of('object.no-name')?.level, 'warn');
    const units = f.find((x) => x.code === 'units');
    assert.equal(units?.level, 'warn');
    assert.equal(units.refs.variable, 'a');
  } finally {
    done();
  }
});

test('a design that reads a variable it does not have, or exports no main, is refused by its code', () => {
  const { ws, cad, done } = workspace();
  try {
    block(ws, {}, BOX.replace('v.h / 2', 'v.nope / 2'));
    let e = refused(cad.run('check', 'demo/block', '--json'));
    assert.equal(e.code, 'design.unknown');
    block(ws, {}, BOX.replace('export function main', 'function main'));
    e = refused(cad.run('check', 'demo/block', '--json'));
    assert.equal(e.code, 'design.main');
    block(ws);
    cad('check', 'demo/block');
  } finally {
    done();
  }
});

test('cad measure refuses rules with no source, cad coupons a second copy, cad plates and cad kit an assembly of nothing, and cad kit one whose check fails', () => {
  const { ws, cad, done } = workspace();
  try {
    fs.writeFileSync(path.join(ws, 'thing.stl'), 'solid thing\nendsolid thing\n');
    let e = refused(cad.run('measure', 'thing.stl', '--rules', 'thing', '--json'));
    assert.equal(e.code, 'measure.source');
    assert.equal(fs.existsSync(path.join(ws, 'rules', 'thing.json')), false);

    cad('coupons');
    e = refused(cad.run('coupons', '--json'));
    assert.equal(e.code, 'coupons.exists');

    cad('new', 'home/empty', '--assembly');
    e = refused(cad.run('plates', 'home/empty', '--json'));
    assert.equal(e.code, 'plates.empty');
    e = refused(cad.run('kit', 'home/empty', '--json'));
    assert.equal(e.code, 'kit.empty');

    // two blocks in one place: the check fails, so no kit; moved apart, the kit is written
    block(ws);
    const pair = (at) =>
      write(ws, 'projects/demo/assemblies/pair.json', {
        title: 'Pair',
        kind: 'fit',
        items: [
          { id: 'a', object: 'block' },
          { id: 'b', object: 'block', at },
        ],
      });
    pair([2, 0, 0]);
    e = refused(cad.run('kit', 'demo/pair', '--json'));
    assert.equal(e.code, 'kit.check');
    assert.equal(fs.existsSync(path.join(ws, 'exports', 'demo', 'pair-kit')), false);
    pair([30, 0, 0]);
    cad('kit', 'demo/pair');
  } finally {
    done();
  }
});

test('cad kit refuses, at the library, a build with no order and pictures with nothing to draw them', async () => {
  const { ws, done } = workspace();
  const was = process.cwd();
  try {
    block(ws);
    // a block shut in a box: nothing reaches it, so no order builds it
    object(
      ws,
      'demo/shell',
      { name: 'shell', title: 'Shell', variables: { w: v('Width', 40), d: v('Depth', 40), h: v('Height', 40) } },
      `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
const { subtract } = jscad.booleans
export function main (v) { return subtract(cuboid({ size: [v.w, v.d, v.h], center: [0, 0, v.h / 2] }), cuboid({ size: [v.w - 10, v.d - 10, v.h - 10], center: [0, 0, v.h / 2] })) }
`,
    );
    write(ws, 'projects/demo/assemblies/sealed.json', {
      title: 'Sealed',
      kind: 'fit',
      items: [
        { id: 'shell', object: 'shell' },
        { id: 'loose', object: 'block', at: [0, 0, 10] },
      ],
      fits: [{ a: 'loose', b: 'shell', fastens: true, min: 0 }],
    });
    write(ws, 'projects/demo/assemblies/one.json', {
      title: 'One',
      kind: 'fit',
      items: [{ id: 'a', object: 'block' }],
    });
    process.chdir(ws); // (the workspace is the folder cad runs in)
    const { buildAssembly } = await import(new URL('./lib/assembly.mjs', CAD).href);
    const { writeKit } = await import(new URL('./lib/kit.mjs', CAD).href);
    await assert.rejects(writeKit(await buildAssembly('demo/sealed'), []), { code: 'kit.order' });
    const one = await buildAssembly('demo/one');
    await assert.rejects(writeKit(one, [], { pictures: true }), { code: 'kit.pictures' });
    assert.ok((await writeKit(one, [])).files.length, 'the kit of one block, without pictures');
  } finally {
    process.chdir(was);
    done();
  }
});

test('a released version read through a link in .versions/ is refused by its code', () => {
  const { ws, cad, done } = workspace();
  const elsewhere = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-elsewhere-')));
  try {
    block(ws, { version: '0.1.0' });
    fs.writeFileSync(path.join(ws, 'projects/demo/project.json'), JSON.stringify({ name: 'demo', objects: ['block'] }));
    fs.writeFileSync(path.join(ws, '.gitignore'), 'node_modules\n.cache\n.versions\n.trusted.json\n');
    const git = (...a) => execFileSync('git', a, { cwd: ws, encoding: 'utf8', stdio: 'pipe' }).trim();
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'test@example.com');
    git('config', 'user.name', 'Test');
    git('config', 'commit.gpgsign', 'false');
    git('config', 'tag.gpgsign', 'false');
    git('add', '-A');
    git('commit', '-q', '-m', 'The block');
    git('tag', '-a', 'demo/block@0.1.0', '-m', 'first: The block');
    fs.symlinkSync(elsewhere, path.join(ws, '.versions'), process.platform === 'win32' ? 'junction' : 'dir');
    const e = refused(cad.run('values', 'demo/block@0.1.0', '--json'));
    assert.equal(e.code, 'versions.link');
    assert.deepEqual(fs.readdirSync(elsewhere), [], 'nothing written through the link');
    fs.unlinkSync(path.join(ws, '.versions'));
    assert.match(cad('values', 'demo/block@0.1.0'), /w +10 mm/);
  } finally {
    done();
    remove(elsewhere);
  }
});
