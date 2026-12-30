// The solder paste on a surface pad: an opening of the pad's own shape, a little smaller all round, so that no paste
// is laid on the board beside the copper, where it makes solder balls or joins two pads that stand close.
import { PASTE, smtBounds } from './board-basics.mjs';
import { shape } from './board-shape.mjs';
import { insidePoints, segmentsGap } from './geometry.mjs';

/** @typedef {import('./geometry.mjs').Point} Point */
/** @typedef {{ shape: string, x?: number, y?: number, width?: number, height?: number, radius?: number,
 *   corner_radius?: number, points?: Point[] }} Copper what is read here of a pcb_smtpad */

const sidesOf = (/** @type {Point[]} */ points) => points.map((a, i) => [a, points[(i + 1) % points.length]]);
// twice the area inside the outline, above 0 where it runs counter-clockwise
const turned = (/** @type {Point[]} */ points) =>
  sidesOf(points).reduce((sum, [a, b]) => sum + a.x * b.y - b.x * a.y, 0);

// Copper of any shape with each side moved in by d, or nothing where the copper is too narrow for that: every side
// must come out d or more from every side of the copper, and running the way it did
function movedIn(points, d) {
  const sides = sidesOf(points).map(([a, b]) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  });
  // a corner goes along the middle of its two sides, as far as takes both of them in by d (counter-clockwise: the
  // copper is on the left of each side)
  const out = points.map((p, i) => {
    const s = sides.at(i - 1),
      t = sides[i],
      far = d / (1 + s.x * t.x + s.y * t.y);
    return { x: p.x - far * (s.y + t.y), y: p.y + far * (s.x + t.x) };
  });
  const clear = sidesOf(out).every(
    ([a, b], i) =>
      (b.x - a.x) * sides[i].x + (b.y - a.y) * sides[i].y > 0 &&
      sidesOf(points).every(([p, q]) => segmentsGap(a, b, p, q) > d - 1e-9),
  );
  return clear && insidePoints(points, out[0]) ? out : null;
}

// The opening for copper of any shape. Where the whole outline is seen from the middle of the box round it (a turned
// pad, a T), it is the outline drawn in towards there. Drawn in so, an L or a U would leave its copper: its sides are
// moved in instead, by as much as leaves the share of the copper's area that a plain pad's opening keeps, or as near to
// that as its narrowest place allows
function drawnIn(pad) {
  const { x, y } = smtBounds(pad),
    way = Math.sign(turned(pad.points));
  // (how far the middle is inside each side's line: above 0 for all, and it sees the whole outline)
  const seen = sidesOf(pad.points).every(
    ([a, b]) => (a.x === b.x && a.y === b.y) || way * ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)) > 1e-9,
  );
  if (seen) return pad.points.map((q) => ({ x: x + (q.x - x) * PASTE, y: y + (q.y - y) * PASTE }));
  const once = pad.points.filter((q, i) => {
    const next = pad.points[(i + 1) % pad.points.length];
    return q.x !== next.x || q.y !== next.y;
  });
  const copper = way < 0 ? once.reverse() : once,
    { w, h } = smtBounds(pad);
  let least = 0,
    most = Math.min(w, h) / 2,
    paste = copper;
  for (let i = 0; i < 40; i++) {
    const d = (least + most) / 2,
      tried = movedIn(copper, d);
    if (tried && turned(tried) >= PASTE * PASTE * turned(copper)) [least, paste] = [d, tried];
    else most = d;
  }
  return paste;
}

/**
 * The shape and the place of the paste on a surface pad: the pad's own, each side PASTE of the pad's, about its middle.
 * A pad with rounded corners gets an outline of points (Circuit JSON's rectangle of paste has square corners), and one
 * rounded all the way a pill, or a circle where it is as wide as it is long.
 * @param {Copper} pad a pcb_smtpad, as render lays it
 * @returns {Omit<Copper, 'corner_radius'>} the fields of its pcb_solder_paste
 */
export function pasteOn(pad) {
  const { x, y } = pad;
  if (pad.shape === 'polygon') return { shape: 'polygon', points: drawnIn(pad) };
  if (pad.shape === 'circle') return { shape: 'circle', radius: pad.radius * PASTE, x, y };
  const width = pad.width * PASTE,
    height = pad.height * PASTE,
    round = Math.min(width, height) / 2,
    radius = Math.min((pad.corner_radius ?? 0) * PASTE, round);
  if (!radius) return { shape: 'rect', width, height, x, y };
  if (radius < round - 1e-9) return { shape: 'polygon', points: shape.rounded(width, height, radius, { at: [x, y] }) };
  return width === height ? { shape: 'circle', radius, x, y } : { shape: 'pill', width, height, radius, x, y };
}
