// Parts from KiCad footprints (.kicad_mod): pads of any shape, turned and with their holes, as circuit.mjs takes them.
// A pad is read as a whole board's are (kicad-board.mjs) and made as a clone's are (kicad-pads.mjs), so that one
// footprint gives the same pads and holes on its own and on a board.
import { kidOf, kidsOf, notTooLong, opening, padsOf, pegOf, sexpr } from './kicad-board.mjs';
import { bareAsGiven, isRing, platedPad, surfacePad } from './kicad-pads.mjs';
import { given, listOf, maybe, named, num, object, optionsGiven, pair, refuse } from './given.mjs';
import { chip, hole, pad } from './parts.mjs';

// A footprint's text that can't be read as one: why, and the piece of it that is at fault
const unread = (why, got) => refuse('pcb.file', `fromKicad: ${why}`, { field: 'text', got });
// A pad's lists before its layers, as KiCad writes them, for a refusal: (at 0 0) (size 2 2) (drill 1)
const written = (l) => (Array.isArray(l) ? `(${l.map(written).join(' ')})` : l);
const wordsOf = (p) =>
  p
    .slice(
      4,
      p.findIndex((l) => l[0] === 'layers'),
    )
    .map(written)
    .join(' ');

// A surface or plated pad (KiCad's lists) as fromKicad gives it: one, or bare copper on both sides as two
function kicadPads(p, stand) {
  if (!['smd', 'thru_hole', 'connect'].includes(p[2]))
    unread(
      `pad "${p[1]}" is of kind "${p[2]}", and a KiCad pad is of kind smd, thru_hole, np_thru_hole or connect`,
      p[2],
    );
  return padsOf(p, stand, `fromKicad: pad "${p[1]}"`).map((q) => kicadPad(p, q));
}
function kicadPad(p, q) {
  const { pin, angle } = q,
    at = { x: q.x, y: q.y },
    turned = `pad "${pin}" is turned ${angle}°`;
  if (q.smd) {
    if (angle % 90 !== 0 && !(q.w > 0 && q.h > 0)) unread(`${turned}, and its size is ${q.w} x ${q.h} mm`, wordsOf(p));
    return { pin, smd: true, ...surfacePad(q, angle, at) };
  }
  if (q.hole == null) unread(`pad "${pin}" is a through-hole pad with no drill`, wordsOf(p));
  const round = isRing(q); // (the same however it's turned: only its hole's place turns with it)
  if (angle % 90 !== 0 && !round)
    unread(
      `${turned}, and a through-hole pad that isn't round can turn only by quarter turns here: turn it in KiCad to 0°, 90°, 180° or 270° and turn the part instead`,
      wordsOf(p),
    );
  const made = platedPad(q, round ? 0 : angle, at, q.hole_offset ?? [0, 0]);
  return { pin, ...made, outer: Math.max(q.w, q.h) };
}

