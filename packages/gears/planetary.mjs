// Planetary gearboxes: a sun in the middle, planets round it on a carrier, and a ring round them all. Hold one of the
// three and the other two turn at a ratio set by the teeth alone (Willis: (ω_sun − ω_carrier) / (ω_ring − ω_carrier) =
// −R / S). planetary() finds the teeth for a wanted ratio that also put together: the ring is the sun and two planets
// across (R = S + 2P), the planets go in evenly spaced ((S + R) a whole number of times the planets), and they clear
// each other. It lays the gearbox out with every planet in phase with the sun and the ring.
import { refuse } from '@rulecad/fea';
import { gearModel, internalModel, phase, DEFAULTS } from './core.mjs';
import { mesh } from './mesh.mjs';
import { shown, size, whole, handed } from './checks.mjs';

const DEG = Math.PI / 180;
const MEMBERS = ['sun', 'carrier', 'ring'];
const fmt = (x, d = 3) => String(+x.toFixed(d));

// The held, input and output members, each one of the three and no two the same, by name
function members(what, held, input, output) {
  for (const [k, v] of [
    ['held', held],
    ['input', input],
    ['output', output],
  ])
    if (!MEMBERS.includes(v))
      refuse('gears.input', `${what}: ${k} is one of ${MEMBERS.join(', ')} (got ${shown(v)})`, { field: k, got: v });
  if (new Set([held, input, output]).size !== 3)
    refuse(
      'gears.input',
      `${what}: held, input and output are the sun, the carrier and the ring, one each (got ${held}, ${input}, ${output})`,
      { field: 'output', got: output },
    );
}

// How far from the ratio asked counts as the same, in percent (default 1.5): within it the smallest gearbox is taken
function toleranceOf(what, spec) {
  if (spec.tolerance == null) return 0.015;
  if (!(typeof spec.tolerance === 'number' && spec.tolerance >= 0 && spec.tolerance <= 10))
    refuse(
      'gears.input',
      `${what}: tolerance is how far from the ratio asked counts as the same, in percent from 0 to 10 (got ${shown(spec.tolerance)})`,
      { field: 'tolerance', got: spec.tolerance },
    );
  return spec.tolerance / 100;
}

// The sets in the order they are offered: within the tolerance, the smallest rim first (then the nearer ratio); past
// it, the nearest ratio first (then the smaller rim). The others start with the nearest ratio when the best is not it,
// so a maker who wants that exact ratio sees what it costs.
function choose(sets, tol) {
  const byOff = (x, y) => x.off - y.off || x.rim - y.rim,
    near = sets.filter((x) => x.off <= tol + 1e-12).sort((x, y) => x.rim - y.rim || x.off - y.off),
    far = sets.filter((x) => !(x.off <= tol + 1e-12)).sort(byOff),
    order = [...near, ...far],
    nearest = [...sets].sort(byOff)[0],
    others = order.slice(1, 6);
  if (nearest !== order[0]) {
    if (others.includes(nearest)) others.splice(others.indexOf(nearest), 1);
    else if (others.length === 5) others.pop();
    others.unshift(nearest);
  }
  return { best: order[0], nearest, others, within: near.length > 0 };
}

// How far the ratio is from the one asked, in words, and what is left out for it
function offBy(b, nearest, asked, tol, d) {
  if (b.off < 0.0005) return 'as asked';
  const pct = `${fmt(b.off * 100, 2)}% from the ${fmt(asked)} asked`;
  if (b.off > tol + 1e-12) return `${pct}: the nearest that puts together`;
  return nearest === b || nearest.off >= b.off
    ? `${pct}, within the ${fmt(tol * 100, 2)}% taken as the same`
    : `${pct}, within the ${fmt(tol * 100, 2)}% taken as the same, and the smallest that near (the nearest, ${fmt(nearest.ratio, d)} : 1, is ${fmt(nearest.rim, 1)} mm across: give tolerance: 0 for it)`;
}

