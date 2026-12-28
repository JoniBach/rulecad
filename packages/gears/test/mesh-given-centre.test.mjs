// mesh() and contact() judge a pair where its axes are, with its tips and its ring as drawn (issue #379, from the
// November 2026 review's findings gears-motors-1, -2, -3 and -8). Each case once passed: a pair 1 mm too far apart
// passed at the contact ratio of its nominal centre, a pair that never touched passed with "Infinity mm of play", two
// shifted gears whose tips dug into each other's roots passed, and a pinion fouling its ring away from the pitch point
// passed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gearModel, internalModel, rackModel, mesh, contact } from '@rulecad/gears';
import { absClose } from '../../../test/assert.mjs';

const DEG = Math.PI / 180;
const find = (r, code) => r.findings.find((x) => x.code === code);
const g = (teeth, more = {}) => ({ module: 1, teeth, ...more });
const noNonsense = (r, what) => {
  for (const x of r.findings) assert.doesNotMatch(x.text, /Infinity|NaN|undefined/, `${what}: ${x.text}`);
};

test('mesh: the contact ratio at the centre given, from the working pressure angle there, and a fail under 1', () => {
  const a = gearModel(g(20)),
    b = gearModel(g(40));
  // by hand: cos α' = a cos α / a', ε = (√(ra1² − rb1²) + √(ra2² − rb2²) − a' sin α') / π m cos α
  const byHand = (c) => {
    const w = Math.acos((30 * Math.cos(20 * DEG)) / c);
    return (
      (Math.sqrt(11 ** 2 - (a.base / 2) ** 2) + Math.sqrt(21 ** 2 - (b.base / 2) ** 2) - c * Math.sin(w)) /
      (Math.PI * Math.cos(20 * DEG))
    );
  };
  absClose(mesh(a, b).contact, 1.635, 0.002, 'at its own 30 mm, as before');
  for (const c of [30.3, 30.5, 31]) absClose(mesh(a, b, { centre: c }).contact, byHand(c), 1e-9, `at ${c} mm`);
  absClose(
    mesh(a, b, { centre: 31 }).pressureAngle,
    Math.acos((30 * Math.cos(20 * DEG)) / 31) / DEG,
    1e-9,
    'the working angle at 31 mm',
  );
  const at31 = find(mesh(a, b, { centre: 31 }), 'mesh.contact');
  assert.equal(at31.level, 'fail', at31.text);
  assert.match(at31.text, /contact ratio 0\.74 at the 31 mm centre given/);
  assert.equal(find(mesh(a, b, { centre: 30.5 }), 'mesh.contact').level, 'warn', '1.17 at 30.5 mm: rough');
  // so far apart the path of contact is gone
  const gone = find(mesh(a, b, { centre: 32.5 }), 'mesh.contact');
  assert.equal(gone.level, 'fail');
  assert.match(gone.text, /don't reach each other at the 32\.5 mm centre given/);
  // a rack lifted off its pinion's pitch line: the rack's share of the path shortens
  const k = rackModel(g(30)),
    p = gearModel(g(18));
  absClose(
    mesh(p, k, { centre: 9.5 }).contact,
    mesh(p, k).contact - 0.5 / Math.sin(20 * DEG) / (Math.PI * Math.cos(20 * DEG)),
    1e-9,
    'rack 0.5 mm off',
  );
  // a pinion in a ring moved in towards the ring's centre: its teeth come out of the ring's, and the contact ratio falls
  const ring = internalModel(g(60));
  assert.ok(mesh(a, ring, { centre: 19.5 }).contact < mesh(a, ring).contact - 0.3, 'ring 0.5 mm in');
});

test('mesh: a pinion moved out in its ring is tighter, not looser, as contact() measures it', () => {
  // 18 in 60 need 21 mm; contact() measures 0.29 mm of play at 20.8 and the teeth crossing at 21.2 (it once said the
  // other way round: further out, looser)
  const p = gearModel(g(18)),
    ring = internalModel(g(60));
  const at = (c) => find(mesh(p, ring, { centre: c }), 'mesh.centre');
  assert.equal(at(21.2).level, 'warn', at(21.2).text);
  assert.match(
    at(21.2).text,
    /pinion's axis is 0\.2 mm further from the ring's than these gears need .*tight enough to bind/,
  );
  assert.equal(at(21.3).level, 'fail', at(21.3).text);
  assert.equal(at(20.5).level, 'warn', '0.5 mm in: loose');
  absClose(mesh(p, ring, { centre: 20.8 }).backlash, 0.15 + 2 * 0.2 * Math.tan(20 * DEG), 1e-9, '0.2 mm in: looser');
  absClose(
    contact(g(18), g(60, { kind: 'internal' }), { centre: 20.8, steps: 4 }).backlash.least,
    0.15 + 2 * 0.2 * Math.tan(20 * DEG),
    0.01,
    'as drawn',
  );
  assert.equal(
    find(contact(g(18), g(60, { kind: 'internal' }), { centre: 21.2, steps: 4 }), 'mesh.interference').level,
    'fail',
    'as drawn, 0.2 mm out jams',
  );
});

test('contact: a pair that never touches as drawn fails for lost contact, and says no Infinity or NaN', () => {
  const r = contact(g(20), g(40), { centre: 32.5 });
  const lost = find(r, 'mesh.contact');
  assert.ok(lost, JSON.stringify(r.findings));
  assert.equal(lost.level, 'fail');
  assert.match(lost.text, /don't touch at 24 of 24 steps/);
  assert.match(lost.text, /32\.5 mm centre/);
  assert.ok(!find(r, 'mesh.backlash') && !find(r, 'mesh.error'), 'no play or error read from steps that never touched');
  assert.deepEqual(r.backlash, { least: null, most: null });
  noNonsense(r, '32.5 mm');
  // a rack lifted clear, the same
  const k = contact(g(18), g(30, { kind: 'rack' }), { centre: 11 });
  assert.equal(find(k, 'mesh.contact').level, 'fail');
  noNonsense(k, 'rack lifted');
});

test('mesh: shifted pairs keep room under their tips, and the shortened addendum that gives it back is said', () => {
  // 18 on 18, both shifted a whole module: the tips reach 0.165 mm into the roots
  const x = mesh(gearModel(g(18, { shift: 1 })), gearModel(g(18, { shift: 1 })));
  const tip = find(x, 'mesh.tipClearance');
  assert.equal(tip.level, 'fail', tip.text);
  assert.match(tip.text, /0\.165 mm into the mate's roots/);
  absClose(x.clearance, -0.165, 0.001, 'clearance');
  // shortened by (x1 + x2 − y) modules, as the finding says, the room is back
  const y = (x.centre - 18) / 1,
    k = 2 - y;
  absClose(tip.values.addendum[0], 1 - k, 0.001, 'ISO 21771 shortening');
  const short = mesh(
    gearModel(g(18, { shift: 1, addendum: tip.values.addendum[0] })),
    gearModel(g(18, { shift: 1, addendum: tip.values.addendum[1] })),
  );
  assert.equal(find(short, 'mesh.tipClearance').level, 'pass');
  absClose(short.clearance, 0.25, 0.001, 'the 0.25 module drawn');
  // KHK's worked example (Gear Technical Reference, profile shifted spur gears): module 3, 12 and 24 teeth shifted
  // 0.6 and 0.36, at 56.4999 mm; its tips, shortened, are 44.840 and 79.400 mm
  const k1 = gearModel({ module: 3, teeth: 12, shift: 0.6 }),
    k2 = gearModel({ module: 3, teeth: 24, shift: 0.36 }),
    km = mesh(k1, k2);
  absClose(km.centre, 56.4999, 0.0005, 'KHK centre distance');
  absClose(km.pressureAngle, 26.0886, 0.0005, 'KHK working pressure angle');
  const cut = find(km, 'mesh.tipClearance').values.addendum;
  absClose(gearModel({ module: 3, teeth: 12, shift: 0.6, addendum: cut[0] }).tip, 44.84, 0.01, 'KHK pinion tip');
  absClose(gearModel({ module: 3, teeth: 24, shift: 0.36, addendum: cut[1] }).tip, 79.4, 0.01, 'KHK wheel tip');
  // a little room is a warn; the room of plain gears a pass
  assert.equal(
    find(mesh(gearModel(g(18, { shift: 0.7 })), gearModel(g(18, { shift: 0.7 }))), 'mesh.tipClearance').level,
    'warn',
    '0.014 mm',
  );
  assert.equal(find(mesh(gearModel(g(20)), gearModel(g(40))), 'mesh.tipClearance').level, 'pass');
  // a ring and a rack have their own
  absClose(mesh(gearModel(g(20)), internalModel(g(60))).clearance, 0.25, 1e-9, 'ring');
  absClose(mesh(gearModel(g(18)), rackModel(g(30))).clearance, 0.25, 1e-9, 'rack');
});

test("a pinion in a ring: its tips foul the ring round much of the turn (contact) and by KHK's condition (mesh)", () => {
  // the drawn outlines, all the way round where the tips overlap
  for (const z of [23, 24, 26]) {
    const r = contact(g(20), g(z, { kind: 'internal' }));
    assert.equal(find(r, 'mesh.interference')?.level, 'fail', `20 in ${z}: ${JSON.stringify(r.findings)}`);
  }
  // 28 clears, though it has under 10 teeth more than its pinion: the old rule of thumb failed it
  const r28 = contact(g(20), g(28, { kind: 'internal' }));
  assert.ok(!find(r28, 'mesh.interference'), JSON.stringify(r28.findings));
  assert.equal(find(r28, 'mesh.backlash').level, 'pass');
  const m28 = mesh(gearModel(g(20)), internalModel(g(28)));
  assert.ok(!m28.findings.some((x) => x.level === 'fail'), JSON.stringify(m28.findings));
  // KHK's trochoid condition, which honours shift: a shifted 12 in 24 fouls (12 teeth apart passed the old rule)
  for (const z of [24, 26])
    assert.equal(find(mesh(gearModel(g(20)), internalModel(g(z))), 'mesh.interference').level, 'fail', `20 in ${z}`);
  assert.equal(
    find(mesh(gearModel(g(12, { shift: 0.3 })), internalModel(g(24))), 'mesh.interference').level,
    'fail',
    'shifted 12 in 24',
  );
  assert.equal(
    find(contact(g(12, { shift: 0.3 }), g(24, { kind: 'internal' })), 'mesh.interference').level,
    'fail',
    'and as drawn',
  );
  assert.equal(find(mesh(gearModel(g(20)), internalModel(g(30))), 'mesh.interference').level, 'pass', '20 in 30');
  assert.equal(
    find(mesh(gearModel(g(18)), internalModel(g(54))), 'mesh.interference').level,
    'pass',
    'a planetary ring',
  );
});

test('no gear finding says Infinity or NaN, however far the pair is set apart', () => {
  for (const c of [25, 29.7, 30, 31, 32.5, 34, 40]) {
    noNonsense(mesh(gearModel(g(20)), gearModel(g(40)), { centre: c }), `mesh at ${c}`);
  }
  for (const c of [32.5, 40]) noNonsense(contact(g(20), g(40), { centre: c, steps: 4 }), `contact at ${c}`);
  for (const c of [19, 20, 21, 23])
    noNonsense(mesh(gearModel(g(20)), internalModel(g(60)), { centre: c }), `ring at ${c}`);
  for (const c of [8.5, 9, 11, 14]) noNonsense(mesh(gearModel(g(18)), rackModel(g(30)), { centre: c }), `rack at ${c}`);
});

test("mesh: a helical pair set apart past its tips fails, however long its teeth's twist; axes too close fail", () => {
  // 20 and 40 helical teeth, 30 mm wide, at 33 mm: the transverse path is gone (-0.7), and the twist (3.48) carries on
  // no contact; it once passed at a contact ratio of 2.78
  const a = gearModel(g(20, { helix: 20 })),
    b = gearModel(g(40, { helix: 20, hand: 'left' }));
  const far = find(mesh(a, b, { centre: 33, width: 30 }), 'mesh.contact');
  assert.equal(far.level, 'fail', far.text);
  assert.match(far.text, /don't reach each other at the 33 mm centre given/);
  assert.equal(
    find(mesh(a, b, { centre: 31, width: 30 }), 'mesh.contact').level,
    'pass',
    'at 31 mm the twist carries a real contact on',
  );
  // so close the base circles overlap (28 mm, under 28.19), or at no distance at all: no rolling, a jam (they once
  // passed at contact ratios of 5.1)
  for (const c of [28, 0, -5]) {
    const r = mesh(gearModel(g(20)), gearModel(g(40)), { centre: c });
    assert.equal(find(r, 'mesh.contact').level, 'fail', `${c} mm: ${find(r, 'mesh.contact').text}`);
    noNonsense(r, `${c} mm`);
  }
  assert.equal(
    find(mesh(gearModel(g(20)), internalModel(g(60)), { centre: 0 }), 'mesh.contact').level,
    'fail',
    "a pinion at the ring's centre",
  );
});

test('mesh: tips that dig in because the axes are set too close say to move the axes, not to shorten the tips', () => {
  const tip = (r) => find(r, 'mesh.tipClearance');
  const ext = tip(mesh(gearModel(g(20)), gearModel(g(40)), { centre: 29.5 }));
  assert.equal(ext.level, 'fail');
  assert.match(ext.text, /move the axes apart, to 30 mm$/);
  assert.deepEqual(ext.values.addendum, [1, 1], 'no shortening for plain gears put too close');
  assert.match(
    tip(mesh(gearModel(g(20)), internalModel(g(60)), { centre: 20.5 })).text,
    /bring the pinion's axis to 20 mm from the ring's$/,
  );
  assert.match(
    tip(mesh(gearModel(g(18)), rackModel(g(30)), { centre: 8.5 })).text,
    /lift the pinion's axis to 9 mm from the rack's pitch line$/,
  );
  // shifted and too close: both, with the shortening reckoned where they belong
  const both = tip(mesh(gearModel(g(18, { shift: 1 })), gearModel(g(18, { shift: 1 })), { centre: 19.5 }));
  assert.match(both.text, /move the axes apart, to 19\.585 mm, and shorten both gears' tips/);
  absClose(
    both.values.addendum[0],
    tip(mesh(gearModel(g(18, { shift: 1 })), gearModel(g(18, { shift: 1 })))).values.addendum[0],
    1e-9,
    'the shortening at 19.585 mm',
  );
});
