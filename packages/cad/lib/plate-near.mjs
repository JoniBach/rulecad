// Whether two parts of a plate stand nearer each other than the printer prints apart (issue #1106). printcheck looks at
// each printed part alone, as an assembly's parts may well touch; two on one plate may not. So the parts are cut at each
// layer's middle, and the distance between two parts' outlines is held to the gap the printer needs there: print_gap,
// and on the first layer the spread each side (foot) with it. Two that lean together higher up fuse there as surely as on
// the bed, so every layer is looked at (issue #1153). Two that overlap are checkAssembly's to find.
//
// Only what a plate itself lays side by side is looked at (tooNear), as only there is a gap the plate's to choose. An
// object's own bodies are one thing, whose print check and in-place check judge them; an assembly that is no plate has
// its parts where they go together, and its fits judge those, also where a plate takes that assembly as one item; and a
// plate can say itself that two of its items meet. cad check, cad plates and cad kit all ask here (issue #1128).
import { bounds, check as printCheck } from '@rulecad/printcheck';
import { printerOf } from './workspace.mjs';
import { peekRuleSet } from './rules.mjs';
import { mm2 as mm } from './helpers.mjs';

/** @typedef {number[][]} Line two points in the plane */

// (mm: positions in a plate's file are to 0.001, so a part packed at just the gap can read a hair under it)
const NEAR = 0.01;

/**
 * Where a part's faces cross height z, as lines.
 * @param {number[][][]} tris @param {number} z @returns {Line[]}
 */
function cutAt(tris, z) {
  const out = [];
  for (const t of tris) {
    const ends = [];
    for (let i = 0; i < t.length; i++) {
      const a = t[i],
        b = t[(i + 1) % t.length];
      if (a[2] <= z === b[2] <= z) continue;
      const k = (z - a[2]) / (b[2] - a[2]);
      ends.push([a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]);
    }
    if (ends.length === 2) out.push(ends);
  }
  return out;
}

/** The point of line ab nearest p. @param {number[]} p @param {Line} ab @returns {number[]} */
function onLine(p, [a, b]) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]],
    long = dx * dx + dy * dy,
    k = long ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / long)) : 0;
  return [a[0] + k * dx, a[1] + k * dy];
}
/** Which side of line ab p is on. @param {Line} ab @param {number[]} p @returns {number} */
const side = ([a, b], p) => Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));

/**
 * How far apart two lines are, and the middle of the way between them.
 * @param {Line} s @param {Line} t @returns {{ gap: number, at: number[] }}
 */
function apart(s, t) {
  if (side(s, t[0]) * side(s, t[1]) < 0 && side(t, s[0]) * side(t, s[1]) < 0) return { gap: 0, at: onLine(s[0], t) };
  let best = { gap: Infinity, at: s[0] };
  for (const [ends, line] of [
    [s, t],
    [t, s],
  ])
    for (const p of ends) {
      const q = onLine(p, line),
        gap = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (gap < best.gap) best = { gap, at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] };
    }
  return best;
}

/** A line with the box round it. @param {Line} line @returns {{ line: Line, lo: number[], hi: number[] }} */
const boxed = ([a, b]) => ({
  line: [a, b],
  lo: [Math.min(a[0], b[0]), Math.min(a[1], b[1])],
  hi: [Math.max(a[0], b[0]), Math.max(a[1], b[1])],
});

// What two parts need between them on the first layer, where the plastic spreads by foot each side
const onTheBed = ({ print_gap = 0.3, foot = 0.15 }) => print_gap + 2 * foot;

/**
 * A part's faces, cut at one height after another, each higher than the last: only the faces there are looked at.
 * @param {number[][][]} tris @returns {(z: number) => ReturnType<typeof boxed>[]}
 */
function cutter(tris) {
  const faces = tris
    .map((t) => ({ t, lo: Math.min(...t.map((v) => v[2])), hi: Math.max(...t.map((v) => v[2])) }))
    .sort((p, q) => p.lo - q.lo);
  let next = 0,
    there = [];
  return (z) => {
    there = there.filter((f) => f.hi >= z);
    for (; next < faces.length && faces[next].lo <= z; next++) if (faces[next].hi >= z) there.push(faces[next]);
    return cutAt(
      there.map((f) => f.t),
      z,
    ).map(boxed);
  };
}

