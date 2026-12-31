// Moving a clone's parts: their pads on the board, footprints and pins changed, labels cleared, placement rules learnt
// from the source and kept by arrange and moveGroup (with the copper that moves with them), and the placement checks.
import { r4, toSegment, turnOf, unionFind } from './geometry.mjs';
import { slideClear } from './kept.mjs';
import { finding, measured, mm } from './board-finding.mjs';
import {
  PLACEMENT,
  ROUTING,
  above0,
  circuitWith,
  given,
  listOf,
  mapOf,
  leftOut,
  maybe,
  named,
  num,
  object,
  optionsGiven,
} from './given.mjs';
import { pointOrPoints, refuse, shown, text, word } from './given.mjs';

/**
 * A part's pads on the board (the circuit's frame), as render places them: turned, and mirrored in x on the back
 */
export function padsOnBoard(part) {
  given('padsOnBoard', 'part', part, PLACED);
  return onBoard(part);
}
// What padsOnBoard reads of a part
const PLACED = object(
  { x: num, y: num, rotation: num, pads: listOf(object({ x: num, y: num }, 'a pad, { x, y }'), 'a list of pads') },
  "a circuit's part",
);
/**
 * The same with nothing checked, for a part of a circuit that has been.
 * @param {{ x: number, y: number, rotation: number, layer?: string, pads: { x: number, y: number }[] }} part
 * @returns {{ x: number, y: number, bx: number, by: number }[]}
 */
export function onBoard(part) {
  const m = part.layer === 'bottom' ? -1 : 1,
    t = (part.rotation * Math.PI) / 180,
    c = Math.cos(t),
    s = Math.sin(t);
  return part.pads.map((q) => ({
    ...q,
    bx: r4(part.x + m * (c * q.x - s * q.y)),
    by: r4(part.y + (s * q.x + c * q.y)),
  }));
}

// A circuit's part by its name, refused where it has none of that name
function partOf(what, circuit, ref, all = 'parts') {
  given(what, 'circuit', circuit, circuitWith({ pad: 'pin', all }));
  return (
    circuit.parts.find((p) => p.ref === ref) ??
    refuse('pcb.name', `${what}: no part ${ref && typeof ref === 'object' ? shown(ref) : String(ref)} in the circuit`, {
      field: 'ref',
      got: ref,
    })
  );
}
// The pads given for a part: each with a pin and a place at least
const NEW_PADS = listOf(
  object(
    {
      pin: named,
      x: maybe(num),
      y: maybe(num),
      w: maybe(num),
      h: maybe(num),
      angle: maybe(num),
      joins: maybe(listOf(word)),
    },
    'a pad, { pin, x, y, ... }',
  ),
  'a list of pads',
);

/**
 * The circuit with one part on a new footprint: the same pins, so the same nets, with pads where you put them (each
 * { pin, x, y, w, h, angle, smd, hole, ... } as fromKicadPcb gives them, in the part's frame). Every pin the part had must
 * have a pad, and no other: its circuit can't change, only its shape. The old footprint's courtyard is left out. Returns
 * a new circuit.
 * @param {object} circuit @param {string} ref @param {object[]} pads
 */
export function withFootprint(circuit, ref, pads) {
  const part = partOf('withFootprint', circuit, ref);
  given('withFootprint', 'pads', pads, NEW_PADS);
  const had = new Map(part.pads.map((q) => [q.pin, q.net])),
    now = new Set(pads.map((q) => q.pin));
  const missing = [...had.keys()].filter((n) => !now.has(n)),
    extra = [...now].filter((n) => !had.has(n));
  if (missing.length || extra.length)
    refuse(
      'pcb.fit',
      `withFootprint: ${ref}'s new pads must have the same pins as before${missing.length ? `; missing ${missing.join(', ')}` : ''}${extra.length ? `; not on ${ref}: ${extra.join(', ')}` : ''}`,
      { field: 'pads', got: pads },
    );
  return {
    ...circuit,
    parts: circuit.parts.map((p) => {
      if (p.ref !== ref) return p;
      const { courtyard, ...rest } = p; // (the old footprint's)
      return {
        ...rest,
        footprint: `${p.footprint} (reshaped)`,
        pads: pads.map((q) => ({ angle: 0, smd: false, shape: 'circle', ...q, net: had.get(q.pin) })),
      };
    }),
  };
}

