// cad's tests of a frame's bays: one finder (@rulecad/frames/check's baysOf, issue #507) for cad check's solve, frame.square, cad order and the build
// page, which follows joins through a post, so a corner-post box's top and bottom rings are squared as well as its four
// upright sides (issue #385). The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { workspace, write, BIN } from './helpers.mjs';

const lib = (name) => JSON.stringify(pathToFileURL(path.join(path.dirname(BIN), `../lib/${name}`)).href);
const PROJECT = { name: 'frame', material: 'PLA', objects: [] };
const generated = (frame) => ({ title: 'A generated frame', kind: 'fit', frame, items: [] });
// the 160 x 160 x 900 box the review found: four posts, the rails meeting the posts, never each other
const TALL = { kind: 'box', inside: [160, 160, 900], profile: '2020-misumi-hfs5', join: 'blind' };
const RINGS = ['x1-x2-y1-y2', 'x3-x4-y3-y4'];

test('a corner-post box: cad check gives frame.square for its six bays, its top and bottom rings too, and cad order squares all six', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', PROJECT);
    write(ws, 'projects/frame/assemblies/tall.json', generated(TALL));
    const square = cad.findings('check', 'frame/tall', '--json').filter((x) => x.code === 'frame.square'),
      beams = square.map((x) => [...x.refs.beams].sort().join('-'));
    assert.equal(square.length, 6, beams.join(', '));
    for (const ring of RINGS) assert.ok(beams.includes(ring), `the ring ${ring}: ${beams.join(', ')}`);
    // a ring's opening is the box's inside in plan, its diagonals set by its four rails' cuts (each butts a post)
    const ring = square.find((x) => [...x.refs.beams].sort().join('-') === RINGS[1]);
    assert.match(ring.text, /each 226\.27 mm across the 160 × 160 mm opening/);
    assert.match(ring.text, /x3 cut [\d.]+, x4 cut [\d.]+, y3 cut [\d.]+, y4 cut [\d.]+ mm/);
    // cad order: two sides squared flat, then the rest once the frame is joined, the rings among them, after the last join
    const { frame } = JSON.parse(cad('order', 'frame/tall', '--json')),
      squares = frame.steps.filter((x) => x.kind === 'square'),
      bays = squares.flatMap((x) => (x.lines ? x.lines.map((l) => l.split(':')[0]) : [x.items.join(', ')]));
    assert.equal(bays.length, 6, bays.join(' | '));
    assert.ok(bays.includes('x1, x2, y1 and y2') && bays.includes('x3, x4, y3 and y4'), bays.join(' | '));
    const lastJoin = Math.max(...frame.steps.filter((x) => x.kind === 'join').map((x) => x.n));
    assert.ok(squares.at(-1).n > lastJoin, 'the rings are squared once every join is made');
    // a ring's rails never meet each other, so it is never a side built flat on the bench
    assert.ok(frame.sides.every((x) => !RINGS.includes([...x.beams].sort().join('-'))));
    assert.equal(frame.bays.length, 6);
  } finally {
    done();
  }
});

test("the two readers of a frame's bays agree: cad check's solve and the build find the same bays on the kit's generated frames", () => {
  const { ws, done } = workspace();
  try {
    write(ws, 'projects/frame/project.json', PROJECT);
    const frames = {
      tall: TALL,
      box: { kind: 'box', inside: [300, 300, 350], profile: '2020-misumi-hfs5', join: 'blind', feet: 'levelling' },
      table: { kind: 'table', inside: [400, 300, 250], profile: '2020-misumi-hfs5', join: 'blind' },
      gantry: { kind: 'gantry', inside: [400, 500, 200], profile: '2020-misumi-hfs5', feet: 'levelling' },
      shelf: { kind: 'shelf', inside: [300, 250, 500], profile: '2020-misumi-hfs5', join: 'blind', shelves: 2 },
    };
    for (const [name, frame] of Object.entries(frames))
      write(ws, `projects/frame/assemblies/${name}.json`, generated(frame));
    const out = execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `
        const { buildAssembly } = await import(${lib('assembly.mjs')});
        const { frameModelOf } = await import(${lib('framecheck.mjs')});
        const { baysOf } = await import(${lib('framebuild.mjs')});
        const { placeItems, jointValues } = await import('@rulecad/model-link');
        const { mul } = await import('@rulecad/model-link/matrix');
        const key = (b) => [...b.beams].sort().join('-'), out = {};
        for (const name of ${JSON.stringify(Object.keys(frames))}) {
          const s = await buildAssembly('frame/' + name), fm = frameModelOf(s, { placeItems, jointValues, mul });
          out[name] = { check: fm.bays.map(key).sort(), build: baysOf(s).map(key).sort() };
        }
        console.log(JSON.stringify(out));
      `,
      ],
      { cwd: ws, encoding: 'utf8', env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') } },
    );
    const r = JSON.parse(out.trim().split('\n').at(-1));
    for (const [name, { check, build }] of Object.entries(r)) {
      assert.ok(check.length > 0, `${name} has bays`);
      assert.deepEqual(build, check, name);
    }
    assert.ok(RINGS.every((x) => r.tall.build.includes(x)));
  } finally {
    done();
  }
});
