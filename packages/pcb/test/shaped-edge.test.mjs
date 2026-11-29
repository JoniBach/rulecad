// A hole through the board's edge fails on every board shape: an M3 mounting hole whose circle crosses the rim of a
// round or rounded board is caught as it is on a rectangular one, named, with how far it breaks out. (The edge test
// used to be skipped on a shaped board, whose outline test asked only whether each hole's centre was inside.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { part, render, mount, checks, shape } from '@rulecad/pcb';

const jlcpcb = Object.fromEntries(
  Object.entries(createRequire(import.meta.url)('@rulecad/rules/jlcpcb.json').rules).map(([k, r]) => [k, r.value]),
);
const boards = {
  round: { outline: shape.circle(30) },
  rounded: { outline: shape.rounded(30, 30, 3) },
  rectangular: { center: { x: 0, y: 0 }, width: 30, height: 30 },
};
const findings = async (shapeOf, x) =>
  checks(
    await render({
      thickness: 1.6,
      track: 0.25,
      parts: [part('R1', '0603', 0, 0)],
      nets: {},
      holes: [mount('M3', x, 0)],
      ...shapeOf,
    }),
    { jlcpcb },
  );
const edgeFail = (f) => f.find((x) => x.level === 'fail' && /edge/.test(x.text));

// mount('M3') is a 3.4 mm hole; centred at x = 14.5 on a 30 mm board, 1.2 mm of it is past the rim (15 - 14.5 = 0.5 mm
// inside, its radius 1.7 mm)
for (const name of ['round', 'rounded', 'rectangular']) {
  test(`an M3 hole 1.2 mm over the edge of a 30 mm ${name} board fails, named, with how far it breaks out`, async () => {
    const f = await findings(boards[name], 14.5),
      fail = edgeFail(f);
    assert.ok(
      fail,
      `a fail about the edge (the check said: ${f
        .filter((x) => x.level !== 'pass')
        .map((x) => `${x.level}: ${x.text}`)
        .join(' | ')})`,
    );
    assert.match(
      fail.text,
      /mounting hole 1 \(3\.4 mm\) breaks through the board's edge by 1\.2\d* mm at \(14\.5, 0\)/,
    );
    assert.ok(
      !f.some((x) => x.level === 'pass' && /all \d+ pads and holes inside/.test(x.text)),
      'no pass saying every hole is inside the board',
    );
  });
  test(`the same hole 2 mm inside the edge of a ${name} board passes`, async () => {
    const f = await findings(boards[name], 15 - 1.7 - 2),
      bad = f.filter((x) => x.level === 'fail' || x.level === 'warn');
    assert.deepEqual(
      bad.map((x) => x.text),
      [],
      'no fail or warning',
    );
    if (name !== 'rectangular')
      assert.ok(
        f.some((x) => x.level === 'pass' && /all 3 pads and holes inside/.test(x.text)),
        'the outline test passes its pads and hole',
      );
  });
}

test('a hole whose centre is past the edge is said to be outside it', async () => {
  const fail = edgeFail(await findings(boards.round, 18));
  assert.match(fail?.text ?? '', /mounting hole 1 \(3\.4 mm\) is outside the board's edge at \(18, 0\)/);
});

test("a part's plated hole whose copper crosses a round board's rim fails, named by its part and pin", async () => {
  const f = await checks(
    await render({
      outline: shape.circle(30),
      thickness: 1.6,
      track: 0.25,
      parts: [part('J1', 'pinrow2', 14, 0)],
      nets: {},
    }),
    { jlcpcb },
  );
  const made = f.find((x) => x.level === 'fail' && /can't be made as drawn/.test(x.text));
  assert.match(
    made?.text ?? '',
    /J1\.pin2's hole \([\d.]+ mm across its copper\) breaks through the board's edge by [\d.]+ mm at /,
  );
  assert.ok(
    !f.some((x) => x.level === 'pass' && /all \d+ pads and holes inside/.test(x.text)),
    'no pass saying every hole is inside the board',
  );
});
