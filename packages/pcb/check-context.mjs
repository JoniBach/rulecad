// The context the board checks read (boardContext), measured from the board once, and what it takes from a clone's
// source: its own design-rule errors and its tracks by the edge, which the checks then say rather than fail.
import { copperShape, copperSized, designRules, holeShape, reachPast, toEdge, within } from './board-shape.mjs';
import { leastDrill, smtBounds } from './board-basics.mjs';
import { onBoard } from './placement.mjs';
import { partModels } from './models.mjs';
import {
  POUR,
  circuitGiven,
  circuitWith,
  func,
  given,
  listOf,
  mapOf,
  maybe,
  named,
  num,
  object,
  optionsGiven,
  sourceGiven,
} from './given.mjs';
import { toSegment } from './geometry.mjs';

/**
 * A source board's nearest track to its edge, copper to edge (mm): what its own layout allows there
 */
export function sourceEdgeGap(circuit) {
  given('sourceEdgeGap', 'circuit', circuit, circuitWith({}));
  const edges = [circuit.outline, ...(circuit.cutouts || [])]
    .filter((o) => o?.length)
    .flatMap((o) => o.map((p, i) => [p, o[(i + 1) % o.length]]));
  const ps = toSegment;
  const gaps = (circuit.routing?.tracks || []).map(
    (g) =>
      Math.min(...edges.map(([a, b]) => Math.min(ps(g.a, a, b), ps(g.b, a, b), ps(a, g.a, g.b), ps(b, g.a, g.b)))) -
      g.width / 2,
  );
  return gaps.length && edges.length ? Math.min(...gaps) : null;
}

/**
 * The rules KiCad checks a board by: its own clearance, and a clone's pads by the edge where the source has them.
 * @param {object[]} json @param {{ message?: string }[]} inherited the design-rule errors already said to be the
 *   source's @param {number} [annular] the fab's least ring round a plated hole, where the caller has the fab's figures
 * @returns {{ clearance?: number, edgeExempt: { ref: string, edge: number }[], annular?: number }}
 */
export function kicadRules(json, inherited, annular) {
  const edgeExempt = [...new Set(inherited.map((e) => e.message?.match(/^SMT pad (\w+)\./)?.[1]).filter(Boolean))].map(
    (ref) => ({ ref, edge: 0 }),
  );
  return { clearance: json.find((e) => e.type === 'pcb_board')?.min_trace_to_pad_edge_clearance, edgeExempt, annular };
}
/**
 * A test for a KiCad finding that is the source's own: a kept track by the edge no nearer than the source's nearest
 * (KiCad's place is 100 mm in, y down), or two parts whose courtyards overlap as they do there.
 * @param {object[]} json @param {{ circuit?: any } | undefined} source a clone's source
 * @returns {(finding: { type: string, description: string, items: any[] }) => boolean}
 */
export function kicadAsSource(json, source) {
  const srcEdge = source?.circuit ? sourceEdgeGap(source.circuit) : null,
    together = source?.circuit ? asSource(json, source.circuit)?.together : null;
  const keptSegs = json
    .filter((e) => e.type === 'pcb_trace' && e.rulecad_kept)
    .flatMap((t) => t.route.slice(1).map((q, i) => [t.route[i], q]));
  const onKept = (pos) => keptSegs.some(([a, b]) => toSegment({ x: pos.x - 100, y: 100 - pos.y }, a, b) < 0.02);
  return (x) => {
    if (x.type === 'courtyards_overlap')
      return !!together?.(x.items.map((i) => i.description?.match(/^Footprint (.+)$/)?.[1]));
    return (
      x.type === 'copper_edge_clearance' &&
      srcEdge != null &&
      x.items.some((i) => /^Track /.test(i.description) && onKept(i.pos)) &&
      Number(x.description.match(/actual ([\d.]+) mm/)?.[1]) >= srcEdge - 1e-3
    );
  };
}
// The design-rule errors a clone has where its source has them, for kicadRules
export async function sourceErrors(json, source) {
  if (!source?.circuit) return [];
  const same = asSource(json, source.circuit, source.arranged?.kept);
  return (await designRules(structuredClone(json))).filter((e) => same(e));
}