/**
 * Turns of the input for one of the output, with one member held: the planetary's ratio, by Willis's relation.
 * Refuses a member that isn't the sun, the carrier or the ring, or the same one twice.
 * @param {{ sun: number, ring: number }} teeth @param {{ held: string, input: string, output: string }} how
 */
export function planetaryRatio(teeth, how) {
  const what = 'planetaryRatio';
  const S = size(what, 'sun', teeth?.sun),
    R = size(what, 'ring', teeth?.ring);
  if (!(R > S))
    refuse(
      'gears.fit',
      `${what}: the ring has more teeth than the sun (the sun and two planets across; got ${S} and ${R})`,
      { field: 'ring', got: R },
    );
  const { held, input, output } = how ?? {};
  members(what, held, input, output);
  return willis(S, R, held, input, output);
}

// ω for each member with the held one at 0, from ω_s − ω_c = −(R/S)(ω_r − ω_c)
function willis(S, R, held, input, output) {
  const w =
    held === 'ring'
      ? { ring: 0, carrier: 1, sun: 1 + R / S }
      : held === 'carrier'
        ? { carrier: 0, ring: 1, sun: -R / S }
        : { sun: 0, carrier: 1, ring: (R + S) / R };
  return w[input] / w[output];
}

/**
 * Teeth for a planetary gearbox: the sets that put together. Ratios within the tolerance of the one asked count as the
 * same, and of those the smallest gearbox is taken; with none that near, the nearest ratio (then the smallest).
 * @param {{ module: number, ratio: number, planets?: number, held?: 'sun' | 'carrier' | 'ring', input?: 'sun' | 'carrier' | 'ring',
 *   output?: 'sun' | 'carrier' | 'ring', size?: number, least?: number, most?: number, pressureAngle?: number, backlash?: number, tolerance?: number }} spec
 *   size: the most the ring's rim may be across (mm); least: the fewest teeth on the sun and planets (17 at 20°, so none is undercut);
 *   tolerance: how far from the ratio counts as the same, in percent (default 1.5; 0 for the nearest whatever its size)
 * @returns {{ best: object, others: object[], findings: object[] }} others: the next choices, the nearest ratio among
 *   them when the best is not it
 */
