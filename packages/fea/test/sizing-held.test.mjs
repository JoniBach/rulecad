// Frame sizing's deflection limit on a member, measured from where the member is held (issue #385): cad holds every
// beam of a frame to its span over 360, and a short beam hanging from the middle of a long rail moves down with the rail.
// Its own bending is what the limit is for, so `held` takes the line through its movement where it is held away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sizing } from '@rulecad/fea/frame';

const material = { E: 70000, nu: 0.33, density: 2.7, strength: 205 };
const bar = (b) => ({
  name: `bar ${b}`,
  section: { A: b * b, Iy: b ** 4 / 12, Iz: b ** 4 / 12, J: 0.141 * b ** 4, cy: b / 2, cz: b / 2 },
  material,
});
const el = (b) => ({ section: bar(b).section, material });
// a 1000 mm rail of 20 mm bar on its ends (held from twisting at one), 200 N on its middle, and a 60 mm stub hanging from that middle;
// a 300 mm arm fixed at one end, as a cantilever, beside it
const model = {
  nodes: { a: [0, 0, 0], m: [500, 0, 0], b: [1000, 0, 0], s: [500, 0, -60], c: [0, 500, 0], t: [300, 500, 0] },
  elements: [
    { id: 'r1', of: 'rail', a: 'a', b: 'm', ...el(20) },
    { id: 'r2', of: 'rail', a: 'm', b: 'b', ...el(20) },
    { id: 'stub', a: 'm', b: 's', ...el(20) },
    { id: 'arm', a: 'c', b: 't', ...el(20) },
  ],
  supports: { a: { x: true, y: true, z: true, rx: true }, b: { y: true, z: true }, c: 'fixed' },
  loads: [
    { node: 'm', force: [0, 0, -200] },
    { node: 't', force: [0, 0, -20] },
  ],
};
const stubSag = (more) => {
  const r = sizing(model, {
    groups: { rail: ['rail'] },
    choices: [bar(20)],
    limits: { deflection: [{ member: 'stub', limit: 0.1, along: [0, 0, -1], ...more }] },
  });
  return r.checks.find((x) => x.limit === 'deflection' && x.where === 'stub').value;
};

test("a member's deflection limit with held reads its own bending, not the movement of what carries it", () => {
  const moved = stubSag({}),
    own = stubSag({ held: [0] });
  // the rail's middle drops P L³ / 48 E I = 200 × 1000³ / (48 × 70000 × 13333) ≈ 4.46 mm, and the stub with it
  assert.ok(moved > 4.4 && moved < 4.5, `${moved} mm`);
  assert.ok(own < 1e-6, `${own} mm of its own`);
  // a cantilever held at its root keeps its tip's drop: P L³ / 3 E I = 20 × 300³ / (3 × 70000 × 13333) ≈ 0.193 mm
  const r = sizing(model, {
    groups: { rail: ['rail'] },
    choices: [bar(20)],
    limits: { deflection: [{ member: 'arm', limit: 1, along: [0, 0, -1], held: [0] }] },
  });
  const tip = r.checks.find((x) => x.where === 'arm').value;
  assert.ok(Math.abs(tip - 0.193) < 0.01, `${tip} mm at the tip`);
});

test('a held that is not a list of distances is refused by name', () => {
  for (const held of ['0', [], ['a'], [Infinity]])
    assert.throws(
      () => stubSag({ held }),
      (e) => e.code === 'fea.frame.input' && /held is a list of distances/.test(e.message),
      JSON.stringify(held),
    );
});
