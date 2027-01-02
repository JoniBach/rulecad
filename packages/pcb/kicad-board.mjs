// Whole boards read from KiCad (.kicad_pcb, KiCad 6 or later), for clones: a size-limited reader of KiCad's text, then
// the board's parts, pads, nets, planes, outline and its own routing.
import { r4, turnOf } from './geometry.mjs';
import { refuse, shown, whole } from './given.mjs';

// A published board (a .kicad_pcb, KiCad 6 or later) read as a circuit: its parts with their pads, its nets, its planes and
// its outline. Keep the result in a rule set's "circuit" (cad clone writes it, with the source and its licence), and
// build boards from it with clone(): the circuit stays the source's, and the layout is redrawn by rules. sameCircuit()
// checks that a board still joins exactly the pins the source joins.

// KiCad's files from elsewhere (a board cad clone downloads, its parts' models) are read whole, so each reader stops
// at a size first: past 64 MB of text (a large board is a few MB, KiCad's largest models about as much), the file is
// refused, named, before it is parsed into many times its size.
const KICAD_TEXT_MB = 64;
export function notTooLong(text, what) {
  if (typeof text === 'string' && text.length > KICAD_TEXT_MB * 1024 * 1024)
    refuse('pcb.limit', `${what} is more than ${KICAD_TEXT_MB} MB of text, the most @rulecad/pcb reads`, {
      field: 'text',
      got: opening(text),
    });
}
/**
 * The start of a file's text: what a refusal carries of it, which may be a file of many megabytes.
 * @template T @param {T} text @returns {T | string}
 */
export const opening = (text) => (typeof text === 'string' ? text.slice(0, 80) : text);
/**
 * The same limit, and that it is text at all, for a reader whose own refusals do not say so.
 * @param {unknown} text @param {string} what what the text is, in words
 */
export function isText(text, what) {
  if (typeof text !== 'string')
    refuse('pcb.input', `${what} is text (got ${shown(text)})`, { field: 'text', got: text });
  notTooLong(text, what);
}

// Text within that size can still be made to unfold: every bracketed list takes 60 bytes or more once read, however
// short it is in the text ("(a)" is three characters), and took some 200 as lists were first read here, so that 20 MB
// of them filled the memory. A large board has a few hundred thousand lists, and 64 MB of a filled zone's corners as
// KiCad writes them some three million: past four million the file is refused, the limit said.
const KICAD_LISTS = 4_000_000;
export const counted = (n) => n.toLocaleString('en-GB'); // 4,000,000

// Where the quoted string that starts at text[at] stops: at its closing quote or, if it has none, where it can't go on
// (the text's end, or a backslash with no character on its line to take with it)
function quoteEnd(text, at) {
  let i = at + 1;
  for (; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 34) break; // "
    if (c === 92) {
      const next = text.charCodeAt(i + 1); // (NaN at the text's end)
      if (!(next >= 0) || next === 10 || next === 13 || next === 0x2028 || next === 0x2029) break;
      i++;
    }
  }
  return i;
}

// A KiCad file's words, one at a time: "(", ")", a quoted string (its quotes kept) or a run of other characters. A
// quote that is never closed is passed over, as it always was, and so is every quote up to where reading it stopped:
// none of those can close either. (As one pattern for all four, each such quote read on to that place again: a board
// of 256 KB of them took a minute, and one of the most that is read weeks.)
function* kicadWords(text) {
  const word = /"|\(|\)|[^\s()"]+/g;
  let unclosed = 0; // quotes before here don't close
  for (let m; (m = word.exec(text));) {
    if (m[0] !== '"') yield m[0];
    else if (m.index >= unclosed) {
      const end = quoteEnd(text, m.index);
      if (text[end] === '"') {
        yield text.slice(m.index, end + 1);
        word.lastIndex = end + 1;
      } else unclosed = end;
    }
  }
}

/** One of KiCad's lists as read: its name, then its values and the lists in it @typedef {any[]} List */
/**
 * KiCad's files are S-expressions: (name value (child ...) ...) as nested arrays, strings unquoted.
 * @param {string} text @returns {List}
 */