export function planetary(spec) {
  const what = 'planetary';
  if (!spec || typeof spec !== 'object')
    refuse('gears.input', `${what}: give it { module, ratio, planets, held, input, output }`, {
      field: 'spec',
      got: spec,
    });
  const { module: m, ratio } = spec,
    n = spec.planets ?? 3,
    held = spec.held ?? 'ring',
    input = spec.input ?? 'sun';
  if (!(typeof m === 'number' && m > 0))
    refuse('gears.input', `${what}: module is a size above 0 (got ${shown(m)})`, { field: 'module', got: m });
  if (!(typeof ratio === 'number' && Number.isFinite(ratio) && ratio !== 0))
    refuse(
      'gears.input',
      `${what}: ratio is turns of the input for one of the output, a number (got ${shown(ratio)})`,
      { field: 'ratio', got: ratio },
    );
  if (!(Number.isInteger(n) && n >= 2 && n <= 8))
    refuse('gears.input', `${what}: planets is a whole number from 2 to 8 (got ${shown(n)})`, {
      field: 'planets',
      got: n,
    });
  for (const [k, v] of [
    ['held', held],
    ['input', input],
  ])
    if (!MEMBERS.includes(v))
      refuse('gears.input', `${what}: ${k} is one of ${MEMBERS.join(', ')} (got ${shown(v)})`, { field: k, got: v });
  const output = spec.output ?? MEMBERS.find((x) => x !== held && x !== input);
  members(what, held, input, output);
  const tol = toleranceOf(what, spec);
  const least = spec.least ?? 17,
    most = spec.most ?? 150,
    pa = spec.pressureAngle ?? 20;
  const common = { module: m, pressureAngle: pa, ...(spec.backlash != null ? { backlash: spec.backlash } : {}) };
  const search = (planets, rimSize) =>
    simpleSets({ m, n: planets, least, most, size: rimSize, held, input, output, ratio });
  const sets = search(n, spec.size);
  if (!sets.length)
    refuse(
      'gears.fit',
      `${what}: no teeth put together${spec.size != null ? ` within a rim of ${spec.size} mm` : ''} with ${n} planets of ${least} teeth or more: a larger size, fewer planets, or a smaller module`,
      spec.size != null ? { field: 'size', got: spec.size } : { field: 'least', got: least },
    );
  const pick = choose(sets, tol),
    b = pick.best;
  const best = layout(b, { n, m, common, held, input, output });
  const out = [],
    f = (level, text, code, values) => out.push({ level, text, code, ...(values ? { values } : {}) });
  const off = b.off,
    why = pick.within ? '' : whyNot({ search, n, size: spec.size, tol, input, output, held });
  f(
    off <= Math.max(tol, 0.005) ? 'pass' : off < 0.05 ? 'warn' : 'fail',
    `${fmt(best.ratio)} : 1 (${input} to ${output}, ${held} held), ${offBy(b, pick.nearest, ratio, tol, 3)}${why}: sun ${best.sun.teeth}, planets ${best.planet.teeth} × ${n}, ring ${best.ring.teeth}, ${fmt(best.rim, 1)} mm across`,
    'planetary.ratio',
    { ratio: best.ratio, asked: ratio, off, tolerance: tol },
  );
  for (const [pair, ms] of [
    ['sun and planet', best.sunMesh],
    ['planet and ring', best.ringMesh],
  ])
    for (const x of ms.findings) out.push({ ...x, text: `${pair}: ${x.text}` });
  return {
    best,
    others: pick.others.map((x) => ({ sun: x.sun, planet: x.planet, ring: x.ring, ratio: x.ratio, rim: x.rim })),
    findings: out,
  };
}

// Every simple planetary set that puts together, with its ratio and how far that is from the one asked
function simpleSets({ m, n, least, most, size: rimSize, held, input, output, ratio }) {
  const sets = [];
  for (let S = least; S <= most; S++)
    for (let P = least; P <= most; P++) {
      const R = S + 2 * P;
      if ((S + R) % n) continue; // the planets go in evenly spaced
      if (R - P < 12) continue; // a ring at least 12 teeth more than its planets, or their tips foul (KHK)
      const a = (m * (S + P)) / 2,
        tip = m * (P + 2);
      if (n > 1 && 2 * a * Math.sin(Math.PI / n) < tip + m) continue; // the planets' tips a module apart
      const rim = m * (R + 2.5) + 6 * m;
      if (rimSize != null && rim > rimSize) continue;
      const i = willis(S, R, held, input, output);
      sets.push({ sun: S, planet: P, ring: R, ratio: i, off: Math.abs(i - ratio) / Math.abs(ratio), rim });
    }
  return sets;
}

// Why no set comes within the tolerance: fewer planets (their tips have more room, and they go in evenly round more
// sets of teeth), or a bigger rim, would reach it
function whyNot({ search, n, size: rimSize, tol, input, output, held }) {
  const within = (sets) => choose(sets, tol);
  for (let k = n - 1; k >= 2; k--) {
    const sets = search(k, rimSize);
    if (!sets.length) continue;
    const c = within(sets);
    if (c.within)
      return ` (${n} planets go in no set that near, their tips touching or their places uneven: ${k} planets give ${fmt(c.best.ratio)} : 1, sun ${c.best.sun}, planets ${c.best.planet}, ring ${c.best.ring})`;
  }
  if (rimSize != null) {
    const sets = search(n, null),
      c = sets.length ? within(sets) : null;
    if (c?.within)
      return ` (no set that near fits a rim of ${fmt(rimSize, 1)} mm: ${fmt(c.best.rim, 1)} mm gives ${fmt(c.best.ratio)} : 1)`;
  }
  return ` (no teeth from the fewest to the most allowed come nearer, ${input} to ${output} with the ${held} held)`;
}

