// fittingFE, which sizes the printed brackets and plates, read on a plain cantilever against beam theory (#369). It
// read the cells' centres, half a cube inside the part, lifted by across / (across - 1): still 10 to 15% low, so a part
// sized to twice its load was about 1.75 times. It now reads fea's surface stress.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fittingFE } from '../frames.mjs';
import { load as loadFrames } from '@rulecad/frames';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

// A cantilever L long, t thick (the thinnest member, three cubes across it, as the fittings are sized) and w wide, held
// over its end x = 0 and pulled across its thickness at x = L. Its peak away from the first 2t of it (the stretch
// fittingFE is told to leave out, as it leaves out the clamp round a screw: close to a hold the part is kept from
// curling across its width, and beam theory doesn't hold there) is the bending stress at x = 2t, 6 F (L - 2t) / (w t²).
function cantilever(L, t, w, F = 10) {
  const fe = fittingFE({
    key: `test-cantilever|${L}|${t}|${w}|${F}`,
    box: { lo: [0, 0, 0], hi: [L, t, w] },
    inside: ([x, y, z]) => x <= L && y <= t && z <= w,
    held: ([x]) => x <= 1e-6,
    loaded: ([x]) => x >= L - 1e-6,
    near: ([x]) => x < 2 * t,
    force: [0, -F, 0],
    thin: t,
    E: 3500,
    nu: 0.36,
  });
  return { fe, beam: (6 * F * (L - 2 * t)) / (w * t * t) };
}

for (const [L, t, w] of [
  [30, 3, 10],
  [30, 4.5, 9],
  [20, 2, 10],
  [30, 3, 3],
])
  test(`fittingFE reads a ${L} × ${t} × ${w} mm cantilever's peak stress within 5% of beam theory, at three cubes across it`, () => {
    const { fe, beam } = cantilever(L, t, w);
    assert.equal(fe.across, 3);
    assert.ok(
      Math.abs(fe.stress / beam - 1) <= 0.05,
      `${fe.stress} MPa against beam theory's ${beam.toFixed(2)} MPa (${((fe.stress / beam - 1) * 100).toFixed(1)}%)`,
    );
  });
