// @rulecad/frames/check: a frame's structural check from plain data (issue #507). A four-post box of 20 x 20
// aluminium, given as beams, joins, loads and options alone, is solved and checked as the cad command checks an
// assembly's frame: it holds its load, and one held to a sway it cannot meet is warned for racking. Refusals are by
// name, and the check runs in a browser: nothing it imports, all the way down, is one of Node's own modules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { builtinModules, createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { checkFrame, structuralModel, FRAME_CHECK } from '@rulecad/frames/check';
import { joinStiffness } from '@rulecad/frames';
import { load as loadFrames } from '@rulecad/frames';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

// A 20 x 20 aluminium extrusion's figures (about a Misumi HFS5-2020's), as a frame's input takes them
const ALU = {
  E: 69000,
  G: 26000,
  section: { A: 160, Iy: 6900, Iz: 6900, J: 1500 },
  width: 20,
  height: 20,
  strength: 160,
  alloy: '6063-T5',
};
const beam = (id, from, to) => ({
  id,
  from,
  to,
  ...ALU,
  grams: 0.5 * Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]),
});
// a blind join's spring for a 20 x 20 end, as the kit estimates it
const K = joinStiffness('blind', {
  profile: { width: 20, height: 20 },
  material: { modulus: ALU.E },
  length: 380,
  figures: { inertiaX: { value: 6900 }, inertiaY: { value: 6900 } },
});

// four posts 500 mm tall at the corners of 400 x 300 mm, a ring of rails at the top and another at the bottom, each
// rail's ends joined to the posts' sides; 5 kg on the middle of a top rail
function box() {
  const corner = { z1: [0, 0], z2: [400, 0], z3: [0, 300], z4: [400, 300] };
  const beams = Object.entries(corner).map(([id, [x, y]]) => beam(id, [x, y, 0], [x, y, 500]));
  const joins = [];
  const rail = (id, a, b, z) => {
    const [pa, pb] = [corner[a], corner[b]],
      along = pa[0] === pb[0] ? [0, 10] : [10, 0];
    beams.push(beam(id, [pa[0] + along[0], pa[1] + along[1], z], [pb[0] - along[0], pb[1] - along[1], z]));
    joins.push(
      { beams: [id, a], end: 'a', at: z, stiffness: K, kind: 'blind' },
      { beams: [id, b], end: 'b', at: z, stiffness: K, kind: 'blind' },
    );
  };
  for (const [z, n] of [
    [490, 1],
    [10, 3],
  ]) {
    rail(`x${n}`, 'z1', 'z2', z);
    rail(`x${n + 1}`, 'z3', 'z4', z);
    rail(`y${n}`, 'z1', 'z3', z);
    rail(`y${n + 1}`, 'z2', 'z4', z);
  }
  return { beams, joins, loads: [{ kg: 5, beam: 'x1', z: 190, where: 'the middle of x1' }] };
}
const codes = (findings, code) => findings.filter((x) => x.code === code);

test('a four-post frame given as plain data, bolted down at its feet, is solved and holds its load', () => {
  const held = ['z1', 'z2', 'z3', 'z4'].map((id) => ({ where: `${id}.a`, beam: id, z: 0, how: 'pinned' }));
  const { findings, model, results } = checkFrame({ ...box(), supports: held });
  // every finding in the kit's shape
  for (const x of findings) {
    assert.ok(['pass', 'info', 'warn', 'fail'].includes(x.level), x.level);
    assert.equal(typeof x.text, 'string');
    assert.match(x.code, /^frame\.[a-z]+$/);
  }
  assert.equal(model.beams.size, 12);
  assert.equal(model.joins.length, 16);
  assert.deepEqual(
    model.supports.map((x) => `${x.where} ${x.how}`),
    ['z1.a', 'z2.a', 'z3.a', 'z4.a'].map((x) => `${x} pinned`),
  );
  assert.equal(codes(findings, 'frame.tip')[0].level, 'info', 'held down, it is not checked for tipping');
  assert.ok(results.length >= 1);
  const [solve] = codes(findings, 'frame.solve');
  assert.match(solve.text, /^the frame is solved as 12 beams on \d+ nodes, held at z1\.a \(pinned, frame\.supports\)/);
  // the load's sag: a figure, held to the rail's span over frame.sag, and passed
  const sag = codes(findings, 'frame.deflection').find((x) => x.refs.where === 'the middle of x1');
  assert.equal(sag.level, 'pass');
  assert.ok(sag.values.sag > 0 && sag.values.sag < sag.values.limit, JSON.stringify(sag.values));
  assert.equal(sag.values.limit, +(380 / FRAME_CHECK.sag.value).toFixed(3));
  assert.ok(sag.values.rigid <= sag.values.sag, 'rigid joins bound the sag from the stiff side');
  for (const code of ['frame.stress', 'frame.buckling', 'frame.rack', 'frame.frequency', 'frame.tip'])
    assert.ok(codes(findings, code).length > 0, `${code} is said`);
  assert.ok(
    findings.every((x) => x.level !== 'fail'),
    findings
      .filter((x) => x.level === 'fail')
      .map((x) => x.text)
      .join('\n'),
  );
  assert.ok(codes(findings, 'frame.rack').every((x) => x.level === 'pass'));
});

