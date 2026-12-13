// The frame check (lamina.frame) loads the frame in the shot with every blow on it, followed through every step of the
// physics, each at its fair push: its impulse over how long it lasted (#645). It used to load the frame only at the
// frames the shot keeps, 0.3 ms apart, with the contact's push at that instant: a blow between two frames (a disc
// striking a stop for 0.02 ms) was never put on the frame, and one a frame did fall in was loaded with the stiff
// contact's peak, as if held.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lamina } from '@rulecad/flexures';
import { blowsOf } from '../physics.mjs';
import { shotBlows } from '../checks.mjs';
import { shotStopArm } from './shot-stop-arm.mjs';

test("a disc's blow on a stop between two of the shot's frames fails lamina.frame, loaded with its impulse over its time", async () => {
  const m = await lamina(shotStopArm({ arm: 2 }));
  const frame = m.findings.filter((f) => f.code === 'lamina.frame');
  const bad = frame.find((f) => (f.level === 'fail' || f.level === 'warn') && f.part);
  assert.ok(
    bad,
    `the stop is struck up into the waiting disc: ${frame.map((f) => `${f.level} ${f.text}`).join('; ') || 'no lamina.frame finding'}`,
  );
  assert.ok(bad.shot && bad.part === 'next', `in the shot, closing on the waiting disc: ${bad.text}`);
  // The moment is the blow's, between two frames the shot keeps
  const kept = m.frames.filter((x) => x.label?.startsWith('fired')).map((x) => x.t);
  assert.ok(kept.length > 10, 'the shot keeps its frames');
  assert.ok(
    kept.every((t) => Math.abs(t - bad.t) > 1e-5),
    `the blow at ${bad.t} s falls between the frames kept`,
  );
  const blow = bad.loads.find((l) => l.kind === 'contact' && l.by === 'disc');
  assert.ok(blow?.blow, `loaded with the disc's blow: ${JSON.stringify(bad.loads)}`);
  // By hand: the disc (0.5 g, flying free and undamped) strikes the stop head on and comes back as fast as it went
  // (the contact stores and gives back), so the blow's impulse is twice its momentum, 2 m v
  const fire = m.findings.find((f) => f.code === 'lamina.fire'),
    v = fire.speeds.disc,
    byHand = 2 * 0.5e-3 * v * 1000; // N ms
  assert.ok(
    Math.abs(blow.blow.impulse / byHand - 1) < 0.02,
    `the blow's impulse ${blow.blow.impulse} N ms, by hand 2 × 0.5 g × ${v.toFixed(3)} m/s = ${byHand.toFixed(3)} N ms`,
  );
  // and the push it is loaded with is that impulse over how long it lasted: about two thirds of its peak, not the peak
  assert.ok(
    Math.abs(blow.force / (blow.blow.impulse / blow.blow.duration) - 1) < 0.01,
    `${blow.force} N is ${blow.blow.impulse} N ms over ${blow.blow.duration} ms`,
  );
  assert.ok(blow.blow.duration < 0.1, `a blow of ${blow.blow.duration} ms, under a third of the 0.3 ms between frames`);
  assert.ok(blow.force < 0.8 * blow.blow.peak, `${blow.force} N against a peak of ${blow.blow.peak} N`);
  assert.match(bad.text, /disc pushing \d+\.\d+ N \(its blow, \d+\.\d+ N ms over \d+\.\d+ ms/);
  // Everything is rooted in the frame: no load is moved onto it from where there is none
  assert.ok(!frame.some((f) => f.moved?.some((x) => x.kind === 'spring')), JSON.stringify(frame.map((f) => f.moved)));
});

// The blows are told apart by where they land: a disc squeezed between two walls of the frame is a blow on each, though
// the two all but cancel on the disc; a disc sliding along a wall is one blow, followed as it goes; a blow ends at the
// first step nothing touches there
test('the shot follows each blow on the frame by where it lands: a squeeze is two blows, a slide is one', () => {
  const sys = { body: { ground: { fixed: true }, disc: { fixed: false } } },
    blows = blowsOf(sys),
    dt = 1e-6,
    q = [0, 0, 0];
  // Steps 0 to 9: the disc squeezed between walls at x = 0 and x = 4 (its points pushed out of the frame, 10 N each way);
  // the push on the frame is the opposite of that on the disc's points
  for (let k = 0; k < 10; k++)
    blows.step(
      [
        { a: 'disc', b: 'ground', at: [0, 1], force: [5, 0] },
        { a: 'disc', b: 'ground', at: [0, 1.3], force: [5, 0] },
        { a: 'disc', b: 'ground', at: [4, 1], force: [-10, 0] },
      ],
      k * dt,
      dt,
      q,
    );
  // Step 10: nothing touches. Steps 11 to 30: the disc slides along the right wall, 0.1 mm a step, with a push rising
  // to 31 N and falling (320 N in all); then nothing touches
  blows.step([], 10 * dt, dt, q);
  for (let k = 11; k <= 30; k++)
    blows.step(
      [{ a: 'ground', b: 'disc', at: [4, 1 + (k - 11) * 0.1], force: [31 - Math.abs(k - 21) * 3, 0] }],
      k * dt,
      dt,
      q,
    );
  blows.step([], 31 * dt, dt, q);
  const all = blows.end(dt);
  assert.equal(all.length, 3, JSON.stringify(all.map((b) => [b.at, b.impulse, b.duration])));
  const [left, right] = all.filter((b) => b.start === 0).sort((a, b) => a.at[0] - b.at[0]);
  assert.deepEqual(
    left.impulse.map((x) => +(x * 1e6).toFixed(6)),
    [-100, 0],
    'the left wall pushed out, 10 N for 10 µs',
  );
  assert.deepEqual(
    right.impulse.map((x) => +(x * 1e6).toFixed(6)),
    [100, 0],
    'the right wall pushed out the other way',
  );
  assert.ok(Math.abs(left.force[0] + 10) < 1e-9 && Math.abs(left.duration - 10 * dt) < 1e-15, 'its fair push: 10 N');
  const slide = all.find((b) => b.start === 11 * dt);
  assert.ok(slide && Math.abs(slide.duration - 20 * dt) < 1e-15, 'the slide is one blow, 20 steps long');
  assert.equal(slide.peak, 31);
  assert.ok(Math.abs(slide.force[0] - 16) < 1e-9, `its push on average, 320 N over 20 steps: ${slide.force[0]}`);
  assert.ok(slide.t === 21 * dt && slide.at[1] > 1.5 && slide.at[1] < 2.5, 'its peak and where it bore on average');
});

// A contact that goes on at one place is cut where its push changes in kind, so that a sharp blow is never averaged
// with a light touch before or after it: a pusher striking its stop and then resting on it, or a disc resting on a ledge
// and then struck into it, would otherwise be loaded with a push far under the blow's
test('a blow is not averaged with a light touch before or after it at the same place', () => {
  const sys = { body: { ground: { fixed: true }, pusher: { fixed: false } } },
    dt = 1e-6,
    q = [0, 0, 0],
    strike = (k) => 300 * Math.sin((Math.PI * (k + 0.5)) / 20); // a half sine 20 steps long, 300 N at its peak
  const run = (pushes) => {
    const blows = blowsOf(sys);
    pushes.forEach((F, k) => blows.step([{ a: 'ground', b: 'pusher', at: [0, 0], force: [F, 0] }], k * dt, dt, q));
    blows.step([], pushes.length * dt, dt, q);
    return blows.end(dt);
  };
  const half = Array.from({ length: 20 }, (_, k) => strike(k)),
    rest = Array(2000).fill(2); // 2 N for 2 ms
  // The pusher strikes its stop and rests on it: the strike's own fair push, about two thirds of 300 N, not 2 N
  for (const [name, pushes] of [
    ['strike then rest', [...half.slice(0, 15), ...half.slice(15).map((F) => Math.max(F, 2)), ...rest]],
    ['rest then strike', [...rest, ...half.map((F) => Math.max(F, 2))]],
  ]) {
    const all = run(pushes),
      hard = all.reduce((x, y) => (Math.hypot(...y.force) > Math.hypot(...x.force) ? y : x));
    assert.ok(
      Math.hypot(...hard.force) > 150 && hard.duration < 30 * dt,
      `${name}: ${JSON.stringify(all.map((b) => [b.force[0], b.duration, b.peak]))}`,
    );
    assert.equal(hard.peak, +(300 * Math.sin((Math.PI * 9.5) / 20)).toPrecision(6), name);
    assert.ok(
      all.some((b) => b.duration > 1.9e-3 && Math.abs(b.force[0] - 2) < 0.1),
      `${name}: and the rest is 2 N`,
    );
  }
  // A squeeze whose push wanders, never under half its peak, stays one blow
  const wander = run(Array.from({ length: 500 }, (_, k) => 10 + 3 * Math.sin(k / 7)));
  assert.equal(wander.length, 1, JSON.stringify(wander.map((b) => [b.force[0], b.duration])));
  // and a smooth half sine is one blow, its fair push its mean, 2/π of its peak
  const one = run(half);
  assert.equal(one.length, 1);
  assert.ok(Math.abs(one[0].force[0] / one[0].peak - 2 / Math.PI) < 0.01, `${one[0].force[0]} against ${one[0].peak}`);
});

// A slide is cut each time it has gone a few millimetres from where it began, so that its push is loaded where it bears
// then: one blow for a whole slide put a disc running 20 mm down a barrel's wall at the middle of the wall, and a push
// that turns as it goes round a curve was netted into a smaller one, between the curve's two ends, off the frame
test('a long slide is loaded where it bears as it goes, not at its middle or netted round a curve', () => {
  const sys = { body: { ground: { fixed: true }, disc: { fixed: false } } },
    dt = 1e-6,
    q = [0, 0, 0];
  // 20 mm down a straight wall at a steady 10 N
  let blows = blowsOf(sys);
  for (let k = 0; k < 2000; k++)
    blows.step([{ a: 'ground', b: 'disc', at: [0, k * 0.01], force: [10, 0] }], k * dt, dt, q);
  blows.step([], 2000 * dt, dt, q);
  const straight = blows.end(dt);
  assert.ok(straight.length >= 6, `cut as it goes: ${JSON.stringify(straight.map((b) => b.at))}`);
  assert.ok(
    straight.every((b) => Math.abs(b.force[0] - 10) < 1e-6 && b.force[1] === 0),
    'each piece at the steady push',
  );
  assert.ok(
    straight.some((b) => b.at[1] > 17) && straight.some((b) => b.at[1] < 3),
    'its ends are loaded where they bear',
  );
  // Half way round a wall curved at 10 mm, pushed out at a steady 10 N
  blows = blowsOf(sys);
  for (let k = 0; k <= 1000; k++) {
    const a = (Math.PI * k) / 1000;
    blows.step(
      [
        {
          a: 'ground',
          b: 'disc',
          at: [10 * Math.cos(a), 10 * Math.sin(a)],
          force: [10 * Math.cos(a), 10 * Math.sin(a)],
        },
      ],
      k * dt,
      dt,
      q,
    );
  }
  blows.step([], 1001 * dt, dt, q);
  const curve = blows.end(dt);
  assert.ok(
    curve.every((b) => Math.hypot(...b.force) > 9.5 && Math.abs(Math.hypot(...b.at) - 10) < 0.5),
    `each piece near 10 N, on the wall: ${JSON.stringify(curve.map((b) => [b.at, b.force]))}`,
  );
});

// Ways round the cuts above, closed: a touch that rises into a blow with no low in it (a part pressed ever harder on its
// stop, then struck into it), or rises in steps each under twice the last, was one blow, its strike averaged over the
// whole touch; a part pressed into a pocket it fills touches all along both walls and the bottom, one run of points, and
// its push on the two walls was summed to all but nothing; and of a part's blows at one place only the hardest was a
// moment, so one from the side, less hard but bending an arm more, was never loaded
test('a strike is not averaged with a rising touch, a squeeze into a pocket is not netted, and each way at a place is loaded', () => {
  const sys = { body: { ground: { fixed: true }, pusher: { fixed: false } } },
    dt = 1e-6,
    q = [0, 0, 0];
  const run = (steps) => {
    const blows = blowsOf(sys);
    steps.forEach((pts, k) => blows.step(pts, k * dt, dt, q));
    blows.step([], steps.length * dt, dt, q);
    return blows.end(dt);
  };
  const one = (F) => [{ a: 'ground', b: 'pusher', at: [0, 0], force: [F, 0] }],
    strike = (k) => 300 * Math.sin((Math.PI * (k + 0.5)) / 20),
    hardest = (all) => all.reduce((x, y) => (Math.hypot(...y.force) > Math.hypot(...x.force) ? y : x)),
    show = (all) => JSON.stringify(all.map((b) => [b.force[0], b.duration, b.peak]));
  // A touch rising from 2 N to 2.2 N over 2 ms, never falling, then the strike
  let all = run([
    ...Array.from({ length: 2000 }, (_, k) => one(2 + k * 1e-4)),
    ...Array.from({ length: 20 }, (_, k) => one(Math.max(strike(k), 2.2))),
  ]);
  assert.ok(Math.hypot(...hardest(all).force) > 150 && hardest(all).duration < 30 * dt, `rising touch: ${show(all)}`);
  assert.ok(Math.abs(all.reduce((a, b) => a + b.impulse[0], 0) - (2.1 * 2000 + 20 * 191.18) * dt) < 0.05 * 8000 * dt);
  // A touch at 10 N, then strikes each under twice the one before, with a dip after each
  const steps = Array.from({ length: 2000 }, () => one(10));
  for (let i = 0, F = 10; i < 5; i++) steps.push(one((F *= 1.9)), one(F * 0.99));
  all = run(steps);
  assert.ok(Math.hypot(...hardest(all).force) > 150, `strikes in steps: ${show(all)}`);
  // A lone blow, a long squeeze and a slow ramp are still one blow each
  for (const pushes of [
    Array.from({ length: 20 }, (_, k) => strike(k)),
    Array.from({ length: 500 }, (_, k) => 10 + 3 * Math.sin(k / 7)),
    Array.from({ length: 20 }, (_, k) => k + 1),
  ])
    assert.equal(run(pushes.map(one)).length, 1, JSON.stringify(pushes));
  // A part pressed into a pocket 2 mm wide that it fills: 100 N on each point of each wall (11 a wall), 1 N on the bottom
  const pocket = [];
  for (let k = 0; k <= 10; k++) {
    pocket.push({ a: 'pusher', b: 'ground', at: [0, 2 - k * 0.2], force: [100, 0] });
    pocket.push({ a: 'pusher', b: 'ground', at: [2, k * 0.2], force: [-100, 0] });
  }
  for (let k = 1; k < 10; k++) pocket.push({ a: 'pusher', b: 'ground', at: [k * 0.2, 0], force: [0, 1] });
  all = run(Array.from({ length: 20 }, () => pocket));
  const walls = all.filter((b) => Math.abs(b.force[0]) > 1000);
  assert.equal(walls.length, 2, `a blow on each wall, 1100 N: ${JSON.stringify(all.map((b) => [b.at, b.force]))}`);
  assert.ok(walls[0].force[0] * walls[1].force[0] < 0, 'pushing them apart');
  // Two blows by a disc at one place, between the shot's frames: end on at 100 N, then from the side at 80 N. Each is a
  // moment of its own
  const blow = (t, force) => ({
    on: 'ground',
    by: 'disc',
    at: [10, 5],
    force,
    impulse: force.map((x) => x * 2e-5),
    duration: 2e-5,
    peak: Math.hypot(...force) * 1.5,
    start: t - 1e-5,
    end: t + 1e-5,
    t,
    q: [t],
  });
  const { moments } = shotBlows({
    frames: [
      { t: 0, q: [0] },
      { t: 3e-4, q: [1] },
    ],
    blows: [blow(1e-4, [100, 0]), blow(2e-4, [0, 80])],
  });
  assert.deepEqual(
    moments.map((m) => m.t).sort(),
    [1e-4, 2e-4],
    `a moment for each way: ${JSON.stringify(moments.map((m) => m.t))}`,
  );
});