// The gearbox laid out: the sun at the centre, its first tooth on +x; each planet at its place round the carrier,
// turned so a tooth sits in a gap of the sun and of the ring; the ring turned to suit
function layout({ sun: S, planet: P, ring: R, ratio }, { n, m, common, held, input, output }) {
  const sun = gearModel({ ...common, teeth: S }),
    planet = gearModel({ ...common, teeth: P }),
    ring = internalModel({ ...common, teeth: R });
  const sunMesh = mesh(sun, planet),
    ringMesh = mesh(planet, ring),
    a = sunMesh.centre;
  const planets = Array.from({ length: n }, (_, k) => {
    const at = (360 * k) / n;
    return { at: [a * Math.cos(at * DEG), a * Math.sin(at * DEG)], angle: phase(sun, planet, at), place: at };
  });
  // the ring, from the first planet: the line from that planet to the ring's centre points back along 180°
  const ringAngle = (P / R) * planets[0].angle + phase(planet, ring, 180);
  return {
    sun: { teeth: S, model: sun },
    planet: { teeth: P, model: planet },
    ring: { teeth: R, model: ring, angle: ringAngle },
    planets,
    centre: a,
    ratio,
    held,
    input,
    output,
    rim: ring.rim,
    module: m,
    sunMesh,
    ringMesh,
  };
}

/**
 * The turns of the sun for one of the output ring, in a compound planetary with one ring held: its planets stepped,
 * P1 teeth on the held ring and the sun, P2 on the ring that turns. The ring turns the sun's way when the result is positive.
 * @param {{ sun: number, planet: number, planet2: number, ring: number, ring2: number }} t
 */
export function compoundRatio(t) {
  const { sun: S, planet: P1, planet2: P2, ring: R1, ring2: R2 } = compoundTeeth('compoundRatio', t);
  return (S + R1) / S / (1 - (R1 * P2) / (P1 * R2));
}

// A compound planetary's teeth, each a whole number above 0, and rings that don't turn together (R1 / P1 = R2 / P2:
// then the output ring keeps pace with the held one, which doesn't turn, and nothing does), by name
function compoundTeeth(what, t, names = ['sun', 'planet', 'planet2', 'ring', 'ring2']) {
  const x = Object.fromEntries(names.map((name) => [name, whole(what, name, t?.[name], 1)]));
  if (x.ring * x.planet2 === x.planet * x.ring2)
    refuse(
      'gears.fit',
      `${what}: the two rings turn together with these teeth (ring ${x.ring} over planet ${x.planet} is ring2 ${x.ring2} over planet2 ${x.planet2}), so the output can't turn: give rings a few teeth apart, and planet steps that differ by as many`,
      { field: 'ring2', got: x.ring2 },
    );
  return x;
}

/**
 * The share of the power a compound planetary passes on (printed teeth): the sun's mesh, and the rings', where the
 * carrier-relative power is the output's times rho / |1 - rho|, rho being the rings' ratio through the planets: all of
 * it rubbing, for a small movement out, which is why a high ratio is so much less efficient than its gears look.
 * @param {{ sun: number, planet: number, planet2: number, ring: number, ring2: number }} t
 * @param {number} [each] the share per mesh (default 0.95, an estimate)
 */
export function compoundEfficiency(t, each = 0.95) {
  const what = 'compoundEfficiency',
    { planet: P1, planet2: P2, ring: R1, ring2: R2 } = compoundTeeth(what, t, ['planet', 'planet2', 'ring', 'ring2']);
  if (!(typeof each === 'number' && each > 0 && each <= 1))
    refuse(
      'gears.input',
      `${what}: each is the share of the power one mesh passes on, above 0 and at most 1 (got ${shown(each)})`,
      { field: 'each', got: each },
    );
  const rho = (R1 * P2) / (P1 * R2),
    lost = 1 - each ** 2;
  return each / (1 + (lost * rho) / Math.abs(1 - rho));
}

