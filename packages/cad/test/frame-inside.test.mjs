// A frame inside another assembly (issue #1172): its squaring corners, its build from bars to a square frame, where its
// uprights stand and its diagonals. They were made for an assembly's own joins alone, so a kit of an assembly that held
// a frame lacked them without a word. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { workspace, object, write, runNode, BIN, BOX } from './helpers.mjs';

const lib = (name) => JSON.stringify(pathToFileURL(path.join(path.dirname(BIN), `../lib/${name}`)).href);
const profile = '2020-misumi-hfs5';
const beam = (id, from, to) => ({ id, beam: { profile }, from, to });
const assembly = (ws, name, a) =>
  write(ws, `projects/frame/assemblies/${name}.json`, { title: name, kind: 'fit', ...a });
// a box of four posts and eight rails, bolted down: seven jigs, two of them squaring corners
const supports = Object.fromEntries(['z1.a', 'z2.a', 'z3.a', 'z4.a'].map((x) => [x, 'pinned']));
const box = { frame: { kind: 'box', inside: [200, 160, 250], profile, join: 'blind', supports }, items: [] };
// one on levelling feet that passes its own checks, so that it has a kit of its own: the weight on it holds it down
const standing = {
  frame: { kind: 'box', inside: [300, 300, 350], profile, join: 'blind', feet: 'levelling' },
  loads: ['x3', 'x4'].map((id) => ({ mass: 2.5, at: `${id}.top@50%`, note: 'Half of what the box carries' })),
  items: [],
};
const project = (ws) => {
  write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
  assembly(ws, 'box', box);
};
const readme = (ws, name) => fs.readFileSync(path.join(ws, `exports/frame/${name}-kit/README.md`), 'utf8');
// What stands under a heading of a README, whatever its level, to the next heading
const under = (text, heading) => {
  const lines = text.split('\n'),
    i = lines.findIndex((l) => l.replace(/^#+ /, '') === heading && l.startsWith('#'));
  if (i < 0) return null;
  const n = lines.slice(i + 1).findIndex((l) => l.startsWith('#'));
  return lines
    .slice(i + 1, n < 0 ? undefined : i + 1 + n)
    .join('\n')
    .trim();
};
const jigsOf = (cad, name) => cad.json('beams', `frame/${name}`, '--jigs', '--json');
const names = (r) => r.jigs.map((x) => x.name).sort();

test("the kit of an assembly that holds a frame has all that the frame's own kit has", () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    assembly(ws, 'box', standing);
    assembly(ws, 'outer', { items: [{ id: 'inner', assembly: 'box' }] });
    const own = cad.json('kit', 'frame/box', '--json'),
      kit = cad.json('kit', 'frame/outer', '--json'),
      alone = readme(ws, 'box'),
      held = readme(ws, 'outer');
    // the jigs: as many, and the same ones, the corners among them
    assert.equal(kit.jigs.count, own.jigs.count);
    const printed = (text) => [...under(text, 'Jigs').matchAll(/^\| ([a-z][\w.-]+) \|/gm)].map((m) => m[1]);
    assert.equal(printed(alone).length, own.jigs.count);
    assert.equal(printed(alone).filter((x) => x.startsWith('square-corner')).length, 2);
    assert.deepEqual(printed(held), printed(alone));
    assert.equal(own.frames, undefined);
    assert.deepEqual(kit.frames, [{ items: ['inner'], assembly: 'frame/box', steps: own.steps }]);
    // where the uprights stand, the diagonals and the tightening, word for word (the marks are the same here)
    for (const heading of ['Where the uprights stand', 'Diagonals', 'Tightening, by kind of join']) {
      assert.ok(under(alone, heading), `the box's own kit has "${heading}"`);
      assert.equal(under(held, heading), under(alone, heading), heading);
    }
    // the build, from drilling on, step for step, a levelling foot's pad among them; the beams are cut with the rest
    const steps = (text, heading) => under(text, heading).replace(/^[^]*?\n2\. /, '2. ');
    assert.equal(steps(held, 'Steps'), steps(alone, 'Build').replace(/^From bars[^]*?2\. /, '2. '));
    assert.match(under(held, 'Steps'), /^1\. Cut the beams, with the rest of frame\/outer's: 1 × A at /);
    assert.match(under(held, 'Steps'), /Then screw foot-z1-pad/);
    // the step the box goes on in names its own build, and the checks say what they do not cover and what does
    assert.match(
      under(held, 'Build'),
      /First, build inner \(frame\/box\) by itself, .*: under "Build inner \(frame\/box\)"/,
    );
    assert.match(
      under(held, 'What the checks say'),
      /inner \(frame\/box\): judged as cad check frame\/box judges it by itself: under its own loads.*\n(- .*\n)*- inner: racked along x/,
    );
    assert.doesNotMatch(alone, /judged as cad check/);
  } finally {
    done();
  }
});

test('two frames alike in one kit, one of them turned, share the jigs and one build; a loose beam changes nothing of theirs', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    const items = [
      { id: 'left', assembly: 'box' },
      { id: 'right', assembly: 'box', at: [900, 0, 0], rotate: [0, 0, 90] },
      beam('rail', [0, 600, 10], [200, 600, 10]),
    ];
    assembly(ws, 'two', { items });
    const kit = cad.json('kit', 'frame/two', '--json'),
      jigs = jigsOf(cad, 'two'),
      text = readme(ws, 'two');
    // (the rail is as long as the box's front rails: no jig of its own)
    assert.deepEqual(names(jigs), names(jigsOf(cad, 'box')));
    assert.deepEqual(jigs.findings, []);
    // each corner says the join of each box it is for, with the marks those beams have in this kit's cut list
    const mark = new Map(kit.sheets.flatMap((x) => x.items.map((id) => [id, x.mark])));
    const uses = jigs.jigs.filter((x) => x.kind === 'square-corner').flatMap((x) => x.for);
    assert.equal(uses.length, 32);
    for (const id of ['left', 'right']) {
      const its = uses.filter((w) => w.frame === id);
      assert.equal(its.length, 16, id);
      assert.ok(its.every((w) => w.text.startsWith(`${id}: `) && w.items.every((x) => x.startsWith(`${id}.`))));
    }
    for (const w of uses)
      assert.deepEqual(
        w.marks,
        w.items.map((id) => mark.get(id)),
      );
    // one build for both, which counts one box's beams, and each named at the step it goes on in
    assert.deepEqual(
      kit.frames.map((x) => [x.items, x.assembly]),
      [[['left', 'right'], 'frame/box']],
    );
    assert.equal(text.match(/^## Build left and right \(frame\/box\)$/gm).length, 1);
    assert.match(text, /^Build 2 of these, .*`z\d` is `left\.z\d` or `right\.z\d`/m);
    assert.match(
      under(text, 'Steps'),
      /^1\. Cut the beams, .*, 1 × D at [\d.]+ mm, 4 × \w at 200 mm, 4 × \w at 160 mm \(kerf/,
    );
    for (const id of ['left', 'right'])
      assert.match(under(text, 'Build'), new RegExp(`First, build ${id} \\(frame/box\\) by itself`));
    // each upright's mark is the one its sheet has
    const marks = [...under(text, 'Where the uprights stand').matchAll(/^\| (z\d) .* (\w) \|$/gm)];
    assert.equal(marks.length, 4);
    for (const [, id, m] of marks) assert.equal(m, mark.get(`right.${id}`), id);
  } finally {
    done();
  }
});

test('a frame two assemblies deep, turned, beside a frame of the outer one: cad order, the build page and where each corner lies', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    assembly(ws, 'cell', { items: [{ id: 'box', assembly: 'box', at: [0, 0, 100] }] });
    assembly(ws, 'deep', {
      frame: { supports: { 'p1.a': 'fixed' } },
      items: [
        beam('p1', [0, 0, 0], [0, 0, 300]),
        beam('y1', [0, 10, 150], [0, 210, 150]),
        { id: 'cell', assembly: 'cell', at: [700, 0, 0], rotate: [0, 0, 90] },
      ],
      joins: [{ kind: 'blind', a: 'y1.a', b: 'p1.top@150' }],
    });
    const r = cad.json('order', 'frame/deep', '--json');
    assert.deepEqual(
      r.frames.map((x) => [x.items, x.assembly, x.stuck]),
      [[['cell.box'], 'frame/box', null]],
    );
    const first = /^First, build cell\.box \(frame\/box\) by itself, from bars to a square frame: /;
    assert.deepEqual(
      r.frame.steps.filter((st) => (st.lines ?? []).some((l) => first.test(l))).map((st) => st.items),
      [['cell']],
    );
    const text = cad('order', 'frame/deep'),
      inner = text.indexOf('cell.box (frame/box): from bars to a square frame'),
      outer = text.indexOf('frame/deep: from bars to a square frame');
    assert.ok(inner >= 0 && outer > inner, 'the frame inside is built first');
    assert.match(text, /First, build cell\.box .*: its steps are above/);
    const out = JSON.parse(
      runNode(
        'the frame inside',
        [
          '--input-type=module',
          '-e',
          `
          const { buildAssembly } = await import(${lib('assembly.mjs')});
          const { buildData } = await import(${lib('buildpage.mjs')});
          const { jigsOf } = await import(${lib('jigs.mjs')});
          const corners = (s) => jigsOf(s).jigs.filter((x) => x.kind === 'square-corner').flatMap((x) => x.for);
          const s = await buildAssembly('frame/deep'), page = (await buildData(s)).build;
          console.log(JSON.stringify({
            deep: corners(s), box: corners(await buildAssembly('frame/box')),
            page: page.frame.steps.filter((st) => st.items?.includes('cell')).map((st) => st.lines),
          }));
        `,
        ],
        { cwd: ws, env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') } },
      )
        .trim()
        .split('\n')
        .at(-1),
    );
    assert.match(out.page[0][0], /^First, build cell\.box .*: cad order frame\/deep gives the steps$/);
    // each corner lies where it does on the box alone, taken up 100 mm, turned a quarter about z and moved 700 mm along x
    const its = out.deep.filter((w) => w.frame === 'cell.box');
    assert.equal(its.length, out.box.length);
    assert.equal(out.deep.length, out.box.length + 1, "and the outer frame's own corner");
    its.forEach((w, i) => {
      const at = out.box[i].fit,
        turned = [0, 4, 8, 12].flatMap((c) => [-at[c + 1], at[c], at[c + 2], at[c + 3]]);
      turned[12] += 700;
      turned[14] += 100;
      assert.equal(w.text, `cell.box: ${out.box[i].text}`);
      w.fit.forEach((x, k) => assert.ok(Math.abs(x - turned[k]) < 2e-3, `${w.text}: ${k}: ${x}, not ${turned[k]}`));
    });
  } finally {
    done();
  }
});

test("a kit of a frame inside a frame: a levelling foot's pad is said once, as the one inside is built, and so is that its values are set from outside", () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    const w = { value: 20, unit: 'mm', rule: 'Width', tweak: { min: 1, max: 100 } };
    object(ws, 'frame/block', { variables: { w, d: w, h: w } }, BOX);
    const tee = (...more) => ({
      frame: { supports: { 'p1.a': 'fixed' } },
      items: [beam('p1', [0, 0, 0], [0, 0, 300]), beam('y1', [0, 10, 150], [0, 210, 150]), ...more],
      joins: [{ kind: 'blind', a: 'y1.a', b: 'p1.top@150' }],
    });
    const foot = { id: 'foot', fitting: { kind: 'levelling-foot', profile }, at: 'p1.a' };
    assembly(ws, 'leg', tee(foot, { id: 'block', object: 'block', at: [0, 0, 300] }));
    assembly(
      ws,
      'pair',
      tee({ id: 'leg', assembly: 'leg', at: [400, 0, 0], repeat: { layout: 'keys', step: 1, width: 'block.w' } }),
    );
    write(ws, 'projects/frame/layouts/keys.json', { rows: [[['A', 16]]] });
    cad('kit', 'frame/pair');
    const text = readme(ws, 'pair');
    assert.match(under(text, 'Build'), /First, build leg-0-0 \(frame\/leg\) by itself/);
    assert.deepEqual(text.match(/Then screw \S+/g), ['Then screw foot-pad']);
    assert.match(
      text,
      /^- leg-0-0 \(frame\/leg\): judged as cad check .* by itself, but with the values frame\/pair sets in it: /m,
    );
  } finally {
    done();
  }
});

