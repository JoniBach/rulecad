// The frame check (lamina.frame) gives a bend a printed frame can have, and says when it cannot (#859). The flat
// launcher's frame was said to bend up to 1,697 mm: the pusher's blow on the barrel's lower rail, 0.05 ms long, was
// loaded as if held, on a frame held at its back quarter and joined to the rail by one bar more than 100 mm long, and
// as a held push it would have put some 480 J into the frame, from a shot that stores 54.5 mJ. The blows in the shot now
// bend the frame with no more energy than the shot stores; a frame held only at a spot is warned about, and so is a
// bend larger than the frame itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as f from '@rulecad/flexures';
import { blowBent, holdOf, shotEnergyOf } from '../checks.mjs';
import { leafFrame, rect } from './frame-held-spot.mjs';

const { lamina } = f;

test("a blow's bending is kept to the energy the shot stores; a steady load's is not", () => {
  // Two nodes, one way each: the steady load 2 N moving its node 1 mm; the blow 100 N moving its node 4 mm, which held
  // would put half of 100 × 4 = 200 mJ into the frame. With 50 mJ in the shot the blow bends it half as far
  // (sqrt(50 / 200)), and the steady load as before
  const steadyF = Float64Array.from([2, 0]),
    steadyU = Float64Array.from([1, 0.5]),
    blowF = Float64Array.from([0, 100]),
    blowU = Float64Array.from([2, 4]);
  const kept = blowBent([steadyF, blowF], [steadyU, blowU], 50);
  assert.deepEqual(kept.kept, { energy: 50, work: 200 });
  assert.deepEqual(Array.from(kept.u), [1 + 0.5 * 2, 0.5 + 0.5 * 4]);
  // With 500 mJ the blow can bend it all the way: nothing is kept back
  const free = blowBent([steadyF, blowF], [steadyU, blowU], 500);
  assert.equal(free.kept, null);
  assert.deepEqual(Array.from(free.u), [3, 4.5]);
  // A moment with blows and nothing steady
  assert.deepEqual(Array.from(blowBent([null, blowF], [null, blowU], 50).u), [1, 2]);
  // The shot's energy: what it stores and what was pressed in at the start, J to mJ
  assert.equal(shotEnergyOf({ stored: 0.0545, pressed: 0.001 }), 55.5);
  assert.equal(shotEnergyOf(undefined), 0);
  assert.equal(shotEnergyOf({ stored: NaN }), 0);
});

test('a hold over a spot of the frame is told from one over an area or along a length', () => {
  // A 100 × 100 grid of 1 mm cells, all frame (fill 1)
  const nx = 100,
    g = { cells: nx * nx },
    fill = new Float64Array(g.cells).fill(1);
  const gripOf = (inside) =>
    Float64Array.from({ length: g.cells }, (_, e) => (inside(e % nx, Math.floor(e / nx)) ? 1 : 0));
  // two cells at the corner: a spot, 2.24 mm across
  const spot = holdOf(
    gripOf((i, j) => i < 2 && j < 1),
    fill,
    g,
    nx,
    0,
    0,
    1,
    100,
  );
  assert.equal(spot.cells, 2);
  assert.ok(spot.spot && Math.abs(spot.across - Math.hypot(2, 1)) < 1e-9, JSON.stringify(spot));
  assert.deepEqual(spot.at, [1, 0.5]);
  // a strip one cell wide down the back: a line, which holds the plate from turning in its plane
  assert.equal(
    holdOf(
      gripOf((i) => i < 1),
      fill,
      g,
      nx,
      0,
      0,
      1,
      100,
    ).spot,
    false,
  );
  // the back quarter
  assert.equal(
    holdOf(
      gripOf((i) => i < 25),
      fill,
      g,
      nx,
      0,
      0,
      1,
      100,
    ).spot,
    false,
  );
  // a grip over no frame holds nothing (said by the frame check as a frame not held)
  const none = holdOf(
    gripOf((i) => i < 25),
    new Float64Array(g.cells),
    g,
    nx,
    0,
    0,
    1,
    100,
  );
  assert.equal(none.cells, 0);
  assert.equal(none.spot, false);
});