/**
 * New pins on a clone's part, declared: each pad { pin, net, ...pad } joins an existing net of the source (a reset line
 * from a test point to the edge), or with `joins: ['U3.13']` a new net to pins the source leaves unconnected (a spare
 * GPIO brought out). The circuit is then the source's plus these; `added` lists them, and sameCircuit (given them)
 * checks the rest is unchanged and names each one. @param {object} circuit @param {string} ref @param {object[]} pads
 */
export function addPins(circuit, ref, pads) {
  const part = partOf('addPins', circuit, ref, 'parts nets');
  given('addPins', 'pads', pads, NEW_PADS);
  const have = new Set(part.pads.map((q) => q.pin)),
    nets = { ...circuit.nets },
    added = [...(circuit.added || [])];
  for (const [i, q] of pads.entries()) {
    if (have.has(q.pin))
      refuse('pcb.fit', `addPins: ${ref} already has a pin ${q.pin}`, { field: `pads[${i}].pin`, got: q.pin });
    if (!q.joins && !(typeof q.net === 'string' && Object.hasOwn(nets, q.net)))
      refuse(
        'pcb.name',
        `addPins: no net ${q.net === undefined || typeof q.net === 'string' ? q.net : shown(q.net)} in the source (give joins: [...] for a new net)`,
        { field: `pads[${i}].net`, got: q.net },
      );
    given('addPins', `pads[${i}].net`, q.net, word);
    if (q.joins)
      for (const x of q.joins) {
        const owner = Object.entries(nets).find(([, n]) => n.includes(x));
        if (owner) refuse('pcb.fit', `addPins: ${x} is already on ${owner[0]}`, { field: `pads[${i}].joins`, got: x });
      }
    nets[q.net] = [...(nets[q.net] || q.joins), `${ref}.${q.pin}`];
    added.push({ pin: `${ref}.${q.pin}`, net: q.net, ...(q.joins ? { joins: q.joins } : {}) });
  }
  const extra = pads.map(({ joins, ...q }) => ({ angle: 0, smd: false, shape: 'circle', ...q }));
  return {
    ...circuit,
    nets,
    added,
    parts: circuit.parts.map((p) => (p.ref === ref ? { ...p, pads: [...p.pads, ...extra] } : p)),
  };
}

// The labels clearLabels moves: { text, x, y, size } each, and what a label points at (to: a point or a list of them)
const SILK = listOf(
  object(
    {
      text,
      x: num,
      y: num,
      size: num,
      rotation: maybe(num),
      to: maybe(pointOrPoints),
    },
    'a label, { text, x, y, size }',
  ),
  'a list of labels',
);
/**
 * Silkscreen labels moved clear of copper and of each other: each slides across its reading direction (a level label up
 * or down, a turned one left or right), a step at a time up to reach, to the nearest place clear of every pad by gap. A
 * label with nowhere clear stays put, marked clash: true. The fab trims silkscreen off copper, so a label on a pad loses
 * letters. A label with `to: { x, y }` (or a list of such, to choose from) points at it: it goes to the nearest place
 * to where it's asked for (within `near` mm) that is clear of pads, of surface-mount parts' bodies and of other labels,
 * inside `area` ({ minX, maxX, minY, maxY }), with a small triangle beside it pointing at the spot: for a pin with no
 * room for its label beside it.
 * o: { reach = 1.5, step = 0.1, gap = 0.15, char = 0.75 (a character's width over its height), area, near = 6 }.
 * @param {object[]} silk { text, x, y, size, rotation, to } @param {object} circuit
 * @param {{ reach?: number, step?: number, gap?: number, char?: number, area?: { minX: number, maxX: number, minY: number, maxY: number } | null, near?: number }} [o]
 */