/**
 * Each two parts of a plate that stand nearer each other than prints apart, on any layer: where they are furthest short
 * of the gap they need there. Above the first layer that is print_gap alone, as nothing spreads there.
 * @param {Map<string, number[][][]>} parts each part's faces, by its name, laid on the bed (z 0)
 * @param {{ print_gap?: number, foot?: number, layer?: number }} printer the printer's rules, as numbers
 * @returns {{ a: string, b: string, gap: number, need: number, at: number[], first: boolean }[]} first: whether they
 *   are too near on the first layer, there or as well
 */
export function nearParts(parts, { print_gap = 0.3, foot = 0.15, layer = 0.2 }) {
  const list = [...parts].map(([name, tris]) => ({ name, tris, ...bounds(tris) })),
    most = onTheBed({ print_gap, foot }),
    out = [];
  // (only the faces of one part within reach of the other's box can be too near it)
  const facing = (p, q) =>
    p.tris.filter((t) =>
      [0, 1].every(
        (k) => Math.min(...t.map((v) => v[k])) < q.hi[k] + most && Math.max(...t.map((v) => v[k])) > q.lo[k] - most,
      ),
    );
  const clear = (s, t, need) =>
    s.lo[0] - t.hi[0] > need || t.lo[0] - s.hi[0] > need || s.lo[1] - t.hi[1] > need || t.lo[1] - s.hi[1] > need;
  list.forEach((a, i) => {
    for (const b of list.slice(i + 1)) {
      if ([0, 1].some((k) => a.lo[k] - b.hi[k] > most || b.lo[k] - a.hi[k] > most)) continue;
      const [cutA, cutB] = [cutter(facing(a, b)), cutter(facing(b, a))],
        top = Math.min(a.hi[2], b.hi[2]);
      let worst = null,
        first = false;
      for (let n = 0; (n + 0.5) * layer < top; n++) {
        const z = (n + 0.5) * layer,
          need = n ? print_gap : most,
          mine = cutA(z),
          other = cutB(z);
        if (!mine.length || !other.length) continue;
        const all = { lo: other[0].lo.slice(), hi: other[0].hi.slice() };
        for (const t of other)
          for (const k of [0, 1]) {
            all.lo[k] = Math.min(all.lo[k], t.lo[k]);
            all.hi[k] = Math.max(all.hi[k], t.hi[k]);
          }
        for (const s of mine) {
          if (clear(s, all, need)) continue;
          for (const t of other) {
            // (two lines whose boxes are further apart than that are too: most pairs, of two finely drawn outlines)
            if (clear(s, t, need)) continue;
            const { gap, at } = apart(s.line, t.line);
            if (gap >= need - NEAR || (worst && need - gap <= worst.need - worst.gap)) continue;
            worst = { gap, need, at: [...at, z] };
            first ||= n === 0;
          }
        }
      }
      if (worst) out.push({ a: a.name, b: b.name, ...worst, first });
    }
  });
  return out;
}

/** The project's printer's rules, as numbers. @param {object} s a built plate @returns {Record<string, any>} */
function printerRules(s) {
  const printer = printerOf(s.project);
  return Object.fromEntries(Object.keys(peekRuleSet(printer).rules).map((k) => [k, s.num(`${printer}.${k}`)]));
}

/**
 * The faces printed on a plate, by the item they are of, or by the copy (`leaf`: each object of it on its own).
 * @param {object} s a built plate @param {'item' | 'leaf'} by @returns {Map<string, number[][][]>}
 */
export function facesBy(s, by) {
  const tris = new Map();
  for (const p of s.parts) if (p.role !== 'reference') tris.set(p[by], [...(tris.get(p[by]) ?? []), ...p.triangles]);
  return tris;
}

