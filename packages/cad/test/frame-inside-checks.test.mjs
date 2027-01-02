// cad check of an assembly that holds frames (issue #1181): each is judged by the checks it gets by itself, so a frame
// that fails by itself fails the whole, or a warning says it was not judged. An assembly that held an overloaded box
// passed. What a kit and cad order give of a frame inside is in frame-inside.test.mjs. The shared helpers are in
// ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { workspace, object, write, runNode, BIN, BOX } from './helpers.mjs';

const lib = (name) => JSON.stringify(pathToFileURL(path.join(path.dirname(BIN), `../lib/${name}`)).href);
const profile = '2020-misumi-hfs5';
const beam = (id, from, to) => ({ id, beam: { profile }, from, to });
const assembly = (ws, name, a) =>
  write(ws, `projects/frame/assemblies/${name}.json`, { title: name, kind: 'fit', ...a });
const holds = (ws, name, ...items) => assembly(ws, name, { items });
const project = (ws) => write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
// a box on levelling feet with `mass` kg on the middle of each of two rails: 400 is far too much
const box = (mass) => ({
  frame: { kind: 'box', inside: [300, 300, 350], profile, join: 'blind', feet: 'levelling' },
  loads: ['x3', 'x4'].map((id) => ({ mass, at: `${id}.top@50%`, note: 'Half of what the box carries' })),
  items: [],
});
// a post and an arm bolted down at the post's foot, with a mass at the arm's end
const arm = (mass, more = {}) => ({
  frame: { supports: { 'p1.a': 'fixed' } },
  items: [beam('p1', [0, 0, 0], [0, 0, 300]), beam('y1', [0, 10, 150], [0, 210, 150])],
  joins: [{ kind: 'blind', a: 'y1.a', b: 'p1.top@150' }],
  loads: [{ mass, at: 'y1.b', note: 'What the arm carries' }],
  ...more,
});
const check = (cad, name) => {
  const r = cad.run('check', `frame/${name}`, '--json');
  return { status: r.status, findings: JSON.parse(r.stdout).findings };
};
const of = (r, code, level) => r.findings.filter((x) => x.code === code && (!level || x.level === level));
const fails = (r) => r.findings.filter((x) => x.level === 'fail');

test('an overloaded box fails the assembly that holds it, one deep and two, with its own findings under its name; its kit is refused', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    assembly(ws, 'heavy', box(400));
    holds(ws, 'holds', { id: 'inner', assembly: 'heavy' });
    holds(ws, 'deep', { id: 'cell', assembly: 'holds' });
    const own = check(cad, 'heavy');
    assert.equal(own.status, 1);
    assert.ok(fails(own).length > 5);
    for (const [name, way] of [
      ['holds', 'inner'],
      ['deep', 'cell.inner'],
    ]) {
      const r = check(cad, name);
      assert.equal(r.status, 1, name);
      // every failure and warning of the box, each once, by the way to it
      const bad = (x) => x.level === 'fail' || x.level === 'warn';
      assert.deepEqual(
        r.findings.filter(bad).map((x) => [x.level, x.code, x.text]),
        own.findings.filter(bad).map((x) => [x.level, x.code, `${way}: ${x.text}`]),
      );
      for (const x of fails(r)) assert.deepEqual([x.refs.frame, x.refs.assembly], [way, 'frame/heavy']);
      // its feet are judged at the load its own solve puts on them, and nowhere at a default
      assert.deepEqual(
        of(r, 'fitting.margin').map((x) => x.values.load ?? x.text),
        of(own, 'fitting.margin').map((x) => x.values.load ?? x.text),
      );
      assert.ok(!r.findings.some((x) => /no frame is solved here/.test(x.text)));
      // what the whole says of every part is said once
      for (const code of ['overlap', 'mass.parts', 'frame.cut', 'schema'])
        assert.equal(of(r, code).length, of(own, code).length, code);
      const [said, ...more] = of(r, 'frame.inside');
      assert.deepEqual([said.level, more.length], ['info', 0]);
      assert.match(
        said.text,
        /: under its own loads, and held where its own file holds it \(z1\.a, z2\.a, z3\.a, z4\.a\)\./,
      );
      assert.match(
        said.text,
        new RegExp(`What else of frame/${name} rests on it, pulls on it or holds it is not in that`),
      );
    }
    cad.refused(/cad check fails \d+ checks \(inner: x3 at x3\.top@50% sags/, 'kit', 'frame/holds');
    // a box that holds what it carries passes there as it does by itself
    assembly(ws, 'heavy', box(2.5));
    assert.equal(check(cad, 'deep').status, 0);
  } finally {
    done();
  }
});

