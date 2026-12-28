// cad remove of an object's variable is refused while an assembly's expression or pose, or another object, still reads
// it, naming each place (issue #866). Before, only the object itself and the items that set the variable were looked
// at, so the edit went through and the next cad check failed. In code only `v.<name>` in the object's own .js was seen, not
// a variable read in a file it imports, unpacked into a name of its own, or read from a copy (issue #1000; the forms of
// code one by one are in variable-reads.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, object, write, testDesign } from './helpers.mjs';

const mm = (value, rule) => ({ value, unit: 'mm', rule }),
  POST = testDesign('envelope-post');

// A post whose variable `lift` nothing reads yet, in a project beside a plain one
function posts() {
  const w = workspace();
  object(w.ws, 'home/far-post', { variables: { w: mm(10, 'Wide'), h: mm(20, 'High'), lift: mm(5, 'A lift') } }, POST);
  object(w.ws, 'home/plain', { variables: { w: mm(10, 'Wide'), h: mm(20, 'High'), lift: mm(1, 'Its own') } }, POST);
  const file = path.join(w.ws, 'projects/home/objects/far-post.json'),
    before = fs.readFileSync(file, 'utf8');
  return {
    ...w,
    assembly: (name, a) => write(w.ws, `projects/home/assemblies/${name}.json`, { title: name, ...a }),
    // the readers a refusal names, the file left as it was
    readers: (as = before) => {
      const r = w.cad.run('remove', 'home/far-post', 'lift', '--json');
      assert.equal(r.json?.error?.code, 'var.referenced', r.out);
      assert.equal(fs.readFileSync(file, 'utf8'), as, 'nothing written');
      return r.json.error.refs;
    },
    goes: () => assert.match(w.cad('remove', 'home/far-post', 'lift', '--dry-run'), /lift/),
  };
}

test("a variable an assembly expression, a pose, an item's from, a task or a gait reads stays, each place named", () => {
  const { assembly, readers, done } = posts();
  try {
    assembly('pair', {
      uses: ['28byj48'],
      items: [
        { id: 'a', object: 'far-post' },
        { id: 'b-1', object: 'far-post:tall', at: [0, 0, '28byj48.shaft_diameter + a.lift * 2'] },
        { id: 'row', object: 'far-post', repeat: { x: { count: 2, step: 'b-1.lift' } } },
        { id: 'c', object: 'plain', from: { h: 'row-1.lift + 1' }, at: ['c.lift', 0, 0] }, // (plain's own lift)
      ],
      joints: [{ id: 'slide', type: 'prismatic', parent: 'a.top', child: 'c.foot', errors: { play: 'a.lift / 100' } }],
      loads: [{ item: 'a', mass: '1 / (a.lift - a.lift)' }],
      poses: { up: { slide: 'a.lift' }, bent: { 'a.lift': 6 } },
      task: { tool: 'a.lift', region: { x: [0, 'a.lift'] }, payload: 'a.lift / 10' }, // (the tool is an anchor)
      gait: { legs: ['a.lift'], pattern: 'crawl', stride: 'a.lift', lift: 1, period: 1, height: 1, mass: 1 },
    });
    // the pair as an item of another assembly
    assembly('nested', { items: [{ id: 'm', assembly: 'pair' }], gravity: [0, 0, '0 - m.a.lift'] });
    assert.deepEqual(
      new Set(readers()),
      new Set([
        'pose bent of home/pair sets a.lift',
        'items.1.at.2 of home/pair reads a.lift',
        'items.2.repeat.x.step of home/pair reads b-1.lift',
        'items.3.from.h of home/pair reads row-1.lift',
        'joints.0.errors.play of home/pair reads a.lift',
        'loads.0.mass of home/pair reads a.lift',
        'poses.up.slide of home/pair reads a.lift',
        'task.region.x.1 of home/pair reads a.lift',
        'task.payload of home/pair reads a.lift',
        'gait.stride of home/pair reads a.lift',
        'gravity.2 of home/nested reads m.a.lift',
      ]),
    );
  } finally {
    done();
  }
});

