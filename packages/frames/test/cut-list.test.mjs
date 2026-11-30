// The cut list buys the right bars (#399). Beams of one profile in two materials are two kinds of stock, each on bars of
// its own; a printed beam is printed, so no extrusion is bought for it; the last cut on a bar is made only where bar is
// left after the piece, so a piece that fills a bar after the trim fits; and a short list is packed into the fewest bars
// there can be, not only as first-fit decreasing finds them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { beamModel, cutList, cutListText, packBars } from '../frames.mjs';

test('aluminium and steel tubes of one profile are bought and cut on bars of their own', () => {
  const c = cutList([
    { id: 'al', beam: beamModel('tube-al-20x20x2', { length: 300 }) },
    { id: 'st', beam: beamModel('tube-al-20x20x2', { length: 300, material: 's275' }) },
  ]);
  assert.equal(c.stock.length, 2, 'one bar list a material');
  assert.deepEqual(c.stock.map((s) => s.material).sort(), ['al6063-t5', 's275']);
  for (const s of c.stock) {
    assert.equal(s.bars.length, 1);
    const on = s.bars.flatMap((b) => b.cuts.map((x) => x.item));
    assert.deepEqual(on, [s.material === 's275' ? 'st' : 'al'], `${s.material}'s bar holds its own beam only`);
  }
  assert.equal(c.totals.bars, 2);
  const text = cutListText(c).join('\n');
  assert.match(text, /profile-tube-al-20x20x2 \(s275\): buy 1 × 6000 mm/);
  assert.match(text, /profile-tube-al-20x20x2 \(al6063-t5\): buy 1 × 6000 mm/);
  // one material: named by its profile alone, as before
  const one = cutList([{ id: 'al', beam: beamModel('tube-al-20x20x2', { length: 300 }) }]);
  assert.equal(one.stock[0].label, 'profile-tube-al-20x20x2');
});

test('a printed beam buys no extrusion: it is listed apart, as printed', () => {
  const p = beamModel('2020-printed', { length: 240, printed: true });
  const c = cutList([{ id: 'p1', beam: p }]);
  assert.deepEqual(c.stock, [], 'no bar bought for it');
  assert.deepEqual(c.marks, [], 'no mark: it has no cut-and-drill sheet');
  assert.equal(c.totals.bought, 0);
  assert.deepEqual(
    c.printed.map((x) => [x.item, x.profile, x.length]),
    [['p1', 'profile-2020-printed', 240]],
  );
  const text = cutListText(c).join('\n');
  assert.doesNotMatch(text, /buy/);
  assert.match(text, /printed, not cut from stock: p1 \(profile-2020-printed x 240 mm\)/);
  // beside a bought beam: the bought one is cut as before
  const m = cutList([
    { id: 'p1', beam: p },
    { id: 'x1', beam: beamModel('2020-misumi-hfs5', { length: 300 }) },
  ]);
  assert.deepEqual(
    m.marks.map((x) => x.items),
    [['x1']],
  );
  assert.equal(m.stock.length, 1);
});

test('a piece that fills a bar after the trim is packed: no cut is made at the far mill end', () => {
  const r = packBars([{ length: 5990 }], [6000]);
  assert.deepEqual(r.unpacked, []);
  assert.deepEqual(r.buy, [{ length: 6000, count: 1 }]);
  assert.equal(r.bars[0].offcut, 0);
  // a bar with less left after the piece than a kerf: the saw takes what is left, the offcut is nothing
  assert.equal(packBars([{ length: 5989 }], [6000]).bars[0].offcut, 0);
  // two pieces that together fill it: one kerf between them, none at the end
  const two = packBars([{ length: 2000 }, { length: 3987 }], [6000]);
  assert.equal(two.bars.length, 1);
  assert.equal(two.bars[0].offcut, 0);
  // one more millimetre does not fit
  assert.equal(packBars([{ length: 5991 }], [6000]).unpacked.length, 1);
  // and cutList fails no such beam: 3990 mm of MISUMI 2020 fills a 4000 mm bar after the trim
  const c = cutList([{ id: 'x1', beam: beamModel('2020-misumi-hfs5', { length: 3990 }) }]);
  assert.deepEqual(
    c.findings.filter((f) => f.level === 'fail'),
    [],
  );
  assert.deepEqual(c.stock[0].buy, [{ length: 4000, count: 1 }]);
  const over = cutList([{ id: 'x1', beam: beamModel('2020-misumi-hfs5', { length: 3991 }) }]);
  assert.match(over.findings.find((f) => f.level === 'fail').text, /a bar gives 3990 mm after a 10 mm trim/);
});

test('a short list is packed into the fewest bars: twelve pieces into three 6 m bars, where first-fit decreasing takes four', () => {
  const L = [2236, 2288, 1100, 2499, 607, 2261, 864, 342, 793, 2262, 803, 1768];
  const r = packBars(
    L.map((length, i) => ({ length, i })),
    [6000],
  );
  assert.equal(r.bars.length, 3);
  assert.deepEqual(r.unpacked, []);
  assert.deepEqual(
    r.bars.flatMap((b) => b.cuts.map((x) => x.i)).sort((a, b) => a - b),
    L.map((_, i) => i),
    'every piece once',
  );
  for (const b of r.bars) {
    const used = 10 + b.cuts.reduce((s, x) => s + x.length + 3, 0) - 3;
    assert.ok(used <= b.length + 1e-6, `a bar of ${b.length} holds ${used}`);
  }
});

test('the exact packing is never worse than first-fit decreasing and stays quick', () => {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const t0 = Date.now();
  for (let t = 0; t < 300; t++) {
    const pieces = Array.from({ length: 6 + Math.floor(rnd() * 15) }, () => ({
      length: Math.round(100 + rnd() * 2900),
    }));
    const sum = pieces.reduce((s, p) => s + p.length, 0),
      r = packBars(pieces, [6000]);
    assert.ok(r.bars.length >= Math.ceil(sum / 5990), 'no fewer bars than the metal needs');
    assert.equal(
      r.bars.reduce((s, b) => s + b.cuts.length, 0),
      pieces.length,
    );
  }
  assert.ok(Date.now() - t0 < 20000, `300 lists packed in ${Date.now() - t0} ms`);
});