test('frames alike are judged once, one whose values the whole sets is judged with those; one turned over is judged and warned of', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    const w = { value: 20, unit: 'mm', rule: 'Width', tweak: { min: 1, max: 2000 } };
    object(ws, 'frame/block', { variables: { w, d: { ...w, value: 10 }, h: { ...w, value: 10 } } }, BOX);
    // the arm carries a hundredth of a kilogram for each millimetre of the block's width: 0.2 kg as its file has it
    const light = arm('block.w / 100');
    light.items.push({ id: 'block', object: 'block', at: [0, 0, 300] });
    assembly(ws, 'light', light);
    holds(
      ws,
      'row',
      { id: 'left', assembly: 'light' },
      { id: 'right', assembly: 'light', at: [400, 0, 0], rotate: [0, 0, 90] },
    );
    const row = check(cad, 'row');
    assert.equal(row.status, 0, JSON.stringify(fails(row)));
    assert.equal(of(row, 'frame.solve').length, 1);
    assert.match(of(row, 'frame.solve')[0].text, /^left and right: the frame is solved/);
    assert.deepEqual(of(row, 'frame.solve')[0].refs.frames, ['left', 'right']);
    assert.deepEqual(
      of(row, 'frame.inside').map((x) => x.level),
      ['info'],
    );
    // a layout's key 1500 wide has the arm of its copy carry 15 kg; another arm is turned over
    write(ws, 'projects/frame/layouts/keys.json', { rows: [[['A', 1500]]] });
    holds(
      ws,
      'row',
      { id: 'left', assembly: 'light' },
      { id: 'wide', assembly: 'light', at: [4000, 0, 0], repeat: { layout: 'keys', step: 1, width: 'block.w' } },
      { id: 'over', assembly: 'light', at: [8000, 0, 900], rotate: [180, 0, 0] },
    );
    const set = check(cad, 'row');
    assert.equal(set.status, 1);
    assert.ok(
      fails(set).length > 0 && fails(set).every((x) => x.refs.frame === 'wide-0-0'),
      JSON.stringify(fails(set)),
    );
    assert.deepEqual(
      of(set, 'frame.inside', 'info').map((x) => [
        x.refs.frame,
        / but with the values frame\/row sets in it/.test(x.text),
      ]),
      [
        ['left', false],
        ['wide-0-0', true],
      ],
    );
    // the one turned over is alike with the first, and its warning names it alone
    assert.deepEqual(
      of(set, 'frame.inside', 'warn').map((x) => x.text.replace(/:.*/, '')),
      ['over (frame/light) was judged standing as its own file has it, and here it is turned 180° from that'],
    );
  } finally {
    done();
  }
});

