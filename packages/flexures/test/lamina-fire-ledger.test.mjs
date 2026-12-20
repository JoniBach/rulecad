// Where a shot's stored energy is as the disc leaves, counted in full (#862). The disc's spin is the disc's, the energy
// still held where parts are pressed into what they hit is its own share (on the kit's flat launcher it was 62% of what
// was stored, reported as "lost in its steps and contacts"), and when the steps made energy rather than lost it, the
// report says the simulation gained it instead of printing a loss below nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { lamina, flexureMaterial } from '@rulecad/flexures';
import { readPhysics } from '../behaviour.mjs';

const rect = (x0, y0, x1, y1) =>
  jscad.primitives.rectangle({
    size: [Math.abs(x1 - x0), Math.abs(y1 - y0)],
    center: [(x0 + x1) / 2, (y0 + y1) / 2],
  });
const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG' });
const fdm = { line: 0.42, layer: 0.2, wall_min: 0.84 };

// The test shot of lamina-fire-energy.test.mjs: a pusher on a parallel guide drawn back 5 mm throws a loose 0.5 g disc
// between two rails, and comes to rest pressed into the rails' ends
const L = 30,
  t = 0.84,
  half = 4 + t + 1,
  g = 0.3;
const shot = () =>
  lamina({
    height: 6,
    gap: g,
    material: { ...petg, density: 1.27 },
    printer: fdm,
    check: { fe: false, frame: false, across: false, body: false },
    ground: [
      rect(-8, -6, 0.5, 6),
      rect(-8, -14, -5, half + 10),
      rect(-8, half + 8, L + 1.1, half + 10),
      rect(L + 1, half + g, L + 3.3 - g, half + 20),
      rect(L + 6.7 + g, half + g, L + 13, half + 20),
      rect(L + 10.5, -14, L + 13, half + g),
      rect(-8, -14, L + 13, -11.5),
    ],
    bodies: { pusher: rect(L, -half, L + 10, half) },
    joints: {
      spring: {
        kind: 'parallelGuide',
        params: { length: L, thickness: t, gap: 8, shuttle: 3, base: 3, fillet: 1, into: t },
        at: [0, 0],
        angle: 0,
        from: 'ground',
        to: 'pusher',
      },
    },
    free: { disc: { shape: rect(L + 3.6, half + g, L + 6.4, half + g + 20), mass: 0.5 } },
    states: { drawn: { spring: -5 } },
    sequence: ['rest', 'drawn'],
    fire: { from: 'drawn', disc: 'disc', duration: 0.01 },
  });

// The shares the report prints, read back from its text
const shares = (text) => {
  const m = text.match(
    /Of what was stored, as it leaves: (\d+)% in disc(?: \((\d+)% in its flight, (\d+)% in its spin\))?, (\d+)% in the other parts moving, (\d+)% still in the springs, (\d+)% held where parts are pressed into what they hit, (\d+)% in the flexures' own motion, (\d+)% taken by the simulation's damping, and (?:(\d+)% lost in its steps and contacts|the simulation's steps gained (\d+)%)/,
  );
  assert.ok(m, text);
  const [, disc, , , parts, springs, pressed, nodes, damped, lost, gained] = m.map((x) => (x == null ? x : +x));
  return { disc, parts, springs, pressed, nodes, damped, rest: lost ?? -gained };
};

test("the test shot's report counts the disc's spin and the parts pressed together, and its shares make up what was stored", async () => {
  const m = await shot(),
    f = m.findings.find((x) => x.code === 'lamina.fire' && x.exit);
  assert.ok(f && f.level === 'info', f?.text);
  const ex = f.exit,
    bodies = Object.values(ex.kinetic).reduce((a, x) => a + x, 0);
  // the disc's spin and what is held in the contacts are measured, and none is below nothing
  assert.ok(Number.isFinite(ex.spin) && ex.spin >= 0, `spin ${ex.spin}`);
  assert.ok(Number.isFinite(ex.contacts) && ex.contacts > 0.05 * f.stored, `contacts ${ex.contacts}`);
  // every share, the rest with them, makes up what was stored
  const sum = ex.energy + ex.spin + bodies + ex.spring + ex.contacts + ex.nodes + ex.damped + f.unaccounted;
  assert.ok(Math.abs(sum - f.stored) < 1e-12, `${sum} against ${f.stored}`);
  // and what no share names is small: the named shares make up what was stored within 2% (it was 21%, most of it
  // the pusher pressed into the rails' ends)
  assert.ok(Math.abs(f.unaccounted) < 0.02 * f.stored, `unaccounted ${f.unaccounted} of ${f.stored}`);
  // the printed shares say the same, and add to 100% within a point of rounding each
  const s = shares(f.text),
    pc = (x) => Math.round((x / f.stored) * 100);
  assert.equal(s.disc, pc(ex.energy + ex.spin));
  assert.equal(s.pressed, pc(ex.contacts));
  const printed = Object.values(s).reduce((a, x) => a + x, 0);
  assert.ok(Math.abs(printed - 100) <= 3, `printed shares add to ${printed}%`);
});

// A solved mechanism with a shot made up to order, read as the report reads it
const report = (exit, stored = 0.01) => {
  const out = [];
  readPhysics({
    sim: { transitions: [], strain: {}, fire: { stored, speeds: { disc: exit.speed }, exit, pressed: 0, scaled: 0 } },
    spec: { fire: { from: 'drawn', disc: 'disc' } },
    seq: ['rest', 'drawn'],
    material: { strainLimit: 0.02 },
    kinematic: true,
    f: (level, text, code, data) => out.push({ level, text, code, ...data }),
  });
  return out.find((x) => x.code === 'lamina.fire' && x.exit);
};
const exit = {
  body: 'disc',
  speed: 4,
  energy: 0.004,
  spin: 0.001,
  t: 0.002,
  kinetic: { pusher: 0.001 },
  spring: 0.001,
  contacts: 0.001,
  nodes: 0.001,
  damped: 0.001,
};

test("a disc's spin is counted in the disc's share", () => {
  const f = report(exit);
  assert.match(f.text, /: 50% in disc \(40% in its flight, 10% in its spin\), 10% in the other parts moving/);
  assert.match(f.text, /and 0% lost in its steps and contacts/);
  assert.ok(Math.abs(f.unaccounted) < 1e-15, `${f.unaccounted}`);
});

test('a remainder below nothing is worded as energy the simulation gained, not as a loss', () => {
  const f = report({ ...exit, spring: 0.003 }); // 2 mJ more than was stored
  assert.ok(f.unaccounted < 0);
  assert.match(f.text, /and the simulation's steps gained 20% more than was stored/);
  assert.doesNotMatch(f.text, /lost in its steps/);
  assert.doesNotMatch(f.text, /-\d+%/);
  // and a loss is still a loss
  const l = report({ ...exit, spring: 0 });
  assert.match(l.text, /and 10% lost in its steps and contacts/);
});
