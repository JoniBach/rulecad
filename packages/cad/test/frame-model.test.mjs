// cad's tests of the frame model's steps (issue #470): cad's adapter (lib/framecheck.mjs) reads a built assembly in
// named steps, frameSetting (with frameOptions), frameBeams, framePoses and frameInputOf, into plain data; the frame
// package's check (@rulecad/frames/check, issue #507) takes it on in its own steps, frameBeams, frameLoads,
// frameSupports, frameJoins, frameMesh and guessSupports. Each is called here on its own, on a small frame: the kit's box (the frame machine's, four posts
// on levelling feet with 5 kg on its top) and a rail on the floor with a loose beam beside it. The shared helpers are
// in ./helpers.mjs.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { workspace, write, BIN, CAD } from './helpers.mjs';
import { mountStation } from '@rulecad/frames/check';
import { frameOptions } from '../lib/framecheck.mjs';

const lib = (name) => JSON.stringify(pathToFileURL(path.join(path.dirname(BIN), `../lib/${name}`)).href);
const BOX = JSON.parse(
  fs.readFileSync(
    fileURLToPath(new URL('../create-rulecad/machines/frame/projects/frame/assemblies/box.json', CAD)),
    'utf8',
  ),
);
const beam = (id, from, to) => ({ id, beam: { profile: '2020-misumi-hfs5' }, from, to });
// a 600 mm rail lying on the floor with 1 kg on its middle, and a beam beside it joined to nothing
const RAIL = {
  title: 'A rail on the floor',
  kind: 'fit',
  items: [beam('x1', [0, 0, 10], [600, 0, 10]), beam('y1', [0, 100, 10], [0, 300, 10])],
  loads: [{ mass: 1, at: 'x1.top@50%' }],
};