export function clearLabels(silk, circuit, o = {}) {
  given('clearLabels', 'silk', silk, SILK);
  given(
    'clearLabels',
    'circuit',
    circuit,
    circuitWith({ part: 'x y rotation', pad: 'x y w h', all: 'parts', drills: true }),
  );
  optionsGiven('clearLabels', o, {
    ...Object.fromEntries(['reach', 'gap', 'char', 'near'].map((k) => [k, leftOut(num)])),
    step: leftOut(above0),
    area: maybe(object({ minX: num, maxX: num, minY: num, maxY: num }, 'a box, { minX, maxX, minY, maxY }')),
  });
  const { reach = 1.5, step = 0.1, gap = 0.15, char = 0.75, area = null, near = 6 } = o;
  const padBoxes = (p) =>
    onBoard(p).map((q) => {
      const t = turnOf(p.rotation + q.angle) % 180 === 90;
      return { x: q.bx, y: q.by, w: t ? q.h : q.w, h: t ? q.w : q.h };
    });
  const copper = circuit.parts.flatMap((p) => [
    ...padBoxes(p),
    ...onBoard({ ...p, pads: (p.holes || []).map((h) => ({ ...h, w: h.d, h: h.d, angle: 0 })) }).map((h) => ({
      x: h.bx,
      y: h.by,
      w: h.w,
      h: h.h,
    })),
  ]);
  // A surface-mount part's body spans its pads: a label with an arrow keeps off it (the part would hide it)
  const bodies = circuit.parts
    .filter((p) => p.pads.length > 1 && p.pads.every((q) => q.smd))
    .map((p) => {
      const b = padBoxes(p),
        x0 = Math.min(...b.map((q) => q.x - q.w / 2)),
        x1 = Math.max(...b.map((q) => q.x + q.w / 2)),
        y0 = Math.min(...b.map((q) => q.y - q.h / 2)),
        y1 = Math.max(...b.map((q) => q.y + q.h / 2));
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
    });
  return slideClear(silk, copper, { reach, step, gap, char, bodies, area, near });
}

/**
 * Placement rules learnt from the source: each small part (fewer than 4 pads: resistors, capacitors, LEDs) stays near
 * the pad of a bigger part (an anchor: a chip, a connector, a crystal) on its most particular net (the one joining the
 * fewest pins), the nearest such pad on the source board: a decoupling capacitor by its power pin, a crystal's capacitors by the crystal. Each rule:
 * { part, anchor, pin, net, source (mm, pad centre to pad centre on the source), max (mm) }. max allows a quarter more,
 * and at least 0.5 mm: edit it in the rule set to be stricter or freer. o.anchor: the fewest pads an anchor has (4).
 * @param {object} circuit @param {{ anchor?: number }} [o] @returns {object[]}
 */
export function learnPlacement(circuit, o = {}) {
  given('learnPlacement', 'circuit', circuit, circuitWith({ part: 'x y rotation', pad: 'x y', all: 'parts nets' }));
  optionsGiven('learnPlacement', o, { anchor: maybe(num) });
  const min = o.anchor ?? 4,
    anchors = circuit.parts.filter((p) => p.pads.length >= min),
    rules = [];
  const anchorPads = anchors.flatMap((a) =>
    onBoard(a)
      .filter((q) => q.net)
      .map((q) => ({ ...q, ref: a.ref })),
  );
  for (const p of circuit.parts.filter((x) => x.pads.length < min)) {
    let best = null; // on its most particular net (the fewest pins: a crystal's pin before GND), then the nearest pad
    for (const q of onBoard(p))
      for (const a of anchorPads) {
        if (!q.net || a.net !== q.net) continue;
        const d = Math.hypot(a.bx - q.bx, a.by - q.by),
          n = circuit.nets[q.net]?.length ?? Infinity;
        if (!best || n < best.n || (n === best.n && d < best.d)) best = { d, n, q, a };
      }
    if (best)
      rules.push({
        part: p.ref,
        anchor: best.a.ref,
        pin: best.a.pin,
        net: best.q.net,
        source: r4(best.d),
        max: r4(Math.max(best.d * 1.25, best.d + 0.5)),
      });
  }
  return rules;
}

