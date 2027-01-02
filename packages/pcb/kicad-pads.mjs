// A pad read from KiCad (kicad-board.mjs's padOf) as a board here takes it (circuit.mjs). One way for a footprint on its
// own (fromKicad) and for a part on a whole board (clone), so that the same footprint gives the same copper and holes.
import { shape } from './board-shape.mjs';
import { r4 } from './geometry.mjs';

/**
 * @typedef {{ shape: string, w: number, h: number, corner?: number, hole?: number, hole_size?: number[],
 *   hole_offset?: number[], paste?: boolean, other_side?: boolean }} ReadPad what is read here of a pad as padsOf gives
 *   it
 */

/** Is its copper the same however it is turned? (a circle, or an oval as wide as it is long) @param {ReadPad} q */
export const isRound = (q) => ['circle', 'oval'].includes(q.shape) && q.w === q.h;

/**
 * Is a plated pad a ring, the same however it is turned? (Its hole is round, and its copper as wide as it is long and
 * not KiCad's rect or roundrect. One of KiCad's custom shapes is read by its size alone, so it can be a ring.)
 * @param {ReadPad} q
 */
export const isRing = (q) => q.w === q.h && !q.hole_size && !/rect$/.test(q.shape);

/** @typedef {{ x: number, y: number }} At a pad's centre, in its part's frame, y up */

// A pad's corners: none for KiCad's rect, its own for roundrect (KiCad's 0.25 of the shorter side when unsaid)
const rounded = (q) => (q.shape === 'roundrect' ? (q.corner ?? r4(0.25 * Math.min(q.w, q.h))) : 0);

// A pad's copper turned by deg (counter-clockwise, y up) about its centre (x, y): its outline as points relative to the
// part, the corners rounded to r (KiCad's oval and rounded pads), as circuit.mjs takes copper of any shape
function turnedCopper({ x, y }, w, h, deg, r) {
  const a = (deg * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  const square = [
    { x: -w / 2, y: -h / 2 },
    { x: w / 2, y: -h / 2 },
    { x: w / 2, y: h / 2 },
    { x: -w / 2, y: h / 2 },
  ];
  const outline = r > 0 ? shape.rounded(w, h, Math.min(r, w / 2, h / 2), { segments: 4 }) : square;
  const pts = outline.map((q) => [r4(x + q.x * c - q.y * s), r4(y + q.x * s + q.y * c)]);
  return pts.filter((q, i) => {
    const n = pts[(i + 1) % pts.length];
    return q[0] !== n[0] || q[1] !== n[1];
  }); // (a stadium's arcs meet: one point where they do)
}

/**
 * A surface pad's copper: a rectangle (corner: its corners' radius) or a circle, its sides swapped by a quarter turn,
 * or, turned by any other angle, its outline as points. Bare copper stays bare (paste: false), and on its own side of
 * the board (other_side: not its part's).
 * @param {ReadPad} q @param {number} turn degrees, counter-clockwise @param {At} at
 * @returns {At & { w?: number, h?: number, circle?: boolean, corner?: number, points?: number[][], paste?: boolean,
 *   other_side?: boolean }}
 */
export function surfacePad(q, turn, at) {
  return { ...surfaceCopper(q, turn, at), ...bareAsGiven(q) };
}
/**
 * A surface pad's paste and other_side, where its data gives them. They go on as given, right or wrong, so that render
 * refuses a value that is not true or false (a rule set is edited by hand), and paste is not laid on a bare contact.
 * @param {{ paste?: boolean, other_side?: boolean }} q
 */
export const bareAsGiven = ({ paste, other_side }) => ({
  ...(paste !== undefined ? { paste } : {}),
  ...(other_side !== undefined ? { other_side } : {}),
});
function surfaceCopper(q, turn, at) {
  if (isRound(q)) return { ...at, w: q.w, h: q.h, circle: true };
  const corner = q.corner ?? (q.shape === 'oval' ? Math.min(q.w, q.h) / 2 : rounded(q));
  if (turn % 90 !== 0) return { ...at, points: turnedCopper(at, q.w, q.h, turn, corner) };
  const swap = turn % 180 !== 0;
  return { ...at, w: swap ? q.h : q.w, h: swap ? q.w : q.h, ...(corner ? { corner: r4(corner) } : {}) };
}

/**
 * Where a plated pad's hole is from its copper's centre, as platedPad takes it for a pad turned by other than a quarter
 * turn: in the pad's own frame, its turn (q.angle) taken off. By a quarter turn, as it is.
 * @param {ReadPad & { angle: number }} q @param {number} [turn] the pad's turn where it is laid, its part's with it
 * @returns {number[]}
 */
export function holeInPad(q, turn = q.angle) {
  const [x, y] = q.hole_offset ?? [0, 0],
    t = (-q.angle * Math.PI) / 180;
  if (turn % 90 === 0) return [x, y];
  return [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
}

/**
 * A plated pad: a ring round its hole, or an oval, rectangular or square pad, a slotted hole or a hole off its centre,
 * as a rectangle round the hole (rect). A quarter turn swaps the rectangle's sides (and its slot's); any other angle is
 * kept as rect.turn, its sides, slot and offset as the pad gives them, turned together where it is drawn.
 * @param {ReadPad} q @param {number} turn degrees, counter-clockwise @param {At} at its copper's centre
 * @param {number[]} offset the hole from there: in the pad's own frame where the turn is kept
 * @returns {At & { hole: number, outer: number, rect?: { w: number, h: number, offset: number[], turn?: number,
 *   slot?: number[], corner?: number } }}
 */
export function platedPad(q, turn, at, offset) {
  if (isRing(q) && !q.hole_offset) return { ...at, hole: q.hole, outer: q.w };
  // no corner given for an oval, whose ends are round
  const corner = /rect$/.test(q.shape) ? rounded(q) : null;
  const keep = turn % 90 !== 0,
    swap = !keep && turn % 180 !== 0,
    w = swap ? q.h : q.w,
    h = swap ? q.w : q.h;
  return {
    ...at,
    hole: q.hole,
    outer: Math.min(w, h),
    rect: {
      w,
      h,
      offset,
      ...(keep ? { turn } : {}),
      ...(q.hole_size ? { slot: swap ? [q.hole_size[1], q.hole_size[0]] : q.hole_size } : {}), // (a slotted hole's sizes)
      ...(corner != null ? { corner } : {}),
    },
  };
}
