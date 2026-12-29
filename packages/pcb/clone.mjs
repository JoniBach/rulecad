// A clone: a board read from KiCad (kicad-board.mjs) made into a design's board, and whether a clone with its parts
// moved is still the source's circuit (sameCircuit).
import { r4, turnOf, unionFind } from './geometry.mjs';
import { finding } from './board-finding.mjs';
import { circuitGiven, circuitWith, given, listOf, maybe, num, object, optionsGiven, word } from './given.mjs';

// A cloned through-hole pad's rectangle round its hole ({ outer, rect }), turned by turn (degrees, the pad's own and,
// for a part at another angle, the part's): a quarter turn swaps its sides (and its slot's); any other angle is kept
// as rect.turn, its sides, slot and offset as the pad gives them (offset: in its own frame), turned together where it
// is drawn
function clonedRect(q, corner, turn, offset) {
  const keep = turn % 90 !== 0,
    sw = !keep && turn % 180 === 90,
    w = sw ? q.h : q.w,
    h = sw ? q.w : q.h;
  return {
    outer: Math.min(w, h),
    rect: {
      w,
      h,
      offset,
      ...(keep ? { turn } : {}),
      ...(q.hole_size ? { slot: sw ? [q.hole_size[1], q.hole_size[0]] : q.hole_size } : {}), // (a slotted hole's sizes)
      ...(corner != null ? { corner } : {}),
    },
  };
}

// What clone reads of a circuit: a pad's turn too, but for a round one on its hole, and clone's options
const CLONE = circuitWith({
  part: 'x y rotation',
  pad: (q) =>
    !q.smd && (q.castellated || (q.w === q.h && !q.hole_offset && !q.hole_size && !/rect$/.test(q.shape)))
      ? 'pin x y w h'
      : 'pin x y w h angle',
  all: 'parts nets',
});
const CLONED = { planes: maybe(listOf(word, "a list of nets (['GND'])")), layers: maybe(num) };
/**
 * A circuit's parts and nets (fromKicadPcb's, kept in a rule set) for a board, each part where the source put it: put
 * them in board.parts and board.nets. o.planes: nets left out of the routing, for planes to join (default: the nets
 * the source fills on inner layers, when it has them). o.layers: the board's copper layers (default the source's): on 4
 * or more, those nets get planes on inner layers (board.planes). Returns { parts, nets, planes, holes, outline, layers,
 * copper (the source's routing kept with moveGroup), via_pad, via_hole, plane_clearance (the source's), notes }: notes
 * say what this board does with them, and what it can't carry yet. Slotted holes are carried as slots, square and
 * rectangular pads keep their corners, surface pads turned by other than a quarter turn keep their outline and get
 * solder paste, and through-hole pads turned so keep their turn (rect.turn), their slot and any hole off their centre
 * turned with them.
 * @param {object} circuit @param {{ planes?: string[], layers?: number }} [o]
 */