/**
 * Teeth for a compound (split-ring) planetary: the held ring and the sun mesh the planets' P1 teeth, the output ring
 * their P2. Two rings a few teeth apart give ratios of 30 to 200 in one stage, input and output on one axis, which is
 * what printed robot joints use. Stepped planets (P2 = P1 + the rings' difference) keep one centre distance with no
 * profile shift: a single planet on two rings can't, at sizes that print, without a shift far past what a tooth takes.
 * Every tooth count is a multiple of the planets, so identical planets go in evenly and in phase on both rings.
 *
 * Printed in place (printInPlace: true), the gearbox comes off the bed in one piece with nothing to assemble but the
 * motor: every gap is widened to the print gap (gap, mm each side, default DEFAULTS.printGap), so the backlash is
 * the one that leaves that gap normal to every flank, 2 gap / (cos α cos β_b), and the dedendum leaves it under every
 * tip; the teeth are herringbones (helix, default DEFAULTS.helix), the sun's one hand and the planets' and rings' the
 * other, so the rings can't walk off the planets; and there is no carrier: the two rings hold the planets.
 * Ratios within the tolerance of the one asked count as the same, and of those the smallest gearbox is taken.
 * @param {{ module: number, ratio: number, planets?: number, size?: number, least?: number, most?: number, step?: number, pressureAngle?: number, backlash?: number, printInPlace?: boolean, gap?: number, helix?: number, tolerance?: number }} spec
 *   ratio: turns of the sun for one of the output ring, in size (a negative one turns the other way); step: the rings' difference, in planets (default tries 1 and 2);
 *   tolerance: how far from the ratio counts as the same, in percent (default 1.5; 0 for the nearest whatever its size)
 * @returns {{ best: object, others: object[], findings: object[] }} best.play: the output ring's free turn with the
 *   sun and the held ring still (compoundPlay); best.printInPlace: the gap, backlash, dedendum and helix it was drawn to
 */