test('a variable another object reads, of this project or another, in an expression or its .js, stays', () => {
  const { ws, readers, done } = posts();
  try {
    const reads = (ref, variables, js = POST, uses = 'home/far-post@^0.1.0') =>
      object(
        ws,
        ref,
        { uses: ['28byj48', uses], variables: { w: mm(10, 'Wide'), h: mm(20, 'High'), ...variables } },
        js,
      );
    reads('home/lid', { gap: mm('far-post.lift + 28byj48.shaft_diameter', 'Over the post') });
    reads('shop/cap', { gap: mm('far_post.lift / 2', 'Half of it') });
    reads('shop/ring', {}, POST.replace('v.h / 2', "v['far-post'].lift / 2"));
    reads('shop/other', { gap: mm('far-post.w', 'Another variable'), lift: mm(2, 'Its own') });
    reads('shop/pinned', { gap: mm('far-post.lift', 'As released') }, POST, 'home/far-post@0.1.0');
    assert.deepEqual(readers(), [
      'variables.gap of home/lid reads far-post.lift',
      'variables.gap of shop/cap reads far-post.lift',
      'shop/ring.js reads v.far-post.lift on line 2',
    ]);
  } finally {
    done();
  }
});

test('a variable read by nothing still goes: one like it of another item, an anchor of its name and a pinned release are no readers', () => {
  const { ws, assembly, goes, done } = posts();
  try {
    write(ws, 'projects/.DS_Store', 'not a project');
    // an object that uses this one, and reads the lift of another whose name only ends the same
    const vars = { w: mm(10, 'Wide'), h: mm(20, 'High') };
    object(ws, 'home/my-far-post', { variables: { ...vars, lift: mm(3, 'Its own') } }, POST);
    const gap = mm('my-far-post.lift + far-post.w', 'Two posts');
    object(ws, 'home/both', { uses: ['home/far-post', 'home/my-far-post'], variables: { ...vars, gap } }, POST);
    assembly('pair', {
      items: [
        { id: 'a', object: 'far-post', at: [0, 0, 'b.lift + a.h'] },
        { id: 'b', object: 'plain' },
        { id: 'old', object: 'far-post@0.1.0', at: [0, 0, 'old.lift'], set: { lift: 6 } },
      ],
      fits: [{ a: 'a.lift', b: 'b.body', note: 'as wide as a.lift says' }],
    });
    goes();
  } finally {
    done();
  }
});

test("an object's own anchors and analysis hold its variable", () => {
  const { ws, readers, done } = posts();
  try {
    const file = path.join(ws, 'projects/home/objects/far-post.json'),
      o = JSON.parse(fs.readFileSync(file, 'utf8'));
    o.anchors = { top: { at: [0, 0, 'h + lift'] } };
    o.analysis = [{ problem: 'push', cell: 'lift / 5' }];
    const text = JSON.stringify(o);
    fs.writeFileSync(file, text);
    assert.deepEqual(readers(text), ['its anchors.top.at.2 reads lift', 'its analysis.0.cell reads lift']);
  } finally {
    done();
  }
});

test("a repeat that gives each copy the variable, and a motor's or a bought part's own figure that reads it, hold it", () => {
  const { assembly, readers, done } = posts();
  try {
    assembly('one', { items: [{ id: 'cap', object: 'far-post' }] });
    assembly('keys', {
      items: [
        { id: 'k', object: 'far-post', repeat: { layout: 'row', step: 30, each: { lift: 6 }, per: { w: 'lift' } } },
        { id: 'n', assembly: 'one', repeat: { layout: 'row', step: 30, width: 'cap.lift', rows: { 'cap.h': [1] } } },
        { id: 'a', object: 'far-post' },
        { id: 'm', motor: { model: '28byj48', set: { mass: 'a.lift / 100' } } },
        { id: 'b', bought: '608', set: { width: 'a.lift' } },
      ],
      guides: [{ id: 'g', motor: { model: '28byj48', microsteps: 'a.lift' } }],
    });
    assert.deepEqual(
      new Set(readers()),
      new Set([
        'item k of home/keys sets lift (repeat.each)',
        'item n of home/keys sets cap.lift (repeat.width)',
        'items.3.motor.set.mass of home/keys reads a.lift',
        'items.4.set.width of home/keys reads a.lift',
        'guides.0.motor.microsteps of home/keys reads a.lift',
      ]),
    );
  } finally {
    done();
  }
});

