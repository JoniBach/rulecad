// Three checks in a lamina that let faults through (#397): the free-end check (lamina.rigid) skipped any thin piece
// under 9 mm² by area, so a 1 mm thick, 8 mm long hook lip passed; with physics off, nothing checked a spring against
// the frame it grows from (lamina.room ran only after the physics); and the physics never read whether each solver step
// settled, so a force curve, a strain pass or a hold could rest on an unsettled step with no word of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lamina } from '@rulecad/flexures';
import { leafSpec, rect, point } from './leaf-tip.mjs';
import { barrelWallShot } from './barrel-wall-shot.mjs';

const coded = (m, code) => m.findings.filter((f) => f.code === code);

test('a slender lip on a body, under 9 mm² but long for its width, is a free end (lamina.rigid warns)', async () => {
  for (const [label, lip] of [
    ['1 x 8 mm', rect(36, -10, 37, -2)],
    ['0.6 x 3 mm', rect(36.4, -5, 37, -2)],
  ]) {
    const m = await lamina(leafSpec({ tip: [lip] }));
    const rigid = coded(m, 'lamina.rigid');
    assert.equal(rigid.length, 1, `${label}: one lamina.rigid finding (got ${rigid.length})`);
    assert.equal(rigid[0].level, 'warn');
    assert.equal(rigid[0].part, 'tip');
  }
});

test('a plain body, and a short stub on it, are not free ends: square corners and nibs are left alone', async () => {
  for (const [label, extra] of [
    ['no lip', []],
    ['a 1 x 1 mm stub', [rect(36, -3, 37, -2)]],
  ]) {
    const m = await lamina(leafSpec({ tip: extra }));
    assert.equal(coded(m, 'lamina.rigid').length, 0, `${label}: no lamina.rigid finding`);
  }
});

test('a point is judged by its whole shape: a sharp one is a free end, a stout one is not', async () => {
  // the thin end of a 30° point reaches 4.3 mm from where the body is 3 mm thick, 3.4 times its width there
  const sharp = coded(await lamina(leafSpec({ tip: [point(30)] })), 'lamina.rigid');
  assert.equal(sharp.length, 1, `a 30° point: one lamina.rigid finding (got ${sharp.length})`);
  assert.equal(sharp[0].level, 'warn');
  // a 60° point reaches 1.5 mm, 1.5 times its width: counted without the strip cut from its root (a fifth of a
  // millimetre here, a quarter of its area) it read as 2.1 times, and was called an arm
  for (const angle of [50, 60]) {
    const stout = coded(await lamina(leafSpec({ tip: [point(angle)] })), 'lamina.rigid');
    assert.equal(
      stout.length,
      0,
      `a ${angle}° point: no lamina.rigid finding (got ${stout.map((f) => f.text).join('; ')})`,
    );
  }
});

test('with physics off, a block of the frame in the path of a spring is found (lamina.room is not a pass)', async () => {
  const clear = await lamina(leafSpec());
  assert.ok(
    coded(clear, 'lamina.room').every((f) => f.level !== 'fail'),
    'a spring with room to bend: no room fail',
  );
  // a block of the frame 0.75 mm above the leaf's middle: the leaf bends up into it
  const blocked = await lamina(leafSpec({ ground: [rect(12, 0.75, 20, 3.9)] }));
  const room = coded(blocked, 'lamina.room');
  assert.ok(room.length, 'a lamina.room finding with physics off');
  assert.ok(
    room.some((f) => f.level === 'fail' || f.level === 'warn'),
    `a non-pass lamina.room finding (got ${room.map((f) => `${f.level}: ${f.text}`).join('; ')})`,
  );
  assert.ok(
    room.some((f) => f.part === 'leaf'),
    'it names the leaf',
  );
});

test('a solver step that does not settle is said (lamina.solver), not passed over', async () => {
  // Two Newton iterations a step, and no more: the leaf driven 11 mm cannot settle in that
  const m = await lamina(leafSpec({ physics: { steps: 6, iterations: 2 }, travel: 11, stop: false }));
  const solver = coded(m, 'lamina.solver');
  assert.ok(solver.length, 'a lamina.solver finding');
  assert.ok(
    solver.some((f) => f.level === 'warn' || f.level === 'fail'),
    solver.map((f) => f.text).join('; '),
  );
  // the strain the beams saw comes from steps that did not settle: that pass is not believed
  assert.ok(
    solver.some((f) => f.level === 'fail' && /leaf/.test(f.text) && /strain/.test(f.text)),
    `the beams finding resting on an unsettled step fails (got ${solver.map((f) => `${f.level}: ${f.text}`).join('; ')})`,
  );
});

test('a shot that starts from a step the solver did not settle fails lamina.solver, which says the shot rests on it', async () => {
  // the launcher of lamina-frame-shot.test.mjs with its barrel made right, drawn back 5 mm in six steps
  const spec = barrelWallShot({ bump: false });
  const shot = (physics) => lamina({ ...spec, physics, check: { ...spec.check, frame: false, body: false } });
  // two iterations a step: the guide settles at none of them, so the shot starts from a state that is no balance
  const unsettled = coded(await shot({ steps: 6, iterations: 2 }), 'lamina.solver');
  assert.ok(
    unsettled.some((f) => f.level === 'fail' && f.rests === 'lamina.fire'),
    `a lamina.solver fail resting on lamina.fire (got ${unsettled.map((f) => `${f.level}: ${f.text}`).join('; ')})`,
  );
  // the solver's usual iterations: every step settles, and nothing is said of the shot
  const settled = coded(await shot({ steps: 6 }), 'lamina.solver');
  assert.equal(settled.length, 0, settled.map((f) => f.text).join('; '));
});

test('a leaf that settles at every step gives no lamina.solver finding', async () => {
  const m = await lamina(leafSpec({ physics: { steps: 6 }, travel: 1.5 }));
  assert.equal(
    coded(m, 'lamina.solver').length,
    0,
    coded(m, 'lamina.solver')
      .map((f) => f.text)
      .join('; '),
  );
});