const MOVE = object({ x: maybe(num), y: maybe(num), rotation: maybe(num) }, 'a move, { x, y, rotation }');
// The placement rules given, or the circuit's own, or those learnt from it
const rulesOf = (what, circuit, rules = circuit.placement || learnPlacement(circuit)) =>
  given(what, 'rules', rules, PLACEMENT);
/**
 * The circuit with some parts moved, each small part going with the anchor its placement rule names (turned with it,
 * kept the same way round): moves { U3: { x, y, rotation } } (any of the three; rotation in quarter turns from above).
 * Parts not moved, and not following a moved anchor, stay where the source put them. Returns a new circuit.
 * @param {object} circuit @param {Record<string, { x?: number, y?: number, rotation?: number }>} moves @param {object[]} [rules]
 */
export function arrange(circuit, moves, rules) {
  given('arrange', 'circuit', circuit, circuitWith({ part: 'x y rotation', all: 'parts' }));
  given('arrange', 'moves', moves, mapOf(MOVE, 'the parts to move by name, { U3: { x, y, rotation } }'));
  rules = rulesOf('arrange', circuit, rules);
  const byRef = new Map(circuit.parts.map((p) => [p.ref, p])),
    follow = new Map(rules.map((r) => [r.part, r.anchor]));
  for (const ref of Object.keys(moves))
    if (!byRef.has(ref))
      refuse('pcb.name', `arrange: no part ${ref} in the circuit`, { field: `moves.${ref}`, got: moves[ref] });
  const moved = (p) => {
    const to = moves[p.ref];
    if (to) {
      const dr = ((to.rotation ?? p.rotation) - p.rotation + 360) % 360;
      return { ...p, x: to.x ?? p.x, y: to.y ?? p.y, rotation: (to.rotation ?? p.rotation) % 360, dr };
    }
    const a = follow.has(p.ref) && !moves[p.ref] ? byRef.get(follow.get(p.ref)) : null,
      at = a && moves[a.ref];
    if (!at) return p;
    const turn = ((at.rotation ?? a.rotation) - a.rotation + 360) % 360,
      t = (turn * Math.PI) / 180,
      c = Math.cos(t),
      s = Math.sin(t);
    const dx = p.x - a.x,
      dy = p.y - a.y,
      own = p.layer === a.layer ? turn : -turn; // a part on the other side turns the other way, seen from its side
    return {
      ...p,
      x: r4((at.x ?? a.x) + c * dx - s * dy),
      y: r4((at.y ?? a.y) + s * dx + c * dy),
      rotation: turnOf(p.rotation + own),
    };
  };
  const parts = circuit.parts.map(moved).map(({ dr, ...p }) => p);
  const shifted = new Set(
    parts
      .filter(
        (p, i) => p.x !== circuit.parts[i].x || p.y !== circuit.parts[i].y || p.rotation !== circuit.parts[i].rotation,
      )
      .map((p) => p.ref),
  ); // a kept island to a part that moved apart is left to routing
  const kept = circuit.kept && {
    ...circuit.kept,
    islands: circuit.kept.islands.filter((k) => !k.pins.some((x) => shifted.has(x.split('.')[0]))),
  };
  if (kept) {
    kept.stubs = (kept.stubs || []).filter((b) => !shifted.has(b.pin.split('.')[0]));
    const ids = new Set([...kept.islands.map((k) => k.id), ...kept.stubs.map((b) => b.id)]);
    kept.tracks = kept.tracks.filter((g) => ids.has(g.island ?? g.stub));
    kept.vias = kept.vias.filter((v) => ids.has(v.island ?? v.stub));
  }
  return { ...circuit, ...(kept ? { kept } : {}), parts };
}