// ---------- the context the board checks read ----------
// Where one check leaves something to another, the context carries it by name: the half holes (halves) and the parts
// that reach past the edge as a clone's source has them (reaching) are on the edge by design, and every check that
// tests the edge leaves them out; the design-rule errors the source has too (drc.inherited, and KiCad's in kicad())
// are said, not failed, by asTheSource; the holes through the edge (edgeHoles) are said by makeable, and shapedBoard
// says it leaves them to it.

/**
 * What the board checks read: the board and its values, and what is measured from it once. A check reads it and
 * changes nothing in it.
 * @typedef {object} BoardContext
 * @property {object[]} json the board's circuit JSON
 * @property {object} jlcpcb the fab's limits (the design's values' jlcpcb)
 * @property {object} [matrix] the keys' matrix or direct wiring
 * @property {{ circuit: object, arranged?: object }} [source] a clone's source
 * @property {object} board the board (its pcb_board)
 * @property {object[]} traces its tracks (pcb_trace)
 * @property {object[]} castellated its castellated pads' half holes
 * @property {Set<string>} halves every plated hole of a castellated pin, by id: on the edge by design
 * @property {Set<string>} reaching the parts that reach past a shaped board's edge as the source has them, by id
 * @property {{ x: number, y: number }[]} edge the board's outline (a rectangular board's four corners)
 * @property {(e: object) => string} holeName a hole's name in words
 * @property {object[]} edgeHoles the holes (and round plated pads' copper) through the board's edge
 * @property {(via: object) => boolean} asSourceVia whether a via or plated hole is sized as the source's vias are
 * @property {{ unsized: object[], sized: object[] }} drilled the holes, vias and plated holes, without and with sizes
 * @property {{ found: object[], inherited: object[], unread: Error | null, unjudged?: { part: string, past: number }[] }} drc tscircuit's
 *   design-rule findings: those to judge (found), those the source has too (inherited), why its checks could not read
 *   the board, and the parts past the edge by their courtyard whose body was not held to it, with how far (unjudged)
 * @property {() => Promise<null | { failed: any } | { version: string, errors: object[], warnings: object[], inherited: object[] }>} kicad
 *   KiCad's design-rule check, run once when first asked: null when KiCad isn't installed, { failed } when it did not
 *   run; its errors the source has too are taken out into inherited
 */

// The design's values and the keys' matrix, as the checks read them
const LIMITS =
  'annular annular_min? via_annular? via_annular_min? npth_min? castellated_drill_min? castellated_gap_min? cheap_size drill_min gap_min silk_line silk_text track_min via_hole via_hole_track via_pad'
    .split(' ')
    .map((k) => (k.endsWith('?') ? [k.slice(0, -1), maybe(num)] : [k, num]));
const VALUES = object(
  { jlcpcb: object(Object.fromEntries(LIMITS), "the fab's limits, a rule set's figures") },
  "the design's values, { jlcpcb }",
);
const WIRED = mapOf(maybe(named), 'the GPIO by name');
const KEYS = listOf(object({ row: named, col: named }, 'a key, { row, col }'), 'a list of the keys');
const MATRIX = {
  ...object({}, "the keys' matrix, { keys, rows, cols }, or { direct }"),
  fields: (m) => (m.direct ? { direct: WIRED } : { keys: KEYS, rows: WIRED, cols: WIRED }),
};
/**
 * The context the board checks read (see BoardContext), for running a check alone.
 * @param {object[]} json @param {{ jlcpcb: object }} v @param {object} [matrix]
 * @param {{ circuit: object, arranged?: object }} [source]
 * @param {{ kicadDrc?: (json: object[], rules: object) => Promise<any> }} [options] kicadDrc: KiCad's check in place
 *   of kicad.mjs's (a test's, to run without KiCad)
 * @returns {Promise<BoardContext>}
 */