// Each step run in turn on each frame, in a workspace of its own, and what each gives, as plain data
const { ws, done } = workspace();
after(done);
let seen = null;
function steps() {
  if (seen) return seen;
  write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
  write(ws, 'projects/frame/assemblies/box.json', BOX);
  // on the floor, its supports guessed at its lowest ends; held at the rail's ends, the loose beam is left out
  write(ws, 'projects/frame/assemblies/rail.json', { ...RAIL, frame: { limit: 2 } });
  write(ws, 'projects/frame/assemblies/held.json', {
    ...RAIL,
    frame: { supports: { 'x1.a': 'pinned', 'x1.b': 'resting' } },
  });
  const out = execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
      const { buildAssembly } = await import(${lib('assembly.mjs')});
      const F = await import(${lib('framecheck.mjs')});
      const C = await import('@rulecad/frames/check');
      const helpers = await import('@rulecad/model-link');
      const out = {};
      for (const name of ['box', 'rail', 'held']) {
        const s = await buildAssembly('frame/' + name);
        const set = F.frameSetting(s, helpers), cad = F.frameBeams(set);
        const fp = F.framePoses(set, cad.beams), { input } = F.frameInputOf(s, helpers);
        const fb = C.frameBeams(input.beams, input.missing), beams = [...fb.beams.keys()];
        const fl = C.frameLoads(input, fb.beams, input.poses);
        const sp = C.frameSupports(input, fb.beams, input.down), joins = C.frameJoins(input.joins, fb, sp.supports);
        const supports = sp.supports.map((x) => ({ where: x.where, how: x.how, why: x.why })); // (before the guess changes them)
        const mesh = C.frameMesh(fb.beams, joins, input.panels);
        const keep = (x) => fb.beams.has(x.beam?.id ?? x.mount?.beam.id), supportMap = {};
        for (const x of sp.supports.filter(keep)) supportMap[mesh.nodeAt(x.beam, x.z)] = x.how;
        const guess = C.guessSupports({ supports: sp.supports, keep, mesh, supportMap, down: set.down });
        out[name] = {
          setting: { down: set.down, opts: set.opts, items: set.ids.length },
          beams: { beams, left: fb.left, riding: cad.riding.length, missing: fb.missing },
          stations: Object.fromEntries([...fb.beams.values()].map((b) => [b.id, [...b.stations].sort((p, q) => p - q)])),
          poses: { poses: fp.poses.map((p) => p.label), together: fp.together },
          loads: {
            loads: fl.loads.map((l) => ({ where: l.where, beam: l.beam?.id, z: l.z, kg: l.kg })),
            carried: fl.carried.map((c) => ({ id: c.id, beam: c.mount.beam.id })),
            cases: fl.cases.length, loose: input.loose, unknown: input.unknown, onJoints: fl.onJoints.length,
          },
          supports: {
            supports,
            feet: [...sp.feet].map(([id, f]) => ({ id, where: f.where, by: f.by })),
          },
          joins: { joins: joins.length, left: fb.left, beams: [...fb.beams.keys()] },
          mesh: {
            nodes: Object.keys(mesh.nodes).length,
            elements: mesh.elements.length,
            links: mesh.elements.filter((q) => q.section === 'link').length,
            springs: mesh.springs.length,
            bays: mesh.bays.map((b) => [...b.beams].sort().join('-')).sort(),
          },
          guess: guess && { supports: guess.supports, free: guess.free.length },
        };
      }
      console.log(JSON.stringify(out));
    `,
    ],
    { cwd: ws, encoding: 'utf8', env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') } },
  );
  seen = JSON.parse(out.trim().split('\n').at(-1));
  return seen;
}

test('frameOptions: the assembly\'s "frame" options, refused by name where one is wrong', () => {
  const s = (frame) => ({ a: { frame }, num: (x) => x });
  assert.deepEqual(frameOptions({ a: {} }), {});
  assert.deepEqual(frameOptions(s({ limit: 2 })), { limit: 2 });
  assert.throws(() => frameOptions(s([])), /^Error: frame is \{ "supports", "limit"/);
  assert.throws(() => frameOptions(s({ sag: 1 })), /frame has no "sag": it takes supports, limit, points/);
  assert.throws(() => frameOptions(s({ rack: { push: 1 } })), /frame.rack has no "push"/);
  assert.throws(
    () => frameOptions(s({ rack: { load: 0 } })),
    /frame.rack.load is the side push in N, above 0 \(got 0\)/,
  );
});

test('frameSetting: down from the assembly\'s gravity, and its "frame" options', () => {
  const { box, rail } = steps();
  assert.deepEqual(box.setting.down, [0, 0, -1]);
  assert.deepEqual(box.setting.opts, {});
  assert.deepEqual(rail.setting.opts, { limit: 2 });
  assert.ok(box.setting.items > 12, 'the beams and the feet and caps on them');
});

test('frameBeams: every placed, still beam, each with its two ends as its first stations', () => {
  const { box, rail } = steps();
  assert.deepEqual(box.beams.beams.sort(), ['x1', 'x2', 'x3', 'x4', 'y1', 'y2', 'y3', 'y4', 'z1', 'z2', 'z3', 'z4']);
  assert.deepEqual([box.beams.left, box.beams.missing, box.beams.riding], [[], [], 0]);
  assert.deepEqual(rail.beams.beams, ['x1', 'y1']);
});

test('framePoses: a frame with no moving joint is solved as drawn alone', () => {
  const { box } = steps();
  assert.deepEqual(box.poses.poses, ['as drawn']);
  assert.deepEqual(box.poses.together, { joints: [], how: null });
});

test("frameLoads: the assembly's masses at stations on their beams, and the feet and caps as items carried", () => {
  const { box, rail } = steps();
  assert.deepEqual(box.loads.loads, [
    { where: 'x3.top@50%', beam: 'x3', z: 150, kg: 2.5 },
    { where: 'x4.top@50%', beam: 'x4', z: 150, kg: 2.5 },
  ]);
  assert.deepEqual(box.stations.x3, [0, 150, 300]);
  assert.equal(box.loads.carried.length, 8);
  assert.ok(box.loads.carried.every((c) => /^(foot|cap)-z\d/.test(c.id) && c.beam === c.id.match(/z\d/)[0]));
  assert.deepEqual([box.loads.cases, box.loads.loose, box.loads.unknown, box.loads.onJoints], [1, [], [], 0]);
  assert.deepEqual(rail.loads.loads, [{ where: 'x1.top@50%', beam: 'x1', z: 300, kg: 1 }]);
});

test('frameSupports: the beam ends its feet stand under, else its lowest ends, else the supports it says', () => {
  const { box, rail, held } = steps();
  assert.deepEqual(
    box.supports.supports.map((x) => [x.where, x.why]),
    [1, 2, 3, 4].map((i) => [`z${i}.a`, `foot-z${i}, a levelling-foot`]),
  );
  assert.ok(box.supports.supports.every((x) => x.how === 'pinned'));
  assert.deepEqual(
    box.supports.feet,
    [1, 2, 3, 4].map((i) => ({ id: `foot-z${i}`, where: `z${i}.a`, by: 'address' })),
  );
  assert.deepEqual(
    rail.supports.supports.map((x) => `${x.where} ${x.how}, ${x.why}`),
    ['x1.a', 'x1.b', 'y1.a', 'y1.b'].map((x) => `${x} pinned, a lowest end`),
  );
  assert.deepEqual(held.supports.supports, [
    { where: 'x1.a', how: 'pinned', why: 'frame.supports' },
    { where: 'x1.b', how: 'resting', why: 'frame.supports' },
  ]);
});

test('frameJoins: each join between beams of the frame, and a beam no support holds through joins left out', () => {
  const { box, held } = steps();
  assert.equal(box.joins.joins, 16);
  assert.deepEqual(box.joins.left, []);
  assert.equal(held.joins.joins, 0);
  assert.deepEqual(held.joins.left, ['y1']);
  assert.deepEqual(held.joins.beams, ['x1']);
});

test("frameMesh: a node at each station, an element between, a link and a spring for each join, and the box's six bays", () => {
  const { box, held } = steps();
  // the posts cut at their ends and at each rail's join (four elements on three stations between), x3 and x4 at their
  // loads, the other rails whole: 22 beam elements, and one link from each join's place to its beam's end
  assert.deepEqual(box.stations.z1, [0, 28.5, 398.5, 408.5]);
  assert.deepEqual([box.mesh.nodes, box.mesh.elements, box.mesh.links, box.mesh.springs], [34, 38, 16, 16]);
  assert.deepEqual(
    box.mesh.bays,
    ['x1-x3-z1-z2', 'x1-x2-y1-y2', 'x2-x4-z3-z4', 'x3-x4-y3-y4', 'y1-y3-z1-z3', 'y2-y4-z2-z4'].sort(),
  );
  assert.deepEqual([held.mesh.nodes, held.mesh.elements, held.mesh.bays], [3, 2, []]);
});

test('guessSupports: a beam on the floor pinned at its lowest ends would spin, so they rest; said supports are kept', () => {
  const { box, rail, held } = steps();
  assert.equal(box.guess, null);
  assert.equal(held.guess, null);
  assert.deepEqual(
    rail.guess.supports,
    ['x1.a', 'x1.b', 'y1.a', 'y1.b'].map((where) => ({
      where,
      how: 'resting',
      why: 'a lowest end of a beam lying on its face',
    })),
  );
  assert.ok(rail.guess.free > 0);
});

test('mountStation: a mount on a slide moves along its beam with the joint, held within the beam', () => {
  const joint = { id: 'g1', type: 'prismatic', a: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 50] };
  const mt = { joint, beam: { L: 300 } };
  assert.equal(mountStation(mt, {}), 50);
  assert.equal(mountStation(mt, { g1: [100] }), 150);
  assert.equal(mountStation(mt, { g1: [400] }), 300);
  assert.equal(mountStation({ ...mt, joint: { ...joint, type: 'revolute' } }, { g1: [100] }), 50);
  // on a second beam a riding beam rests on: turned by its sign, moved by its shift
  assert.equal(mountStation({ ...mt, sign: -1, shift: 300 }, { g1: [100] }), 150);
});