/**
 * The circuit with a group of parts moved as one block, every part keeping its place relative to the others: turned
 * about the origin by turn (quarter turns, counter-clockwise from above), then moved by dx, dy. For keeping a source's
 * proven layout of a whole area (a chip with all its small parts) while the board around it changes. With { keep: true }
 * the source's tracks and vias that join only these parts' pads come too (circuit.kept, which clone() hands the board):
 * that area's routing is the source's, proven, and only the connections leaving it are routed. Returns a new circuit.
 * @param {object} circuit @param {string[]} refs @param {{ turn?: number, dx?: number, dy?: number }} move @param {{ keep?: boolean }} [o]
 */
export function moveGroup(circuit, refs, move = {}, o = {}) {
  given('moveGroup', 'refs', refs, listOf(named, "a list of parts by name (['U3', 'C4'])"));
  given(
    'moveGroup',
    'move',
    move,
    object({ turn: leftOut(num), dx: leftOut(num), dy: leftOut(num) }, 'a move, { turn, dx, dy }'),
  );
  optionsGiven('moveGroup', o);
  const { turn = 0, dx = 0, dy = 0 } = move,
    { keep = false } = o;
  given(
    'moveGroup',
    'circuit',
    circuit,
    circuitWith({ part: 'x y rotation', pad: keep ? 'pin x y w h' : '', all: 'parts', kept: '' }),
  );
  const set = new Set(refs),
    missing = refs.filter((r) => !circuit.parts.some((p) => p.ref === r));
  if (missing.length)
    refuse('pcb.name', `moveGroup: no part ${missing.join(', ')} in the circuit`, { field: 'refs', got: missing[0] });
  if (turn % 90)
    refuse('pcb.input', `moveGroup: turn in quarter turns (0, 90, 180, 270), not ${turn}`, {
      field: 'move.turn',
      got: turn,
    });
  const t = (turn * Math.PI) / 180,
    c = Math.round(Math.cos(t)),
    s = Math.round(Math.sin(t));
  const at = ({ x, y }) => ({ x: r4(c * x - s * y + dx), y: r4(s * x + c * y + dy) });
  let kept = circuit.kept;
  if (keep) {
    // the source's copper wholly within the group, moved with it
    if (!circuit.routing)
      refuse('pcb.fit', "moveGroup: keep needs the source's tracks (circuit.routing, from fromKicadPcb)", {
        field: 'circuit.routing',
        got: circuit.routing,
      });
    given('moveGroup', 'circuit.routing', circuit.routing, ROUTING);
    const k = islands(circuit, set);
    kept = {
      tracks: [...(kept?.tracks || []), ...k.tracks.map((g) => ({ ...g, a: at(g.a), b: at(g.b) }))],
      vias: [...(kept?.vias || []), ...k.vias.map((v) => ({ ...v, ...at(v) }))],
      islands: [...(kept?.islands || []), ...k.islands],
      stubs: [...(kept?.stubs || []), ...k.stubs.map((b) => ({ ...b, end: { ...b.end, ...at(b.end) } }))],
    };
  }
  return {
    ...circuit,
    ...(kept ? { kept } : {}),
    parts: circuit.parts.map((p) =>
      !set.has(p.ref)
        ? p
        : {
            ...p,
            ...at(p),
            rotation: turnOf(p.rotation + (p.layer === 'bottom' ? -turn : turn)),
          },
    ),
  };
}