export async function boardContext(json, v, matrix, source, o = {}) {
  const what = 'checks';
  circuitGiven(what, json);
  json.forEach((e, i) => e.type === 'pcb_copper_pour' && given(what, `json[${i}]`, e, POUR));
  given(what, 'v', v, VALUES);
  given(what, 'matrix', matrix, maybe(MATRIX));
  sourceGiven(what, source);
  optionsGiven(what, o, { kicadDrc: maybe(func) });
  const { kicadDrc } = o;
  const board = json.find((e) => e.type === 'pcb_board');
  // Castellated pads sit on the edge by design: half holes the fab cuts through. They're checked against its rules for
  // them (castellatedHoles), with the other pads of their pins: a header pad beside a half hole runs into it, as on a Pico
  const castellated = json.filter((e) => e.type === 'pcb_plated_hole' && e.port_hints?.includes('castellated'));
  const pinOf = (e) => `${e.pcb_component_id}:${e.port_hints?.[1]}`,
    edgePins = new Set(castellated.map(pinOf));
  const halves = new Set(
    json.filter((e) => e.type === 'pcb_plated_hole' && edgePins.has(pinOf(e))).map((e) => e.pcb_plated_hole_id),
  );
  // A clone's pads as close to the edge as the source has them, and parts that reach past it as they do there, are the
  // source's design (a mid-mount socket in its notch): said, not failed. Anything else near the edge fails as usual
  const same = source?.circuit ? asSource(json, source.circuit, source.arranged?.kept) : null;
  const drc = await designRuleErrors(json, source, board, halves, same);
  const edge =
    board.outline ||
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([sx, sy]) => ({ x: board.center.x + (sx * board.width) / 2, y: board.center.y + (sy * board.height) / 2 }));
  const reaching = same && board.outline ? same.reaching : new Set(); // (on a shaped board only, as before: a rectangle has no notch to reach into)
  const holeName = holeNamer(json);
  // A clone's vias as its source has them are the source's design: said, not failed
  const srcVia = source?.circuit?.via,
    asSourceVia = (e) =>
      !!srcVia && Math.abs(e.hole_diameter - srcVia.hole) < 1e-6 && Math.abs(e.outer_diameter - srcVia.pad) < 1e-6;
  let kicad = null;
  return {
    json,
    jlcpcb: v.jlcpcb,
    matrix,
    source,
    board,
    traces: json.filter((e) => e.type === 'pcb_trace'),
    castellated,
    halves,
    reaching,
    edge,
    holeName,
    edgeHoles: holesThroughEdge(json, edge, halves, reaching),
    asSourceVia,
    drilled: drilledHoles(json),
    drc,
    kicad: () => (kicad ??= kicadOpinion(json, source, drc.inherited, kicadDrc, v.jlcpcb.annular_min)),
  };
}

