// Where a design's code reads a variable (lib/variable-reads.mjs, issue #1000), a form of code at a time: each design
// below is given to it as text, and the lines it says read `h` are held to those written here. "?" marks a line cad
// cannot follow the values past, where it says so rather than guess. cad remove's own tests, which refuse by it, are in
// remove-variable-readers.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { remove } from './helpers.mjs';
import { variableReads } from '../lib/variable-reads.mjs';
import { openWorkspace, withWorkspace } from '../lib/workspace.mjs';

// The places a design reads a variable, as `<file>:<line>`, from its files' text (the design's own is main.js)
function readsIn(files, steps = ['h']) {
  const ws = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cad-reads-'))),
    project = path.join(ws, 'projects/p');
  try {
    fs.writeFileSync(path.join(ws, 'cad.config.json'), '{}');
    fs.mkdirSync(project, { recursive: true });
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(project, name), text);
    return withWorkspace(openWorkspace(ws), () =>
      variableReads(path.join(project, 'main.js'), project, steps).map(
        (x) => `${path.basename(x.file)}:${x.line}${x.lost ? '?' : ''}`,
      ),
    );
  } finally {
    remove(ws);
  }
}
const lines = (text, steps) => readsIn({ 'main.js': text }, steps).map((x) => x.replace('main.js:', ''));
const inMain = (body) => lines(`export function main (v) {\n  ${body}\n}\n`);
const each = (table, of) => {
  for (const [code, want] of Object.entries(table)) assert.deepEqual(of(code), want, code);
};

test('h is read by a field, a key, a pattern, and by any other name the values are given', () => {
  each(
    {
      'return box(v.h)': ['2'],
      'return box(v?.h)': ['2'],
      "return box(v['h'])": ['2'],
      "return box(v?.['h'])": ['2'],
      'return box(v[`h`])': ['2'],
      'return `${v.w} by ${v.h}`': ['2'],
      'const { w, h } = v': ['2'],
      'const { w, h: high = 5 } = v': ['2'],
      "const { ['h']: high } = v": ['2'],
      'let h\n  ;({ h } = v)': ['3'],
      'const { w, ...rest } = v\n  return box(rest.h)': ['3'],
      'const p = v\n  return box(p.h)': ['3'],
      'const p = v, q = p\n  return box(q.h)': ['3'],
      'let p\n  p = v\n  return box(p.h)': ['4'],
      'const p = { ...v }\n  return box(p.h)': ['3'],
      'const p = { w: 1, ...v, t: 2 }\n  return box(p.h)': ['3'],
      'const p = Object.assign({}, v)\n  return box(p.h)': ['3'],
      'const p = {}\n  Object.assign(p, v)\n  return box(p.h)': ['4'],
      'const o = { v }\n  return box(o.v.h)': ['3'],
      'const o = { all: v }, { all } = o\n  return box(all.h)': ['3'],
      'const p = v || {}\n  return box(p.h)': ['3'],
      'const p = wide ? v : null\n  return box(p.h)': ['3'],
      'const p = wide ? null : v\n  return box(p.h)': ['3'],
      'const p = (v)\n  return box(p.h)': ['3'],
      "return 'h' in v ? 1 : 2": ['2'],
      'const tall = () => v.h\n  return box(tall())': ['2'],
      "return ['w', 'h'].map((k) => v[k])": ['2'],
      "for (const k of ['w', 'h']) box(v[k])": ['2'],
      "return box(v[wide ? 'w' : 'h'])": ['2'],
      "const k = 'h'\n  return box(v[k])": ['3'],
      'if (wide) { var p = v }\n  return box(p.h)': ['3'],
      'return (wide ? v : other).h': ['2'],
      'return ({ ...v }).h': ['2'],
      'return box(v\n    .h)': ['3'],
      'const a = v.w / 2 / v.t, b = v.h': ['2'],
      "const re = /['/`]/, b = v.h": ['2'],
      'switch (v.h) { case 1: return a }': ['2'],
      'const { h = v.w } = v': ['2'],
      'const box = (p, q) => q.h\n  let k\n  return box(k = v, k)': ['2'],
      'const box = (p) => p.h\n  let k\n  return box(k = v)': ['2'],
      'const p = {}, q = p\n  Object.assign(p, v)\n  return box(q.h)': ['4'],
      'var p = {}\n  var p = v\n  return box(p.h)': ['4'],
      "return box(v['\\x68'])": ['2'],
      'return box(v[`\\u{68}`])': ['2'],
      'const box = (x) => x\n  box(v.w)\n  { const p = v; box(p.h) }': ['4'],
      'const f = ({ h } = v) => h': ['2'],
    },
    inMain,
  );
});