// ---------- what code reads (issue #1000) ----------
// The far post's .js written another way: `code` is its text after the import of JSCAD. `lift` is read or not by it.
const JSCAD = "import jscad from '@jscad/modeling'\n",
  SOLID = 'jscad.primitives.cuboid({ size: [w, w, h], center: [0, 0, h / 2] })';
const js = (ws, name, text) => fs.writeFileSync(path.join(ws, 'projects/home', name), text);

test('a variable read in a file the design imports stays, the file and the line named; one read nowhere still goes', () => {
  const { ws, cad, readers, done } = posts();
  try {
    js(
      ws,
      'objects/far-post.js',
      `${JSCAD}import { layout } from '../layout.mjs'\nexport function main (v) { return layout(v) }\n`,
    );
    js(ws, 'layout.mjs', `import { tall } from './tall.mjs'\nexport function layout (p) {\n  return tall(p.w, p)\n}\n`);
    js(
      ws,
      'tall.mjs',
      `${JSCAD}export const tall = (w, all) => {\n  const h = all.h + all.lift\n  return ${SOLID}\n}\n`,
    );
    assert.deepEqual(readers(), ['projects/home/tall.mjs, which far-post.js imports, reads v.lift on line 3']);
    // --dry-run says the same
    const dry = cad.run('remove', 'home/far-post', 'lift', '--dry-run', '--json');
    assert.equal(dry.json.error.code, 'var.referenced', dry.out);
    // nothing reads it: it goes, and the check still passes
    js(
      ws,
      'tall.mjs',
      `${JSCAD}export const tall = (w, all) => {\n  const h = all.h // (not all.lift)\n  return ${SOLID}\n}\n`,
    );
    cad('remove', 'home/far-post', 'lift');
    assert.deepEqual(
      cad.findings('check', 'home/far-post', '--json').filter((x) => x.level === 'fail'),
      [],
    );
  } finally {
    done();
  }
});

test('a variable unpacked into a name of its own, or read through another name, stays, the line named; --dry-run says it too', () => {
  const { ws, cad, readers, done } = posts();
  try {
    for (const [code, line] of [
      [`export function main (v) {\n  const { w, h, lift } = v\n  return ${SOLID}\n}\n`, 3],
      [`export function main ({ w, h, lift: up }) {\n  return ${SOLID}\n}\n`, 2],
      [`export function main (v) {\n  const p = v, { w } = p\n  const h = p.lift\n  return ${SOLID}\n}\n`, 4],
      // (a / after n++ divides, and one after if (...) starts a regular expression: neither hides the rest of its line)
      [`export function main (v) {\n  let w = v.w\n  const h = w++ / v.w + v.lift / v.w\n  return ${SOLID}\n}\n`, 4],
      [
        `export function main (v) {\n  const { w } = v\n  if (w) /'/.test('x'); const h = v.lift // the post's\n  return ${SOLID}\n}\n`,
        4,
      ],
    ]) {
      js(ws, 'objects/far-post.js', `${JSCAD}${code}`);
      assert.deepEqual(readers(), [`far-post.js reads v.lift on line ${line}`], code);
      const dry = cad.run('remove', 'home/far-post', 'lift', '--dry-run', '--json');
      assert.equal(dry.json.error?.code, 'var.referenced', dry.out);
    }
  } finally {
    done();
  }
});

