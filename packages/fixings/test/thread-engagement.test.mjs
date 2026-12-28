// Printed threads are judged by the overlap and the hole actually drawn (issue #391, review findings fixings-2,
// fixings-3 and fixings-6). A printed bolt's teeth shear over the width they have where its nut's tips cut them, not
// over the standard's full tooth; a printed pair that overlaps little is warned of, and one that overlaps less than
// the printer's error on a hole fails; and the load that strips a screw's thread depends on the hole it is in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { printedBoltModel, threadModel, stripping, screwLoad, holeModel, DEFAULTS } from '../fixings.mjs';
import { load as loadFixings } from '@rulecad/fixings';
import { relClose } from '../../../test/assert.mjs';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFixings();

// PLA's strength across its layers (pla.strength_z, 35 MPa: a printed bolt stands on its head, so its teeth shear
// across the layers, the weaker way of the print) over √3
const tau = 35 / Math.sqrt(3);
// tan 30° (the up-facing flank) and tan 45° (the down-facing flank, laid back to the X1C's 45° overhang)
const slopes = Math.tan(Math.PI / 6) + Math.tan(Math.PI / 4);
const overlapOf = (t) => t.findings.find((f) => f.code === 'thread.overlap');

test('a printed M6 bolt in a printed nut strips over the teeth as drawn, by a hand sum', () => {
  // By hand, from the bolt as drawn for the X1C (thread_gap 0.1 mm, half each; hole_comp 0.1 mm across on the nut):
  // the bolt's crests are 5.51 mm across, its crest flat 0.125 mm (P/8), and the flanks overlap 0.08 mm on the
  // radius. The nut's tips stand 0.08 mm in from the bolt's crests, on a cylinder 5.51 - 2 × 0.08 = 5.35 mm across;
  // the bolt's tooth there is 0.125 + 0.08 × (tan 30° + tan 45°) = 0.251 mm wide, so over 5.2 mm of nut (m6.nut_height)
  // the teeth shear over π × 5.35 × 5.2 × 0.251 / 1 = 21.94 mm², at 20.21 MPa: 443 N. The standard's full tooth,
  // 0.75 π D1 Le, was 60.25 mm², 2.7 times as much.
  const b = printedBoltModel('M6x20 hex printed'),
    width = 0.125 + 0.08 * slopes,
    area = (Math.PI * (5.51 - 2 * 0.08) * 5.2 * width) / 1;
  relClose(b.strip.area, area, 0.05, 'the M6 strip area');
  relClose(b.strip.load, tau * area, 0.05, 'the M6 strip load');
  assert.equal(b.governs, 'strip', 'the teeth shear before the root parts (611.9 N)');
  assert.ok(b.breaking < 611.9);
  const strength = b.findings.find((f) => f.code === 'bolt.strength');
  assert.equal(strength.values.stripArea, b.strip.area, 'the finding states the area');
  assert.match(strength.values.area, /drawn teeth/, 'and how it was found');
  assert.match(strength.text, /π D Le w \/ P, the teeth as drawn/);
});

test("a printed M8 bolt's teeth strip before its root parts, by a hand sum from its drawn teeth", () => {
  // The M8 (1.25 mm pitch) as drawn: crests 7.438 mm across, crest flat 0.156 mm, overlap 0.163 mm. The nut's tips are
  // on a cylinder 7.438 - 0.326 = 7.112 mm across, where the bolt's tooth is 0.156 + 0.163 × 1.577 = 0.413 mm wide;
  // over 6.8 mm of nut (m8.nut_height): π × 7.112 × 6.8 × 0.413 / 1.25 = 50.2 mm², at 20.21 MPa, 1014 N. That is
  // under the 1142.2 N the root parts at, so the teeth go first (the standard's tooth gave 2152 N, and tension).
  const b = printedBoltModel('M8x20 hex printed'),
    width = 0.15625 + 0.163 * slopes,
    area = (Math.PI * (7.438 - 2 * 0.163) * 6.8 * width) / 1.25;
  relClose(b.strip.area, area, 0.05, 'the M8 strip area');
  relClose(b.strip.load, tau * area, 0.05, 'the M8 strip load');
  relClose(b.strip.load, 1014, 0.05, 'about 1014 N');
  assert.equal(b.governs, 'strip');
  assert.equal(b.breaking, b.strip.load);
  assert.ok(b.tension.load > b.strip.load);
  // its printed nut's own teeth, cut on the bolt's crests, are as wide there and on a wider cylinder: the bolt's go
  assert.ok(b.strip.nutArea > b.strip.boltArea);
  assert.equal(b.strip.teeth, 'bolt');
  // in a steel nut the bolt takes the whole gap: it overlaps the nut's basic tips by more, so holds more
  const steel = printedBoltModel('M8x20 hex printed', { nut: 'steel' });
  assert.ok(steel.strip.load > b.strip.load);
  assert.equal(steel.strip.nutArea, null);
});

