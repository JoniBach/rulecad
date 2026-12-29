// Parts from KiCad footprints (.kicad_mod): pads of any shape, turned and with their holes, as circuit.mjs takes them.
import { shape } from './board-shape.mjs';
import { r4, turnOf } from './geometry.mjs';
import { notTooLong, opening } from './kicad-board.mjs';
import { given, listOf, maybe, named, num, object, optionsGiven, pair, refuse } from './given.mjs';
import { chip, hole, pad } from './parts.mjs';

// A pad's copper turned by deg (counter-clockwise, y up) about its centre (x, y): its outline as points relative to the
// part, the corners rounded to r (KiCad's oval and rounded pads), as circuit.mjs takes copper of any shape
function turnedPad(x, y, w, h, deg, r) {
  const a = (deg * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  const outline = r > 0 ? shape.rounded(w, h, Math.min(r, w / 2, h / 2), { segments: 4 }) : shape.rect(w, h);
  const pts = outline.map((q) => [r4(x + q.x * c - q.y * s), r4(y + q.x * s + q.y * c)]);
  return pts.filter((q, i) => {
    const n = pts[(i + 1) % pts.length];
    return q[0] !== n[0] || q[1] !== n[1];
  }); // (a stadium's arcs meet: one point where they do)
}

// A footprint's text that can't be read as one: why, and the piece of it that is at fault
const unread = (why, got) => refuse('pcb.file', `fromKicad: ${why}`, { field: 'text', got });

// One KiCad pad (the text from its name to its layers) as fromKicad gives it, or null for a pad with nothing to place
function kicadPad(name, kind, shape_, rest, holes) {
  const at = rest.match(/\(at\s+([-\d.]+)\s+([-\d.]+)(?:\s+([-\d.]+))?\)/),
    sz = rest.match(/\(size\s+([-\d.]+)\s+([-\d.]+)\)/);
  if (!at || !sz) return null;
  const deg = turnOf(Number(at[3] || 0)),
    turn = deg % 180 === 90;
  const p = {
    name,
    shape: shape_,
    rest,
    deg,
    turn,
    quarter: deg % 90 === 0,
    size: [Number(sz[1]), Number(sz[2])], // (KiCad's own, before any turn)
    w: Number(turn ? sz[2] : sz[1]),
    h: Number(turn ? sz[1] : sz[2]),
    x: r4(Number(at[1])),
    y: r4(-Number(at[2])),
    drill: rest.match(/\(drill\s+(oval\s+)?([-\d.]+)(?:\s+([-\d.]+))?/),
  };
  const sizes = [p.x, p.y, p.w, p.h, p.deg, Number(p.drill?.[2] ?? 0)];
  if (!sizes.every(Number.isFinite)) unread(`pad "${name}"'s place, size or drill is not a number`, rest.trim());
  if (kind === 'np_thru_hole') {
    if (p.drill) holes.push({ x: p.x, y: p.y, d: Number(p.drill[2]) });
    return null;
  } // a locating peg's hole: unplated, nothing to connect
  if (!name) return null; // (an unnamed plated pad: mechanical)
  if (kind === 'smd') return kicadSmdPad(p);
  return kind === 'thru_hole' ? kicadPlatedPad(p) : null;
}

// An SMD pad: a rectangle, or turned by other than a quarter, its copper as points, turned
function kicadSmdPad({ name, shape, rest, deg, quarter, size, w, h, x, y }) {
  const round = shape === 'circle' || (shape === 'oval' && w === h); // (the same however it's turned)
  if (quarter || round) return { pin: name, smd: true, x, y, w, h };
  if (!(w > 0 && h > 0)) unread(`pad "${name}" is turned ${deg}°, and its size is ${size.join(' x ')} mm`, rest.trim());
  const ratio = rest.match(/\(roundrect_rratio\s+([\d.]+)\)/),
    short = Math.min(...size);
  const r = shape === 'oval' ? short / 2 : shape === 'roundrect' ? (ratio ? Number(ratio[1]) : 0.25) * short : 0;
  return { pin: name, smd: true, x, y, points: turnedPad(x, y, size[0], size[1], deg, r) };
}

// A plated pad: round, or with rect for oval, rectangular or square copper, a slotted hole or a hole off its centre
function kicadPlatedPad({ name, shape, rest, deg, turn, quarter, w, h, x, y, drill }) {
  if (!drill) unread(`pad "${name}" is a through-hole pad with no drill`, rest.trim());
  // A hole set off the pad's centre: KiCad drills at the pad's place and moves its copper by the offset, turned with
  // the pad. Here a pad sits at its copper, with the hole's offset from it
  const off = rest.match(/\(offset\s+([-\d.]+)\s+([-\d.]+)\)/),
    ox = off ? Number(off[1]) : 0,
    oy = off ? -Number(off[2]) : 0,
    t = (deg * Math.PI) / 180,
    o = [r4(ox * Math.cos(t) - oy * Math.sin(t)), r4(ox * Math.sin(t) + oy * Math.cos(t))];
  // An oval pad keeps its oval copper, a slotted hole its slot ([w, h], turned with the pad)
  const d = Number(drill[2]),
    long = Number(drill[3]),
    slot = drill[1] && drill[3] && long !== d ? (turn ? [long, d] : [d, long]) : null;
  // Copper that isn't a ring: an oval or rectangular pad, or a square one (KiCad's rect or roundrect with equal
  // sides, which often marks pin 1), with its corners: square for rect, KiCad's share of the shorter side for
  // roundrect, round all the way (no corner given) for an oval
  const rectangular = ['rect', 'roundrect'].includes(shape),
    oval = (shape === 'oval' && w !== h) || rectangular,
    ratio = rest.match(/\(roundrect_rratio\s+([\d.]+)\)/),
    corner =
      shape === 'rect' ? 0 : shape === 'roundrect' ? r4((ratio ? Number(ratio[1]) : 0.25) * Math.min(w, h)) : null;
  if (!quarter && (oval || slot))
    unread(
      `pad "${name}" is turned ${deg}°, and a through-hole pad that isn't round can turn only by quarter turns here: turn it in KiCad to 0°, 90°, 180° or 270° and turn the part instead`,
      rest.trim(),
    );
  return {
    pin: name,
    x: r4(x + o[0]),
    y: r4(y + o[1]),
    hole: slot ? Math.min(...slot) : d,
    outer: Math.max(w, h),
    ...(oval || slot || o[0] || o[1]
      ? {
          rect: {
            w,
            h,
            offset: [r4(-o[0]), r4(-o[1])],
            ...(slot ? { slot } : {}),
            ...(corner != null ? { corner } : {}),
          },
        }
      : {}),
  };
}

/**
 * A KiCad footprint (.kicad_mod text, KiCad 6 or later) as pad data: { pads, courtyard: { w, h } }, in mm, y up
 * (KiCad's y is down). Keep the result in a rule set's "footprints" (with its source), and place it with footprint():
 * a design never reads files. SMD pads: { pin, smd: true, x, y, w, h } (a pad turned a quarter: its w and h swapped),
 * or, turned by any other angle, { pin, smd: true, x, y, points: [[x, y], ...] } (its copper's outline, rounded as
 * KiCad's oval and rounded pads are; its solder paste is the outline drawn in, as a plain pad's). Plated holes:
 * { pin, x, y, hole, outer }; one that isn't round (oval, rectangular or square copper, a slotted hole, a hole off its
 * pad's centre) has rect: { w, h, offset: [x, y], slot?: [w, h], corner? }: its copper's size, the hole's place from
 * the copper's centre (x, y), a slotted hole's size, and its corners' radius (0 for KiCad's rect, its share of the
 * shorter side for roundrect; none for an oval, whose ends are round).
 * Unplated holes in holes: [{ x, y, d }].
 * Pads named alike (several GND pads) keep their name; unnamed plated pads (mechanical) are left out. Text that isn't
 * a footprint, a KiCad 5 footprint ("(module"), one with nothing on it, and a through-hole pad that isn't round turned
 * by other than a quarter turn are refused; so is text of more than 64 MB, the most that is read.
 * @param {string} text @returns {{ pads: object[], holes?: object[], courtyard: { w: number, h: number } | null }}
 */
export function fromKicad(text) {
  notTooLong(text, 'fromKicad: the KiCad footprint');
  if (typeof text === 'string' && /^\s*\(module\s/.test(text))
    unread(
      'this is a KiCad 5 footprint (it starts with "(module"): open it in KiCad 6 or later, save it, and import the saved file',
      opening(text),
    );
  if (typeof text !== 'string' || !/^\s*\(footprint\s/.test(text))
    unread('not a KiCad footprint (a .kicad_mod starts with "(footprint")', opening(text));
  const pads = [],
    holes = [];
  // Each pad's start, then all up to the "(layers" that follows it. (As one pattern, every pad with no "(layers" after
  // it read on to the text's end: text of the most that is read, made of such pads, took a day.)
  const start = /\(pad\s+"([^"]*)"\s+(smd|thru_hole|np_thru_hole)\s+(\w+)/g;
  for (let m; (m = start.exec(text));) {
    const end = text.indexOf('(layers', start.lastIndex);
    if (end === -1) break;
    const p = kicadPad(m[1], m[2], m[3], text.slice(start.lastIndex, end), holes);
    if (p) pads.push(p);
    start.lastIndex = end + '(layers'.length;
  }
  if (!pads.length && !holes.length) unread('the footprint has no pads', opening(text));
  // The courtyard's corners, measured as they are read. (Kept as a list and spread as arguments to find the largest,
  // a courtyard of a hundred thousand corners overflowed the stack.)
  const min = [Infinity, Infinity],
    max = [-Infinity, -Infinity];
  let corners = 0;
  for (const el of kicadElements(text))
    if (/^\(fp_(?:line|rect|poly)/.test(el) && /\(layer\s+"F\.CrtYd"\)/.test(el))
      for (const m of el.matchAll(/\((?:start|end|xy)\s+([-\d.]+)\s+([-\d.]+)\)/g)) {
        corners++;
        for (const k of [0, 1]) {
          min[k] = Math.min(min[k], Number(m[k + 1]));
          max[k] = Math.max(max[k], Number(m[k + 1]));
        }
      }
  return {
    pads,
    ...(holes.length ? { holes } : {}),
    courtyard: corners ? { w: +(max[0] - min[0]).toFixed(3), h: +(max[1] - min[1]).toFixed(3) } : null,
  };
}

// A footprint's text cut into its elements: at each line's end that only blank space parts from the "(fp_", "(pad",
// "(model" or "(zone" that starts the next (the line's end and the blank space left out). Each element's start is
// found, and the blank space before it walked back over once. (As one pattern, split at "a line's end, blank space,
// then an element", every line's end in a run of blank lines read the whole run again: 128 KB of them took a minute.)
function* kicadElements(text) {
  const start = /\((?:fp_|pad|model|zone)/g;
  let from = 0;
  for (let m; (m = start.exec(text));) {
    let cut = -1;
    for (let i = m.index - 1; i >= from && /\s/.test(text[i]); i--) if (text[i] === '\n') cut = i;
    if (cut === -1) continue;
    yield text.slice(from, cut);
    from = m.index;
  }
  yield text.slice(from);
}

// What footprint() reads of a footprint's data
const FOOTPRINT = object(
  {
    pads: listOf(
      object({ pin: named, x: num, y: num, rect: maybe(object({})), points: maybe(listOf(pair)) }, 'a pad'),
      "a list of the footprint's pads",
    ),
    holes: maybe(listOf(object({ x: num, y: num, d: num }, 'a hole, { x, y, d }'))),
    courtyard: maybe(object({ w: num, h: num }, 'a size, { w, h }')),
  },
  "a footprint's data, as fromKicad gives it",
);
/**
 * A part from footprint data (fromKicad's, kept in a rule set): pads as given, pins named by pad name (GND pads
 * alike are joined in the part); data.labels ({ pin1: 'GND' }) and data.mpn name them. o: as part() (rotation,
 * layer, mpn, labels, sch). A plated pad's rect (oval copper, its hole's offset and slot) is kept; data from before
 * the slot moved into rect (slot beside it, no offset) is read the same.
 */
export function footprint(name, data, x, y, o = {}) {
  const what = `footprint ${name}`;
  given(what, 'data', data, FOOTPRINT);
  optionsGiven(what, o);
  const pads = data.pads.map((p) => {
    const hint = String(p.pin);
    if (p.smd && p.points) return { pin: `pin${p.pin}`, smd: true, hint, x: p.x, y: p.y, points: p.points };
    if (p.smd) return { pin: `pin${p.pin}`, smd: true, hint, x: p.x, y: p.y, w: p.w, h: p.h };
    const slot = p.rect?.slot ?? p.slot;
    const rect =
      p.rect || slot ? { w: p.outer, h: p.outer, offset: [0, 0], ...p.rect, ...(slot ? { slot } : {}) } : null;
    return { ...pad(`pin${p.pin}`, p.x, p.y, p.hole, p.outer), ...(rect ? { rect } : {}) };
  });
  return chip(
    name,
    x,
    y,
    { courtyard: data.courtyard, mpn: data.mpn, labels: data.labels, ...o },
    { pads, ...(data.holes?.length ? { holes: data.holes.map((h) => hole(h.x, h.y, h.d)) } : {}) },
  );
}