export function sexpr(text) {
  // What is read and not yet in a closed list, and where in it each list still open starts. A list is cut out of it
  // when it closes, at exactly its size: an array added to an item at a time keeps room for many more than it holds.
  const read = [],
    open = [];
  let lists = 0;
  // (word by word, not all the words at once: those are an array several times the text's size)
  for (const t of kicadWords(text)) {
    if (t === '(') {
      if (++lists > KICAD_LISTS)
        refuse(
          'pcb.limit',
          `the KiCad file has more than ${counted(KICAD_LISTS)} bracketed lists, the most @rulecad/pcb reads`,
          { field: 'text', got: opening(text) },
        );
      open.push(read.length);
    } else if (t === ')') {
      if (!open.length) notKicad('not a KiCad file: a ")" closes nothing', text);
      read.push(read.splice(open.pop()));
    } else read.push(t[0] === '"' ? t.slice(1, -1).replace(/\\(.)/g, '$1') : t);
  }
  if (open.length) notKicad('not a KiCad file: a "(" is never closed', text);
  return read[0];
}
/** The lists in a list that have a name. @param {List} l @param {string} name @returns {List[]} */
export const kidsOf = (l, name) => l.filter((c) => Array.isArray(c) && c[0] === name);
/** The first of them, or nothing. @param {List} l @param {string} name @returns {List | undefined} */
export const kidOf = (l, name) => kidsOf(l, name)[0];

// Text that is no KiCad board, or one with something missing that KiCad always writes
const notKicad = (why, text) => refuse('pcb.file', why, { field: 'text', got: opening(text) });
// A list's own item of that name, as KiCad writes it (what: '(at x y)'), refused where it is missing. whose: the file
// and the thing in it that has the list, as a refusal starts ('the KiCad board: via 1')
function need(l, whose, what) {
  const item = kidOf(l, what.match(/\w+/)[0]);
  if (!item || item.length < 2) fault(whose, what, item);
  return item;
}
// Its numbers, n of them
function sizes(l, whose, what, n) {
  const item = need(l, whose, what),
    all = item.slice(1, n + 1).map(Number);
  if (all.length < n || !all.every(Number.isFinite)) fault(whose, what, item);
  return all;
}
const fault = (whose, what, item) => {
  const has = item && `(${item.map((x) => (Array.isArray(x) ? `(${x[0]} ...)` : x)).join(' ')})`;
  refuse('pcb.file', `${whose} has no ${what}${has ? `: it says ${has}` : ''}`, {
    field: 'text',
    got: has,
  });
};

// Edge.Cuts pieces ({ a, b } lines, arcs already cut into lines) joined end to end into closed loops
function loops(pieces, tol = 0.005) {
  const same = (p, q) => Math.abs(p.x - q.x) < tol && Math.abs(p.y - q.y) < tol,
    out = [],
    left = [...pieces];
  while (left.length) {
    const loop = [left[0].a, left[0].b];
    left.shift();
    for (let found = true; found && !same(loop[0], loop.at(-1));) {
      found = false;
      for (let i = 0; i < left.length; i++) {
        const s = left[i],
          end = loop.at(-1);
        if (same(s.a, end) || same(s.b, end)) {
          loop.push(same(s.a, end) ? s.b : s.a);
          left.splice(i, 1);
          found = true;
          break;
        }
      }
    }
    if (same(loop[0], loop.at(-1)) && loop.length > 3) out.push(loop.slice(0, -1));
    else return null; // an open edge: the outline isn't one closed shape
  }
  return out;
}
const area = (pts) =>
  pts.reduce((s, p, i) => {
    const q = pts[(i + 1) % pts.length];
    return s + p.x * q.y - q.x * p.y;
  }, 0) / 2;

// The source's own tracks and vias, with their nets, in the circuit's frame: { tracks: [{ a, b, width, layer, net }],
// vias: [{ x, y, pad, hole, net }] }. Layers as boards here name them (top, inner1, ..., bottom)
function sourceCopper(root, to) {
  const names = new Map(kidsOf(root, 'net').map((n) => [n[1], n[2]])),
    layer = (l) => (l === 'F.Cu' ? 'top' : l === 'B.Cu' ? 'bottom' : `inner${l.match(/\d+/)[0]}`);
  const copperLayer = (g, whose) => {
    const l = need(g, whose, '(layer "F.Cu")')[1];
    return /^([FB]|In\d+)\.Cu$/.test(l) ? layer(l) : fault(whose, 'copper layer', kidOf(g, 'layer'));
  };
  const pt = ([x, y]) => to({ x, y }),
    netOf = (e) => {
      const n = kidOf(e, 'net');
      return n ? (n[2] ?? names.get(n[1]) ?? null) : null;
    };
  return {
    tracks: kidsOf(root, 'segment').map((g, i) => {
      const whose = `the KiCad board: track ${i + 1}`;
      return {
        a: pt(sizes(g, whose, '(start x y)', 2)),
        b: pt(sizes(g, whose, '(end x y)', 2)),
        width: sizes(g, whose, '(width w)', 1)[0],
        layer: copperLayer(g, whose),
        net: netOf(g),
      };
    }),
    vias: kidsOf(root, 'via').map((v, i) => {
      const whose = `the KiCad board: via ${i + 1}`;
      return {
        ...pt(sizes(v, whose, '(at x y)', 2)),
        pad: sizes(v, whose, '(size d)', 1)[0],
        hole: sizes(v, whose, '(drill d)', 1)[0],
        net: netOf(v),
      };
    }),
  };
}