test("a printed bolt in a thread printed in another plastic strips at the weaker side's own strength (issue #995)", () => {
  // The teeth's areas are the drawn ones, whatever each side is made of; each side shears at its own strength over √3
  const alike = printedBoltModel('M8x20 hex printed', { material: 'pa_cf' }),
    inPetg = printedBoltModel('M8x20 hex printed', { material: 'pa_cf', nutMaterial: 'PETG' }),
    { boltArea, nutArea } = alike.strip;
  relClose(inPetg.strip.load, (nutArea * 23) / Math.sqrt(3), 0.001, "the nut's teeth at petg.strength_z, 23 MPa");
  assert.equal(inPetg.strip.teeth, 'nut');
  assert.equal(inPetg.strip.nutMaterial, 'petg');
  assert.equal(inPetg.breaking, inPetg.strip.load);
  assert.ok(inPetg.rests.some((r) => r.name === 'petg.strength_z'));
  const said = inPetg.findings.find((f) => f.code === 'bolt.strength').text;
  assert.match(said, /the nut's teeth sheared off: .*in a printed nut of petg shears/);
  // the other way round, and in a metal, the bolt's own teeth go, as in a nut of its own plastic
  const petg = printedBoltModel('M8x20 hex printed', { material: 'petg' });
  relClose(petg.strip.load, (boltArea * 23) / Math.sqrt(3), 0.001);
  for (const nutMaterial of ['pa_cf', 'al6061', 'aluminium', 'petg', 'plastic'])
    assert.equal(printedBoltModel('M8x20 hex printed', { material: 'petg', nutMaterial }).breaking, petg.breaking);
  assert.equal(petg.strip.nutMaterial, null);
  assert.throws(
    () => printedBoltModel('M8', { nut: 'steel', nutMaterial: 'pla' }),
    /nutMaterial is what a printed nut/,
  );
  assert.throws(() => printedBoltModel('M8', { nutMaterial: 'brass' }), /no material "brass"/);
});

test("printedBoltModel keeps the thread's overlap finding, and a shallow one warns", () => {
  const b = printedBoltModel('M8x20 hex printed'),
    o = overlapOf(b);
  assert.ok(o, 'thread.overlap is among the bolt findings');
  assert.equal(o.level, 'warn', 'an M8 printed pair overlaps 24% of the standard');
});

test('a T8 lead screw with a printed nut, overlapping 6.7% of the standard, warns, naming the cure', () => {
  const t = threadModel('T8', { length: 30 }),
    o = overlapOf(t);
  assert.equal(t.overlap, 0.067);
  assert.equal(o.level, 'warn');
  assert.equal(o.refs.rule, 'fixings.thread_overlap');
  assert.equal(o.refs.kind, 'estimate');
  assert.equal(DEFAULTS.thread_overlap.kind, 'estimate');
  assert.match(o.text, /6\.7%\), under the 50% fixings\.thread_overlap asks/);
  assert.match(o.text, /flanks: 'standard'/);
  assert.match(o.text, /a smaller gap than x1c\.thread_gap/);
  assert.ok(t.rests.some((r) => r.name === 'fixings.thread_overlap'));
  // the nut's own thread, printed the same way, warns too
  assert.equal(overlapOf(threadModel('T8', { length: 30, internal: true })).level, 'warn');
  // with the standard's own flanks it overlaps three quarters, and says so with no warning
  assert.equal(overlapOf(threadModel('T8', { length: 30, flanks: 'standard' })).level, 'info');
});

test("a printed pair overlapping less than half the printer's hole_comp fails", () => {
  // M5 at a 0.1 mm layer: the flanks overlap 0.014 mm on the radius, under the X1C's hole_comp (0.1 mm across, 0.05 mm
  // on the radius), the error a printed hole is drawn to make up
  const t = threadModel('M5', { length: 20, printer: { layer: 0.1, line: 0.3 } }),
    o = overlapOf(t);
  assert.equal(t.overlap, 0.014);
  assert.equal(o.level, 'fail');
  assert.match(o.text, /less than half x1c\.hole_comp \(0\.05 mm on the radius\)/);
  assert.match(o.text, /flanks: 'standard'/);
  // and the printed bolt carries the fail
  assert.equal(overlapOf(printedBoltModel('M5x20 hex printed', { printer: { layer: 0.1, line: 0.3 } })).level, 'fail');
});

