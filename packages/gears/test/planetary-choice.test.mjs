// planetary() and compoundPlanetary() take the smallest gearbox among the ratios near enough to the one asked, and the
// ratio helpers refuse members and rings they can't reckon with (issue #533, from the November 2026 review's findings
// gears-motors-7 and gears-motors-10). Before: a 44:1 compound planetary printed in place came back 138 mm across,
// over a 69 mm one 0.75% off that was not even among the others; a member named 'moon' gave a ratio of 0, and two
// equal rings a ratio of Infinity.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planetary, compoundPlanetary, planetaryRatio, compoundRatio, compoundEfficiency } from '@rulecad/gears';

const teeth = (b) => [b.sun, b.planet, b.planet2, b.ring, b.ring2].map((x) => x?.teeth ?? x).filter((x) => x != null);
const ratioFinding = (r) => r.findings.find((x) => x.code === 'planetary.ratio' || x.code === 'compound.ratio');

test('a 44:1 compound planetary printed in place comes back at about 69 mm, within 1.5% of the ratio', () => {
  const r = compoundPlanetary({ module: 1, ratio: 44, printInPlace: true });
  assert.ok(r.best.rim < 80, `rim ${r.best.rim} mm, teeth ${teeth(r.best).join('/')}`);
  assert.ok(Math.abs(r.best.ratio - 44) / 44 <= 0.015, `ratio ${r.best.ratio}`);
  const f = ratioFinding(r);
  assert.equal(f.level, 'pass');
  assert.match(f.text, /% from the 44 asked/, 'the finding says how far off the ratio is');
  // the size it says is the gearbox's as drawn, the one it returns
  assert.match(f.text, new RegExp(`, ${+r.best.rim.toFixed(1)} mm across$`), f.text);
  // the nearest ratio, a much bigger gearbox, is still offered among the others
  assert.ok(
    r.others.some((x) => Math.abs(x.ratio - 44) < 1e-6),
    r.others.map((x) => `${teeth(x).join('/')} ${x.ratio}`).join('; '),
  );
});

test('a tolerance of 0 asks for the nearest ratio whatever its size', () => {
  const r = compoundPlanetary({ module: 1, ratio: 44, printInPlace: true, tolerance: 0 });
  assert.ok(Math.abs(r.best.ratio - 44) < 1e-6, `ratio ${r.best.ratio}`);
  assert.ok(r.best.rim > 100);
  assert.match(ratioFinding(r).text, /as asked/);
  for (const tolerance of [-1, NaN, '1', 50])
    assert.throws(
      () => compoundPlanetary({ module: 1, ratio: 44, tolerance }),
      /compoundPlanetary: tolerance is how far from the ratio/,
    );
});

test('a simple planetary takes the smaller set within the tolerance too', () => {
  const exact = planetary({ module: 1, ratio: 5.3, tolerance: 0 }),
    near = planetary({ module: 1, ratio: 5.3 });
  assert.ok(Math.abs(near.best.ratio - 5.3) / 5.3 <= 0.015, `ratio ${near.best.ratio}`);
  assert.ok(near.best.rim < exact.best.rim, `${near.best.rim} mm against ${exact.best.rim} mm`);
  assert.equal(ratioFinding(near).level, 'pass');
  assert.match(ratioFinding(near).text, /% from the 5\.3 asked/);
  // the kit's own example: 0.25 : 1, carrier to sun, as asked
  const spool = planetary({ module: 1, ratio: 0.25, planets: 3, held: 'ring', input: 'carrier', output: 'sun' });
  assert.deepEqual(teeth(spool.best), [18, 18, 54]);
});

test('7:1 on four planets is within 2%, or says why not', () => {
  const r = planetary({ module: 1, ratio: 7, planets: 4 }),
    f = ratioFinding(r);
  if (Math.abs(r.best.ratio - 7) / 7 <= 0.02) return;
  assert.notEqual(f.level, 'pass');
  assert.match(f.text, /4 planets/, f.text);
  assert.match(f.text, /3 planets/, `it names the planets that get nearer: ${f.text}`);
});

test('planetaryRatio and planetary refuse an unknown or a repeated member by name', () => {
  assert.throws(
    () => planetaryRatio({ sun: 18, ring: 72 }, { held: 'moon', input: 'sun', output: 'carrier' }),
    /planetaryRatio: held is one of sun, carrier, ring \(got "moon"\)/,
  );
  assert.throws(
    () => planetaryRatio({ sun: 18, ring: 72 }, { held: 'ring', input: 'sun', output: 'sun' }),
    /planetaryRatio: held, input and output are the sun, the carrier and the ring, one each/,
  );
  assert.throws(
    () => planetaryRatio({ sun: 18, ring: 72 }, { held: 'ring', input: 'sun' }),
    /planetaryRatio: output is one of sun, carrier, ring \(got nothing\)/,
  );
  assert.throws(() => planetaryRatio({ sun: 0, ring: 72 }, { held: 'ring', input: 'sun', output: 'carrier' }), /sun/);
  assert.equal(planetaryRatio({ sun: 18, ring: 72 }, { held: 'ring', input: 'sun', output: 'carrier' }), 5);
  assert.throws(
    () => planetary({ module: 1, ratio: 5, held: 'ring', input: 'sun', output: 'sun' }),
    /planetary: held, input and output are the sun, the carrier and the ring, one each/,
  );
});

test('compoundRatio and compoundEfficiency refuse rings that turn as one', () => {
  const same = { sun: 18, planet: 21, planet2: 21, ring: 60, ring2: 60 };
  assert.throws(() => compoundRatio(same), /compoundRatio: the two rings turn together/);
  assert.throws(() => compoundEfficiency(same), /compoundEfficiency: the two rings turn together/);
  assert.throws(() => compoundRatio({ ...same, ring2: undefined }), /compoundRatio: ring2 is/);
  const ok = { sun: 18, planet: 21, planet2: 18, ring: 60, ring2: 57 };
  assert.ok(Math.abs(compoundRatio(ok) - 44.333) < 0.001);
  assert.throws(() => compoundEfficiency(ok, 1.5), /compoundEfficiency: each is the share/);
});