test('h is read where a function is handed the values, or gives them back', () => {
  each(
    {
      'const box = (p) => p.h\nexport function main (v) { return box(v) }': ['1'],
      'function box (t, { w, h }) { return w }\nexport function main (v) { return box(3, v) }': ['1'],
      'export function main ({ w, d, h }) { return w }': ['1'],
      'export const main = ({ w, h: high }) => w': ['1'],
      'export const main = v => v.h': ['1'],
      'export const main = async (v) => v.h': ['1'],
      'function draw (v) { return v.h }\nexport { draw as main }': ['1'],
      'const draw = (v) => v.h\nexport const main = draw': ['1'],
      'let all\nconst tall = () => all.h\nexport function main (v) { all = v; return tall() }': ['2'],
      'const and = (v) => ({ ...v, t: 1 })\nexport function main (v) {\n  return and(v).h\n}': ['3'],
      'function and (v) { return v }\nexport function main (v) {\n  const { h } = and(v)\n}': ['3'],
      'const and = async (v) => v\nexport async function main (v) {\n  const p = await and(v)\n  return p.h\n}': ['4'],
      'const box = (p = {}) => p.h\nexport function main (v) { return box(v) }': ['1'],
      'function box (p) { var p; return p.h }\nexport function main (v) { return box(v) }': ['1'],
    },
    lines,
  );
});

test('h is read in a file the design imports, by whatever name it is imported and through a file between', () => {
  const box = 'export const box = (p) =>\n  p.h\n';
  const main = (how, call) => `import ${how}\nexport function main (v) { return ${call} }\n`;
  const reads = (from, more = { 'box.mjs': box }) => readsIn({ 'main.js': from, ...more });
  assert.deepEqual(reads(main("{ box } from './box.mjs'", 'box(v)')), ['box.mjs:2']);
  assert.deepEqual(reads(main("{ box as draw } from './box.mjs'", 'draw(v)')), ['box.mjs:2']);
  assert.deepEqual(reads(main("* as kit from './box.mjs'", 'kit.box(v)')), ['box.mjs:2']);
  assert.deepEqual(reads(main("{ box } from './box.mjs'", 'box({ h: 3, w: v.w })')), []);
  assert.deepEqual(
    reads(main("draw from './box.mjs'", 'draw(v)'), { 'box.mjs': 'export default function (p) { return p.h }\n' }),
    ['box.mjs:1'],
  );
  for (const between of ["export { box } from './box.mjs'\n", "export * from './box.mjs'\n"])
    assert.deepEqual(
      reads(main("{ box } from './all.mjs'", 'box(v)'), { 'box.mjs': box, 'all.mjs': between }),
      ['box.mjs:2'],
      between,
    );
  // one object two files have: what one puts in it, the other reads
  assert.deepEqual(
    reads(
      "import { all } from './all.mjs'\nimport { tall } from './box.mjs'\nexport function main (v) {\n  Object.assign(all, v)\n  return tall()\n}\n",
      {
        'all.mjs': 'export const all = {}\n',
        'box.mjs': "import { all } from './all.mjs'\nexport const tall = () => all.h\n",
      },
    ),
    ['main.js:4?'],
  );
  assert.deepEqual(reads("export { main } from './box.mjs'\n", { 'box.mjs': 'export const main = (v) => v.h\n' }), [
    'box.mjs:1',
  ]);
});

test("another object's variable is read from its values, from a copy of them, and from the object they are put in", () => {
  each(
    {
      'export function main (v) { return v.pip.h }': ['1'],
      'export function main ({ pip: { h } }) { return h }': ['1'],
      'export function main (v) {\n  const p = { ...v.pip }\n  return p.h > v.t ? p.w : p.d\n}': ['3'],
      'const parts = (p) => p.pip.h\nexport function main (v) { return parts({ pip: v.pip }) }': ['1'],
      'const parts = (p) => p.h\nexport function main (v) { return parts({ ...v.pip, ops: v.ops }) }': ['1'],
      'const parts = (p) => p.h\nexport function main (v) { return parts({ ...v }) }': [],
      'export function main (v) { return v.h + v.pip.w }': [],
    },
    (code) => lines(code, ['pip', 'h']),
  );
});