test('stripping: a looser pilot strips at a lower load, and no hole keeps the full tooth and says so', () => {
  // M3 (0.5 mm pitch): the standard's tooth stands (5/8)(√3/2)(0.5) = 0.2706 mm on the radius. A 2.5 mm hole leaves
  // (3 - 2.5) / 2 = 0.25 mm of it (92.4%), a 2.9 mm one 0.05 mm (18.5%), so the 49.48 mm² of 0.875 π d Le shrinks to
  // match: 999.9 N (at pla.strength_z, 35 MPa) becomes about 924 N and 185 N.
  const full = stripping('M3', { depth: 6, material: 'pla' }),
    tight = stripping('M3', { depth: 6, material: 'pla', hole: 2.5 }),
    loose = stripping('M3', { depth: 6, material: 'pla', hole: 2.9 }),
    tooth = (5 / 8) * (Math.sqrt(3) / 2) * 0.5;
  assert.equal(full.strip, 999.9, 'no hole: the result is as it was');
  assert.equal(full.hole, null);
  assert.match(full.findings[0].text, /No hole was given, so the standard's full tooth is taken/);
  relClose(tight.strip, 999.9 * (0.25 / tooth), 0.002, 'a 2.5 mm hole');
  relClose(loose.strip, 999.9 * (0.05 / tooth), 0.002, 'a 2.9 mm hole');
  assert.ok(loose.strip < tight.strip && tight.strip < full.strip);
  assert.equal(tight.hole.diameter, 2.5);
  // a pilot large against the minor diameter warns
  assert.equal(
    tight.findings.find((f) => f.code === 'stripping.hole'),
    undefined,
  );
  const warn = loose.findings.find((f) => f.code === 'stripping.hole');
  assert.equal(warn.level, 'warn');
  assert.match(warn.text, /the 2\.9 mm hole leaves teeth 0\.05 mm deep on the radius, 18\.5% of the standard's/);
  // a hole model: a pilot's or a tap drill's nominal size
  assert.equal(
    stripping('M3', { depth: 6, material: 'pla', hole: holeModel('M3', { kind: 'pilot' }) }).strip,
    loose.strip,
  );
  assert.equal(
    stripping('M3', { depth: 6, material: 'pla', hole: holeModel('M3', { kind: 'tap' }) }).strip,
    tight.strip,
  );
  // a printed thread: how far its drawn tips reach into the steel screw's crests (on its 8 mm major), against the
  // standard's tooth. The hole is drawn for a printed bolt by default, which it overlaps by only 0.163 mm; a steel
  // screw at its basic size reaches further in, (8 - 7.112) / 2 = 0.444 mm of the standard's 0.677 mm
  const printed = holeModel('M8', { kind: 'thread' }),
    s = stripping('M8', { depth: 12, material: 'pla', hole: printed });
  assert.equal(printed.threaded.drawn.minor, 7.112);
  relClose(s.hole.engaged, (8 - 7.112) / 2, 0.001, 'the tooth the printed thread leaves a steel screw');
  relClose(s.hole.share, (8 - 7.112) / 2 / ((5 / 8) * (Math.sqrt(3) / 2) * 1.25), 0.01, 'its share');
  assert.ok(s.hole.engaged > printed.threaded.overlap, 'more than it overlaps a printed bolt');
  assert.ok(s.strip < stripping('M8', { depth: 12, material: 'pla' }).strip);
  // drawn for a bought screw, its teeth reach as far as its overlap with that screw says
  const bought = holeModel('M8', { kind: 'thread', mate: 'bought' });
  assert.equal(stripping('M8', { depth: 12, material: 'pla', hole: bought }).hole.engaged, bought.threaded.overlap);
  assert.throws(
    () => stripping('M8', { depth: 12, material: 'pla', hole: holeModel('M8', { kind: 'thread', pitch: 1 }) }),
    /1 mm in pitch, the M8 screw's 1\.25 mm/,
  );
  // holes that hold nothing are refused by name
  assert.throws(() => stripping('M3', { depth: 6, material: 'pla', hole: 3 }), /as wide as the M3 screw/);
  assert.throws(
    () => stripping('M3', { depth: 6, material: 'pla', hole: holeModel('M3') }),
    /forms no thread in a clearance hole/,
  );
  assert.throws(
    () => stripping('M3', { depth: 6, material: 'pla', hole: 'loose' }),
    /hole is the hole the thread is in/,
  );
  assert.throws(
    () => stripping('M3', { depth: 6, material: 'pla', hole: holeModel('M4', { kind: 'pilot' }) }),
    /for an M4 thread, not an M3/,
  );
});

test('screwLoad takes the hole too: a looser pilot leaves less thread margin, and warns', () => {
  const at = (hole) => screwLoad('M3', { tension: 20, depth: 6, material: 'pla', ...(hole ? { hole } : {}) });
  const none = at(),
    tight = at(2.5),
    loose = at(2.9);
  assert.ok(loose.strip < tight.strip && tight.strip < none.strip);
  assert.match(none.findings[0].text, /over the standard's full tooth as no hole was given/);
  assert.ok(loose.findings.some((f) => f.code === 'stripping.hole' && f.level === 'warn'));
  assert.throws(() => screwLoad('M3', { tension: 20, hole: 2.5 }), /give the material too/);
});