test('a frame inside is judged where a guess holds it, in every pose the whole turns it to, and each finding lies in the whole', () => {
  const { ws, cad, done } = workspace();
  try {
    project(ws);
    // nothing says where it is held
    assembly(ws, 'loose', arm(0.1, { frame: undefined }));
    // one beam with no join is a frame where its file says so
    assembly(ws, 'rail', {
      frame: { supports: { 'x1.a': 'pinned', 'x1.b': 'pinned' } },
      items: [beam('x1', [0, 0, 0], [1000, 0, 0])],
      loads: [{ mass: 300, at: 'x1.top@50%', note: 'Far too much' }],
    });
    assembly(ws, 'swing', {
      items: [
        { id: 'post', beam: { profile }, from: [0, -300, 0], to: [0, -300, 300] },
        { id: 'loose', assembly: 'loose' },
        { id: 'rail', assembly: 'rail', at: [0, 500, 50], rotate: [0, 0, 90] },
      ],
      joints: [
        {
          id: 'tilt',
          type: 'revolute',
          parent: { item: 'post', at: [0, 0, 300], axis: [1, 0, 0] },
          child: { item: 'loose', at: [0, 0, 0], axis: [1, 0, 0] },
          min: 0,
          max: 90,
        },
      ],
      poses: { up: { tilt: 0 }, down: { tilt: 90 } },
    });
    const r = check(cad, 'swing');
    assert.equal(r.status, 1);
    const inside = of(r, 'frame.inside').map((x) => `${x.level} ${x.text}`);
    assert.ok(
      inside.some((t) => /^info loose .* held at [\w., ]+, which is a guess: .* "frame": \{ "supports" \}/.test(t)),
      inside.join('\n'),
    );
    assert.ok(
      inside.some((t) => /^warn loose \(frame\/loose\) was judged .* turned 90° from that \(pose down\)/.test(t)),
      inside.join('\n'),
    );
    // the whole a frame too, with the same beams and the same fault: each says its own
    assembly(ws, 'over', arm(40));
    assembly(ws, 'both', { ...arm(40), items: [...arm(40).items, { id: 'inner', assembly: 'over', at: [500, 0, 0] }] });
    const both = of(check(cad, 'both'), 'frame.deflection', 'fail').map((x) => x.text),
      whole = both.filter((x) => !x.startsWith('inner: '));
    assert.ok(whole.length > 0);
    assert.equal(both.length, 2 * whole.length, both.join('\n'));
    const sag = of(r, 'frame.deflection', 'fail').find((x) => x.refs.frame === 'rail'),
      own = of(check(cad, 'rail'), 'frame.deflection', 'fail').find((x) => `rail: ${x.text}` === sag.text);
    // a quarter turn about z, then moved
    assert.deepEqual(
      sag.at.map(Math.round),
      [-own.at[1], own.at[0] + 500, own.at[2] + 50].map((x) => Math.round(x) || 0),
    );
  } finally {
    done();
  }
});

test('a frame inside that cannot be judged is warned of, with the reason and the command that judges it', () => {
  const { ws, done } = workspace();
  try {
    project(ws);
    assembly(ws, 'arm', arm(0.1));
    holds(ws, 'outer', { id: 'inner', assembly: 'arm' });
    const out = runNode(
      'the judge that fails',
      [
        '--input-type=module',
        '-e',
        `
        const { buildAssembly } = await import(${lib('assembly.mjs')});
        const { withFramesInside } = await import(${lib('insidechecks.mjs')});
        const own = [{ level: 'pass', text: 'its own', code: 'overlap' }];
        const r = withFramesInside(await buildAssembly('frame/outer'), own, () => { throw new Error('no solver here'); });
        console.log(JSON.stringify(r));
      `,
      ],
      { cwd: ws, env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') } },
    );
    const [first, warn, ...more] = JSON.parse(out.trim().split('\n').at(-1));
    assert.deepEqual([first.text, more.length], ['its own', 0]);
    assert.deepEqual(
      [warn.level, warn.code, warn.refs],
      ['warn', 'frame.inside', { frame: 'inner', assembly: 'frame/arm' }],
    );
    assert.match(
      warn.text,
      /^inner \(frame\/arm\): not judged as a frame, .*: no solver here\. cad check frame\/arm judges it by itself$/,
    );
  } finally {
    done();
  }
});
