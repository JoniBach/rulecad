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
const foot = { id: 'foot', fitting: { kind: 'levelling-foot', profile }, at: 'p1.a' };
// a bay: two posts, held at their feet, and two rails between them, as a side built flat, with one squaring corner
const bay = (height, ...more) => ({
  frame: { supports: { 'p1.a': 'fixed', 'p2.a': 'fixed' } },
  items: [
    beam('p1', [-10, 0, 0], [-10, 0, height]),
    beam('p2', [210, 0, 0], [210, 0, height]),
    beam('x1', [0, 0, 60], [200, 0, 60]),
    beam('x2', [0, 0, height - 30], [200, 0, height - 30]),
    ...more,
  ],
  joins: [60, height - 30].flatMap((z, i) => [
    { kind: 'blind', a: `x${i + 1}.a`, b: `p1.back@${z}` },
    { kind: 'blind', a: `x${i + 1}.b`, b: `p2.front@${z}` },
  ]),
});
// a post, held at its foot, and an arm on it by one screw
const tee = (...more) => ({
  frame: { supports: { 'p1.a': 'fixed' } },
  items: [beam('p1', [0, 0, 0], [0, 0, 300]), beam('y1', [0, 10, 150], [0, 210, 150]), ...more],
  joins: [{ kind: 'blind', a: 'y1.a', b: 'p1.top@150' }],
});
const project = (ws) => {
  write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
  assembly(ws, 'box', bay(250));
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
// What a script of the library's own gives, run in the workspace
const run = (ws, what, code) =>
  JSON.parse(
    runNode(what, ['--input-type=module', '-e', code], {
      cwd: ws,
      env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') },
    })
      .trim()
      .split('\n')
      .at(-1),
  );
const jigsOf = (cad, name) => cad.json('beams', `frame/${name}`, '--jigs', '--json');
const names = (r) => r.jigs.map((x) => x.name).sort();

test("the kit of an assembly that holds a frame has all that the frame's own kit has", () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    assembly(ws, 'box', bay(250, foot));
    assembly(ws, 'outer', { items: [{ id: 'inner', assembly: 'box' }] });
    const own = cad.json('kit', 'frame/box', '--json'),
      kit = cad.json('kit', 'frame/outer', '--json'),
      alone = readme(ws, 'box'),
      held = readme(ws, 'outer');
    // the jigs: as many, and the same ones, the corners among them
    assert.equal(kit.jigs.count, own.jigs.count);
    const printed = (text) => [...under(text, 'Jigs').matchAll(/^\| ([a-z][\w.-]+) \|/gm)].map((m) => m[1]);
    assert.equal(printed(alone).length, own.jigs.count);
    assert.equal(printed(alone).filter((x) => x.startsWith('square-corner')).length, 1);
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
    assert.match(under(held, 'Steps'), /Then screw foot-pad/);
    // the step the box goes on in names its own build, and the checks say what they do not cover and what does
    assert.match(
      under(held, 'Build'),
      /First, build inner \(frame\/box\) by itself, .*: under "Build inner \(frame\/box\)"/,
    );
    assert.match(
      under(held, 'What the checks say'),
      /inner \(frame\/box\) is a frame .*`cad check frame\/box` gives them/,
    );
    assert.doesNotMatch(alone, /is a frame built by itself/);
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
    // (the rail is as long as the box's: no jig of its own)
    assert.deepEqual(names(jigs), names(jigsOf(cad, 'box')));
    assert.deepEqual(jigs.findings, []);
    // each corner says the join of each box it is for, with the marks those beams have in this kit's cut list
    const mark = new Map(kit.sheets.flatMap((x) => x.items.map((id) => [id, x.mark])));
    const uses = jigs.jigs.filter((x) => x.kind === 'square-corner').flatMap((x) => x.for);
    assert.equal(uses.length, 8);
    for (const id of ['left', 'right']) {
      const its = uses.filter((w) => w.frame === id);
      assert.equal(its.length, 4, id);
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
    assert.match(text, /^Build 2 of these, .*`p\d` is `left\.p\d` or `right\.p\d`/m);
    assert.match(
      under(text, 'Steps'),
      /^1\. Cut the beams, .*: 1 × A at 250 mm, 1 × B at 250 mm, 2 × [CD] at 200 mm \(kerf/,
    );
    for (const id of ['left', 'right'])
      assert.match(under(text, 'Build'), new RegExp(`First, build ${id} \\(frame/box\\) by itself`));
    // each upright's mark is the one its sheet has
    const marks = [...under(text, 'Where the uprights stand').matchAll(/^\| (p\d) .* (\w) \|$/gm)];
    assert.equal(marks.length, 2);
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
    assembly(ws, 'deep', tee({ id: 'cell', assembly: 'cell', at: [700, 0, 0], rotate: [0, 0, 90] }));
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
    const out = run(
      ws,
      'the frame inside',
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

test('a frame in a frame in a frame reads in the order it is built: each names the one directly inside it, its pad and its screws once', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    assembly(ws, 'leg', tee(foot));
    assembly(ws, 'middle', tee({ id: 'leg', assembly: 'leg', at: [400, 0, 0] }));
    assembly(ws, 'whole', tee({ id: 'mid', assembly: 'middle', at: [0, 600, 0] }));
    cad('kit', 'frame/whole');
    const text = readme(ws, 'whole');
    assert.deepEqual(text.match(/^## Build.*$/gm), [
      '## Build mid.leg (frame/leg)',
      '## Build mid (frame/middle)',
      '## Build',
    ]);
    // each says whose build it goes on in, and that one the step it does in, by the name it has there
    assert.deepEqual(text.match(/on whole in the build of .*?, further down/g), [
      'on whole in the build of mid (frame/middle), further down',
      'on whole in the build of `frame/whole`, further down',
    ]);
    assert.deepEqual(text.match(/First, build .*$/gm), [
      'First, build leg (frame/leg) by itself, from bars to a square frame: under "Build mid.leg (frame/leg)"',
      'First, build mid (frame/middle) by itself, from bars to a square frame: under "Build mid (frame/middle)"',
    ]);
    assert.deepEqual(text.match(/Then screw \S+/g), ['Then screw foot-pad']);
    assert.equal(text.match(/blind join of y1\.a .*1 × M5x12 button/g).length, 3);
    // the last build's cut list and sheets have the beams of the frames built before it: said, as they are cut by then
    const last = text.slice(text.search(/^## Build$/m));
    assert.match(
      last,
      /^1\. Cut the beams: 3 × A .*\n {3}- the beams of mid\.leg and mid are among these: each is cut once/m,
    );
    assert.match(
      last,
      /^2\. Drill .*\n {3}- the beams of mid\.leg and mid are among these: each is drilled and tapped once/m,
    );
    assert.equal(text.match(/are among these/g).length, 2);
    // cad order says the same, in the same order
    const r = cad.json('order', 'frame/whole', '--json'),
      first = (b) =>
        b.steps.flatMap((st) => (st.lines ?? []).filter((l) => /^First/.test(l)).map((l) => l.split(' by ')[0]));
    assert.deepEqual([...r.frames, r.frame].map(first), [
      [],
      ['First, build leg (frame/leg)'],
      ['First, build mid (frame/middle)'],
    ]);
  } finally {
    done();
  }
});

test('the steps of every build name each screw of the shopping list once, and a kind of join its own screws alone', () => {
  const { ws, done } = workspace();
  try {
    project(ws);
    assembly(ws, 'tall', bay(300));
    assembly(ws, 'tee', tee());
    assembly(ws, 'middle', tee({ id: 'leg', assembly: 'tee', at: [400, 0, 0] }));
    const two = [
      { id: 'a', assembly: 'box', at: [400, 0, 0] },
      { id: 'b', assembly: 'tall', at: [800, 0, 0] },
      { id: 'c', assembly: 'box', at: [0, 900, 0], rotate: [20, 30, 40] },
    ];
    // a splice's plate takes two screws at each end, and a loose tee inside has a screw of its own
    const splice = {
      frame: { supports: { 'x1.a': 'fixed' } },
      items: [
        beam('x1', [0, 0, 0], [300, 0, 0]),
        beam('x2', [300, 0, 0], [600, 0, 0]),
        { id: 't', assembly: 'tee', at: [0, 500, 0] },
      ],
      joins: [{ kind: 'splice', a: 'x2.a', b: 'x1.b', fitting: 'printed' }],
    };
    const all = {
      three: { items: two },
      framed: tee(...two),
      deep: tee({ id: 'mid', assembly: 'middle', at: [0, 600, 0] }),
      splice,
      held: { items: [{ id: 's', assembly: 'splice' }] },
    };
    for (const [name, a] of Object.entries(all)) assembly(ws, name, a);
    const got = run(
      ws,
      'the screws',
      `
        const { buildAssembly } = await import(${lib('assembly.mjs')});
        const { shoppingList } = await import(${lib('list.mjs')});
        const { orderOf } = await import(${lib('order.mjs')});
        const { frameBuild, buildsInside } = await import(${lib('framebuild.mjs')});
        const out = {};
        for (const name of ${JSON.stringify(Object.keys(all))}) {
          const s = await buildAssembly('frame/' + name), told = {};
          const tell = (text, n) => {
            for (const [, k, what] of text.matchAll(/\\((\\d+) × ([^)]+)\\)/g)) told[what] = (told[what] ?? 0) + n * k;
          };
          const steps = (b, n) => b.steps.forEach((st) => (st.lines ?? []).forEach((l) => tell(l, n)));
          for (const g of buildsInside(s)) steps(g.build, g.items.length);
          if (s.joins?.length) steps(frameBuild(s), 1);
          else for (const st of orderOf(s).steps) tell(st.text, 1);
          out[name] = {
            told, list: Object.fromEntries(shoppingList(s).fasteners.map((f) => [f.fastener, f.qty])),
            torques: s.joins?.length ? frameBuild(s).torques.map((t) => [t.kind, t.fasteners, t.key]) : null,
          };
        }
        console.log(JSON.stringify(out));
      `,
    );
    for (const [name, x] of Object.entries(got)) assert.deepEqual(x.told, x.list, name);
    assert.deepEqual(
      Object.values(got).map((x) => x.list['M5x12 button']),
      [12, 13, 3, 1, 1],
    );
    assert.deepEqual(got.splice.torques, [['splice', ['M5x12 cap'], '4 mm hex key']]);
  } finally {
    done();
  }
});

test('a frame of printed beams inside another assembly has its order, its kit and its place on the build page, alone and beside a bought beam', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    const printed = (x, p, more = true) => ({ ...x, beam: { profile: p, printed: more } });
    assembly(ws, 'made', {
      frame: { supports: { 'p1.a': 'fixed' } },
      items: [
        printed(beam('p1', [10, 10, 0], [10, 10, 200]), profile, { pose: 'standing' }),
        printed(beam('x1', [20, 10, 60], [160, 10, 60]), '2020-printed'),
      ],
      joins: [{ kind: 'bracket', a: 'x1.a', b: 'p1.back@60', fitting: 'printed', nut: 'drop-in' }],
    });
    const inner = { id: 'inner', assembly: 'made' };
    assembly(ws, 'alone', { items: [inner] });
    assembly(ws, 'beside', { items: [inner, beam('rail', [0, 400, 0], [200, 400, 0])] });
    // nothing of it is cut or drilled, so its build starts with its first beam, though the whole has another to cut
    const { steps } = cad.json('order', 'frame/beside', '--json').frames[0];
    assert.deepEqual(
      steps.map((st) => st.text),
      ['p1 first', 'x1 goes on, joined to p1'],
    );
    for (const name of ['alone', 'beside']) {
      assert.deepEqual(cad.json('kit', `frame/${name}`, '--json').frames, [
        { items: ['inner'], assembly: 'frame/made', steps: steps.length },
      ]);
      const text = readme(ws, name);
      assert.match(under(text, 'Build inner (frame/made)'), /`(p1|x1)` is `inner\.\1` in the lists above/);
      assert.match(under(text, 'Steps'), /^1\. p1 first\n2\. x1 goes on, joined to p1\n/);
    }
    const page = run(
      ws,
      'the build page',
      `
        const { buildAssembly } = await import(${lib('assembly.mjs')});
        const { buildData } = await import(${lib('buildpage.mjs')});
        console.log(JSON.stringify((await buildData(await buildAssembly('frame/beside'))).build.order));
      `,
    );
    assert.equal(page.error, undefined);
    assert.match(page.steps[0].load[0], /^build inner \(frame\/made\) by itself/);
  } finally {
    done();
  }
});

test('a kit says its assembly sets values in a frame inside where a layout, set or from gives them, not where it only places it', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    const w = { value: 20, unit: 'mm', rule: 'Width', tweak: { min: 1, max: 100 } };
    object(ws, 'frame/block', { variables: { w, d: w, h: w } }, BOX);
    write(ws, 'projects/frame/layouts/row.json', { rows: [['A', 'B']] });
    assembly(ws, 'leg', tee({ id: 'block', object: 'block', at: [0, 0, 300] }));
    const row = (more) => ({ items: [{ id: 'leg', assembly: 'leg', repeat: { layout: 'row', step: 400, ...more } }] });
    assembly(ws, 'placed', row({}));
    assembly(ws, 'given', row({ rows: { 'block.w': [16] } }));
    const two = (more) => ({
      items: ['leg-0-0', 'leg-0-1'].map((id, i) => ({ id, assembly: 'leg', at: [400 * i, 0, 0], ...more })),
    });
    assembly(ws, 'by-set', two({ set: { 'block.w': 16 } }));
    assembly(ws, 'by-from', two({ from: { 'block.w': '12 + 4' } }));
    const said = (name) => {
      const kit = cad.json('kit', `frame/${name}`, '--json');
      assert.deepEqual(
        kit.frames.map((x) => x.items),
        [['leg-0-0', 'leg-0-1']],
      );
      return readme(ws, name).match(/`cad check frame\/leg` gives them.*$/m)[0];
    };
    assert.equal(said('placed'), '`cad check frame/leg` gives them.');
    for (const name of ['given', 'by-set', 'by-from'])
      assert.equal(
        said(name),
        `\`cad check frame/leg\` gives them, with the values that file has: \`frame/${name}\` sets others.`,
      );
    const wide = run(
      ws,
      'the block',
      `
        const { buildAssembly } = await import(${lib('assembly.mjs')});
        const wide = async (name) => (await buildAssembly('frame/' + name)).objects.find((o) => o.objName === 'block').built.values.w;
        console.log(JSON.stringify([await wide('placed'), await wide('given'), await wide('by-set'), await wide('by-from')]));
      `,
    );
    assert.deepEqual(wide, [20, 16, 16, 16]);
  } finally {
    done();
  }
});

test("the pictures of a frame inside are not another assembly's: two-left has its own beside those of left in two", () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    assembly(ws, 'two', { items: [{ id: 'left', assembly: 'arm' }] });
    assembly(ws, 'arm', tee());
    assembly(ws, 'two-left', tee());
    const drawn = (name) => {
      const r = cad.run('order', `frame/${name}`, '--preview');
      // (a machine whose Chrome is missing or too slow to draw the steps says so)
      if (/no Chrome|Chrome took|Chrome made/.test(r.out)) return null;
      assert.equal(r.status, 0, r.out);
      return r.out.match(/\S+\.png/g);
    };
    const inside = drawn('two'),
      other = inside && drawn('two-left');
    if (!other) return;
    assert.ok(inside.length > 1 && other.length > 1);
    assert.deepEqual(
      inside.filter((x) => other.includes(x)),
      [],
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
    cad.refused(why, 'kit', 'frame/outer');
    assert.match(JSON.parse(cad.refused('"frames"', 'order', 'frame/outer', '--json')).frames[0].stuck.text, /shut in/);
  } finally {
    done();
  }
});
