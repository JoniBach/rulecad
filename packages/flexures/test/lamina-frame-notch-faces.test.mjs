// The frame finding (lamina.frame) names each face of the frame a part pushes on (#865). It told the faces apart by
// the way each was pushed, to a quarter turn, so the two faces of a V-notch whose pushes are less than a quarter turn
// apart were named as one push, their sum: a wedge pressing 26 N on one face and 28 N on the other read 'wedge pushing
// 47.09 N on one face of the frame'. The frame itself was loaded on each face all along; only the words were wrong.
// A face is now told by where it is as well as by the way it is pushed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { lamina, flexureMaterial } from '@rulecad/flexures';
import { sharesOf } from '../checks.mjs'; // (internal: the frame check's list of what bears on the frame)
import { absClose, byCode } from '../../../test/assert.mjs';

const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG' }),
  fdm = { line: 0.42, layer: 0.2 },
  poly = (points) => jscad.primitives.polygon({ points }),
  rect = (x0, y0, x1, y1) =>
    poly([
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ]);

// A blunt wedge on a parallel guide, pressed down into a V-notch of the frame that fits it: each of the notch's two
// faces stands 60° off the way the wedge is pressed, so the wedge pushes on them 30° either side of straight down,
// 60° apart. (frame-push-loads.mjs's wedge between two prongs, the prongs a notch.) Pressed 0.05 mm past where it
// seats, so it bears on both faces all along them.
function notched() {
  const L = 35,
    s = L + 3, // the wedge's tip, at rest
    press = 2.1,
    c = s - (3 * press * press) / (5 * L), // under the tip once pressed (the leaves draw it back as they bend)
    tan = Math.tan(Math.PI / 3),
    apex = -13 - press + 0.05,
    hw = (-12 - apex) * tan; // the notch's half width at the block's top
  return {
    height: 6,
    gap: 0.3,
    material: petg,
    printer: fdm,
    check: { across: false, fe: false },
    kinematic: false,
    physics: { steps: 10 },
    grip: [rect(-11, -31, 0.5, 7), rect(-11, -31, c + 11, -26)],
    ground: [
      rect(-10, -30, 0.5, 6), // the guide's root block
      rect(-10, -30, c + 10, -26), // the bottom bar
      poly([
        [c - 8, -26],
        [c + 8, -26],
        [c + 8, -12],
        [c + hw, -12],
        [c, apex],
        [c - hw, -12],
        [c - 8, -12],
      ]), // the block, a V-notch in its top
    ],
    bodies: {
      wedge: [
        poly([
          [s - 3, 0.5],
          [s - 3, -13 + 3 / tan],
          [s, -13],
          [s + 3, -13 + 3 / tan],
          [s + 3, 0.5],
        ]),
      ],
    },
    joints: {
      guide: {
        kind: 'parallelGuide',
        params: { length: L, thickness: 0.84, gap: 6, shuttle: 3, base: 3, into: 0.84 },
        at: [0, -4],
        from: 'ground',
        to: 'wedge',
      },
    },
    states: { pressed: { guide: -press } },
    sequence: ['rest', 'pressed'],
  };
}

test('a wedge pressed into a V-notch pushes on its two faces, and the frame finding names two pushes', async () => {
  const m = await lamina(notched()),
    frame = byCode(m, 'lamina.frame'),
    show = frame.map((f) => `${f.level} ${f.text}`).join('; ');
  // (in the physics the wedge bears on each face from both sides, the wedge's corners on the notch and the notch's on
  // the wedge, so the frame is loaded with four pushes, two to a face)
  const pressed = m.frames.findLast((x) => x.to === 'pressed'),
    faces = pressed.forces.filter((x) => x.kind === 'contact').flatMap((x) => x.faces || []);
  assert.ok(faces.length >= 2, `the physics finds the notch's two faces: ${JSON.stringify(pressed.forces)}`);
  const loads = frame.flatMap((f) => f.loads || f.shown?.loads || []),
    pushes = loads.filter((l) => l.kind === 'contact' && l.by === 'wedge');
  assert.equal(pushes.length, 2, `a push on each face of the notch: ${show}`);
  for (const l of pushes) {
    assert.equal(l.face, true);
    // each face takes the press shared by two faces 30° off it: over half of it, and not the whole
    assert.ok(l.force > 20 && l.force < 35, `each face pushed with its own share: ${JSON.stringify(pushes)}`);
  }
  assert.match(show, /wedge pushing [\d.]+ N on one face of the frame, wedge pushing [\d.]+ N on one face/);
});

// The list itself, on loads written out: what bears, where and how hard
const push = (by, at, force, more = {}) => ({ kind: 'contact', by, at, force, moment: 0, ...more });
const along = (deg, n) => [n * Math.cos((deg * Math.PI) / 180), n * Math.sin((deg * Math.PI) / 180)];

test('two faces pushed less than a quarter turn apart are two pushes, each with its own force', () => {
  // a V-notch's faces, meeting at its apex: pushed 60° apart, both within the quarter turn round straight down
  const got = sharesOf([
    push('wedge', [1.5, 0.9], along(-60, 12), { face: true }),
    push('wedge', [-1.5, 0.9], along(-120, 9), { face: true }),
  ]);
  assert.deepEqual(
    got.map((x) => [x.by, x.force, x.face]),
    [
      ['wedge', 12, true],
      ['wedge', 9, true],
    ],
  );
});

test('one face that both sides bear on is one push, the two added', () => {
  // the physics gives a face once for the part's corners on the frame and once for the frame's on the part
  const got = sharesOf([
    push('wedge', [1.5, 0.9], along(-60, 12), { face: true }),
    push('wedge', [1.2, 0.727], along(-61, 5), { face: true }),
    push('wedge', [-1.5, 0.9], along(-120, 9), { face: true }),
  ]);
  assert.equal(got.length, 2, JSON.stringify(got));
  absClose(got[0].force, 17, 0.01, 'the face borne on twice');
  assert.equal(got[1].force, 9);
});

test('two faces pushed the same way but a step apart are two pushes, and two walls facing each other are two', () => {
  const steps = sharesOf([
    push('bar', [0, 0], [0, -10], { face: true }),
    push('bar', [8, -3], [0, -6], { face: true }), // 3 mm lower: another face
  ]);
  assert.deepEqual(
    steps.map((x) => x.force),
    [10, 6],
  );
  const walls = sharesOf([
    push('disc', [2, 0], [20, 0], { face: true }),
    push('disc', [-2, 0], [-19, 0], { face: true }),
  ]);
  assert.deepEqual(
    walls.map((x) => x.force),
    [20, 19],
    'not their sum, which all but cancels',
  );
});

test('what bears on no face in particular is added up by what bears, as before', () => {
  const got = sharesOf([
    push('pusher', [0, 0], [3, 0]),
    push('pusher', [9, 4], [4, 0]),
    { kind: 'spring', by: 'guide', at: [0, 0], force: [0, 2], moment: 0 },
    { kind: 'spring', by: 'guide', at: [0, 6], force: [0, 1], moment: 0 },
  ]);
  assert.deepEqual(got, [
    { kind: 'contact', by: 'pusher', force: 7 },
    { kind: 'spring', by: 'guide', force: 3 },
  ]);
});