test('standing free on its lowest ends, a light frame tips over under the side push', () => {
  const { findings, model } = checkFrame(box());
  assert.deepEqual(
    model.supports.map((x) => `${x.where} ${x.why}`),
    ['z1.a', 'z2.a', 'z3.a', 'z4.a'].map((x) => `${x} a lowest end`),
  );
  const tips = codes(findings, 'frame.tip').filter((x) => x.level === 'fail');
  assert.ok(tips.length > 0);
  assert.ok(tips.every((x) => x.values.tips < x.values.load));
});

test('a frame held to a sway it cannot meet is warned for racking, with the change that would stiffen it', () => {
  const { findings } = checkFrame(box(), { rack: { load: 50, limit: 0.001 } });
  const rack = codes(findings, 'frame.rack');
  assert.equal(rack.length, 2, 'racked each way across');
  for (const x of rack) {
    assert.equal(x.level, 'warn');
    assert.match(x.card, /^racks along [xy]: /);
    assert.ok(x.values.sway > x.values.limit);
    assert.equal(x.values.load, 50);
    assert.equal(x.refs.limit, "the assembly's frame.rack.limit");
    assert.match(x.text, /times over/);
    assert.ok(
      x.values.options.some((o) => o.kind === 'brace' && o.gain > 1),
      'a brace in a bay stiffens it',
    );
  }
});

test('a load beyond the frame fails its sag, and a sag limit given holds every load to it', () => {
  const input = box();
  input.loads[0].kg = 400;
  const { findings } = checkFrame(input, { limit: 0.05 });
  const sag = codes(findings, 'frame.deflection').find((x) => x.refs.where === 'the middle of x1');
  assert.equal(sag.level, 'fail');
  assert.equal(sag.values.limit, 0.05);
  assert.match(sag.card, /^the middle of x1: sags /);
});