/**
 * A KiCad footprint (.kicad_mod text, KiCad 6 or later) as pad data: { pads, courtyard: { w, h } }, in mm, y up
 * (KiCad's y is down). Keep the result in a rule set's "footprints" (with its source), and place it with footprint():
 * a design never reads files. The pads and holes are those the same footprint gives on a board (fromKicadPcb, clone),
 * but for a castellated pad, which is a whole one here.
 * SMD pads: { pin, smd: true, x, y, w, h, circle?, corner? } (a pad turned a quarter: its w and h swapped; circle: true
 * for a round one, corner: its corners' radius; copper set off the pad's place is where KiCad draws it), or, turned by
 * any other angle, { pin, smd: true, x, y, points: [[x, y], ...] } (its copper's outline, rounded as KiCad's oval and
 * rounded pads are). KiCad's "connect" pads, copper that takes no solder paste (an edge connector's contacts, the bare
 * land round a mounting hole), have paste: false, and other_side: true where they are on the side of the board the part
 * isn't. Plated holes:
 * { pin, x, y, hole, outer }; one that isn't round (oval, rectangular or square copper, a slotted hole, a hole off its
 * pad's centre) has rect: { w, h, offset: [x, y], slot?: [w, h], corner? }: its copper's size, the hole's place from
 * the copper's centre (x, y), a slotted hole's size, and its corners' radius (0 for KiCad's rect, its share of the
 * shorter side for roundrect; none for an oval, whose ends are round).
 * Unplated holes in holes: [{ x, y, d }]; an unplated slot is a round hole as wide as the slot is long, with its own
 * sizes in slot: [w, h].
 * Pads named alike (several GND pads) keep their name. Left out: unnamed pads (mechanical).
 * A footprint cut out of a board's file is read without the turn it had there. One cut from the back comes out turned
 * half a turn from the library's, as fromKicadPcb gives it.
 * Text that isn't a footprint, a KiCad 5 footprint ("(module"), one with nothing on it, a pad with no place, size or
 * drill, and a through-hole pad that isn't round turned by other than a quarter turn are refused; so is text of more
 * than 64 MB, or of more than 4 million bracketed lists, the most that is read.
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
  const root = sexpr(text);
  // A footprint cut out of a board keeps its turn there, which KiCad adds to each of its pads', and its side: one on
  // the back is stored mirrored. One of a library has no place, and is on the front
  const stand = {
    deg: Number(kidOf(root, 'at')?.[3] || 0),
    bottom: kidOf(root, 'layer')?.[1] === 'B.Cu',
    place: (x, y) => ({ x, y }),
  };
  const pads = [],
    holes = [];
  for (const p of kidsOf(root, 'pad')) {
    const [, name, kind] = p;
    if (!kidOf(p, 'layers')) continue;
    if (kind === 'np_thru_hole') {
      const { at, ...peg } = pegOf(p, stand, `fromKicad: pad "${name}"`);
      holes.push(peg); // a locating peg's hole: unplated, nothing to connect
    } else if (name) pads.push(...kicadPads(p, stand)); // (unnamed: mechanical)
  }
  if (!pads.length && !holes.length) unread('the footprint has no pads', opening(text));
  // The courtyard's corners, measured as they are read. (Kept as a list and spread as arguments to find the largest,
  // a courtyard of a hundred thousand corners overflowed the stack.)
  const min = [Infinity, Infinity],
    max = [-Infinity, -Infinity];
  const courtyard = stand.bottom ? /\(layer\s+"B\.CrtYd"\)/ : /\(layer\s+"F\.CrtYd"\)/;
  let corners = 0;
  for (const el of kicadElements(text))
    if (/^\(fp_(?:line|rect|poly)/.test(el) && courtyard.test(el))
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
    body: maybe(object({ w: num, h: num }, 'a size, { w, h }')),
  },
  "a footprint's data, as fromKicad gives it",
);
/**
 * A part from footprint data (fromKicad's, kept in a rule set): pads as given, pins named by pad name (GND pads
 * alike are joined in the part); data.labels ({ pin1: 'GND' }) and data.mpn name them. data.body ({ w, h }), where you
 * add it, is held inside the board's edge. o: as part() (rotation,
 * layer, mpn, labels, sch). A plated pad's rect (oval copper, its hole's offset and slot) is kept; data from before
 * the slot moved into rect (slot beside it, no offset) is read the same.
 */
export function footprint(name, data, x, y, o = {}) {
  const what = `footprint ${name}`;
  given(what, 'data', data, FOOTPRINT);
  optionsGiven(what, o);
  const pads = data.pads.map((p) => {
    const hint = String(p.pin);
    const bare = bareAsGiven(p);
    if (p.smd && p.points) return { pin: `pin${p.pin}`, smd: true, hint, x: p.x, y: p.y, points: p.points, ...bare };
    if (p.smd) {
      const shape = { ...(p.circle ? { circle: true } : {}), ...(p.corner ? { corner: p.corner } : {}) };
      return { pin: `pin${p.pin}`, smd: true, hint, x: p.x, y: p.y, w: p.w, h: p.h, ...shape, ...bare };
    }
    const slot = p.rect?.slot ?? p.slot;
    const rect =
      p.rect || slot ? { w: p.outer, h: p.outer, offset: [0, 0], ...p.rect, ...(slot ? { slot } : {}) } : null;
    return { ...pad(`pin${p.pin}`, p.x, p.y, p.hole, p.outer), ...(rect ? { rect } : {}) };
  });
  return chip(
    name,
    x,
    y,
    { courtyard: data.courtyard, body: data.body, mpn: data.mpn, labels: data.labels, ...o },
    { pads, ...(data.holes?.length ? { holes: data.holes.map((h) => hole(h.x, h.y, h.d)) } : {}) },
  );
}