test('a variable another object reads from a copy of the values, in its own code or a file it imports, stays', () => {
  const { ws, readers, goes, done } = posts();
  try {
    const user = (name, code) =>
      object(ws, `home/${name}`, { uses: ['home/far-post'], variables: { t: mm(3, 'Thick') } }, `${JSCAD}${code}`);
    // no guard on a copy: with no lift, its p.lift > v.t is false, and the part comes out another shape with nothing said
    user(
      'lid',
      `export function main (v) {\n  const p = { ...v['far-post'] }, w = p.w, h = p.lift > v.t ? p.w : p.h\n  return ${SOLID}\n}\n`,
    );
    assert.deepEqual(readers(), ['home/lid.js reads v.far-post.lift on line 3']);
    // nor on one read by its own function, or put into an object that has another name
    user(
      'lid',
      `export function main (v) {\n  const p = { ...v['far-post'], tall () { return this.lift > v.t ? this.w : this.h } }, { w } = p, h = p.tall()\n  return ${SOLID}\n}\n`,
    );
    assert.deepEqual(readers(), ['home/lid.js reads v.far-post.lift on line 3']);
    user(
      'lid',
      `export function main (v) {\n  const L = { p: {} }\n  Object.assign(L.p, v['far-post'])\n  const { w } = L.p, h = L.p.lift > v.t ? w : L.p.h\n  return ${SOLID}\n}\n`,
    );
    assert.deepEqual(readers(), [
      'cad cannot follow v.far-post past line 4 of home/lid.js, so v.far-post.lift may be read there',
    ]);
    js(
      ws,
      'objects/parts.js',
      `${JSCAD}export function parts (v) {\n  const { w, h } = v\n  return { cap: () => ${SOLID}, low: v.lift }\n}\n`,
    );
    user(
      'lid',
      `import { parts } from './parts.js'\nexport function main (v) { return parts({ ...v['far-post'], ops: v.ops }).cap() }\n`,
    );
    assert.deepEqual(readers(), [
      'projects/home/objects/parts.js, which home/lid.js imports, reads v.far-post.lift on line 4',
    ]);
    // handed whole to a package, it may be read there: refused, and the line said
    user('lid', `export function main (v) { return v.shapes.box({ ...v['far-post'] }) }\n`);
    assert.deepEqual(readers(), [
      'cad cannot follow v.far-post past line 2 of home/lid.js, so v.far-post.lift may be read there',
    ]);
    // read only for other variables, it goes
    user('lid', `export function main (v) {\n  const { w, h } = { ...v['far-post'] }\n  return ${SOLID}\n}\n`);
    goes();
  } finally {
    done();
  }
});

test("the kit's own designs that read a variable in a file they share: the shoulder-pips from a copy of pip's, pip and the sampler from their own", async () => {
  const { variableReads } = await import('../lib/variable-reads.mjs'),
    bench = fileURLToPath(new URL('../../../examples/bench/projects/', import.meta.url)),
    at = (project, name, ...steps) =>
      variableReads(path.join(bench, project, 'objects', `${name}.js`), path.join(bench, project), steps).map(
        (x) => `${path.basename(x.file)}:${x.lost ? 'lost' : 'read'}`,
      );
  assert.deepEqual(new Set(at('benchmarks', 'pip', 'plate')), new Set(['shoulder-pip-parts.js:read']));
  // (pip hands its variables to pipScrews alone, which reads no half_turn; the five designs' pipParts does)
  assert.deepEqual(at('benchmarks', 'pip', 'half_turn'), []);
  for (const name of ['', '-housing', '-sun', '-planet', '-output'].map((x) => `shoulder-pip${x}`))
    assert.deepEqual(
      new Set(at('benchmarks', name, 'pip', 'half_turn')),
      new Set(['shoulder-pip-parts.js:read']),
      name,
    );
  assert.deepEqual(new Set(at('gears', 'sampler', 'rack_teeth')), new Set(['sampler-layout.mjs:read']));
  assert.deepEqual(at('gears', 'sampler', 'not_a_variable'), []);
  assert.deepEqual(at('benchmarks', 'shoulder-pip', 'pip', 'not_a_variable'), []);
});