export function clone(circuit, o = {}) {
  given('clone', 'circuit', circuit, CLONE);
  optionsGiven('clone', o, CLONED);
  return cloned(circuit, o);
}
// The same with nothing checked, for sameCircuit, which reads its nets
function cloned(circuit, o) {
  const inner = (l) => /^In\d+\.Cu$/.test(l),
    layers = o.layers ?? circuit.layers ?? 2;
  const planes =
    o.planes ??
    Object.entries(circuit.planes || {})
      .filter(([, ls]) => ls.some(inner))
      .map(([n]) => n);
  const notes = [],
    castellated = new Set();
  const parts = circuit.parts
    .map((p) => {
      const quarterTurn = p.rotation % 90 === 0,
        t = (p.rotation * Math.PI) / 180,
        c = Math.cos(t),
        s = Math.sin(t);
      const pads = p.pads.map((q) => {
        const pin = `pin${q.pin}`;
        if (!q.smd) {
          const at = quarterTurn ? { x: q.x, y: q.y } : { x: q.x * c - q.y * s, y: q.x * s + q.y * c };
          if (q.castellated) {
            castellated.add(p.ref);
            return { pin, hint: q.pin, ...at, hole: q.hole, outer: Math.min(q.w, q.h), castellated: true };
          }
          // corners: square for KiCad's rect, its own for roundrect (KiCad's 0.25 of the shorter side when unsaid);
          // none given for an oval, whose ends are round
          const corner =
            q.shape === 'rect' ? 0 : q.shape === 'roundrect' ? (q.corner ?? r4(0.25 * Math.min(q.w, q.h))) : null;
          if (q.w === q.h && !q.hole_offset && !q.hole_size && corner == null)
            return { pin, hint: q.pin, ...at, hole: q.hole, outer: q.w };
          // an oval, rectangular or square pad, or a hole off its centre: a rectangle round the hole. The pad's own
          // turn, and the part's when that isn't a quarter turn (the part is then laid square, its pads turned here):
          // a quarter turn swaps the rectangle's sides; any other angle is kept as the pad's turn (rect.turn), its
          // copper and its slot turned together. A hole's offset (the source's, in the part's frame) turns with the
          // part, as the pad's place does; for a pad kept turned, it is given in the pad's own frame, as its sides are
          const turn = turnOf(q.angle + (quarterTurn ? 0 : p.rotation)),
            off = q.hole_offset || [0, 0],
            unturn = (-q.angle * Math.PI) / 180,
            offset =
              turn % 90 !== 0
                ? [
                    off[0] * Math.cos(unturn) - off[1] * Math.sin(unturn),
                    off[0] * Math.sin(unturn) + off[1] * Math.cos(unturn),
                  ]
                : quarterTurn
                  ? off
                  : [off[0] * c - off[1] * s, off[0] * s + off[1] * c];
          return { pin, hint: q.pin, ...at, hole: q.hole, ...clonedRect(q, corner, turn, offset) };
        }
        const turn = q.angle + (quarterTurn ? 0 : p.rotation);
        if (turn % 90 === 0) {
          // a rectangle, its sides swapped by a quarter turn of its own
          const sw = turn % 180 !== 0,
            at = quarterTurn ? { x: q.x, y: q.y } : { x: q.x * c - q.y * s, y: q.x * s + q.y * c };
          return {
            pin,
            smd: true,
            hint: q.pin,
            ...at,
            w: sw ? q.h : q.w,
            h: sw ? q.w : q.h,
            ...(q.shape === 'circle' && q.w === q.h ? { circle: true } : {}),
            ...(q.corner ? { corner: q.corner } : {}),
          };
        }
        const a = (turn * Math.PI) / 180,
          ca = Math.cos(a),
          sa = Math.sin(a),
          at = quarterTurn ? { x: q.x, y: q.y } : { x: q.x * c - q.y * s, y: q.x * s + q.y * c };
        const pts = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([u, v]) => [
          r4(at.x + ((u * q.w) / 2) * ca - ((v * q.h) / 2) * sa),
          r4(at.y + ((u * q.w) / 2) * sa + ((v * q.h) / 2) * ca),
        ]);
        return { pin, smd: true, hint: q.pin, ...at, points: pts }; // corners relative to the part, as circuit.mjs takes them
      });
      const holes = (p.holes || []).map((h) =>
        quarterTurn ? h : { ...h, x: h.x * c - h.y * s, y: h.x * s + h.y * c },
      );
      return {
        name: p.ref,
        ftype: 'simple_chip',
        x: p.x,
        y: p.y,
        layer: p.layer,
        rotation: quarterTurn ? p.rotation : 0,
        mpn: p.mpn,
        lcsc: p.lcsc,
        value: p.value,
        ...(p.bom === false ? { bom: false } : {}),
        ...(p.place === false ? { place: false } : {}),
        ...(holes.length ? { holes } : {}),
        ...(p.model && circuit.models?.[p.model.path]
          ? { model: { ...p.model, ...circuit.models[p.model.path], turn: quarterTurn ? 0 : p.rotation } }
          : {}),
        courtyard: null,
        pads,
      }; // no sch: laid out on the schematic in rows, each pin labelled with its net
    })
    .filter((p) => p.pads.length);
  const have = new Set(parts.flatMap((p) => p.pads.map((q) => `${p.name}.${q.pin}`))),
    dropped = new Set();
  const nets = Object.fromEntries(
    Object.entries(circuit.nets)
      .filter(([n]) => !planes.includes(n))
      .map(([n, pins]) => [
        n,
        pins
          .map((x) => {
            const i = x.indexOf('.');
            return `${x.slice(0, i)}.pin${x.slice(i + 1)}`;
          })
          .filter((x) => have.has(x) || !dropped.add(x)),
      ])
      .filter(([, pins]) => pins.length > 1),
  );
  const plural = (set, one, many) => `${set.size} ${set.size === 1 ? one : many} (${[...set].join(', ')})`;
  // On 4 layers or more, each plane net fills the inner layer the source gives it (the first, if several), or the next free one
  const onPlanes = {},
    free = Array.from({ length: Math.max(0, layers - 2) }, (_, i) => `inner${i + 1}`);
  if (layers >= 4)
    for (const n of planes) {
      const own = (circuit.planes?.[n] || []).find(inner),
        want = own ? `inner${own.match(/\d+/)[0]}` : null;
      const layer = want && free.includes(want) ? want : free[0];
      if (!layer) {
        notes.push(`${n}: no inner layer left for its plane`);
        continue;
      }
      free.splice(free.indexOf(layer), 1);
      onPlanes[n] = {
        layer,
        pins: (circuit.nets[n] || [])
          .map((x) => {
            const i = x.indexOf('.');
            return `${x.slice(0, i)}.pin${x.slice(i + 1)}`;
          })
          .filter((x) => have.has(x)),
      };
    }
  if (layers >= 4 && Object.keys(onPlanes).length)
    notes.push(
      `planes on inner layers: ${Object.entries(onPlanes)
        .map(([n, q]) => `${n} on ${q.layer} (${q.pins.length} pads)`)
        .join(', ')}`,
    );
  else if (planes.length)
    notes.push(
      `left to planes, not routed: ${planes.map((n) => `${n} (${circuit.nets[n]?.length ?? 0} pads)`).join(', ')}. On 2 layers these nets need a pour joined to every pad: build the board with 4 layers ({ layers: 4 }) to give them planes`,
    );
  if (castellated.size)
    notes.push(
      `castellated pads on ${plural(castellated, 'part', 'parts')}: half holes on the board's edge, which the fab cuts through (an option when ordering)`,
    );
  // (its hole is round here, wide enough for the whole slot)
  const slots = [
    ...circuit.parts.flatMap((p) => (p.holes || []).map((h) => ({ of: p.ref, ...h }))),
    ...(circuit.holes || []).map((h) => ({ of: 'the board', ...h })),
  ].filter((h) => h.slot);
  if (slots.length)
    notes.push(
      `unplated slots are drilled here as round holes as wide as the slot is long: ${slots.map((h) => `${h.of}'s ${h.slot.join(' x ')} mm as ${h.d} mm`).join(', ')}`,
    );
  if (dropped.size)
    notes.push(
      `${dropped.size} pins with no pad left on this board are out of their nets: ${[...dropped].slice(0, 5).join(', ')}`,
    );
  const src = circuit.source || {}; // the source's via and clearance, which its layout was made to
  const sizes = {
    ...(src.via ? { via_pad: src.via.pad, via_hole: src.via.hole } : {}),
    ...(src.clearance ? { plane_clearance: src.clearance } : {}),
  };
  // The source's own copper kept with a moved block, its pins named as the board names them
  const named = (x) => {
    const i = x.indexOf('.');
    return `${x.slice(0, i)}.pin${x.slice(i + 1)}`;
  };
  const copper = circuit.kept?.islands.length
    ? {
        ...circuit.kept,
        islands: circuit.kept.islands.map((k) => ({ ...k, pins: k.pins.map(named) })),
        stubs: (circuit.kept.stubs || []).map((b) => ({ ...b, pin: named(b.pin) })),
      }
    : null;
  if (copper)
    notes.push(
      `the source's own routing kept: ${copper.tracks.length} tracks and ${copper.vias.length} vias in ${copper.islands.length} pieces, and ${copper.stubs.length} escapes routed on from where they leave`,
    );
  return {
    parts,
    nets,
    holes: circuit.holes,
    outline: circuit.outline,
    layers,
    ...(Object.keys(onPlanes).length ? { planes: onPlanes } : {}),
    ...(copper ? { copper } : {}),
    ...sizes,
    notes,
  };
}

