// Shape helpers for JSCAD designs that are printed: text that prints, placing things on a face, and the pieces of
// enclosures (enclosure.mjs: outlines, slabs, shells, lids, dovetail rails, print-safe holes, vents), and print-aware
// features (features.mjs: countersinks, teardrop holes, nut pockets, crush ribs, wall openings), and optimised layouts
// (optimised.mjs: what cad optimise finds, as a 2D shape to extrude or a 3D solid), and seal (seal.mjs: a JSCAD
// solid with the seams its booleans leave joined, so Manifold and slicers read it as closed).
//   text({ text, height, stroke, segments }) -> a 2D outline of the text, centred on 0: JSCAD's single-line
//     font, scaled so a capital's lines are height apart centre to centre, each line thickened to stroke wide (whole
//     print lines, so it prints): a capital stands height plus a stroke. text may be a number, written as its figures.
//     The arrows the font lacks (up, down, left, right) are drawn in the same stroke, alone or among letters.
//   anchor({ width, depth }, size, at) -> [x, y]: where something size wide and deep goes on a face width ×
//     depth (centred on 0, y to the back) at one of 9 anchors: tl tc tr / ml mc mr / bl bc br
import jscad from '@jscad/modeling';
import { ANCHORS, refuse } from '@rulecad/variables';
import { byJscad, optionsOf, shown, sides } from './sizes.mjs';
/**
 * @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Solid a JSCAD solid (geom3), as @jscad/modeling's types name it
 */
/**
 * @typedef {import('@jscad/modeling').geometries.geom2.Geom2} Outline a JSCAD outline (geom2), as @jscad/modeling's types name it
 */

const { vectorText } = jscad.text,
  { path2 } = jscad.geometries,
  { expand } = jscad.expansions,
  { circle } = jscad.primitives;
const { union, subtract } = jscad.booleans,
  { scale } = jscad.transforms,
  { measureBoundingBox } = jscad.measurements;

// Arrows the font doesn't have, as lines in a box height tall: a shaft and a head, pointing up, then turned
const ARROWS = { '↑': 0, '→': -90, '↓': 180, '←': 90 };
function arrow(char, height) {
  const h = height / 2,
    head = height * 0.35,
    turn = (ARROWS[char] * Math.PI) / 180;
  const r = ([x, y]) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
  return [
    [
      [0, -h],
      [0, h],
    ],
    [
      [-head, h - head],
      [0, h],
      [head, h - head],
    ],
  ].map((l) => l.map(r));
}

/**
 * Text as a 2D outline that prints: JSCAD's single-line font, lines `stroke` wide. `height` is a capital's, measured
 * between the centres of its strokes, so a capital stands `height` plus a stroke on the part. A number is written as
 * its figures.
 * @param {{ text: string | number, height: number, stroke: number, segments?: number }} options
 * @returns {Outline} a JSCAD geom2
 */