// The sizes the source uses most: its vias ({ via: { pad, hole } }), its narrowest track, its zones' clearance
function commonest(root) {
  const most = (list) => {
    const n = new Map();
    for (const k of list) n.set(k, (n.get(k) || 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  const via = most(kidsOf(root, 'via').map((v) => `${kidOf(v, 'size')?.[1]} ${kidOf(v, 'drill')?.[1]}`));
  const widths = kidsOf(root, 'segment')
    .map((g) => Number(kidOf(g, 'width')?.[1]))
    .filter((w) => w > 0);
  const clear = most(
    kidsOf(root, 'zone')
      .map((z) => kidOf(kidOf(z, 'connect_pads') || [], 'clearance')?.[1])
      .filter(Boolean),
  );
  return {
    ...(via ? { via: { pad: Number(via.split(' ')[0]), hole: Number(via.split(' ')[1]) } } : {}),
    ...(widths.length ? { track: Math.min(...widths) } : {}),
    ...(clear ? { clearance: Number(clear) } : {}),
  };
}

// ---------- a board, a stage at a time (fromKicadPcb calls these in order) ----------

const num = Number;
const onEdge = (l) => kidOf(l, 'layer')?.[1] === 'Edge.Cuts';

// The circle an arc from a to b through m is on: its centre, its size, the angle it starts at and how far round it goes
// (below 0: clockwise)
function arcOf(a, m, b) {
  const ax = b.x - a.x,
    ay = b.y - a.y,
    bx = m.x - a.x,
    by = m.y - a.y,
    d = 2 * (ax * by - ay * bx); // the circle through a, m, b
  const cx = a.x + (by * (ax * ax + ay * ay) - ay * (bx * bx + by * by)) / d,
    cy = a.y + (ax * (bx * bx + by * by) - bx * (ax * ax + ay * ay)) / d;
  const r = Math.hypot(a.x - cx, a.y - cy),
    at = (p) => Math.atan2(p.y - cy, p.x - cx),
    t0 = at(a);
  const past = (p) => (((at(p) - t0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI),
    t1 = past(b),
    sweep = past(m) < t1 ? t1 : t1 - 2 * Math.PI;
  return { cx, cy, r, t0, sweep };
}
// The straight pieces ({ a, b }) an arc from a to b through m is drawn as, a sixteenth of a half turn each at most
function arcPieces(a, m, b) {
  const { cx, cy, r, t0, sweep } = arcOf(a, m, b),
    n = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 16)));
  const pieces = [];
  let prev = a;
  for (let i = 1; i <= n; i++) {
    const t = t0 + (sweep * i) / n,
      q = i === n ? b : { x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) };
    pieces.push({ a: prev, b: q });
    prev = q;
  }
  return pieces;
}

// A line or an arc on Edge.Cuts, as straight pieces in the board's frame (place takes its own points there); any other
// is none of the outline
function edgePieces(l, place) {
  if (!onEdge(l)) return [];
  const pt = (k) => kidOf(l, k) && place(...sizes(l, 'the KiCad board: a line on Edge.Cuts', `(${k} x y)`, 2));
  const a = pt('start'),
    b = pt('end'),
    m = pt('mid');
  if (!a || !b) return [];
  return m ? arcPieces(a, m, b) : [{ a, b }];
}

// The board's own drawing on Edge.Cuts (its lines and arcs, then its rectangles), as straight pieces
function boardEdges(root) {
  const lines = root.filter((g) => Array.isArray(g) && ['gr_line', 'gr_arc'].includes(g[0]));
  const rects = kidsOf(root, 'gr_rect').filter(onEdge);
  return [
    ...lines.flatMap((g) => edgePieces(g, (x, y) => ({ x, y }))),
    ...rects.flatMap((g) => {
      const [x0, y0] = sizes(g, 'the KiCad board: a rectangle on Edge.Cuts', '(start x y)', 2),
        [x1, y1] = sizes(g, 'the KiCad board: a rectangle on Edge.Cuts', '(end x y)', 2);
      return [
        { a: { x: x0, y: y0 }, b: { x: x1, y: y0 } },
        { a: { x: x1, y: y0 }, b: { x: x1, y: y1 } },
        { a: { x: x1, y: y1 }, b: { x: x0, y: y1 } },
        { a: { x: x0, y: y1 }, b: { x: x0, y: y0 } },
      ];
    }),
  ];
}

// Where a footprint stands: its place, its turn (deg), the side it is on, and place(), its own points in the board's
// frame. KiCad's frame: y down, angles counter-clockwise on screen
function standOf(f) {
  const [x, y] = sizes(f, `the KiCad board: footprint ${whole(f[1])}`, '(at x y)', 2),
    deg = num(kidOf(f, 'at')[3] || 0),
    t = (deg * Math.PI) / 180,
    c = Math.cos(t),
    s = Math.sin(t);
  return {
    x,
    y,
    deg,
    bottom: kidOf(f, 'layer')?.[1] === 'B.Cu',
    place: (px, py) => ({ x: x + px * c + py * s, y: y - px * s + py * c }),
  };
}

// A drill's sizes, as numbers: a round hole's one, a slot's two (oval w h), or none where it gives only an offset
function drilled(drill, whose) {
  const ds = drill.slice(1).filter((x) => !Array.isArray(x) && x !== 'oval');
  if (!ds.map(num).every(Number.isFinite)) fault(whose, '(drill d)', drill);
  return ds.map(num);
}
const isSlot = (drill, ds) => drill[1] === 'oval' && ds.length > 1 && ds[0] !== ds[1];

// A pad's hole, put on the pad: its size, a slot's two sizes, and where it is when it is off the copper's centre. (A
// surface pad has a drill with no size where its copper is set off its place: the copper is moved, and there is no hole)
function drillPad(pad, drill, turn, bottom, whose) {
  const ds = drilled(drill, whose),
    off = kidOf(drill, 'offset');
  if (!ds.length && !(pad.smd && off)) fault(whose, '(drill d)', drill);
  if (off) sizes(drill, whose, '(offset x y)', 2);
  if (ds.length) pad.hole = Math.min(...ds);
  if (isSlot(drill, ds)) pad.hole_size = [ds[0], ds[1]];
  if (off && (num(off[1]) || num(off[2]))) {
    // KiCad drills at the pad's position and moves its copper by the offset (turned with the pad)
    const t = (turn * Math.PI) / 180,
      ox = num(off[1]),
      oy = -num(off[2]); // y up
    const o = [(ox * Math.cos(t) - oy * Math.sin(t)) * (bottom ? -1 : 1), ox * Math.sin(t) + oy * Math.cos(t)];
    pad.x = r4(pad.x + o[0]);
    pad.y = r4(pad.y + o[1]);
    if (ds.length) pad.hole_offset = [r4(-o[0]), r4(-o[1])]; // the copper's centre, and the hole from it
  }
}

/**
 * Where a footprint stands, as its pads are read by it: its turn, in degrees, whether it is on the back, and its own
 * points in the board's frame.
 * @typedef {{ deg: number, bottom: boolean, place: (x: number, y: number) => { x: number, y: number } }} Stand
 */
/**
 * A pad with a net to join, in its part's frame, y up, seen from the side the part is on: (x, -y) on top; a part on the
 * back is stored mirrored by KiCad, and turned the other way, so (-x, -y) with the turn negated (see footprintOf's
 * rotation). fromKicad reads the pads of a footprint on its own with this too, and its holes with pegOf.
 * @param {List} p @param {Stand} stand @param {string} whose the pad, as a refusal starts
 * @returns {{ pin: string, x: number, y: number, w: number, h: number, angle: number, smd: boolean, shape: string,
 *   net: string | null, corner?: number, hole?: number, hole_size?: number[], hole_offset?: number[],
 *   castellated?: boolean }}
 */
export function padOf(p, { deg, bottom }, whose) {
  const [, name, kind, shape] = p,
    [px, py] = sizes(p, whose, '(at x y)', 2),
    [w, h] = sizes(p, whose, '(size w h)', 2),
    drill = kidOf(p, 'drill'),
    turn = num(kidOf(p, 'at')[3] || 0) - deg;
  if (!Number.isFinite(turn)) fault(whose, '(at x y)', kidOf(p, 'at'));
  const pad = {
    pin: name,
    x: r4(bottom ? -px : px),
    y: r4(-py),
    w,
    h,
    angle: turnOf(turn * (bottom ? -1 : 1)),
    smd: kind === 'smd',
    shape,
    net: kidOf(p, 'net')?.[2] || null,
  };
  const ratio = kidOf(p, 'roundrect_rratio'); // rounded corners, as a share of the shorter side
  if (shape === 'roundrect' && ratio)
    pad.corner = r4(sizes(p, whose, '(roundrect_rratio r)', 1)[0] * Math.min(pad.w, pad.h));
  // an oval: round ends, a rectangle's corners rounded all the way
  if (shape === 'oval' && pad.w !== pad.h) pad.corner = r4(Math.min(pad.w, pad.h) / 2);
  if (drill) drillPad(pad, drill, turn, bottom, whose);
  if (kidsOf(p, 'property').some((x) => x[1] === 'pad_prop_castellated')) pad.castellated = true;
  return pad;
}

// The layers of a kind (Cu, Paste) a surface pad is on, on its part's own side and on the other. KiCad always writes a
// pad's layers: one with none (a file made by hand) is taken as its part's own side's
function sidesOn(p, { bottom }, kind) {
  const layers = kidOf(p, 'layers')?.slice(1);
  if (!layers) return { own: true, other: false };
  const on = (side) => layers.some((l) => [`${side}.${kind}`, `*.${kind}`, `F&B.${kind}`].includes(l));
  return bottom ? { own: on('B'), other: on('F') } : { own: on('F'), other: on('B') };
}
const KINDS = ['smd', 'thru_hole', 'np_thru_hole', 'connect'];
/** A pad of a kind KiCad has, or a refusal by its name. @param {List} p @param {string} whose */
export function ofAKind(p, whose) {
  if (!KINDS.includes(p[2]))
    refuse(
      'pcb.file',
      `${whose} is of kind ${whole(p[2])}, and a KiCad pad is of kind smd, thru_hole, np_thru_hole or connect`,
      { field: 'text', got: p[2] },
    );
  return p;
}
/**
 * A named pad as a part's pads here: a plated one as padOf reads it; a surface pad on each side of the board it has
 * copper on, its part's own, or the other (other_side), and none where it has no copper (an opening for paste alone).
 * KiCad's "connect" kind (copper that takes no solder paste: an edge connector's contacts, the bare land round a
 * mounting hole) is bare (paste: false), and so is a surface pad on the other side with no paste there. One on its
 * part's own side gets paste whatever its layers say: a chip's centre pad has its paste in openings of their own, which
 * are not read. gapsOf says what is left out and what is changed.
 * @param {List} p @param {Stand} stand @param {string} whose
 * @returns {(ReturnType<typeof padOf> & { paste?: boolean, other_side?: boolean })[]}
 */
export function padsOf(p, stand, whose) {
  const pad = padOf(p, stand, whose);
  if (p[2] === 'thru_hole') return [pad];
  const copper = sidesOn(p, stand, 'Cu'),
    connect = p[2] === 'connect',
    bare = { smd: true, paste: false },
    dry = connect || !sidesOn(p, stand, 'Paste').other;
  return [
    ...(copper.own ? [{ ...pad, ...(connect ? bare : {}) }] : []),
    ...(copper.other ? [{ ...pad, ...(dry ? bare : {}), other_side: true }] : []),
  ];
}

// What is left out of a footprint or changed in it, in words: each kind of gap, with the pads it is about
const GAPS = {
  unnamed: (l) => `left out, as they have no name and join nothing: ${l}`,
  dry: (l) => `left out, as they have no copper (openings for solder paste or in the mask alone): ${l}`,
  paste: (l) =>
    `surface pads with no solder paste of their own in KiCad's file get it here, in one opening each: ${l}. Give a pad paste: false to leave it bare`,
  plain: (l) => `pads of a shape that isn't read are drawn by their plain size, as rectangles or rings: ${l}`,
  half: (l) => `pads cut by the board's edge (castellated) are read as whole pads: ${l}`,
};
/**
 * What reading a footprint's pads leaves out or changes: each kind of gap (GAPS), and the pads it is about, by their
 * names, or on a board by its part's (ref) and theirs.
 * @param {List[]} pads @param {{ bottom: boolean }} stand @param {string} [ref] @returns {[string, string][]}
 */
export function gapsOf(pads, stand, ref) {
  const named = (name) => (ref == null ? name : `${ref}.${name}`),
    nameless = (what) => (ref == null ? `a ${what}` : `${ref}'s ${what}`),
    drillOf = (p) =>
      (kidOf(p, 'drill') ?? [])
        .slice(1)
        .filter((x) => !Array.isArray(x) && x !== 'oval')
        .join(' x ');
  return pads.flatMap((p) => {
    const [, name, kind, shape] = p;
    if (kind === 'np_thru_hole') return [];
    const plated = kind === 'thru_hole',
      copper = sidesOn(p, stand, 'Cu');
    if (!plated && !copper.own && !copper.other) return [['dry', name ? named(name) : nameless('pad with no name')]];
    if (!name) return [['unnamed', nameless(plated ? `plated hole of ${drillOf(p)} mm` : 'surface pad')]];
    return [
      ...(kind === 'smd' && copper.own && !sidesOn(p, stand, 'Paste').own ? [['paste', named(name)]] : []),
      ...(['custom', 'trapezoid'].includes(shape) ? [['plain', `${named(name)} (${shape})`]] : []),
      ...(kidsOf(p, 'property').some((x) => x[1] === 'pad_prop_castellated') ? [['half', named(name)]] : []),
    ];
  });
}
/**
 * gapsOf's, as notes: one for each kind, its pads named alike counted once, and the first twelve of them named.
 * @param {[string, string][]} gaps @returns {string[]}
 */
export function gapNotes(gaps) {
  return Object.entries(GAPS).flatMap(([kind, say]) => {
    const count = new Map();
    for (const [k, pad] of gaps) if (k === kind) count.set(pad, (count.get(pad) ?? 0) + 1);
    if (!count.size) return [];
    const all = [...count].map(([pad, n]) => (n > 1 ? `${n} × ${pad}` : pad)),
      more = all.length > 12 ? ` and ${all.length - 12} more` : '';
    return [say(all.slice(0, 12).join(', ') + more)];
  });
}

/**
 * A footprint's unplated hole (a socket's locating peg), in its frame, and at: where it is on the board. A slot has its
 * two sizes (slot) and its turn in that frame, and d is its longer side.
 * @param {List} p @param {Stand} stand @param {string} whose the pad, as a refusal starts
 * @returns {{ x: number, y: number, d: number, slot?: number[], turn?: number, at: { x: number, y: number } }}
 */
export function pegOf(p, { deg, bottom, place }, whose) {
  const [x, y] = sizes(p, whose, '(at x y)', 2),
    drill = need(p, whose, '(drill d)'),
    ds = drilled(drill, whose);
  if (!ds.length) fault(whose, '(drill d)', drill);
  const turn = num(kidOf(p, 'at')[3] || 0);
  if (!Number.isFinite(turn)) fault(whose, '(at x y)', kidOf(p, 'at'));
  const slot = isSlot(drill, ds) ? { slot: [ds[0], ds[1]], turn: turnOf((turn - deg) * (bottom ? -1 : 1)) % 180 } : {},
    cut = { d: Math.max(...ds), ...slot };
  return { x: r4(bottom ? -x : x), y: r4(-y), ...cut, at: place(x, y) };
}

// The points that hold an arc's box: its ends, and where it passes the top, the bottom or a side of its circle
function arcReach(a, m, b) {
  const { cx, cy, r, t0, sweep } = arcOf(a, m, b);
  if (!Number.isFinite(r)) return [a, m, b]; // (its three points in line: no circle)
  const passed = [0, 1, 2, 3].filter((q) => {
    const by = ((q * Math.PI) / 2 - t0) * Math.sign(sweep);
    return ((by % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) <= Math.abs(sweep);
  });
  return [
    a,
    b,
    ...passed.map((q) => ({ x: cx + r * Math.cos((q * Math.PI) / 2), y: cy + r * Math.sin((q * Math.PI) / 2) })),
  ];
}
// The points that hold a drawn line's, rectangle's, arc's or polygon's box, in the footprint's own frame, one at a time
// (a polygon can have hundreds of thousands)
function* reachOf(l, whose) {
  const pt = (from, what) => {
    const [x, y] = sizes(from, whose, what, 2);
    return { x, y };
  };
  const arc = (g) => arcReach(pt(g, '(start x y)'), pt(g, '(mid x y)'), pt(g, '(end x y)'));
  if (l[0] === 'fp_arc') yield* arc(l);
  else if (l[0] !== 'fp_poly') yield* [pt(l, '(start x y)'), pt(l, '(end x y)')];
  else
    for (const g of need(l, whose, '(pts (xy x y) ...)').slice(1))
      if (g[0] === 'arc') yield* arc(g);
      else yield pt([g], '(xy x y)');
}
/**
 * A courtyard: its size, and its middle in the part's frame (x, y), left out where that is the part's own place.
 * @typedef {{ w: number, h: number, x?: number, y?: number }} Courtyard
 */
/**
 * A footprint's courtyard on the side it is on, in its part's frame as padOf's: the box round the lines, rectangles,
 * arcs and polygons it is drawn with. Null where the footprint draws none, or none with any room in it. (A circle
 * isn't read: a box round it would hold corners it keeps free.)
 * @param {List} f @param {{ bottom: boolean }} stand @param {string} whose the courtyard, as a refusal starts
 * @returns {Courtyard | null}
 */
export function courtyardOf(f, { bottom }, whose) {
  const layer = bottom ? 'B.CrtYd' : 'F.CrtYd';
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const l of f) {
    if (!['fp_line', 'fp_rect', 'fp_arc', 'fp_poly'].includes(l[0]) || kidOf(l, 'layer')?.[1] !== layer) continue;
    for (const { x, y } of reachOf(l, whose)) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  if (!(x1 > x0 && y1 > y0)) return null;
  const x = r4(((x0 + x1) / 2) * (bottom ? -1 : 1)),
    y = r4(-(y0 + y1) / 2);
  return { w: r4(x1 - x0), h: r4(y1 - y0), ...(x || y ? { x, y } : {}) };
}

// A footprint's 3D model, as KiCad finds it: { model }, or nothing where it has none
function modelOf(f) {
  const m = kidOf(f, 'model');
  if (!m) return {};
  const xyz = (k) => {
    const v = kidOf(kidOf(m, k) || [], 'xyz');
    return v ? v.slice(1).map(Number) : null;
  };
  return {
    model: {
      path: m[1],
      offset: xyz('offset') || [0, 0, 0],
      scale: xyz('scale') || [1, 1, 1],
      rotate: xyz('rotate') || [0, 0, 0],
    },
  };
}

// A footprint's hole (pegOf's) as the board's own: where it is there, and a slot turned as it lies there
const onTheBoard = ({ at, x, y, ...cut }, { deg, bottom }) => ({
  ...at,
  ...cut,
  ...(cut.slot ? { turn: turnOf(cut.turn * (bottom ? -1 : 1) + deg) % 180 } : {}),
});

// A footprint read: its lines on Edge.Cuts (edges), and its part with its pads or, where it has none that join
// anything (a mounting hole, a logo), no part, only the board's holes it makes
function footprintOf(f) {
  const stand = standOf(f),
    edges = [...kidsOf(f, 'fp_line'), ...kidsOf(f, 'fp_arc')].flatMap((l) => edgePieces(l, stand.place));
  const unplated = (p) => p[2] === 'np_thru_hole',
    all = kidsOf(f, 'pad').map((p) => ofAKind(p, `the KiCad board: footprint ${whole(f[1])}'s pad ${whole(p[1])}`)),
    whose = (p) => `the KiCad board: footprint ${whole(f[1])}'s pad ${whole(p[1])}`,
    own = all.filter(unplated).map((p) => pegOf(p, stand, whose(p))),
    // (unnamed pads are mechanical: no net)
    pads = all.filter((p) => !unplated(p) && p[1]).flatMap((p) => padsOf(p, stand, whose(p)));
  const props = Object.fromEntries(kidsOf(f, 'property').map((p) => [String(p[1]).trim(), p[2]])),
    ref = props.Reference ?? kidsOf(f, 'fp_text').find((x) => x[1] === 'reference')?.[2],
    // (a pad cut by the board's edge is a half hole there: clone says so)
    gaps = gapsOf(all, stand, String(ref ?? whole(f[1]))).filter(([kind]) => kind !== 'half');
  if (!pads.length) return { edges, part: null, holes: own.map((h) => onTheBoard(h, stand)), gaps };
  const courtyard = courtyardOf(f, stand, `the KiCad board: footprint ${whole(f[1])}'s courtyard`),
    attr = kidOf(f, 'attr') || []; // parts the source keeps off its BOM and placement files (edge pads, test points)
  const part = {
    ref,
    footprint: f[1],
    value: props.Value,
    mpn: props.MPN ?? props['Manufacturer Part Number'],
    lcsc: props.LCSC,
    x: stand.x,
    y: stand.y,
    rotation: turnOf(stand.bottom ? -stand.deg : stand.deg),
    layer: stand.bottom ? 'bottom' : 'top',
    pads,
    ...(courtyard ? { courtyard } : {}),
    ...modelOf(f),
    ...(attr.includes('exclude_from_bom') ? { bom: false } : {}),
    ...(attr.includes('exclude_from_pos_files') ? { place: false } : {}),
    ...(own.length ? { holes: own.map(({ at, ...h }) => h) } : {}),
  };
  return { edges, part, holes: [], gaps };
}

// The board's outline from the pieces on Edge.Cuts: its size, to() (a point taken into the circuit's frame: centred, y
// up), and the closed loops, the biggest outside (counter-clockwise), the rest cut-outs; with an open edge there is no
// outline, only the bounds
function outlineOf(pieces, text) {
  const all = pieces.flatMap((p) => [p.a, p.b]);
  if (!all.length) notKicad('no board outline: nothing is drawn on Edge.Cuts', text);
  const xs = all.map((p) => p.x),
    ys = all.map((p) => p.y),
    cx = (Math.min(...xs) + Math.max(...xs)) / 2,
    cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const to = (p) => ({ x: r4(p.x - cx), y: r4(cy - p.y) });
  const [outline = null, ...cutouts] = (loops(pieces) ?? [])
    .map((l) => l.map(to))
    .map((l) => (area(l) < 0 ? l.reverse() : l))
    .sort((a, b) => area(b) - area(a));
  const width = r4(Math.max(...xs) - Math.min(...xs)),
    height = r4(Math.max(...ys) - Math.min(...ys));
  return { to, width, height, outline, cutouts };
}

// The nets that join two pads or more: { name: ['U1.3', 'C4.1'] }
function netsOf(parts) {
  const nets = {};
  for (const p of parts) for (const q of p.pads) if (q.net) (nets[q.net] ||= new Set()).add(`${p.ref}.${q.pin}`);
  return Object.fromEntries(
    Object.entries(nets)
      .filter(([, s]) => s.size > 1)
      .map(([k, s]) => [k, [...s]]),
  );
}

// The nets the source fills in zones, and the layers it fills them on: { GND: ['In1.Cu', 'B.Cu'] }
function planesOf(root) {
  const planes = {};
  for (const z of kidsOf(root, 'zone')) {
    const net = kidOf(z, 'net_name')?.[1],
      on = [...(kidOf(z, 'layers')?.slice(1) || []), ...(kidOf(z, 'layer') ? [kidOf(z, 'layer')[1]] : [])];
    if (net) planes[net] = [...new Set([...(planes[net] || []), ...on])];
  }
  return planes;
}

/**
 * A KiCad board (.kicad_pcb text, KiCad 6 or later) as a circuit, in mm, y up, centred on the outline's bounds:
 * { layers, width, height, outline, parts, nets, planes, holes, source }. Each part keeps its place on the source
 * board ({ ref, footprint, value, mpn, lcsc, x, y, rotation, layer }) and its pads in its own frame, as seen from
 * the side it's on ({ pin, x, y, w, h, angle, smd, shape, net } and, for holes, hole, hole_offset, castellated; bare
 * copper, KiCad's connect pads, with paste: false, and other_side: true where it is on the other side), and its
 * unplated holes (holes: [{ x, y, d }], a socket's locating pegs; an unplated slot has its own sizes in slot: [w, h],
 * its turn in the part's frame, and d, its longer side). Its courtyard, where it draws one ({ w, h, x, y }: the box round it, x and
 * y its middle in the part's frame, left out where that is the part's own). The board's own holes (a mounting
 * hole) are in holes.
 * nets: { name: ['U1.3', 'C4.1'] }, part and pad, for nets joining two pads or more. planes: nets the source fills on
 * whole layers ({ GND: ['In1.Cu', 'B.Cu'] }). routing: the source's own tracks and vias (for keeping its layout of an
 * area: moveGroup with keep). notes: what of the pads is left out or read otherwise, in words, where anything is
 * (clone says them). source: what the file says beyond the circuit (counts, its commonest via and clearance).
 * Text of more than 64 MB is refused, with that limit said: a large board is a few MB. So is text that holds more than
 * 4 million bracketed lists (a large board has a few hundred thousand).
 * @param {string} text @returns {object}
 */
export function fromKicadPcb(text) {
  isText(text, 'the KiCad board');
  const root = sexpr(text);
  if (root?.[0] !== 'kicad_pcb') notKicad('not a KiCad board: a .kicad_pcb starts with (kicad_pcb', text);
  if (!kidOf(root, 'footprint'))
    notKicad(
      'no footprints in this board: KiCad 6 or later is needed (older files call them "module": open and save it in KiCad 6+)',
      text,
    );
  const copper = need(root, 'the KiCad board: it', '(layers ...)')
    .slice(1)
    .filter((l) => l[2] === 'signal')
    .map((l) => l[1]);
  const footprints = kidsOf(root, 'footprint').map(footprintOf),
    edges = [...boardEdges(root), ...footprints.flatMap((f) => f.edges)],
    { to, width, height, outline, cutouts } = outlineOf(edges, text);
  const notes = gapNotes(footprints.flatMap((f) => f.gaps));
  const parts = footprints.flatMap((f) => (f.part ? [{ ...f.part, ...to(f.part) }] : [])),
    holes = footprints.flatMap((f) => f.holes.map((h) => ({ ...h, ...to(h) })));
  return {
    layers: copper.length,
    copper,
    width,
    height,
    thickness: num(kidOf(kidOf(root, 'general') || [], 'thickness')?.[1]) || null,
    outline,
    cutouts,
    parts,
    nets: netsOf(parts),
    planes: planesOf(root),
    holes,
    routing: sourceCopper(root, to),
    ...(notes.length ? { notes } : {}),
    source: {
      generator: kidOf(root, 'generator')?.[1],
      version: kidOf(root, 'version')?.[1],
      tracks: kidsOf(root, 'segment').length + kidsOf(root, 'arc').length,
      vias: kidsOf(root, 'via').length,
      ...commonest(root),
    },
  };
}