test('a frame inside that no order builds is refused by its name, by cad order and by cad kit', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    object(
      ws,
      'frame/plate',
      {},
      `import jscad from '@jscad/modeling'
const { cuboid, cylinder } = jscad.primitives, { subtract } = jscad.booleans
export function main () {
  const hole = (x) => cylinder({ radius: 2.25, height: 10, center: [x, 0, 0], segments: 48 })
  return subtract(cuboid({ size: [40, 20, 3], center: [0, 0, 1.5] }), hole(-10), hole(10))
}
export const holes = () => ({ body: { at: [[-10, 0], [10, 0]], dia: 4.5 } })
`,
    );
    // x1's slot is closed by a join at each end, so slide-in nuts on it are shut in by whichever is made second
    assembly(ws, 'shut', {
      frame: { supports: { 'p1.a': 'fixed', 'p2.a': 'fixed' } },
      items: [
        beam('p1', [-10, 0, -120], [-10, 0, 80]),
        beam('p2', [310, 0, -120], [310, 0, 80]),
        beam('x1', [0, 0, 0], [300, 0, 0]),
        { id: 'plate', object: 'plate', at: [150, 0, 10] },
      ],
      joins: [
        { kind: 'blind', a: 'x1.a', b: 'p1.back@120' },
        { kind: 'blind', a: 'x1.b', b: 'p2.front@120' },
      ],
      fasten: [{ screw: 'M4 button', through: ['plate'], into: 'x1.top', holes: 'plate.body', nut: 'slide-in' }],
    });
    assembly(ws, 'outer', { items: [{ id: 'inner', assembly: 'shut' }] });
    const why = /inner \(frame\/shut\): x1's top slot: 2 slide-in nuts .* would be shut in between/;
    cad.refused(why, 'order', 'frame/outer');
    // (cad check judges it too, so the kit is refused by what that found)
    cad.refused(/inner: no build from bars to a square frame: x1's top slot: 2 slide-in nuts /, 'kit', 'frame/outer');
    assert.match(JSON.parse(cad.refused('"frames"', 'order', 'frame/outer', '--json')).frames[0].stuck.text, /shut in/);
  } finally {
    done();
  }
});
