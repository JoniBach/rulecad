// A clone: a board read from KiCad (kicad-board.mjs) made into a design's board, and whether a clone with its parts
// moved is still the source's circuit (sameCircuit).
import { turnOf, unionFind } from './geometry.mjs';
import { platedPad, surfacePad } from './kicad-pads.mjs';
import { finding } from './board-finding.mjs';
import { circuitGiven, circuitWith, given, listOf, maybe, num, object, optionsGiven, word } from './given.mjs';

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
 * turned with them. A part keeps its courtyard, where the source gives one.
 * @param {object} circuit @param {{ planes?: string[], layers?: number }} [o]
 */
export function clone(circuit, o = {}) {
  given('clone', 'circuit', circuit, CLONE);
  optionsGiven('clone', o, CLONED);
  return cloned(circuit, o);
}
// A part's courtyard with the part laid square: turned by deg about the part's place, as its pads are
function courtyardOn({ w, h, x = 0, y = 0 }, deg) {
  if (!deg) return { w, h, x, y };
  const t = (deg * Math.PI) / 180;
  return { w, h, x: x * Math.cos(t) - y * Math.sin(t), y: x * Math.sin(t) + y * Math.cos(t), turn: deg };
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
        const pin = `pin${q.pin}`,
          at = quarterTurn ? { x: q.x, y: q.y } : { x: q.x * c - q.y * s, y: q.x * s + q.y * c };
        // the pad's own turn, and the part's when that isn't a quarter turn (the part is then laid square, its pads
        // turned here)
        const turn = turnOf(q.angle + (quarterTurn ? 0 : p.rotation));
        if (q.smd) return { pin, smd: true, hint: q.pin, ...surfacePad(q, turn, at) };
        if (q.castellated) {
          castellated.add(p.ref);
          return { pin, hint: q.pin, ...at, hole: q.hole, outer: Math.min(q.w, q.h), castellated: true };
        }
        // A hole's offset (the source's, in the part's frame) turns with the part, as the pad's place does; for a pad
        // kept turned, it is given in the pad's own frame, as its sides are
        const off = q.hole_offset || [0, 0],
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
        return { pin, hint: q.pin, ...platedPad(q, turn, at, offset) };
      });
      const holes = (p.holes || []).map((h) =>
        quarterTurn
          ? h
          : {
              ...h,
              x: h.x * c - h.y * s,
              y: h.x * s + h.y * c,
              ...(h.turn != null ? { turn: turnOf(h.turn + p.rotation) } : {}),
            },
      );
      // The model stands in the footprint's own frame, as a library has it, and turns with a part laid square here. On
      // the back that frame is half a turn from the part's (see padOf), whose pads KiCad stores flipped top to bottom
      const turn = turnOf((quarterTurn ? 0 : p.rotation) + (p.layer === 'bottom' ? 180 : 0));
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
          ? { model: { ...p.model, ...circuit.models[p.model.path], turn } }
          : {}),
        courtyard: p.courtyard ? courtyardOn(p.courtyard, quarterTurn ? 0 : p.rotation) : null,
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
  // (a rule set read before a slot's turn was: its hole is round here, wide enough for the whole slot)
  const slots = [
    ...circuit.parts.flatMap((p) => (p.holes || []).map((h) => ({ of: p.ref, ...h }))),
    ...(circuit.holes || []).map((h) => ({ of: 'the board', ...h })),
  ].filter((h) => h.slot && h.turn == null);
  if (slots.length)
    notes.push(
      `unplated slots are drilled here as round holes as wide as the slot is long: ${slots.map((h) => `${h.of}'s ${h.slot.join(' x ')} mm as ${h.d} mm`).join(', ')}. This circuit was read before a slot's turn was: read the KiCad board again to have them as slots`,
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