// The source's copper in islands: tracks and vias joined end to end, through a via, or by touching a pad of their net.
// Returns the islands that touch only pads of the given parts (at least one): { tracks, vias, islands: [{ id, net,
// pins, via }] }, each track and via carrying its island's id. Islands touching any other part, or no pad, are left.
function islands(circuit, refs) {
  const { tracks, vias } = circuit.routing,
    near = 0.01;
  const pads = circuit.parts.flatMap((p) =>
    onBoard(p).map((q) => {
      const turned = turnOf(p.rotation + q.angle) % 180 === 90;
      return {
        ref: p.ref,
        pin: q.pin,
        net: q.net,
        x: q.bx,
        y: q.by,
        w: turned ? q.h : q.w,
        h: turned ? q.w : q.h,
        layer: !q.smd ? null : q.other_side ? (p.layer === 'bottom' ? 'top' : 'bottom') : p.layer,
      };
    }),
  );
  const onSeg = (pt, g) => toSegment(pt, g.a, g.b) <= near;
  // copper touching copper: a track's end within half its width of the pad (as KiCad joins them), a via within its radius
  const inPad = (pt, q, layer, reach = 0) =>
    (!q.layer || !layer || q.layer === layer) &&
    Math.abs(pt.x - q.x) <= q.w / 2 + reach + near &&
    Math.abs(pt.y - q.y) <= q.h / 2 + reach + near;
  const nodes = [
    ...tracks.map((g, i) => ({ kind: 't', i, g, net: g.net })),
    ...vias.map((v, i) => ({ kind: 'v', i, v, net: v.net })),
  ];
  const adj = nodes.map(() => []),
    { find, join } = unionFind();
  const byNet = new Map();
  nodes.forEach((n, i) => byNet.set(n.net, [...(byNet.get(n.net) || []), i]));
  for (const list of byNet.values())
    for (let x = 0; x < list.length; x++)
      for (let y = x + 1; y < list.length; y++) {
        const A = nodes[list[x]],
          B = nodes[list[y]];
        const touch =
          A.kind === 't' && B.kind === 't'
            ? A.g.layer === B.g.layer &&
              (onSeg(A.g.a, B.g) || onSeg(A.g.b, B.g) || onSeg(B.g.a, A.g) || onSeg(B.g.b, A.g))
            : A.kind === 'v' && B.kind === 'v'
              ? Math.hypot(A.v.x - B.v.x, A.v.y - B.v.y) <= (A.v.pad + B.v.pad) / 2
              : (() => {
                  const [t, v] = A.kind === 't' ? [A.g, B.v] : [B.g, A.v];
                  return (
                    Math.hypot(t.a.x - v.x, t.a.y - v.y) <= v.pad / 2 + near ||
                    Math.hypot(t.b.x - v.x, t.b.y - v.y) <= v.pad / 2 + near
                  );
                })();
        if (touch) {
          join(list[x], list[y]);
          adj[list[x]].push(list[y]);
          adj[list[y]].push(list[x]);
        }
      }
  const touched = new Map(); // island root -> pads it touches
  nodes.forEach((n, i) => {
    const hit = pads.filter(
      (q) =>
        q.net === n.net &&
        (n.kind === 't'
          ? inPad(n.g.a, q, n.g.layer, n.g.width / 2) || inPad(n.g.b, q, n.g.layer, n.g.width / 2)
          : inPad(n.v, q, null, n.v.pad / 2)),
    );
    const r = find(i);
    touched.set(r, [...(touched.get(r) || []), ...hit]);
  });
  const keep = new Map(); // root -> island
  for (const [r, hit] of touched)
    if (hit.length && hit.every((q) => refs.has(q.ref)))
      keep.set(r, {
        id: `island${keep.size + 1}`,
        net: nodes[r].net,
        pins: [...new Set(hit.map((q) => `${q.ref}.${q.pin}`))],
        via: false,
      });
  // A kept piece's dead ends (a branch that led somewhere left behind): trimmed, track by track
  const dead = new Set(),
    ends = (i) => {
      const g = nodes[i].g;
      return [g.a, g.b];
    };
  for (let again = true; again;) {
    again = false;
    nodes.forEach((n, i) => {
      if (n.kind !== 't' || dead.has(i) || !keep.has(find(i))) return;
      const free = ends(i).some(
        (pt) =>
          !pads.some((q) => q.net === n.net && inPad(pt, q, n.g.layer, n.g.width / 2)) &&
          !adj[i].some(
            (j) =>
              !dead.has(j) &&
              (nodes[j].kind === 'v'
                ? Math.hypot(pt.x - nodes[j].v.x, pt.y - nodes[j].v.y) <= nodes[j].v.pad / 2 + near
                : onSeg(pt, nodes[j].g) ||
                  [nodes[j].g.a, nodes[j].g.b].some((e) => Math.hypot(e.x - pt.x, e.y - pt.y) <= near)),
          ),
      );
      if (free) {
        dead.add(i);
        again = true;
      }
    });
  }
  // A track's end that stops just short of its pad (its copper overlapping it, as KiCad joins them) is moved onto the pad
  const onto = (pt, net, layer, reach) => {
    const q = pads.find((d) => d.net === net && inPad(pt, d, layer, reach) && !inPad(pt, d, layer));
    return q
      ? {
          x: r4(Math.min(Math.max(pt.x, q.x - q.w / 2 + 0.01), q.x + q.w / 2 - 0.01)),
          y: r4(Math.min(Math.max(pt.y, q.y - q.h / 2 + 0.01), q.y + q.h / 2 - 0.01)),
        }
      : pt;
  };
  const snapped = (g) => ({
    ...g,
    a: onto(g.a, g.net, g.layer, g.width / 2),
    b: onto(g.b, g.net, g.layer, g.width / 2),
  });
  const out = { tracks: [], vias: [], islands: [], stubs: [] };
  nodes.forEach((n, i) => {
    const k = keep.get(find(i));
    if (!k || dead.has(i)) return;
    if (n.kind === 't') out.tracks.push({ ...snapped(n.g), island: k.id });
    else {
      k.via = true;
      out.vias.push({ ...n.v, island: k.id });
    }
  });
  out.islands = [...keep.values()];
  // Breakouts: an island from one of the block's pins out to other parts keeps its stretch within the block's bounds,
  // from the pin to where it leaves (a fine-pitch chip's escape, proven); the rest is routed from the stub's end
  const own = pads.filter((q) => refs.has(q.ref));
  if (!own.length) return out;
  const box = {
    x0: Math.min(...own.map((q) => q.x - q.w / 2)) - 0.3,
    x1: Math.max(...own.map((q) => q.x + q.w / 2)) + 0.3,
    y0: Math.min(...own.map((q) => q.y - q.h / 2)) - 0.3,
    y1: Math.max(...own.map((q) => q.y + q.h / 2)) + 0.3,
  };
  const inBox = (pt) => pt.x >= box.x0 && pt.x <= box.x1 && pt.y >= box.y0 && pt.y <= box.y1;
  const inside = (n) => (n.kind === 't' ? inBox(n.g.a) && inBox(n.g.b) : inBox(n.v));
  for (const [r, hit] of touched) {
    const mine = [...new Set(hit.filter((q) => refs.has(q.ref)).map((q) => `${q.ref}.${q.pin}`))];
    if (keep.has(r) || mine.length !== 1 || hit.every((q) => refs.has(q.ref))) continue;
    const pin = own.find((q) => `${q.ref}.${q.pin}` === mine[0]);
    const touches = (n) =>
      n.kind === 't'
        ? inPad(n.g.a, pin, n.g.layer, n.g.width / 2) || inPad(n.g.b, pin, n.g.layer, n.g.width / 2)
        : inPad(n.v, pin, null, n.v.pad / 2);
    const start = nodes.map((n, i) => i).filter((i) => find(i) === r && touches(nodes[i]));
    // From the pin outward: whole pieces within the bounds, and the one track that crosses them cut where it does
    const seen = new Set(),
      cut = [],
      queue = [];
    const visit = (j) => {
      if (seen.has(j)) return;
      const n = nodes[j];
      if (inside(n)) {
        seen.add(j);
        queue.push(j);
        return;
      }
      if (n.kind !== 't') return cut.push(null); // a via outside: give up on a stub
      const [p, q] = inBox(n.g.a) ? [n.g.a, n.g.b] : inBox(n.g.b) ? [n.g.b, n.g.a] : [null, null];
      if (!p) return cut.push(null);
      let t = 1; // where p -> q leaves the box
      for (const [d, lo, hi, o] of [
        [q.x - p.x, box.x0, box.x1, p.x],
        [q.y - p.y, box.y0, box.y1, p.y],
      ])
        if (d) t = Math.min(t, ((d > 0 ? hi : lo) - o) / d);
      cut.push({ g: { ...n.g, a: p, b: { x: r4(p.x + (q.x - p.x) * t), y: r4(p.y + (q.y - p.y) * t) } } });
    };
    for (const i of start) visit(i);
    while (queue.length) {
      const i = queue.shift();
      for (const j of adj[i]) visit(j);
    }
    if (cut.length !== 1 || !cut[0]) continue; // no way out, more than one, or not a plain track: routed whole
    const id = `stub${out.stubs.length + 1}`,
      g = cut[0].g;
    out.stubs.push({ id, net: g.net, pin: mine[0], end: { x: g.b.x, y: g.b.y, layer: g.layer } });
    out.tracks.push({ ...snapped(g), stub: id });
    for (const i of seen) {
      const n = nodes[i];
      if (n.kind === 't') out.tracks.push({ ...snapped(n.g), stub: id });
      else out.vias.push({ ...n.v, stub: id });
    }
  }
  return out;
}