// tscircuit's design-rule errors and warnings, sorted: a part past the edge is judged by its pads, holes and body, not
// its courtyard (partsPastEdge); those the checks here judge in their place (a part's box past a
// curved edge when its pads are inside, a castellated pin's pads, a plane's connections, which planeChecks checks pad
// by pad) are left out; those a clone's source has too (same, keptByEdge) are inherited, said and not failed.
// (tscircuit's checks throw on what they can't read, such as a hole with no size: unread, said as a failure, and the
// checks after still run, so that the fault is named)
async function designRuleErrors(json, source, board, halves, same) {
  const { checkPcbComponentsOutOfBoard } = await import('@tscircuit/checks');
  // On a shaped board, a part's box can reach past a curved edge when its copper doesn't (a ring on a round disc): that
  // part is checked pad by pad against the outline instead (shapedBoard)
  const padsOf = (id) =>
    json.filter(
      (e) =>
        e.pcb_component_id === id &&
        ['pcb_smtpad', 'pcb_plated_hole'].includes(e.type) &&
        !halves.has(e.pcb_plated_hole_id),
    );
  const fits = (id) =>
    !!board.outline && padsOf(id).every((e) => (e.points || [e]).every((q) => within(board.outline, q.x, q.y)));
  const onEdge = (e) => {
    const t = JSON.stringify(e);
    return [...halves].some((id) => new RegExp(`${id}(?!\\d)`).test(t));
  };
  const keptByEdge = keptTrackByEdge(json, source),
    planeNames = new Set(json.filter((e) => e.type === 'source_net').map((e) => e.name));
  let unread = null,
    unjudged = [];
  const cloned = new Set((source?.circuit?.parts ?? []).map((p) => String(p.ref)));
  const all = await designRules(json)
    .then((said) => {
      const edge = partsPastEdge(json, said, checkPcbComponentsOutOfBoard, !!board.outline, fits, cloned);
      unjudged = edge.unjudged;
      return edge.errors;
    })
    .catch((e) => {
      unread = e;
      return [];
    });
  const judged = all.filter(
    (e) => !(e.type === 'pcb_component_outside_board_error' && fits(e.pcb_component_id)) && !onEdge(e),
  );
  const isInherited = (e) => !!(same?.(e) || keptByEdge(e)),
    inherited = judged.filter(isInherited);
  const found = judged
    .filter((e) => !isInherited(e))
    .filter((e) => !planeNames.has(e.message?.match(/is not connected to net \[(.+)\] by a PCB trace/)?.[1])); // planes join these: checked by planeChecks, pad by pad
  return { found, inherited, unread, unjudged };
}

// tscircuit's errors with its parts past the edge judged afresh. It takes a part's courtyard for the part, and a
// courtyard is the room kept round it: an edge connector's is the socket's, and passes the edge by design. So the
// parts are asked for again (outOfBoard: tscircuit's own check), each by its pads, its holes and its body in place of
// its courtyard. The body is the one the part gives (rulecad_body), or, where it gives none and its courtyard passes
// the edge, its 3D model: that can fail a part but never clear it, as a model may be of a piece of it (its pins).
// A clone's part (cloned) isn't held by its model: that may pass the edge as the source has it, as a socket's mouth does.
// On a board with an outline (shaped) no body fails a part, as before: its pads are held to the outline one by one,
// and fits says which parts' are inside.
// -> { errors, unjudged: [{ part, past }] }: the parts left with no error whose courtyard passes the edge (or, on a
// board with an outline, whose body does) and whose body was not held to it, with how far they pass it in mm, the
// farthest first
function partsPastEdge(json, said, outOfBoard, shaped, fits, cloned) {
  const isPast = (e) => e.type === 'pcb_component_outside_board_error',
    byPart = (list) => new Map(list.map((e) => [e.pcb_component_id, e])),
    before = byPart(said.filter(isPast)),
    parts = json.filter((e) => e.type === 'pcb_component'),
    kept = new Set(json.filter((e) => COURTYARD.test(e.type)).map((e) => e.pcb_component_id));
  const nameOf = (c) =>
    json.find((e) => e.type === 'source_component' && e.source_component_id === c.source_component_id)?.name ??
    c.pcb_component_id;
  const model = (c) => {
    const id = c.pcb_component_id;
    return !shaped && before.has(id) && kept.has(id) && !cloned.has(String(nameOf(c))) ? modelBody(json, c) : null;
  };
  // (each body as a courtyard, which the check takes for the part)
  const bodies = parts.flatMap((c) => {
    const body = c.rulecad_body ?? model(c),
      id = c.pcb_component_id;
    if (!body) return [];
    return { type: 'pcb_courtyard_rect', pcb_courtyard_rect_id: `body_${id}`, pcb_component_id: id, layer: 'top', ...body }; // prettier-ignore
  });
  const bare = json.filter((e) => !COURTYARD.test(e.type)),
    now = outOfBoard(shaped ? bare : [...bare, ...bodies]),
    after = byPart(now),
    whole = shaped && bodies.length ? byPart(outOfBoard([...json, ...bodies])) : before; // the courtyards, and the bodies not held
  const far = (e) => Number(e?.message.match(/ by ([\d.]+)mm/)?.[1] ?? 0);
  return {
    // (each in the place it had, and any only its body puts past the edge after them)
    errors: [
      ...said.flatMap((e) => (isPast(e) ? (after.get(e.pcb_component_id) ?? []) : e)),
      ...now.filter((e) => !before.has(e.pcb_component_id)),
    ],
    unjudged: parts
      .filter((c) => {
        const id = c.pcb_component_id;
        if (after.has(id) && !fits(id)) return false; // (it fails)
        // (or the box round its pads passes a curved edge, and its courtyard or body no farther)
        if (after.has(id) && far(whole.get(id)) <= far(after.get(id))) return false;
        return whole.has(id) && (shaped || !c.rulecad_body);
      })
      .map((c) => ({ part: nameOf(c), past: far(whole.get(c.pcb_component_id)) }))
      .sort((a, b) => b.past - a.past),
  };
}
const COURTYARD = /^pcb_courtyard_/;
// The box round a part's 3D model on the board, or null: it has none, or one in a file, which isn't read here
function modelBody(json, component) {
  const cad = json.find(
    (e) => e.type === 'cad_component' && e.rulecad_model && e.source_component_id === component.source_component_id,
  );
  if (!cad) return null;
  const points = partModels([cad], { thickness: 0 }).flat();
  if (!points.length) return null;
  const [x0, x1, y0, y1] = points.reduce(
    ([a, b, c, d], [x, y]) => [Math.min(a, x), Math.max(b, x), Math.min(c, y), Math.max(d, y)],
    [Infinity, -Infinity, Infinity, -Infinity],
  );
  return { center: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, width: x1 - x0, height: y1 - y0 };
}