test('a frame that is no frame is refused by name', () => {
  const frame = box();
  assert.throws(() => structuralModel(null), /^Error: frame: structuralModel takes the frame as \{ beams, joins/);
  assert.throws(
    () => structuralModel({ ...frame, beams: [{ ...frame.beams[0], section: undefined }] }),
    /^Error: frame: beam z1 has no section/,
  );
  assert.throws(
    () => structuralModel({ ...frame, beams: [{ ...frame.beams[0], to: frame.beams[0].from }] }),
    /^Error: frame: beam z1's from and to are its two ends/,
  );
  assert.throws(
    () => structuralModel({ ...frame, supports: [{ beam: 'q9', z: 0, how: 'pinned' }] }),
    /^Error: frame\.supports: "support 1" is on a beam of the frame/,
  );
  assert.throws(
    () => structuralModel({ ...frame, supports: [{ beam: 'z1', z: 0, how: 'glued' }] }),
    /is held pinned \(from moving\), fixed \(from turning too\) or resting/,
  );
  assert.throws(
    () => structuralModel({ ...frame, loads: [{ kg: 1, beam: 'q9', z: 10 }] }),
    /^Error: frame: load 1 is on a beam of the frame/,
  );
  assert.throws(() => structuralModel({ ...frame, loads: [{ kg: -1, beam: 'x1', z: 10 }] }), /load 1's kg is its mass/);
  assert.throws(
    () => structuralModel({ ...frame, joins: [{ ...frame.joins[0], stiffness: { bending: 'stiff' } }] }),
    /^Error: frame: join 1's stiffness is its spring/,
  );
  // each a refusal as every refusal of the package is (README, Refusal codes): code frames.input, with the field
  assert.throws(() => structuralModel(null), { code: 'frames.input', field: 'input' });
  assert.throws(() => structuralModel({ ...frame, loads: [{ kg: 1, beam: 'q9', z: 10 }] }), {
    code: 'frames.input',
    field: 'loads',
  });
  // a join to a beam the input has not is refused, not left out unsaid (a misspelt name would free a corner)
  assert.throws(() => structuralModel({ ...frame, joins: [{ ...frame.joins[0], beams: ['x1', 'z9'] }] }), {
    code: 'frames.input',
    field: 'joins',
    message: /^frame: join 1 is between two beams of the frame, and "z9" is none/,
  });
  // a join's place is on its beam: one past b's end would lengthen b in the solve
  assert.throws(() => structuralModel({ ...frame, joins: [{ ...frame.joins[0], at: 900 }] }), {
    code: 'frames.input',
    field: 'joins',
    message: /^frame: join 1 puts x1's end on z1 at 900 mm from its end a, which is off z1/,
  });
  // a guide's travel is above 0 long: a travel of -5 mm was said to sag -Infinity mm and pass
  assert.throws(() => structuralModel({ ...frame, guides: [{ id: 'g', beam: 'x1', from: 0, length: -5 }] }), {
    code: 'frames.input',
    field: 'guides',
    message: /^frame: guide g is .*its length above 0 \(got from 0, length -5/,
  });
  // checkFrame's figures are above 0: a limit of -1 failed every beam, and a push that is no number was said as a
  // racking not found
  for (const [options, field] of [
    [{ limit: -1 }, 'limit'],
    [{ accuracy: 0 }, 'accuracy'],
    [{ rack: { load: 'x' } }, 'rack.load'],
    [{ rack: { limit: 0 } }, 'rack.limit'],
    [{ rack: 5 }, 'rack'],
  ])
    assert.throws(() => checkFrame(frame, options), { code: 'frames.input', field }, JSON.stringify(options));
  // a join to a beam left out (no modulus) is left out with it
  const loose = structuralModel({
    ...frame,
    beams: frame.beams.map((b) => (b.id === 'x2' ? { ...b, E: undefined } : b)),
  });
  assert.ok(loose.missing.includes('x2') && loose.joins.every((x) => x.A.id !== 'x2' && x.B.id !== 'x2'));
  // a beam with no modulus is left out by name, not solved
  const soft = structuralModel({ beams: [{ ...frame.beams[0], E: undefined }] });
  assert.deepEqual([soft.empty, soft.missing], [true, ['z1']]);
});

// Every module @rulecad/frames/check imports, and every module those import, down to the packages outside the kit
test('@rulecad/frames/check imports no Node built-in module, all the way down', () => {
  const seen = new Set(),
    bad = [],
    todo = [fileURLToPath(new URL('../check.mjs', import.meta.url))];
  const builtins = new Set(builtinModules);
  while (todo.length) {
    const file = todo.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const src = fs.readFileSync(file, 'utf8');
    // (import ... from, export ... from, a bare import 'x' and import('x'))
    const specs = src.matchAll(
      /(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g,
    );
    for (const [, from, bare] of specs) {
      const spec = from ?? bare;
      if (spec.startsWith('node:') || builtins.has(spec.split('/')[0])) bad.push(`${file}: ${spec}`);
      else if (spec.endsWith('.json')) continue;
      else if (spec.startsWith('.') || spec.startsWith('@rulecad/')) todo.push(createRequire(file).resolve(spec));
    }
  }
  assert.deepEqual(bad, []);
  assert.ok(seen.size > 5, `${seen.size} modules walked`);
});
