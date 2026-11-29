// cad's belt.tension shares the carriage's push between the belt's two spans by their lengths (issue #358). The motor
// holds the pulley, so the carriage hangs between the pulley's side a and the idler's side b, each as stiff as one over
// its length: a push F changes span a by F b / (a + b). Near a travel end the short span takes almost all of it, where
// the check once took half. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, ROOT_MODULES } from './helpers.mjs';

test("belt.tension: a fast belt axis whose short span goes slack at the travel's start fails, naming where the carriage is; the bench's X axis still passes, by hand", () => {
  const { ws, cad, done } = workspace();
  try {
    const dir = path.join(ws, 'projects/frame/assemblies');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(ws, 'projects/frame/project.json'),
      JSON.stringify({ name: 'frame', material: 'PLA', objects: [] }),
    );
    // the review's case: a 300 × 300 × 350 box, an MGN12H rail 200 mm long on the top front beam, a 2 kg tool on the
    // carriage pushed at 12000 mm/s²
    fs.writeFileSync(
      path.join(dir, 'belt12k.json'),
      JSON.stringify({
        title: 'Box frame',
        kind: 'fit',
        frame: { kind: 'box', inside: [300, 300, 350], profile: '2020-misumi-hfs5', join: 'blind', feet: 'levelling' },
        loads: [
          { mass: 5, at: 'x3.top@50%' },
          { mass: 2, at: 'g1-carriage-1.top' },
        ],
        guides: [
          { kind: 'rail', rail: 'rail-mgn12', carriage: 'MGN12H', on: 'x3.top', from: 40, length: 200, nut: 'drop-in' },
          { kind: 'belt', guide: 'g1', motor: { model: 'nema17' }, accel: 12000 },
        ],
      }),
    );
    // the bench's X axis as the kit ships it
    fs.copyFileSync(
      path.join(path.dirname(ROOT_MODULES), 'examples/bench/projects/axes/assemblies/x-belt.json'),
      path.join(dir, 'x-belt.json'),
    );
    const tension = (ref) => cad.findings('check', ref, '--json').filter((x) => x.code === 'belt.tension');

    // at the travel's start the carriage's middle is 62.9 mm along x3: span a, from the clamp's end to the pulley, is
    // 70.05 mm, and span b, round the idler and back along the return run to the pulley, 492.86 mm. Span a takes
    // F × 492.86 / 562.91 = 0.876 F of the 24.70 N push: 25 ∓ 21.63 N, so 3.37 and 46.63 N, its slack side under the
    // belt's 9.3 N least static tension (half and half, as the check once had it, gave 12.65 to 37.35 N and passed)
    const [fast] = tension('frame/belt12k');
    const v = fast.values;
    assert.equal(fast.level, 'fail', fast.text);
    assert.ok(Math.abs(v.force - 24.7) < 0.01, `${v.force} N push`);
    assert.ok(Math.abs(v.a - 70.05) < 0.01 && Math.abs(v.b - 492.86) < 0.01, `spans ${v.a} and ${v.b} mm`);
    assert.equal(v.span, 'a');
    assert.ok(Math.abs(v.at - 62.9) < 0.01, `the carriage at ${v.at} mm`);
    const share = 492.86 / (70.05 + 492.86);
    assert.ok(Math.abs(v.slack - (25 - v.force * share)) < 0.01, `slack ${v.slack} N against ${25 - v.force * share}`);
    assert.ok(Math.abs(v.slack - 3.37) < 0.02 && Math.abs(v.tight - 46.63) < 0.02, `${v.slack} to ${v.tight} N`);
    assert.match(fast.text, /with the carriage at 62\.9 mm along x3/);
    assert.match(fast.text, /the pulley's side a is 70\.05 mm of belt against 492\.86 mm and takes 88% of it/);
    assert.match(fast.text, /from 3\.37 to 46\.63 N, outside gt2-belt-6's 9\.3 N least static/);
    assert.match(fast.text, /: more tension, or less acceleration/);

    // the bench: the carriage's middle at 30 + 22.9 = 52.9 mm at the travel's start; span a is 52.9 - 15 (half the
    // clamp) + 22.15 (the pulley's middle past the beam's end) = 60.05 mm, span b (363.45 - 52.9 - 15) + π × 6.366 +
    // 385.6 = 701.15 mm, so span a takes 701.15 / 761.2 = 0.921 of the push: 25 ∓ 0.921 F, well within 9.3 to 173 N
    const [bench] = tension('frame/x-belt');
    const w = bench.values;
    assert.equal(bench.level, 'pass', bench.text);
    assert.ok(Math.abs(w.at - 52.9) < 0.01 && Math.abs(w.a - 60.05) < 0.01, JSON.stringify(w));
    assert.ok(Math.abs(w.b - 701.15) < 0.01, `${w.b} mm`);
    assert.ok(Math.abs(w.slack - (25 - (w.force * 701.15) / 761.2)) < 0.001, `slack ${w.slack} N`);
    assert.ok(Math.abs(w.tight - (25 + (w.force * 701.15) / 761.2)) < 0.001, `tight ${w.tight} N`);
    assert.ok(w.slack > 23 && w.tight < 27, `${w.slack} to ${w.tight} N`);
  } finally {
    done();
  }
});