// A clone's own kept tracks as near the edge as the source's own come (its tracks by its USB-C notch): the source's
// nearest track to its edge, copper to edge, measured on the source -> a test for a design-rule error
function keptTrackByEdge(json, source) {
  const srcEdge = source?.circuit ? sourceEdgeGap(source.circuit) : null,
    keptIds = new Set(json.filter((e) => e.type === 'pcb_trace' && e.rulecad_kept).map((e) => e.pcb_trace_id));
  return (e) => {
    const m = e.message?.match(/^Trace too close to board edge \(([\d.]+)mm/),
      id = JSON.stringify(e).match(/pcb_trace_\d+/)?.[0];
    if (!m || srcEdge == null || !keptIds.has(id)) return false;
    const t = json.find((x) => x.pcb_trace_id === id),
      w = Math.max(...t.route.map((q) => q.width ?? 0));
    return Number(m[1]) - w / 2 >= srcEdge - 1e-3;
  };
}

// A hole's name in words: a part's pin's hole, a part's hole, or a mounting hole by its number
function holeNamer(json) {
  const refOf = new Map(
    json
      .filter((e) => e.type === 'pcb_component')
      .map((e) => [
        e.pcb_component_id,
        json.find((c) => c.type === 'source_component' && c.source_component_id === e.source_component_id)?.name,
      ]),
  );
  const boardHoles = json.filter((e) => e.type === 'pcb_hole' && !e.pcb_component_id);
  return (e) =>
    e.type === 'pcb_plated_hole'
      ? `${refOf.get(e.pcb_component_id) ?? 'a part'}.${e.port_hints?.[1] ?? 'pin'}'s hole`
      : e.pcb_component_id
        ? `${refOf.get(e.pcb_component_id) ?? 'a part'}'s hole`
        : `mounting hole ${boardHoles.indexOf(e) + 1}`;
}

// A hole through the edge: every hole, and the copper round a round plated one, tested by its whole shape against the
// board's outline (a rectangular board's is its four corners), so a shaped board and a rectangular one are held to one
// test: a round hole as a circle, a slot as its two end circles and the band between them, turned as it is, a square
// or rectangular hole by its corners (holeShape, reachPast). Half holes and parts that reach past the edge as a
// clone's source has them are on the edge by design (halves, reaching)
function holesThroughEdge(json, edge, halves, reaching) {
  return json
    .filter(
      (e) =>
        (e.type === 'pcb_hole' || e.type === 'pcb_plated_hole') &&
        !halves.has(e.pcb_plated_hole_id) &&
        !reaching.has(e.pcb_component_id),
    )
    .map((e) => {
      const copper = e.shape === 'circle' && e.outer_diameter != null,
        s = copper ? { ...copperShape(e), kind: 'circle', w: e.outer_diameter } : holeShape(e);
      // outside: every part of it beyond the edge (each point of its core at least its radius out)
      const outside = s.pts.every((q) => !within(edge, q.x, q.y) && toEdge(edge, q.x, q.y) >= s.r - 1e-6);
      return {
        e,
        s,
        x: e.x + (copper ? 0 : (e.hole_offset_x ?? 0)),
        y: e.y + (copper ? 0 : (e.hole_offset_y ?? 0)),
        copper,
        outside,
        past: reachPast(edge, s), // how far it reaches beyond the edge
      };
    })
    .filter((h) => h.past > 1e-6);
}

// The holes, vias and plated holes, split: those with no size for their drill (or a via's or plated hole's for its
// pad), which can't be drilled as drawn (their missing size used to make the smallest drill NaN, which passed), and
// the rest. Each hole by its narrowest drill (leastDrill): a slot 4 mm long and 0.1 mm wide is a 0.1 mm drill, whichever
// way it lies (taking its width along x passed a slot the fab can't drill)
function drilledHoles(json) {
  const drilled = json.filter((e) => e.type === 'pcb_hole' || e.type === 'pcb_plated_hole' || e.type === 'pcb_via'),
    unsized = drilled.filter((e) => !(leastDrill(e) > 0) || (e.type !== 'pcb_hole' && !copperSized(e)));
  return { unsized, sized: drilled.filter((e) => !unsized.includes(e)) };
}

// KiCad's own design-rule check, when KiCad is installed: the board as KiCad reads it, its planes poured by KiCad. A
// clone's pads by the edge where the source has them are allowed there (kicadRules, from the inherited design-rule
// errors), and its kept tracks as near the edge as the source's, and its parts' courtyards that overlap there too, are
// taken out of the errors into inherited
async function kicadOpinion(json, source, inherited, kicadDrc, annular) {
  const run = kicadDrc ?? (await import('./kicad.mjs')).kicadDrc;
  const kicad = await (async () => run(json, kicadRules(json, inherited, annular)))().catch((e) => ({ failed: e }));
  if (!kicad || kicad.failed) return kicad;
  const asSrc = kicadAsSource(json, source);
  return {
    ...kicad,
    errors: kicad.errors.filter((x) => !asSrc(x)),
    inherited: kicad.errors.filter(asSrc).map((x) => ({ message: `KiCad: ${x.description}` })),
  };
}

// A clone's findings that the source has too: a pad whose centre is as far from the edge as on the source (to 0.02 mm),
// a part that reaches past the outline there too, a part or a hole in another's courtyard, where the two stand to each
// other as they do there, and the source's own vias, kept, where they touch its pads. Returns a test for a
// design-rule error, with .reaching: the board's components that reach past it as on the source, and .together: whether
// two parts, by name, stand to each other as on the source.
function asSource(json, circuit, kept) {
  const src = new Map(),
    past = new Set(),
    so = circuit.outline;
  if (!so) return null;
  for (const p of circuit.parts) {
    for (const q of onBoard(p)) {
      src.set(`${p.ref}.pin${q.pin}`, toEdge(so, q.bx, q.by));
      if (!within(so, q.bx, q.by)) past.add(p.ref);
    }
    for (const h of onBoard({ ...p, pads: p.holes || [] })) if (!within(so, h.bx, h.by)) past.add(p.ref); // its unplated holes too
  }
  const b = json.find((e) => e.type === 'pcb_board'),
    bo = b.outline;
  const comp = new Map(
    json
      .filter((e) => e.type === 'pcb_component')
      .map((e) => [
        e.pcb_component_id,
        json.find((c) => c.source_component_id === e.source_component_id && c.type === 'source_component')?.name,
      ]),
  );
  const reaching = new Set([...comp].filter(([, n]) => past.has(n)).map(([id]) => id));
  const sp = new Map(json.filter((e) => e.type === 'source_port').map((e) => [e.source_port_id, e]));
  const ports = new Map(json.filter((e) => e.type === 'pcb_port').map((e) => [e.pcb_port_id, e])),
    pinOf = (e) => {
      const port = ports.get(e.pcb_port_id);
      return { pin: sp.get(port?.source_port_id)?.name, x: port?.x, y: port?.y };
    };
  const at = new Map();
  for (const e of json.filter((x) => (x.type === 'pcb_smtpad' || x.type === 'pcb_plated_hole') && x.pcb_port_id)) {
    const name = `${comp.get(e.pcb_component_id)}.${pinOf(e).pin}`;
    const c = e.type === 'pcb_smtpad' ? smtBounds(e) : e;
    if (!at.has(name)) at.set(name, c);
  }
  const together = asTogether(json, circuit, comp, pinOf);
  const test = (e) => {
    if (roomOnly(e)) {
      const names = [...new Set(e.pcb_component_ids ?? [])].map((id) => comp.get(id)),
        hole = names.length === 1 && json.find((h) => h.type === 'pcb_hole' && h.pcb_hole_id === e.pcb_hole_ids?.[0]);
      return together(names, hole || null);
    }
    const m = e.message?.match(/^(?:SMT pad|Plated hole) (\S+) violates copper-to-board-edge/);
    if (m) {
      const c = at.get(m[1]),
        d = src.get(m[1]);
      return c != null && d != null && bo && Math.abs(toEdge(bo, c.x, c.y) - d) <= 0.02;
    }
    const k = e.message?.match(/^Component (\S+) extends outside board/);
    if (k) return past.has(k[1]);
    const v = e.message?.match(/^Via hole at \(([-\d.]+)mm, ([-\d.]+)mm\)/); // the source's own via, kept where it was
    return !!(v && kept?.vias.some((q) => Math.abs(q.x - Number(v[1])) < 0.01 && Math.abs(q.y - Number(v[2])) < 0.01));
  };
  test.reaching = reaching;
  test.together = together;
  return test;
}

// Is an error a courtyard's alone: two overlap, or a hole is in one, and nothing else is wrong between the two parts?
// (tscircuit says all that is wrong between two parts as one error, with each in related_errors)
const roomOnly = (e) =>
  e.related_errors?.length
    ? e.related_errors.every(roomOnly)
    : e.type === 'pcb_courtyard_overlap_error' ||
      (e.type === 'pcb_footprint_overlap_error' && /\bpcb_courtyard_/.test(e.message ?? ''));

// Whether two of a clone's parts, by name, or one of them and a hole of the board's own, stand to each other as on its
// source, however the two were moved and turned together. The one turn and move that lay a courtyard on its place there
// must lay all of both there too, to 0.02 mm: each on its own side, every courtyard, pad and hole, and the same sizes.
// What can't be told, as with two parts of one name, is not as the source has it. pinOf: the pin a pad here is on
function asTogether(json, circuit, comp, pinOf) {
  const near = (a, b) => Math.abs(a - b) <= 0.02,
    across = (e) => Math.max(e.hole_diameter ?? 0, e.hole_width ?? 0, e.hole_height ?? 0), // (a slot: its length)
    at = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) <= 0.02;
  // each corner of a box { x, y, w, h, turn }, and how far a pad's copper reaches each way in that box's own frame
  const cornersOf = (box) => {
    const lay = laying({ x: 0, y: 0 }, box, box.turn);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => lay({ x: (i * box.w) / 2, y: (k * box.h) / 2 })); // prettier-ignore
  };
  const fills = ({ pts, r }, box, lay) => {
    const own = laying(box, { x: 0, y: 0 }, -box.turn),
      reach = pts.map((q) => own(lay(q)));
    return [reach.map((q) => q.x), reach.map((q) => q.y)].every(
      (l, i) => near(Math.max(...l) + r, [box.w, box.h][i] / 2) && near(Math.min(...l) - r, -[box.w, box.h][i] / 2),
    );
  };
  // a part, by a name only it has here and there: its courtyard, { here, there }, and whether a turn and move lay it on
  // its place on the source; null where the two are not the same part
  const partOf = (name) => {
    const ids = [...comp].filter(([, n]) => String(n) === String(name)).map(([id]) => id),
      same = circuit.parts.filter((q) => String(q.ref) === String(name));
    if (ids.length !== 1 || same.length !== 1) return null;
    const [p] = same,
      own = json.filter((e) => e.pcb_component_id === ids[0]),
      side = own.find((e) => e.type === 'pcb_component').layer;
    const turned = (deg) => (p.layer === 'bottom' ? -1 : 1) * (p.rotation + deg),
      placed = (list) => onBoard({ ...p, pads: list }).map((q) => ({ ...q, x: q.bx, y: q.by }));
    const drawn = {
      rooms: own.filter((e) => COURTYARD.test(e.type)),
      pads: own.filter((e) => e.type === 'pcb_smtpad' || e.type === 'pcb_plated_hole'),
      holes: own.filter((e) => e.type === 'pcb_hole'),
    };
    const source = {
      rooms: p.courtyard ? placed([{ x: 0, y: 0, ...p.courtyard }]) : [],
      pads: placed(p.pads),
      holes: placed(p.holes ?? []),
    };
    if ((side ?? 'top') !== (p.layer ?? 'top') || Object.keys(source).some((k) => drawn[k].length !== source[k].length))
      return null;
    const [room] = drawn.rooms.map((e) => ({ ...e.center, w: e.width, h: e.height, turn: e.ccw_rotation ?? 0 })),
      [was] = source.rooms.map((q) => ({ ...q, turn: turned(q.turn ?? 0) }));
    const pads = drawn.pads.map((e) => ({ ...pinOf(e), plated: e.type === 'pcb_plated_hole' && copperShape(e) }));
    // (a surface pad is in nobody's way in a courtyard, so its place is enough; a half hole is drawn round)
    const boxOf = ({ x, y, w, h, angle, castellated }) =>
      castellated ? { x, y, w: Math.min(w, h), h: Math.min(w, h), turn: 0 } : { x, y, w, h, turn: turned(angle ?? 0) };
    const lies = (lay) =>
      (!room || cornersOf(room).every((c) => cornersOf(was).some((q) => at(lay(c), q)))) &&
      pads.every((e) =>
        source.pads.some((q) => e.pin === `pin${q.pin}` && (e.plated ? fills(e.plated, boxOf(q), lay) : at(lay(e), q))),
      ) &&
      drawn.holes.every((e) => source.holes.some((q) => at(lay(e), q) && near(across(e), q.d)));
    return { room: room && { here: room, there: was }, lies };
  };
  return (names, hole = null) => {
    if (names.length !== (hole ? 1 : 2) || names.some((n) => n == null)) return false;
    const parts = names.map(partOf),
      room = parts.find((p) => p?.room)?.room;
    if (!room || parts.includes(null)) return false;
    // (a courtyard is the same box after half a turn, and a square one after a quarter: the pads tell which it is)
    return [0, 90, 180, 270].some((quarter) => {
      const lay = laying(room.here, room.there, room.there.turn - room.here.turn + quarter);
      if (!parts.every((p) => p.lies(lay))) return false;
      return !hole || (circuit.holes ?? []).some((h) => at(lay(hole), h) && near(across(hole), h.d));
    });
  };
}
// A turn by deg that lays the point from on the point to, for any other point
function laying(from, to, deg) {
  const t = (deg * Math.PI) / 180,
    [c, s] = [Math.cos(t), Math.sin(t)];
  return ({ x, y }) => ({
    x: to.x + c * (x - from.x) - s * (y - from.y),
    y: to.y + s * (x - from.x) + c * (y - from.y),
  });
}