export function text(options) {
  const { text: given, height, stroke, segments = 8 } = optionsOf('text', options);
  const input = typeof given === 'number' && Number.isFinite(given) ? String(given) : given;
  if (input != null && typeof input !== 'string')
    refuse('shapes.input', `text: text is words or a number to write (got ${shown(input)})`, {
      field: 'text',
      got: given,
    });
  if (!input) refuse('shapes.input', 'text: nothing to write', { field: 'text', got: given });
  const isSize = (v) => v > 0 && v < Infinity && typeof v !== 'bigint';
  if (!isSize(height) || !isSize(stroke))
    refuse(
      'shapes.input',
      `text: height and stroke are sizes above 0 mm (got ${height} and ${stroke})`,
      isSize(height) ? { field: 'stroke', got: stroke } : { field: 'height', got: height },
    );
  sides('text', segments);
  // A line of points as wide as the stroke, its ends round
  const thick = (l) =>
    byJscad('segments', segments, () =>
      expand({ delta: stroke / 2, corners: 'round', segments }, path2.fromPoints({}, l)),
    );
  // (lines so far apart in size that JSCAD's union of them breaks off in words of its own)
  const join = (shapes) => {
    try {
      return union(...shapes);
    } catch (e) {
      return refuse(
        'shapes.fit',
        `text: letters ${height} mm high in lines ${stroke} mm wide can't be drawn (${e.message})`,
        {
          field: 'height',
          got: height,
          cause: e,
        },
      );
    }
  };
  if (Object.hasOwn(ARROWS, input)) return join(arrow(input, height).map(thick));
  // One scale for every legend: a capital H is height tall, so a dash or a full stop stays small. Then centre the text
  // on its own outline, and thicken the lines (after scaling, so the stroke is exactly as wide as asked)
  const capital = measureBoundingBox(path2.fromPoints({}, vectorText({ height, input: 'H' }).flat()));
  const k = height / (capital[1][1] - capital[0][1] || 1);
  // The text in runs between arrows, each run as the font draws it, set one after another; each arrow drawn in a
  // capital's box between them (the font has none)
  const lines = [],
    gap = (capital[1][0] - capital[0][0]) * 0.3,
    mid = (capital[0][1] + capital[1][1]) / 2;
  let x = 0;
  for (const run of input.split(/([↑→↓←])/).filter(Boolean)) {
    if (Object.hasOwn(ARROWS, run)) {
      const w = (capital[1][1] - capital[0][1]) * 0.7;
      lines.push(...arrow(run, height).map((l) => l.map(([ax, ay]) => [x + w / 2 + ax / k, mid + ay / k])));
      x += w + gap;
      continue;
    }
    const drawn = vectorText({ height, input: run }).filter((l) => l.length > 1);
    if (!drawn.length) {
      x += gap * 2;
      continue;
    } // (spaces)
    const [lo, hi] = measureBoundingBox(path2.fromPoints({}, drawn.flat())),
      lead = run.match(/^ */)[0].length;
    const at = x + lead * gap * 2 - lo[0];
    lines.push(...drawn.map((l) => l.map(([lx, ly]) => [lx + at, ly])));
    x = at + hi[0] + gap + run.match(/ *$/)[0].length * gap * 2;
  }
  if (!lines.length) refuse('shapes.input', `text: the font has none of "${input}"`, { field: 'text', got: given });
  const [lo, hi] = measureBoundingBox(path2.fromPoints({}, lines.flat()));
  const cx = (lo[0] + hi[0]) / 2,
    cy = (lo[1] + hi[1]) / 2;
  // Each line, scaled; points closer than half a stroke are dropped (thickening them would fold the outline over itself),
  // and a line smaller than the stroke (a full stop's tiny loop) becomes a round dot
  const strokes = lines
    .map((l) => {
      const pts = l.map(([x, y]) => [(x - cx) * k, (y - cy) * k]),
        kept = [pts[0]];
      for (const p of pts.slice(1))
        if (Math.hypot(p[0] - kept.at(-1)[0], p[1] - kept.at(-1)[1]) >= stroke / 2) kept.push(p);
      const span = Math.max(
        ...[0, 1].map((i) => Math.max(...pts.map((p) => p[i])) - Math.min(...pts.map((p) => p[i]))),
      );
      if (kept.length < 2 || span < stroke) {
        const c = [0, 1].map((i) => (Math.max(...pts.map((p) => p[i])) + Math.min(...pts.map((p) => p[i]))) / 2);
        const radius = Math.max(stroke * 0.75, (span + stroke) / 2);
        return byJscad('segments', segments, () => circle({ center: c, radius, segments: segments * 2 }));
      }
      // Each straight piece thickened on its own, then joined: thickening a whole line folds over itself at sharp turns
      // (the point of an M), which leaves holes
      return kept.slice(1).map((p, i) => thick([kept[i], p]));
    })
    .flat();
  return strokes.length > 1 ? join(strokes) : strokes[0];
}

/**
 * Where something w × d goes on a face width × depth (centred on 0, y to the back).
 * @param {{ width: number, depth: number }} face @param {[number, number]} size
 * @param {'tl'|'tc'|'tr'|'ml'|'mc'|'mr'|'bl'|'bc'|'br'} [at]
 * @returns {[number, number]}
 */
