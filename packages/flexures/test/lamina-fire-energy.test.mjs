// A shot's energy, all of it (#532). The firing simulation adds mass where a flexure's nodes are too light for its
// time step to stay stable, and damps every unknown a little; it used to say neither, and a third of what the springs
// stored went unaccounted. Now lamina.fire says where the stored energy is when the disc leaves (the disc, the other
// parts, the springs, the flexures' own motion, the damping and the rest, lost in the steps and the contacts) and how
// much mass was added, and warns when that is more than a tenth of what moves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import jscad from '@jscad/modeling';
import { lamina, flexureMaterial } from '@rulecad/flexures';

const rect = (x0, y0, x1, y1) =>
  jscad.primitives.rectangle({
    size: [Math.abs(x1 - x0), Math.abs(y1 - y0)],
    center: [(x0 + x1) / 2, (y0 + y1) / 2],
  });
const petg = flexureMaterial({ modulus: 1810, strength: 34, name: 'PETG' });
const fdm = { line: 0.42, layer: 0.2, wall_min: 0.84 };

// test.mjs's firing spec: a pusher on a parallel guide drawn back 5 mm throws a loose 0.5 g disc between two rails
const L = 30,
  t = 0.84,
  half = 4 + t + 1,
  g = 0.3;
const shot = (fire = {}) =>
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
    fire: { from: 'drawn', disc: 'disc', duration: 0.01, ...fire },
  });

test('a shot says where all its stored energy went, and how much mass the simulation added', async () => {
  const m = await shot(),
    f = m.findings.find((x) => x.code === 'lamina.fire' && x.exit);
  assert.ok(f && f.level === 'info', f?.text);
  const ex = f.exit,
    bodies = Object.values(ex.kinetic).reduce((a, x) => a + x, 0);
  // every share is there, none below nothing, and with the rest they make up what was stored
  // (the disc's spin and the parts pressed together counted too, #862)
  for (const x of [ex.energy, ex.spin, bodies, ex.spring, ex.contacts, ex.nodes, ex.damped]) assert.ok(x >= 0, `${x}`);
  assert.ok(f.damped > 0, 'the damping takes something on the way');
  const sum = ex.energy + ex.spin + bodies + ex.spring + ex.contacts + ex.nodes + ex.damped + f.unaccounted;
  assert.ok(Math.abs(sum - f.stored) < 1e-12, `${sum} against ${f.stored}`);
  // nothing is made from nothing: what the steps and contacts lose is a loss, and smaller than the shot's own share
  assert.ok(f.unaccounted > -0.02 * f.stored && f.unaccounted < ex.energy, `unaccounted ${f.unaccounted}`);
  assert.ok(f.added >= 0 && f.added < 0.1, `added ${f.added}`);
  assert.match(f.text, /Of what was stored, as it leaves: \d+% in disc, \d+% in the other parts moving/);
  assert.match(f.text, /\d+% taken by the simulation's damping, and -?\d+% lost in its steps and contacts/);
  assert.match(f.text, /it added \d+\.\d% to the moving mass/);
  assert.ok(!m.findings.some((x) => x.code === 'lamina.fire' && x.level === 'warn'), 'no warning under a tenth');
});

test('a shot whose time step needs more than a tenth more mass warns that its speeds read low', async () => {
  const m = await shot({ dt: 3e-5 }),
    w = m.findings.find((x) => x.code === 'lamina.fire' && x.level === 'warn');
  assert.ok(
    w,
    m.findings
      .filter((x) => x.code === 'lamina.fire')
      .map((x) => x.text)
      .join('; '),
  );
  assert.ok(w.added > 0.1);
  assert.match(
    w.text,
    /added \d+% to the moving mass .* more than a tenth: the speeds it gives read low. A shorter time step/,
  );
});