/**
 * Are the small parts still near their anchors? Findings ({ level, text, code, values }): one fail per broken rule
 * (pcb.placement, or pcb.placement.missing for a part not on the board), naming the part, the pin and the distances, or
 * a pass (pcb.placement).
 * @param {object} circuit @param {object[]} [rules]
 */
export function placementChecks(circuit, rules) {
  given('placementChecks', 'circuit', circuit, circuitWith({ part: 'x y rotation', pad: 'pin x y', all: 'parts' }));
  rules = rulesOf('placementChecks', circuit, rules);
  const byRef = new Map(circuit.parts.map((p) => [p.ref, p])),
    out = [];
  for (const r of rules) {
    const p = byRef.get(r.part),
      a = byRef.get(r.anchor);
    if (!p || !a) {
      out.push(
        finding('fail', 'pcb.placement.missing', `placement: ${!p ? r.part : r.anchor} isn't on the board`, {
          part: !p ? r.part : r.anchor,
        }),
      );
      continue;
    }
    const pin = onBoard(a).filter((q) => q.pin === r.pin),
      mine = onBoard(p).filter((q) => q.net === r.net);
    const d = Math.min(...mine.flatMap((q) => pin.map((x) => Math.hypot(x.bx - q.bx, x.by - q.by))));
    if (!(d <= r.max + 1e-6))
      out.push(
        finding(
          'fail',
          'pcb.placement',
          `placement: ${r.part} is ${mm(d)} mm from ${r.anchor} pin ${r.pin} (${r.net}): at most ${mm(r.max)} (${mm(r.source)} on the source)`,
          {
            part: r.part,
            anchor: r.anchor,
            pin: r.pin,
            net: r.net,
            distance: measured(d),
            max: r.max,
            source: r.source,
          },
        ),
      );
  }
  if (!out.length)
    out.push(
      finding(
        'pass',
        'pcb.placement',
        `placement: all ${rules.length} small parts within reach of their anchors, as the source has them`,
        { parts: rules.length },
      ),
    );
  return out;
}