test('nothing reads h: a comment, a text, a field of something else, another variable, a value of its own', () => {
  each(
    {
      '// v.h was the height\n  return box(v.w) /* v.h */': [],
      "return text('v.h')": [],
      'return box(v.height, v.w.h, L.h)': [],
      'return box({ h: v.w }).h': [],
      'const { w, d } = v\n  return box(w)': [],
      'const p = { ...v, h: 5 }\n  return box(p.h)': [],
      'const h = 5\n  return box(h)': [],
      'return pins.map((v) => v.h)': [],
      'const p = v.w\n  return pins.map((p) => p.h)': [],
      '{ const p = v }\n  const p = L\n  return box(p.h)': [],
      "return 'w' in v ? 1 : 2": [],
      'if (v) return box(v.w)': [],
      'const ok = v && v.w': [],
      'return box(v[`w_${n}`])': [],
      "return ['w', 'd'].map((k) => v[k])": [],
      'console.log(v)': [],
      'const half = v.w / 2 // v.h / 2': [],
      'const re = /v.h/, t = v.w': [],
      'const p = { h: 5, tall () { return this.h } }\n  return p.tall() + v.w': [],
      'const p = { ...v, low: { h: 5, tall () { return this.h } } }\n  return p.low.tall()': [],
      'const p = { sum: 0, add (x) { this.sum += x; return this } }\n  return p.add(v.w).sum': [],
      'function Box (w) { this.h = w }\n  return new Box(v.w).h': [],
      'class Box { constructor (w) { this.h = w } tall () { return this.h } }\n  return new Box(v.w).tall()': [],
      "let i = 0\n  const a = {}, k = 'w'\n  a[k] = 1\n  return v[k]": [],
      'const p = Object.assign({}, v)\n  return box(p.w)': [],
      'const f = ({ w } = v) => w': [],
    },
    inMain,
  );
  assert.deepEqual(lines('export function main () { return v.h }\n'), []);
});

test("an object's own functions read the values it holds as this.h", () => {
  each(
    {
      'const p = { ...v,\n    tall () { return this.h > v.t ? this.w : this.d } }\n  return p.tall()': ['3'],
      'const p = { ...v,\n    tall: function () { return this.h } }\n  return p.tall()': ['3'],
      'const p = { ...v,\n    get tall () { return this.h } }\n  return p.tall': ['3'],
      'const p = { ...v,\n    tall () { return [1].map(() => this.h) } }\n  return p.tall()': ['3'],
      'const p = { ...v,\n    tall () { const { h } = this; return h } }\n  return p.tall()': ['3'],
      'const p = { p: v,\n    tall () { return this.p.h } }\n  return p.tall()': ['3'],
    },
    inMain,
  );
});

test('a / divides after n++ and after a field called as a keyword is, and starts a regular expression after if (...) or a block', () => {
  each(
    {
      'let n = v.w\n  const z = n++ / v.w + v.h / v.t': ['3'],
      'let i = v.w\n  const z = i-- / v.w * v.h / v.d': ['3'],
      'const z = q.case / v.w + v.h / v.t': ['2'],
      'const z = { a: 4 }.a / v.w + [4][0] / v.h / (v.t) / 2': ['2'],
      "if (v.t) /'/.test(name); const z = v.h // the block's height": ['2'],
      "while (n--) /'/.test(name); const z = v.h // the block's height": ['2'],
      "if (v.t) { }\n  /'/.test(name); const z = v.h // the block's height": ['3'],
    },
    inMain,
  );
});