test('a frame held at a spot is warned about, and so is a bend larger than the frame; held by its back quarter, neither', async () => {
  // Held by a 0.3 mm square at its back corner, and pulled by a stiff leaf (3.5 mm thick, 28 N bent 4 mm) 50 mm away,
  // the frame turns about the spot: the plate says it bends some 120 mm, more than the frame's 65 mm
  const spot = await lamina(leafFrame({ grip: [rect(-10, -20, -9.7, -19.7)], thickness: 3.5 }));
  const frame = spot.findings.filter((x) => x.code === 'lamina.frame');
  const held = frame.find((x) => x.held !== undefined);
  assert.ok(held, frame.map((x) => `${x.level} ${x.text}`).join('; '));
  assert.equal(held.level, 'warn');
  assert.ok(held.held < 1 && held.size === 65, JSON.stringify(held));
  assert.match(
    held.text,
    /^the frame is held only over 0\.\d\d mm, near \(-9\.\d, -19\.\d\), on a frame 65\.0 mm long/,
  );
  assert.match(held.text, /Say where it is held with grip, over more of the frame/);
  const bends = frame.find((x) => x.most > 0 && !x.unbelievable),
    tooFar = frame.find((x) => x.unbelievable);
  assert.ok(bends.most > 65, `it bends ${bends.most} mm`);
  assert.ok(tooFar, frame.map((x) => `${x.level} ${x.text}`).join('; '));
  assert.equal(tooFar.level, 'warn');
  assert.equal(tooFar.size, 65);
  assert.match(tooFar.text, /^the frame bends \d+ mm under what loads it \(most at bent\), more than its own 65\.0 mm/);
  // The same frame and a slender leaf, held where a hand holds it (its back quarter, by default): neither warning
  const hand = await lamina(leafFrame({ thickness: 0.84 }));
  const ok = hand.findings.filter((x) => x.code === 'lamina.frame');
  assert.ok(ok.length, 'a lamina.frame finding');
  for (const x of ok) assert.equal(x.level, 'pass', x.text);
  assert.ok(ok.every((x) => x.held === undefined && !x.unbelievable));
  assert.ok(ok[0].most < 1, `it bends ${ok[0].most} mm`);
});

// The kit's flat launcher (examples/bench, launcher/flat), built by its own main with its own variables. It fails its
// frame check, as the print did (launcher README), but with a bend it can have: smaller than the frame
test("the flat launcher's frame bends less than the frame's size, its blows kept to the shot's energy", async () => {
  const dir = new URL('../../../examples/bench/', import.meta.url),
    read = (rel) => JSON.parse(fs.readFileSync(new URL(rel, dir), 'utf8').replace(/\r\n/g, '\n'));
  const json = read('projects/launcher/objects/flat.json'),
    rules = (rel) => Object.fromEntries(Object.entries(read(rel).rules).map(([k, x]) => [k, x.value]));
  const launcher = rules('rules/launcher.json'),
    x1c = rules('../../packages/rules/x1c.json'),
    material = rules('../../packages/rules/petg.json');
  // the variables worked out from the rule sets, as cad works them out (checked against what the design says)
  const worked = {
    energy: ['launcher.energy * 1000', launcher.energy * 1000],
    gap: ['x1c.print_gap', x1c.print_gap],
    hinge_t: ['x1c.line * 2', x1c.line * 2],
    least: ['x1c.wall_min', x1c.line * 2],
    into: ['x1c.line * 2', x1c.line * 2],
    slope: ['tand(lead)', Math.tan((json.variables.lead.value * Math.PI) / 180)],
    lean: ['tand(bite)', Math.tan((json.variables.bite.value * Math.PI) / 180)],
  };
  for (const [k, [said]] of Object.entries(worked)) assert.equal(json.variables[k].value, said, k);
  assert.equal(x1c.wall_min, 'line * 2');
  // (the checks this one doesn't need are left out: the flexures' own, across the plane, and the bodies')
  let made = null;
  const v = {
    ...Object.fromEntries(Object.entries(json.variables).map(([k, x]) => [k, x.value])),
    ...Object.fromEntries(Object.entries(worked).map(([k, [, value]]) => [k, value])),
    x1c: { ...x1c, wall_min: x1c.line * 2 },
    petg: material,
    launcher,
    flexures: {
      ...f,
      lamina: async (spec) =>
        (made = await f.lamina({ ...spec, check: { ...spec.check, fe: false, across: false, body: false } })),
    },
  };
  const { main } = await import(new URL('projects/launcher/objects/flat.js', dir).href);
  await main(v);
  const frame = made.findings.filter((x) => x.code === 'lamina.frame');
  const bends = frame.find((x) => x.most > 0 && !x.unbelievable);
  assert.ok(bends, frame.map((x) => `${x.level} ${x.text}`).join('; '));
  // the frame's longest side: about 124 mm, along the barrel
  const size = bends.size;
  assert.ok(size > 100 && size < 150, `the frame is ${size} mm long`);
  assert.ok(bends.most < size, `it bends ${bends.most} mm, less than the frame's ${size} mm: ${bends.text}`);
  assert.ok(!frame.some((x) => x.unbelievable || x.held !== undefined), frame.map((x) => x.text).join('; '));
  // the hardest blow, the pusher on the rail, is kept to the 54.5 mJ the shot stores, and the finding says so
  const shown = bends.kept ? bends : bends.shown;
  assert.ok(shown?.kept, `the blows kept to the shot's energy: ${bends.text}`);
  assert.ok(Math.abs(shown.kept.energy - 54.5) < 1, JSON.stringify(shown.kept));
  assert.ok(shown.kept.work > 100 * shown.kept.energy, JSON.stringify(shown.kept));
  // in words: a held push's energy in joules (some 458 J), more than the millijoules the shot stores
  assert.match(
    bends.text,
    /held as steady pushes would put \d+\.\d J into the frame, more than the 5\d\.\d mJ the shot stores/,
  );
  // it still fails, as the print did
  assert.equal(bends.level, 'fail', bends.text);
});