export function compoundPlanetary(spec) {
  const what = 'compoundPlanetary';
  if (!spec || typeof spec !== 'object')
    refuse('gears.input', `${what}: give it { module, ratio, planets, size }`, { field: 'spec', got: spec });
  const { module: m, ratio } = spec,
    n = spec.planets ?? 3;
  if (!(typeof m === 'number' && m > 0))
    refuse('gears.input', `${what}: module is a size above 0 (got ${shown(m)})`, { field: 'module', got: m });
  if (!(typeof ratio === 'number' && Number.isFinite(ratio) && Math.abs(ratio) > 1))
    refuse(
      'gears.input',
      `${what}: ratio is turns of the sun for one of the output, more than 1 either way (got ${shown(ratio)})`,
      { field: 'ratio', got: ratio },
    );
  if (!(Number.isInteger(n) && n >= 2 && n <= 6))
    refuse('gears.input', `${what}: planets is a whole number from 2 to 6 (got ${shown(n)})`, {
      field: 'planets',
      got: n,
    });
  const least = spec.least ?? 17,
    most = spec.most ?? 90,
    pa = spec.pressureAngle ?? 20,
    steps = spec.step != null ? [spec.step] : [1, -1, 2, -2];
  const tol = toleranceOf(what, spec);
  const inPlace = printedInPlace(what, spec, m, pa);
  const common = {
    module: m,
    pressureAngle: pa,
    ...(inPlace
      ? { backlash: inPlace.backlash, dedendum: inPlace.dedendum, helix: inPlace.helix, herringbone: true }
      : spec.backlash != null
        ? { backlash: spec.backlash }
        : {}),
  };
  const multiple = (x, k) => Math.ceil(x / k) * k,
    sets = [];
  for (let S = multiple(least, n); S <= most; S += n)
    for (let P1 = multiple(least, n); P1 <= most; P1 += n) {
      const R1 = S + 2 * P1;
      if (R1 - P1 < 12) continue;
      if (2 * ((m * (S + P1)) / 2) * Math.sin(Math.PI / n) < m * (P1 + 2) + m) continue; // the planets' tips a module apart
      for (const k of steps) {
        const j = k * n,
          P2 = P1 + j,
          R2 = R1 + j;
        if (P2 < least) continue;
        const set = { sun: S, planet: P1, planet2: P2, ring: R1, ring2: R2 },
          i = compoundRatio(set),
          rim = m * (Math.max(R1, R2) + 2.5) + 6 * m;
        if (spec.size != null && rim > spec.size) continue;
        sets.push({
          ...set,
          ratio: i,
          efficiency: compoundEfficiency(set),
          off: Math.abs(i - ratio) / Math.abs(ratio),
          rim,
        });
      }
    }
  if (!sets.length)
    refuse(
      'gears.fit',
      `${what}: no teeth put together${spec.size != null ? ` within a rim of ${spec.size} mm` : ''} with ${n} planets of ${least} teeth or more: a larger size, or a smaller module`,
      spec.size != null ? { field: 'size', got: spec.size } : { field: 'least', got: least },
    );
  const pick = choose(sets, tol);
  // (helical teeth: two outer gears in mesh are of opposite hands, a ring and its pinion of the same)
  const hand = (h) => (inPlace ? { hand: h } : {});
  const b = pick.best,
    sun = gearModel({ ...common, ...hand('right'), teeth: b.sun }),
    planet = gearModel({ ...common, ...hand('left'), teeth: b.planet }),
    planet2 = gearModel({ ...common, ...hand('left'), teeth: b.planet2 }),
    ring = internalModel({ ...common, ...hand('left'), teeth: b.ring }),
    ring2 = internalModel({ ...common, ...hand('left'), teeth: b.ring2 });
  const sunMesh = mesh(sun, planet),
    ringMesh = mesh(planet, ring),
    ring2Mesh = mesh(planet2, ring2),
    a = sunMesh.centre,
    out = [],
    f = (level, text, code, values) => out.push({ level, text, code, ...(values ? { values } : {}) });
  const planets = Array.from({ length: n }, (_, k) => {
    const at = (360 * k) / n;
    return { at: [a * Math.cos(at * DEG), a * Math.sin(at * DEG)], angle: phase(sun, planet, at), place: at };
  });
  const ringAngle = (b.planet / b.ring) * planets[0].angle + phase(planet, ring, 180),
    ring2Angle = (b.planet2 / b.ring2) * planets[0].angle + phase(planet2, ring2, 180);
  // Each planet's second step in phase with the output ring. The rings are set from the first planet; another planet
  // meshes the sun and the held ring as well a whole tooth of its first step on (360 / P1 degrees), and that turns its
  // second step too, so it takes the first such tooth that also puts its second step in a space of the output ring,
  // whose angle for a planet at place θ turned ψ is (P2 / R2) ψ + phase(planet2, ring2, θ + 180), to a whole pitch
  // (360 / R2). Every tooth count a multiple of the planets puts some in phase as they stand (chapter 11's 18/21 and
  // 54/57 all are) and others not: 57/39/36/135/132's second planet stood 0.11 mm from the output ring at a 0.3 mm gap.
  const pitch2 = 360 / b.ring2,
    missAt = (p, t) => {
      const d =
        (b.planet2 / b.ring2) * (p.angle + (360 * t) / b.planet) + phase(planet2, ring2, p.place + 180) - ring2Angle;
      return (((d % pitch2) + pitch2 * 1.5) % pitch2) - pitch2 / 2;
    };
  for (const p of planets.slice(1)) {
    const t = Array.from({ length: b.planet }, (_, i) => i).find((i) => Math.abs(missAt(p, i)) < 1e-6);
    if (t == null)
      f(
        'fail',
        `the planet at ${fmt(p.place, 1)}° can't mesh with the output ring, whichever tooth of its first step meets the sun`,
        'compound.phase',
        { place: p.place },
      );
    else p.angle += (360 * t) / b.planet;
  }
  // the rim as drawn (printed in place, the deeper dedendum makes it a little bigger than the search's reckoning)
  const drawnRim = Math.max(ring.rim, ring2.rim);
  f(
    b.off < 0.05 ? 'pass' : b.off < 0.2 ? 'warn' : 'fail',
    `${fmt(b.ratio, 2)} : 1 (sun to the output ring, the other ring held), ${offBy(b, pick.nearest, ratio, tol, 2)}: sun ${b.sun}, stepped planets ${b.planet}/${b.planet2} × ${n}, rings ${b.ring} and ${b.ring2}, ${fmt(drawnRim, 1)} mm across`,
    'compound.ratio',
    { ratio: b.ratio, asked: ratio, off: b.off, tolerance: tol },
  );
  f(
    'info',
    `about ${fmt(b.efficiency * 100, 0)}% efficient (an estimate): ${b.efficiency <= 0.5 ? "under 50%, so it can't be driven backwards" : 'it can be driven backwards'}`,
    'compound.efficiency',
    { efficiency: b.efficiency },
  );
  if (Math.abs(ring2Mesh.centre - a) > 1e-9)
    f(
      'fail',
      `the output ring's centre distance is ${fmt(ring2Mesh.centre)} mm and the planets' ${fmt(a)} mm: the rings' difference must equal the planets'`,
      'compound.centre',
    );
  for (const [pair, ms] of [
    ['sun and planet', sunMesh],
    ['planet and held ring', ringMesh],
    ['planet and output ring', ring2Mesh],
  ])
    for (const x of ms.findings) out.push({ ...x, text: `${pair}: ${x.text}` });
  const play = compoundPlay(
    { sun: b.sun, planet: b.planet, planet2: b.planet2, ring: b.ring, ring2: b.ring2, module: m },
    { sun: sunMesh.backlash, ring: ringMesh.backlash, ring2: ring2Mesh.backlash },
  );
  if (inPlace)
    f(
      'info',
      `printed in place: ${fmt(inPlace.gap)} mm clear normal to every flank and under every tip (a backlash of ${fmt(inPlace.backlash)} mm and a dedendum of ${fmt(inPlace.dedendum)} modules), herringbone teeth at ${fmt(inPlace.helix)}° so the rings stay on the planets, and no carrier: the rings hold the planets`,
      'compound.inPlace',
      { gap: inPlace.gap, backlash: inPlace.backlash, dedendum: inPlace.dedendum, helix: inPlace.helix },
    );
  f(
    'info',
    `the output ring turns ${fmt(play.degrees, 2)}° (${fmt(play.mm)} mm at its pitch circle) with the sun and the held ring still: its play, from the three meshes' backlash`,
    'compound.play',
    { degrees: play.degrees, mm: play.mm },
  );
  return {
    best: {
      sun: { teeth: b.sun, model: sun },
      planet: { teeth: b.planet, model: planet },
      planet2: { teeth: b.planet2, model: planet2 },
      ring: { teeth: b.ring, model: ring, angle: ringAngle },
      ring2: { teeth: b.ring2, model: ring2, angle: ring2Angle },
      planets,
      centre: a,
      ratio: b.ratio,
      efficiency: b.efficiency,
      rim: drawnRim,
      module: m,
      play,
      ...(inPlace ? { printInPlace: inPlace } : {}),
    },
    others: pick.others.map(({ off, ...x }) => x),
    findings: out,
  };
}