test('where the values go past what cad can follow, the line is said, and never passed over', () => {
  each(
    {
      'return v.gears.spur(v)': ['2?'],
      'return unknown(v)': ['2?'],
      'return box([v])': ['2?'],
      'return new Box(v)': ['2?'],
      'const o = {}\n  o.all = v': ['3?'],
      'return box(...v)': ['2?'],
      'return Object.keys(v).length': ['2?'],
      'for (const k in v) box(k)': ['2?'],
      'return box(v[key])': ['2?'],
      'return box(v[`${n}`])': ['2?'],
      "return box(v['' + n])": ['2?'],
      'const f = (...all) => all[0].h\n  return f(v)': ['2?'],
      'function f () { return arguments[0].h }\n  return f(v)': ['2?'],
      'return [1, 2].map(() => v)': ['2?'],
      "return v.hasOwnProperty('h')": ['2?'],
      'return v': ['2?'],
      'return box.call(null, v)': ['2?'],
      'const kit = { box (p) { return p.h } }\n  return kit.box(v)': ['3?'],
      'return [v].map((p) => p.h)': ['2?'],
      'return (w, v).h': ['2?'],
      'return box(t)(v)': ['2?'],
      'return { get all () { return v } }': ['2?'],
      // a copy put into an object that another name may have too
      'const L = { p: {} }\n  Object.assign(L.p, v)\n  return L.p.h': ['3?'],
      'const c = {}, fill = (o, p) => Object.assign(o, p)\n  fill(c, v)\n  return c.h': ['2?'],
      'const p = {}, q = p\n  Object.assign(q, v)\n  return p.h': ['3?'],
      'let p\n  Object.assign(p = {}, v)\n  return p.h': ['3?'],
      // a list that is an entry of another
      "const rows = [['w', 'd'], ['h']]\n  return rows[1].map((k) => v[k])": ['3?'],
      "const sets = { a: ['h'] }\n  return sets['a'].map((k) => v[k])": ['3?'],
      "return [['w'], ['h']][1].map((k) => v[k])": ['2?'],
      "return ['w'].map(function f (k) { return k === 'w' ? f('h') : v[k] })": ['2?'],
      // a key, or a function, that is given another value by a pattern or a for
      "let k = 'w'\n  ;[k] = ['h']\n  return v[k]": ['4?'],
      "let k = 'w'\n  ;({ k } = { k: 'h' })\n  return v[k]": ['4?'],
      "let k = 'w'\n  ;({ a: [k] } = { a: ['h'] })\n  return v[k]": ['4?'],
      "let k = 'w'\n  for (k of ['h']) box(v[k])": ['3?'],
      "var k = 'w'\n  var k = 'h'\n  return v[k]": ['4?'],
      "return v[k0 || 'w' + 1]": ['2?'],
      'let f = (p) => p.w\n  ;[f] = [(p) => p.h]\n  return f(v)': ['4?'],
      'let f = (p) => p.w\n  ;({ f } = { f: (p) => p.h })\n  return f(v)': ['4?'],
      'let f = (p) => p.w\n  for (f of [(p) => p.h]) f(v)': ['3?'],
      'function f (p) { return p.w }\n  function f (p) { return p.h }\n  return f(v)': ['4?'],
      // the rarer ways out
      'const t = (texts, p) => p.h\n  return t`${v}`': ['3?'],
      'function * g () { return v }\n  return g().next().value.h': ['2?'],
      "const o = { 'g' () { return v } }\n  return o.g().h": ['2?'],
      'return { __proto__: v }.h': ['2?'],
      'return v.valueOf().h': ['2?'],
      // a function put into the object that has the values, which reads them as its own
      'const p = { ...v }\n  p.tall = function () { return this.h }\n  return p.tall()': ['3?'],
      'const m = { tall () { return this.h } }\n  return { ...v, ...m }.tall()': ['2?'],
      'const p = { tall () { return this.h } }\n  Object.assign(p, v)\n  return p.tall()': ['2?'],
    },
    inMain,
  );
  each(
    {
      'const made = wrap((v) => v.h)\nexport const main = made': ['2?'],
      'export let all\nexport function main (v) { all = v }': ['1?'],
      'const and = async (v) => v\nexport function main (v) {\n  return and(v).then((p) => p.h)\n}': ['3?'],
      "import { box } from 'some-package'\nexport function main (v) { return box(v) }": ['2?'],
      "export async function main (v) {\n  const { box } = await import('./box.mjs')\n  return box(v)\n}": ['3?'],
      'export function main (v) { return v.w': ['1?'],
      'export function main (v) { return v.\\u0068 }': ['1?'],
      'function tall () { return this.h }\nexport function main (v) { return tall.call(v) }': ['1?', '2?'],
    },
    lines,
  );
});