const IDS = listOf(word, 'a list of ports');
/**
 * Does the board join exactly the pins the circuit joins? Each of the circuit's nets (but planes) must be one group of
 * pins on the board, with no other net's pins in it. Findings as checks() gives them ({ level, text, code, values }):
 * pcb.circuit when it is the same, else pcb.circuit.extra, .missing, .split and .shorted, one for each kind of fault.
 * @param {object[]} json Circuit JSON (render's) @param {object} circuit @param {{ planes?: string[] }} [o]
 */
export function sameCircuit(json, circuit, o = {}, added = []) {
  const what = 'sameCircuit';
  circuitGiven(what, json, { board: false });
  given(what, 'circuit', circuit, circuitWith({ pad: 'pin', all: 'parts nets' }));
  optionsGiven(what, o, CLONED);
  given(
    what,
    'added',
    added,
    listOf(object({ pin: word, net: word, joins: maybe(listOf(word)) }), 'a list of the pins added'),
  );
  added.forEach((a, i) => {
    const known = circuit.nets[a.net] || added.slice(0, i).some((b) => b.net === a.net);
    if (!known) given(what, `added[${i}].joins`, a.joins, listOf(word, 'a list of the pins its new net joins'));
  });
  json.forEach((e, i) => {
    if (e.type === 'source_trace')
      given(what, `json[${i}].connected_source_port_ids`, e.connected_source_port_ids, IDS);
  });
  const onBoard = new Set(json.filter((e) => e.type === 'source_net').map((e) => e.name)); // nets the board has planes for
  const left = { ...cloned(circuit, o).nets },
    all = { ...circuit.nets };
  for (const a of added) {
    if (!all[a.net]) left[a.net] = true;
    all[a.net] = [...(all[a.net] || a.joins), a.pin];
  } // declared new pins: expected too
  const nets = Object.fromEntries(
    Object.entries(all)
      .filter(([n]) => left[n] || onBoard.has(n))
      .map(([n, pins]) => [
        n,
        pins.map((x) => {
          const i = x.indexOf('.');
          return `${x.slice(0, i)}.pin${x.slice(i + 1)}`;
        }),
      ]),
  );
  const { add, find, join } = unionFind();
  const comp = new Map(json.filter((e) => e.type === 'source_component').map((e) => [e.source_component_id, e]));
  const name = new Map(
    json
      .filter((e) => e.type === 'source_port')
      .map((e) => [e.source_port_id, `${comp.get(e.source_component_id)?.name}.${e.name}`]),
  );
  for (const id of name.keys()) add(id);
  for (const c of comp.values())
    for (const g of c.internally_connected_source_port_ids || []) g.forEach((id) => join(id, g[0]));
  for (const t of json.filter((e) => e.type === 'source_trace')) {
    t.connected_source_port_ids.forEach((id) => join(id, t.connected_source_port_ids[0]));
    for (const n of t.connected_source_net_ids || []) join(t.connected_source_port_ids[0], n); // a pad joined to a plane
  }
  const group = new Map(); // pin name -> group
  for (const [id, n] of name) group.set(n, find(id));
  for (const [n, pins] of Object.entries(nets)) if (!left[n]) nets[n] = pins.filter((p) => group.has(p)); // a pin with no pad here (castellated): out of its plane too
  const out = [],
    missing = [],
    split = [],
    shorted = [];
  const owner = new Map(); // group -> net
  for (const [net, pins] of Object.entries(nets)) {
    const gs = new Set(pins.map((p) => group.get(p)));
    if (gs.has(undefined)) {
      missing.push(`${net}: ${pins.filter((p) => !group.has(p)).join(', ')}`);
      continue;
    }
    if (gs.size > 1) split.push(net);
    for (const g of gs) {
      if (owner.has(g) && owner.get(g) !== net) shorted.push(`${owner.get(g)} and ${net}`);
      owner.set(g, net);
    }
  }
  const extra = []; // board pins in a net's group that the source doesn't put in that net
  for (const [pin, g] of group) {
    const net = owner.get(g);
    if (net && !nets[net].includes(pin)) extra.push(`${pin} in ${net}`);
  }
  if (extra.length)
    out.push(
      finding(
        'fail',
        'pcb.circuit.extra',
        `${extra.length} pins joined to nets the source leaves them out of: ${extra.slice(0, 5).join(', ')}`,
        { pins: extra.length },
      ),
    );
  const n = Object.keys(nets).length;
  if (missing.length)
    out.push(
      finding(
        'fail',
        'pcb.circuit.missing',
        `${missing.length} nets name pins the board doesn't have: ${missing.slice(0, 3).join('; ')}`,
        { nets: missing.length },
      ),
    );
  if (split.length)
    out.push(
      finding(
        'fail',
        'pcb.circuit.split',
        `${split.length} nets are split in two or more on the board: ${split.slice(0, 5).join(', ')}`,
        { nets: split.length },
      ),
    );
  if (shorted.length)
    out.push(
      finding(
        'fail',
        'pcb.circuit.shorted',
        `nets joined that the source keeps apart: ${[...new Set(shorted)].slice(0, 5).join('; ')}`,
        { pairs: new Set(shorted).size },
      ),
    );
  if (!out.length)
    out.push(
      finding(
        'pass',
        'pcb.circuit',
        `same circuit as the source: all ${n} nets join the same pins, and no others${Object.keys(all).length > n ? ` (${Object.keys(all).length - n} left to planes)` : ''}${added.length ? `, plus ${added.length} pins added: ${added.map((a) => `${a.pin} (${a.net.replace(/^\//, '')})`).join(', ')}` : ''}`,
        { nets: n, planes: Object.keys(all).length - n, added: added.length },
      ),
    );
  return out;
}