// Whether a fit's name is of a thing on the plate: the thing, something in it, or what it is in (an anchor or a place
// on it aside: "block@pivot")
const names = (n, id) =>
  [n].flat().some((x) => {
    const said = String(x).split('@')[0];
    return said === id || said.startsWith(`${id}.`) || id.startsWith(`${said}.`);
  });

// Whether a fit says two things meet: it fastens them, lets one into the other, or wants them nearer than `need` and asks
// for no gap (one that does, however small, says they are to stay apart)
const meets = (x, a, b, need) =>
  (x.overlap === 'allowed' ||
    x.fastens ||
    (x.min != null && x.num(x.min) < 0) ||
    (x.max != null && x.num(x.max) < need && !(x.min != null && x.num(x.min) > 0))) &&
  ((names(x.a, a) && names(x.b, b)) || (names(x.a, b) && names(x.b, a)));

// Whether two things on a plate, by their leaves, are meant to be as near as they are: laid out by an assembly on it
// that is no plate, or said to meet by the plate that lays them out: by a fit, a joint, or as printed in place together
function meant(s, a, b, need) {
  const itemOf = (id) => s.items.find((it) => id === it.id || id.startsWith(`${it.id}.`)),
    [ia, ib] = [itemOf(a), itemOf(b)],
    ends = [ia?.id, ib?.id];
  if (s.a.kind !== 'plate' || s.fits.some((x) => meets(x, a, b, need))) return true;
  // (both in one item of the plate, an assembly: laid out by that)
  if (ia && ia === ib) return !!ia.sub && meant(ia.sub, a.slice(ia.id.length + 1), b.slice(ib.id.length + 1), need);
  return (
    ends.every((id) => s.a.printInPlace?.includes(id)) ||
    s.motion.joints.some((j) => [j.parent, j.child].every((k) => k >= 0 && ends.includes(s.items[k].id)))
  );
}

// The parts of a built plate that stand too near each other for the project's printer, those meant to among them
const nearOn = (s) => nearParts(facesBy(s, 'leaf'), printerRules(s));
// Those of them that are not meant to (said to meet by a fit that wants them nearer than they print apart on the bed,
// wherever it is that they are nearest)
const unmeant = (s, near) => {
  if (!near.length) return near;
  const need = onTheBed(printerRules(s));
  return near.filter(({ a, b }) => !meant(s, a, b, need));
};

/**
 * The parts of a built plate that stand too near each other for the project's printer, as nearParts gives them, but for
 * those meant to.
 * @param {object} s a built plate @returns {ReturnType<typeof nearParts>}
 */
export const tooNear = (s) => unmeant(s, nearOn(s));

/**
 * What a plate is checked for as a print, by cad check, cad plates and cad kit alike: printcheck's findings over the
 * whole bed, and each two parts that stand too near each other on any layer, which printcheck cannot see, as it looks at
 * each part alone. Its word that nothing stands too near on the first layer is of each part alone too, so it is left out
 * where any two do there, meant to or not.
 * @param {object} s a built plate @returns {import('../finding-type.mjs').Finding[]}
 */
export function plateFindings(s) {
  const printed = s.parts.filter((p) => p.role !== 'reference'),
    rules = printerRules(s),
    near = nearOn(s),
    onBed = near.some((x) => x.first);
  return [
    ...printCheck(
      printed.flatMap((p) => p.triangles),
      rules,
      { parts: printed },
    ).filter((f) => !(onBed && f.code === 'print.first-layer' && f.level === 'pass')),
    ...unmeant(s, near).map(({ a, b, gap, need, at }) => ({
      level: 'warn',
      text: `${at[2] < (rules.layer ?? 0.2) ? 'on the first layer' : `at z ${mm(at[2])}`}, ${a} and ${b} are ${mm(gap)} mm apart at (${mm(at[0])}, ${mm(at[1])}), and this printer needs ${mm(need)} mm: nearer than that they print as one. Move them apart on the plate`,
      code: 'plate.near',
      refs: { items: [a, b] },
      at,
      values: { gap, need },
    })),
  ];
}