// Printed in place: the gap, checked by name, and the backlash, dedendum and helix it sets
function printedInPlace(what, spec, m, pa) {
  if (spec.printInPlace == null || spec.printInPlace === false) {
    for (const k of ['gap', 'helix'])
      if (spec[k] != null)
        refuse(
          'gears.input',
          `${what}: ${k} is for a gearbox printed in place: add printInPlace: true, or leave ${k} out`,
          { field: k, got: spec[k] },
        );
    return null;
  }
  if (spec.printInPlace !== true)
    refuse('gears.input', `${what}: printInPlace is true or false (got ${shown(spec.printInPlace)})`, {
      field: 'printInPlace',
      got: spec.printInPlace,
    });
  if (spec.backlash != null)
    refuse(
      'gears.input',
      `${what}: printed in place, the backlash comes from the gap (2 gap / (cos α cos β_b)): give gap, the print gap each side in mm, not backlash`,
      { field: 'backlash', got: spec.backlash },
    );
  const gap = spec.gap ?? DEFAULTS.printGap.value,
    helix = spec.helix ?? DEFAULTS.helix.value;
  if (!(typeof gap === 'number' && gap > 0 && gap < m / 2))
    refuse(
      'gears.input',
      `${what}: gap is the print gap each side, above 0 and under half the module (${fmt(m / 2)} mm) (got ${shown(spec.gap)})`,
      { field: 'gap', got: spec.gap },
    );
  if (!(typeof helix === 'number' && helix >= 10 && helix <= 45))
    refuse('gears.input', `${what}: helix is the herringbone's angle, from 10 to 45° (got ${shown(spec.helix)})`, {
      field: 'helix',
      got: spec.helix,
    });
  // The gap normal to a flank: the transverse backlash j_t at the pitch circle, times cos α_t across the involute,
  // times cos β_b along the helix (ISO/TR 10064-2: j_bn = j_t cos α_t cos β_b), shared by the two flanks of a space
  const a = pa * DEG,
    betaB = Math.atan(Math.tan(helix * DEG) * Math.cos(a)),
    backlash = (2 * gap) / (Math.cos(a) * Math.cos(betaB));
  // Under each tip: the dedendum less the addendum, in modules
  const dedendum = Math.max(DEFAULTS.dedendum.value, DEFAULTS.addendum.value + gap / m);
  return { gap, helix, backlash, dedendum, carrier: false };
}