export function anchor(face, size, at = 'mc') {
  const { width, depth } = optionsOf('anchor', face, 'face');
  for (const [field, got] of Object.entries({ width, depth }))
    if (!Number.isFinite(got))
      refuse('shapes.input', `anchor: ${field} is the face's, a number of mm (got ${shown(got)})`, { field, got });
  if (
    typeof size?.[Symbol.iterator] !== 'function' ||
    ![...size].slice(0, 2).every(Number.isFinite) ||
    [...size].length < 2
  )
    refuse('shapes.input', `anchor: size is what goes on the face, [width, depth] in mm (got ${shown(size)})`, {
      field: 'size',
      got: size,
    });
  const [w, d] = size;
  if (!ANCHORS.includes(at))
    refuse('shapes.input', `anchor: one of ${ANCHORS.join(', ')} (got "${at}")`, { field: 'at', got: at });
  const col = { l: -1, c: 0, r: 1 }[at[1]],
    row = { t: 1, m: 0, b: -1 }[at[0]];
  return [(col * Math.max(width - w, 0)) / 2, (row * Math.max(depth - d, 0)) / 2];
}

// cut(a, b): a with b taken out, touching only a's faces near b. JSCAD's subtract splits every face of a along the
// planes of b's faces, however far away, and the splits can leave tiny gaps (a keycap's skirt, cut by its legend 8 mm
// above). Here the faces clear of b's box pass through unchanged, and only the rest are cut.
/** a with b taken out, cutting only a's faces near b. @param {Solid} a JSCAD geom3 @param {Solid} b JSCAD geom3 @param {number} [margin] @returns {Solid} */
export function cut(a, b, margin = 0.05) {
  const { geom3 } = jscad.geometries,
    solid = (field, g, given) =>
      geom3.isA(g) || refuse('shapes.input', `cut: ${field} is a JSCAD solid (a geom3)`, { field, got: given });
  solid('a', a, a);
  solid('b', Array.isArray(b) ? b.flat(Infinity)[0] : b, b);
  const [lo, hi] = measureBoundingBox(b);
  const near = [],
    far = [];
  for (const p of geom3.toPolygons(a)) {
    const vs = p.vertices,
      clear = [0, 1, 2].some(
        (k) => Math.max(...vs.map((v) => v[k])) < lo[k] - margin || Math.min(...vs.map((v) => v[k])) > hi[k] + margin,
      );
    (clear ? far : near).push(p);
  }
  if (!near.length) {
    // nothing of a's surface near b: b is clear of a, or wholly inside it (a cavity), which only a whole subtract makes
    const [alo, ahi] = measureBoundingBox(a);
    return [0, 1, 2].every((k) => lo[k] > alo[k] && hi[k] < ahi[k]) ? subtract(a, b) : a;
  }
  return geom3.create([...far, ...geom3.toPolygons(subtract(geom3.create(near), b))]);
}

/**
 * A solid's or an outline's size in plan, [x, y] in mm, from its bounding box.
 * @param {object} g a JSCAD geom2 or geom3 @returns {number[]}
 */
export const planSize = (g) => {
  const [lo, hi] = byJscad('g', g, () => measureBoundingBox(g));
  return [hi[0] - lo[0], hi[1] - lo[1]];
};
/**
 * The old name of planSize, kept for one release (#490): @rulecad/flexures' size is its sizers, and means another
 * thing, so this one is planSize.
 * @deprecated use planSize
 */
export const size = planSize;
/** JSCAD's scale, passed on so that a design can size what these helpers draw without importing JSCAD for it. */
export { scale };
// the old names (outline, countersink, nutPocket, nutTrap, beltClamp, size) are kept for one release (#490)
export { rectOutline, outline, slab, shell, lid, dovetail, gabled, diamond, vents } from './enclosure.mjs';
export {
  countersinkCut,
  countersink,
  teardropHole,
  nutPocketCut,
  nutPocket,
  crushRibs,
  wallOpening,
  plug,
} from './features.mjs';
export {
  seatSize,
  bearingSeat,
  shaftBore,
  SHAFT_FITS,
  plainBearing,
  shaftShoulder,
  clipGroove,
  lm8uuPocket,
  nutTrapCut,
  nutTrap,
  pulleyBore,
  beltComb,
  beltClamp,
} from './seats.mjs';
export { ops } from './ops.mjs';
export { seal } from './seal.mjs';
export { fromOutlines, regionShape, optimisedOutline, solidRegion, optimisedSolid } from './optimised.mjs';