/**
 * How far a compound planetary's output ring turns with the sun and the held ring still: the three meshes' backlash
 * taken up all one way. With stepped planets of pitch radii r1 (on the sun and the held ring) and r2 (on the output
 * ring), the planets float on their two meshes (no carrier), and the output ring's travel at its pitch circle is
 * j_sun |1 − r2/r1| / 2 + j_ring (1 + r2/r1) / 2 + j_ring2. Worked out from the three contacts' slips along the pitch
 * circles; a play, not a twist: the teeth bending under load add to it.
 * @param {{ sun: number, planet: number, planet2: number, ring: number, ring2: number, module: number }} t
 * @param {{ sun: number, ring: number, ring2: number }} backlash each mesh's, mm at the pitch circle
 * @returns {{ mm: number, degrees: number, radians: number }} mm at the output ring's pitch circle
 */
export function compoundPlay(t, backlash) {
  const TEETH = 'give the teeth and the module as an object ({ sun, planet, planet2, ring, ring2, module })';
  const { planet: P1, planet2: P2, ring2: R2, module: m } = handed('compoundPlay', 't', t, TEETH);
  for (const k of ['sun', 'ring', 'ring2'])
    if (!(typeof backlash?.[k] === 'number' && backlash[k] >= 0))
      refuse(
        'gears.input',
        `compoundPlay: backlash.${k} is the ${k === 'sun' ? "sun's" : k === 'ring' ? "held ring's" : "output ring's"} mesh's, 0 or more mm (got ${shown(backlash?.[k])})`,
        { field: `backlash.${k}`, got: backlash?.[k] },
      );
  if (!(typeof m === 'number' && m > 0))
    refuse('gears.input', `compoundPlay: module is a size above 0 (got ${shown(m)})`, { field: 'module', got: m });
  const k = P2 / P1,
    mm = (backlash.sun * Math.abs(1 - k)) / 2 + (backlash.ring * (1 + k)) / 2 + backlash.ring2,
    radians = mm / ((m * R2) / 2);
  return { mm, radians, degrees: radians / DEG };
}
