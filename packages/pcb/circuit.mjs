// Circuit JSON, the open data format tscircuit's tools read (github.com/tscircuit/circuit-json), built directly from a
// plain description of a board, with no React. The fab exporters, the design checks, the drawings and KiCad export all
// read the result. Only two tscircuit libraries are used, and neither needs a framework: footprinter (standard
// footprints such as SOD-123) and the capacity autorouter (connections a board leaves to it).
//
// board: { center: { x, y }, width, height, thickness, parts, traces, nets, track, silk, holes, autoroute }, or
//   { outline: [{ x, y }, ...], thickness, ... }: any shape, a closed polygon (counter-clockwise); its centre and size
//   are its bounds. pcb.shape makes common ones (rounded, bevelled, circle).
//   part   { name, ftype: 'simple_switch' | 'simple_chip' | 'simple_diode', mpn, lcsc, value, x, y, layer: 'top' | 'bottom',
//            bom: false (not bought: edge pads, test points), place: false (not placed by the assembler),
//            rotation: 0 | 90 | 180 | 270 (counter-clockwise, seen from the side the part is on; default 0),
//            pads: [{ pin, x, y, hole, outer }] (plated, relative to the part) or [{ pin, smd: true, hint, x, y, w, h }]
//            (circle: true for a round one, corner: its corners' radius)
//            or [{ pin, smd: true, x, y, points: [[x, y], ...] }] (copper of any shape; x, y: where tracks join it).
//            A surface pad gets solder paste of its own shape (paste.mjs), or none with paste: false (bare copper, as
//            an edge connector's contacts are), and with other_side: true is on the side of the board its part isn't.
//            Bare copper over a plated pad of its own pin (the land round a mounting hole) is one pad with it,
//            holes: [{ x, y, d }] (a slot: { x, y, slot: [w, h], turn }), courtyard: { w, h, x, y, turn } | null (the room kept round it, which may pass
//            the board's edge: x, y its middle, the part's own unless given; turn: its own on the part, in degrees),
//            body: { w, h, x, y } (its body on the board, which may not: x, y its middle, as the courtyard's),
//            footprint: 'sod123' | 'jst4_sh' | 'pinrow4' ... (a footprinter string, SMD or through-hole, instead of pads),
//            sch: { x, y, symbol?, pinLabels? } (its place on the schematic; without an x and a y it is placed
//            there automatically, in rows) }
//          a diode's two ports are its 'cathode' (pin 1, also 'K') and 'anode' (pin 2, also 'A'): a pad whose pin is
//          'cathode' or 'anode' is that end, else pad 1 is the cathode, as KiCad and assemblers number a diode's pads
//   trace  { from: [part, port], to: [part, port], width, path: [{ x, y }] (absolute, between the two ports), layer }; a trace
//            without a path is left to the autorouter when board.autoroute is set
//   nets   { GND: ['U1.GND', 'J1.1', 'J2.1'] } or { GND: { pins: [...], width } }: each net's pins are joined by the
//            shortest set of connections between them (a minimum spanning tree), left to the autorouter, at the net's
//            width or board.track; pins are named part.pin, by the pin's label, its name or its number
//   silk   { rect: { x, y, w, h }, layer } | { text, x, y, size, layer, rotation } (layer: 'top' | 'bottom', default
//            'top'; any other is refused; rotation: degrees, counter-clockwise)
//   effort how hard the autorouter searches (default its own, 1): more for a crowded board, at more time
//   pipeline the autorouter's pipeline to try first (a class it exports, e.g. 'AutoroutingPipelineSolver4'); unset, its
//            own. If one fails, the next in PIPELINES is tried
//   holes  [{ x, y, d, keepout }] in the board (mounting holes; a slot has slot: [w, h] and turn, in degrees; keepout: a radius the router keeps tracks out of, for a screw head)
//   layers 2 (default), 4 or 6 copper layers: tracks on the outer two, planes inside
//   clearance (mm) the router keeps from everything in its way (a clone: the source's); unset, the router's own
//   route_via { pad, hole } (mm): the vias the router makes, when not via_pad and via_hole (the planes' vias)
//   join_pads false: a pin's pads apart aren't joined by a track (see samePin)
//   track_gap (mm) routed tracks closer than this (a fab's least gap) are necked to neck where they pass
//   via_hole_gap (mm) a routed track closer to a via's hole than this is bowed out round it (JLCPCB: 0.2)
//   smooth true: routed tracks pulled tight once routed (@rulecad/smooth), where the straight run keeps clearance
//   neck (mm) a routed track still too close to another after repair is narrowed to this where they pass (the fab's smallest)
//   planes { GND: { layer: 'inner1', pins: ['U1.GND', ...] } }: nets joined by copper filling an inner layer. Each SMD pad
//            gets a via beside it before routing, or a track to one nearby; a pad with no room for
//            either is routed to the nearest pad of its net that reaches the plane. via_pad, via_hole, plane_clearance
//            (mm, defaults 0.6, 0.3, 0.2) size them
//   copper { tracks: [{ a, b, width, layer, island }], vias: [{ x, y, pad, hole, island }], islands: [{ id, net, pins, via }] }:
//            a source's own routing, kept (moveGroup's keep): laid as it is; its pins count as joined. An island marked
//            after: true is laid once the rest is routed, unseen by the router
//   pads may be castellated ({ castellated: true }: a half hole on the edge, joined at its inner edge) or a rounded
//            rectangle round their hole ({ rect: { w, h, offset: [x, y], slot: [w, h], corner } }: rect sets the pad's
//            copper, and outer is optional beside it (where given, outer is what the part's box measures); a plated
//            pad needs one of the two, or is refused, and a castellated pad needs outer. An oval pad, a hole
//            off-centre (offset: from the copper's centre to the hole; none, the hole at the centre), a slotted hole;
//            corner: its corners' radius, 0 for a square pad; unset, rounded all the way, an oval; turn: degrees,
//            counter-clockwise, the pad turned on its part, its hole and slot with it: w, h, offset and slot before
//            the turn)
// All positions are in mm, in the board's own frame. A part on the bottom is seen from above: mirrored in x.
import { fp } from '@tscircuit/footprinter';
import { ROUTED, func, given, leftOut, optionsGiven, reason, refuse } from './given.mjs';
import { defaultRouter } from './router.mjs';
import {
  FAB_MINIMUMS,
  SUB,
  outlineBox,
  checkBoard,
  drillOf,
  leastDrill,
  platedBox,
  quarter,
  turnedPad,
} from './board-basics.mjs';
import { insidePoints, turnOf, unionFind } from './geometry.mjs';
import { copperLayers, planeVias, pours } from './planes.mjs';
import { netTraces, portNames, schematic } from './schematic.mjs';
import { clearSilkAfter, inward, keptCopper } from './kept.mjs';
import { pasteOn } from './paste.mjs';
import { finishTracks, gapRepair, smoothRouted, viaHoleRepair } from './repair.mjs';
export { outlineBox, bounds, holeSize, leastDrill, smtBounds } from './board-basics.mjs';
export { finishTracks, gapRepair, smoothRouted, stubChains, viaHoleGaps, viaHoleRepair } from './repair.mjs';
export { arrowPath, slideClear } from './kept.mjs';
export { planesReady } from './planes.mjs';
export { layerChanges, routeInput } from './route-input.mjs';
export { ROUTER, loadRouter, neckDown, repairLimits, routeStore } from './router.mjs';

// A standard footprint's pads and marks, by its footprinter name ('0603', 'jst4_sh')
function standard(part, i) {
  try {
    return fp.string(part.footprint).circuitJson();
  } catch (e) {
    refuse(
      'pcb.name',
      `part ${part.name}: "${part.footprint}" is no footprint @tscircuit/footprinter makes ('0603', 'soic8', 'jst4_sh'): ${reason(e)}`,
      { field: `board.parts[${i}].footprint`, got: part.footprint, cause: e },
    );
  }
}

// Copper of any shape, by its corners on the board: them, the box round them and its centre
function copperOf(poly) {
  const xs = poly.map((q) => q.x),
    ys = poly.map((q) => q.y);
  return {
    poly,
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
    cx: (Math.max(...xs) + Math.min(...xs)) / 2,
    cy: (Math.max(...ys) + Math.min(...ys)) / 2,
  };
}
// A standard footprint's surface pad where its part is (at, size: the part's): a rectangle, a circle (a ball grid's) or
// copper of any shape (sot89's tab), which gives its corners alone, so its tracks join it at the middle of its box
function surface(e, at, size) {
  if (e.shape === 'circle') return { ...at(e.x, e.y), circle: true, w: 2 * e.radius, h: 2 * e.radius };
  if (e.shape !== 'polygon') return { ...at(e.x, e.y), ...size(e.width, e.height) };
  const copper = copperOf(e.points.map((q) => at(q.x, q.y)));
  return { x: copper.cx, y: copper.cy, ...copper };
}

// A part's courtyard or body where its part is (at, size: the part's), as the checks read it
function boxOf({ w, h, x = 0, y = 0 }, at, size) {
  const turned = size(w, h);
  return { center: at(x, y), width: turned.w, height: turned.h };
}

// The bare lands of a part's plated pads (KiCad's connect pads round a mounting hole: copper of the hole's own pin, on
// one side, over the ring of the hole itself), each by its plated pad. A land is no pad of its own, with a pin to join
// and a gap to keep: it is more copper on its hole's pad
function landsOf(pads) {
  const lands = new Map();
  for (const p of pads) {
    if (!p.smd || p.paste !== false) continue;
    const under = (q) =>
      !q.smd &&
      !q.points &&
      !q.castellated &&
      q.pin === p.pin &&
      (p.poly
        ? insidePoints(p.poly, q)
        : p.circle
          ? Math.hypot(q.x - p.x, q.y - p.y) < p.w / 2
          : Math.abs(q.x - p.x) < p.w / 2 && Math.abs(q.y - p.y) < p.h / 2);
    const hole = pads.find(under);
    if (hole) lands.set(hole, [...(lands.get(hole) ?? []), p]);
  }
  return lands;
}
// The side of the board a surface pad is on: its part's, or the other
const sideOf = (part, p) => (p.other_side ? (part.layer === 'bottom' ? 'top' : 'bottom') : part.layer);
// A surface pad's copper, as Circuit JSON has it
function smtShape(p) {
  if (p.poly) return { shape: 'polygon', points: p.poly };
  if (p.circle) return { x: p.x, y: p.y, shape: 'circle', radius: p.w / 2 };
  return { x: p.x, y: p.y, shape: 'rect', width: p.w, height: p.h, ...(p.corner ? { corner_radius: p.corner } : {}) };
}

export async function circuitJson(board, o = {}) {
  const { route = defaultRouter } = optionsGiven('render', o, { route: leftOut(func) }) ?? {};
  checkBoard(board);
  board = { parts: [], traces: [], silk: [], ...board }; // the lists are optional
  if (board.outline) {
    if (board.outline.length < 3)
      refuse('pcb.input', 'a board outline needs at least 3 points', { field: 'board.outline', got: board.outline });
    board = { ...outlineBox(board.outline), ...board };
  }
  const out = [],
    next = {},
    id = (type) => `${type}_${(next[type] = (next[type] ?? -1) + 1)}`;
  const add = (type, fields) => {
    const e = { type, [`${type}_id`]: id(type), ...fields };
    out.push(e);
    return e;
  };

  add('source_project_metadata', { software_used_string: '@rulecad/pcb' });
  add('source_group', { is_subcircuit: true, was_automatically_named: true, subcircuit_id: SUB });
  const sourceBoard = add('source_board', { source_group_id: 'source_group_0' });

  // ---- parts: source records, then their footprints on the board ----
  const copper = copperLayers(board.layers ?? 2); // a hole or a via goes through all of them
  const ports = new Map(); // `${part}.${port name or hint}` -> { source, pcb, x, y, layers }
  const pinPads = new Map(); // `${part}.${pin name}` -> each of its pads: { key (in ports), x, y, reach (its copper's half size) }
  const placed = [];
  for (const [nth, part] of board.parts.entries()) {
    const comp = add('source_component', {
      ftype: part.ftype,
      name: part.name,
      manufacturer_part_number: part.mpn,
      ...(part.lcsc ? { supplier_part_numbers: { jlcpcb: [part.lcsc] } } : {}),
      ...(part.value ? { display_value: part.value } : {}),
      ...(part.bom === false ? { exclude_from_bom: true } : {}),
      are_pins_interchangeable: part.ftype === 'simple_switch',
      source_group_id: 'source_group_0',
      subcircuit_id: SUB,
      ...(part.package || typeof part.footprint === 'string'
        ? { rulecad_package: part.package ?? part.footprint }
        : {}),
    }); // (for the BOM's footprint column)
    const fpEls = part.footprint ? standard(part, nth) : [];
    const mirror = part.layer === 'bottom' ? -1 : 1;
    const [cos, sin] = quarter(part.rotation, `board.parts[${nth}].rotation`),
      swap = sin !== 0;
    const at = (x, y) => ({ x: part.x + mirror * (cos * x - sin * y), y: part.y + (sin * x + cos * y) });
    const size = (w, h) => (swap ? { w: h, h: w } : { w, h }); // a rectangle turned a quarter swaps its sides
    // Pads: from the description, or a footprint's SMD pads and plated holes (pin n: hints ['n'])
    const laid = part.footprint
      ? fpEls
          .filter((e) => e.type === 'pcb_smtpad' || e.type === 'pcb_plated_hole')
          .map((e) =>
            e.type === 'pcb_smtpad'
              ? { smd: true, pin: `pin${e.port_hints[0]}`, hint: e.port_hints[0], ...surface(e, at, size) }
              : {
                  pin: `pin${e.port_hints[0]}`,
                  hint: e.port_hints[0],
                  ...at(e.x, e.y),
                  hole: leastDrill(e),
                  outer:
                    e.outer_diameter ??
                    Math.max(e.rect_pad_width ?? e.outer_width ?? 0, e.rect_pad_height ?? e.outer_height ?? 0),
                },
          )
      : part.pads.map((p) =>
          p.points
            ? { ...p, ...at(p.x, p.y), ...copperOf(p.points.map(([x, y]) => at(x, y))) }
            : { ...p, ...at(p.x, p.y), ...(p.smd ? size(p.w, p.h) : {}) },
        );
    const lands = landsOf(laid),
      bare = new Set([...lands.values()].flat()),
      pads = laid.filter((p) => !bare.has(p));
    const names = portNames(part, pads, `board.parts[${nth}]`);
    const sourcePorts = pads.map((p, i) =>
      add('source_port', {
        name: names[i].name,
        pin_number: names[i].n,
        port_hints: names[i].hints,
        source_component_id: comp.source_component_id,
        subcircuit_id: SUB,
      }),
    );
    if (part.ftype === 'simple_chip') {
      // pins with the same label are joined inside the part (a Pico's GND pins)
      const byName = new Map();
      for (const sp of sourcePorts) byName.set(sp.name, [...(byName.get(sp.name) || []), sp]); // (Object.groupBy needs Node 21)
      const groups = [...byName.values()].filter((g) => g.length > 1);
      if (groups.length) comp.internally_connected_source_port_ids = groups.map((g) => g.map((s) => s.source_port_id));
      for (const g of groups)
        add('source_component_internal_connection', {
          source_component_id: comp.source_component_id,
          subcircuit_id: SUB,
          source_port_ids: g.map((s) => s.source_port_id),
        });
    }
    placed.push({ part, comp, pads, lands, sourcePorts, fpEls, at, mirror, size });
    if (part.model) {
      const { path, ...m } = part.model; // its 3D model: drawn by partModels, where the part is
      add('cad_component', {
        source_component_id: comp.source_component_id,
        position: { x: part.x, y: part.y, z: 0 },
        rotation: { x: 0, y: 0, z: part.rotation ?? 0 },
        layer: part.layer,
        subcircuit_id: SUB,
        rulecad_model: { ...m, source: path, x: part.x, y: part.y, rotation: part.rotation ?? 0, layer: part.layer },
      });
    }
  }
  // (the vias the router may make: the board's sizes, else ones with the ring a fab recommends, 0.3 in 0.8)
  add('pcb_board', {
    source_board_id: sourceBoard.source_board_id,
    subcircuit_id: SUB,
    center: board.center,
    thickness: board.thickness,
    num_layers: copper.length,
    ...(board.finish ? { rulecad_finish: true } : {}),
    width: board.width,
    height: board.height,
    ...(board.outline ? { outline: board.outline.map(({ x, y }) => ({ x, y })) } : {}),
    material: 'fr4',
    ...FAB_MINIMUMS,
    ...(board.fab
      ? {
          min_trace_width: board.fab.track_min,
          min_trace_to_pad_edge_clearance: board.fab.gap_min,
          min_pad_edge_to_pad_edge_clearance: board.fab.gap_min,
          min_via_hole_edge_to_via_hole_edge_clearance: board.fab.gap_min,
          ...(board.fab.annular_min != null ? { rulecad_annular_min: board.fab.annular_min } : {}), // (for KiCad's files)
        }
      : {}), // (the fab's own, when the board names its rules)
    min_via_hole_diameter: board.route_via?.hole ?? board.via_hole ?? 0.3,
    min_via_pad_diameter: board.route_via?.pad ?? board.via_pad ?? 0.8,
  });

  for (const { part, comp, pads, lands, sourcePorts, fpEls, at, mirror, size } of placed) {
    // The component sits at the middle of its pads and holes (as tscircuit places it: pick-and-place reads this)
    const extent = [
      ...[...pads, ...[...lands.values()].flat()].map((p) =>
        p.poly
          ? [p.cx - p.w / 2, p.cy - p.h / 2, p.cx + p.w / 2, p.cy + p.h / 2]
          : p.smd
            ? [p.x - p.w / 2, p.y - p.h / 2, p.x + p.w / 2, p.y + p.h / 2]
            : platedBox(p, part, at, mirror, size),
      ),
      ...(part.holes || []).map((h) => {
        const q = at(h.x, h.y),
          r = (h.d ?? Math.max(...h.slot)) / 2; // (a slot by a circle round it, as the part's place has always been)
        return [q.x - r, q.y - r, q.x + r, q.y + r];
      }),
    ];
    const box = [
      Math.min(...extent.map((e) => e[0])),
      Math.min(...extent.map((e) => e[1])),
      Math.max(...extent.map((e) => e[2])),
      Math.max(...extent.map((e) => e[3])),
    ];
    const pc = add('pcb_component', {
      center: { x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2 },
      width: box[2] - box[0],
      height: box[3] - box[1],
      layer: part.layer,
      rotation: part.rotation ?? 0,
      source_component_id: comp.source_component_id,
      subcircuit_id: SUB,
      ...(part.place === false ? { do_not_place: true } : {}),
      ...(part.body ? { rulecad_body: boxOf(part.body, at, size) } : {}), // (held inside the edge: see partsPastEdge)
    });
    const own = { pcb_component_id: pc.pcb_component_id, subcircuit_id: SUB };
    const surfacePad = (p, port) => {
      const layer = sideOf(part, p);
      const pad = add('pcb_smtpad', {
        ...own,
        pcb_port_id: port.pcb_port_id,
        layer,
        ...smtShape(p),
        port_hints: [p.poly ? (p.hint ?? p.pin.replace(/^pin/, '')) : p.hint],
        is_covered_with_solder_mask: false,
        ...(p.paste === false ? { rulecad_paste: false } : {}), // (KiCad's files say so too: see kicadNets)
      });
      if (p.paste !== false)
        add('pcb_solder_paste', {
          layer,
          ...pasteOn(pad),
          pcb_component_id: pc.pcb_component_id,
          pcb_smtpad_id: pad.pcb_smtpad_id,
          subcircuit_id: SUB,
        });
    };
    pads.forEach((p, i) => {
      const layers = p.smd ? [sideOf(part, p)] : copper;
      const port = add('pcb_port', {
        pcb_component_id: pc.pcb_component_id,
        layers,
        subcircuit_id: SUB,
        x: p.x,
        y: p.y,
        source_port_id: sourcePorts[i].source_port_id,
      });
      if (p.poly || p.smd) {
        surfacePad(p, port);
      } else if (p.rect && turnOf(p.rect.turn ?? 0)) {
        // a pad turned on its part (a clone's part at 45° has them): see turnedPad
        add('pcb_plated_hole', {
          ...own,
          pcb_port_id: port.pcb_port_id,
          ...turnedPad(p, part, at, mirror),
          port_hints: [`unnamed_platedhole${i + 1}`, p.pin],
          x: p.x,
          y: p.y,
          layers,
          is_covered_with_solder_mask: false,
        });
      } else if (p.rect) {
        // an oval pad or a hole off-centre: a rounded rectangle, its hole offset turned with the part
        const sz = size(p.rect.w, p.rect.h),
          o0 = at(0, 0),
          [ox, oy] = p.rect.offset ?? [0, 0], // (a hole at the copper's centre when the pad gives no offset)
          o1 = at(ox, oy);
        const slot = p.rect.slot && size(p.rect.slot[0], p.rect.slot[1]); // (a slotted hole, as a USB-C socket's shell legs need)
        add('pcb_plated_hole', {
          ...own,
          pcb_port_id: port.pcb_port_id,
          ...(slot
            ? { shape: 'pill_hole_with_rect_pad', hole_shape: 'pill', hole_width: slot.w, hole_height: slot.h }
            : { shape: 'circular_hole_with_rect_pad', hole_shape: 'circle', hole_diameter: p.hole }),
          pad_shape: 'rect',
          rect_pad_width: sz.w,
          rect_pad_height: sz.h,
          rect_border_radius: Math.min(p.rect.corner ?? Infinity, sz.w / 2, sz.h / 2), // (unset: round ends, an oval)
          hole_offset_x: Math.round((o1.x - o0.x) * 1e6) / 1e6,
          hole_offset_y: Math.round((o1.y - o0.y) * 1e6) / 1e6,
          port_hints: [`unnamed_platedhole${i + 1}`, p.pin],
          x: p.x,
          y: p.y,
          layers,
          is_covered_with_solder_mask: false,
        });
      } else {
        add('pcb_plated_hole', {
          ...own,
          pcb_port_id: port.pcb_port_id,
          outer_diameter: p.outer,
          hole_diameter: p.hole,
          shape: 'circle',
          port_hints: [`unnamed_platedhole${i + 1}`, p.pin, ...(p.castellated ? ['castellated'] : [])],
          x: p.x,
          y: p.y,
          layers,
          is_covered_with_solder_mask: false,
        });
      }
      for (const land of lands.get(p) ?? []) surfacePad(land, port);
      Object.assign(sourcePorts[i], { _pcb: port });
      // A castellated pad's centre is on the board's edge: tracks join it at its inner side, mid-way across its copper
      // ring (on the ring's very edge, the router may not count the join as in the pad)
      const join = p.castellated ? inward(board, p.x, p.y, (p.outer + (p.hole ?? p.outer)) / 4) : { x: p.x, y: p.y };
      if (p.castellated) Object.assign(port, join);
      for (const key of [sourcePorts[i].name, ...sourcePorts[i].port_hints])
        ports.set(`${part.name}.${key}`, { source: sourcePorts[i], pcb: port, x: join.x, y: join.y, layers });
      // one pin: one name and one number (a module's GND pins share a name, each its own number, and join inside it)
      const pin = `${part.name}.${sourcePorts[i].name}#${sourcePorts[i].pin_number}`,
        list = pinPads.get(pin) || [];
      ports.set(`${pin}#${list.length}`, { source: sourcePorts[i], pcb: port, x: join.x, y: join.y, layers }); // each pad of a pin by itself
      list.push({
        key: `${sourcePorts[i].name}#${sourcePorts[i].pin_number}#${list.length}`,
        names: [sourcePorts[i].name, ...sourcePorts[i].port_hints].map((n) => `${part.name}.${n}`),
        x: p.x,
        y: p.y,
        layers,
        reach: Math.max(p.w ?? 0, p.h ?? 0, p.outer ?? 0, p.rect?.w ?? 0, p.rect?.h ?? 0) / 2,
      });
      pinPads.set(pin, list);
    });
    for (const h of part.holes || []) {
      const q = at(h.x, h.y);
      add('pcb_hole', {
        ...own,
        ...drillOf(h, part.rotation ?? 0, mirror),
        x: q.x,
        y: q.y,
        is_covered_with_solder_mask: false,
      });
    }
    if (part.courtyard) {
      const turn = mirror * (part.courtyard.turn ?? 0);
      add('pcb_courtyard_rect', {
        ...own,
        layer: part.layer,
        ...boxOf(part.courtyard, at, size),
        ...(turn ? { ccw_rotation: turn } : {}),
      });
    }
    // A footprint's own marks, mirrored with it on the bottom: fab notes, the reference, the courtyard
    for (const e of fpEls) {
      if (e.type === 'pcb_fabrication_note_path')
        add(e.type, {
          ...own,
          layer: part.layer,
          route: e.route.map((q) => at(q.x, q.y)),
          stroke_width: e.stroke_width,
        });
      if (e.type === 'pcb_fabrication_note_text' || e.type === 'pcb_silkscreen_text')
        add(e.type, {
          anchor_alignment: 'center',
          anchor_position: at(e.anchor_position.x, e.anchor_position.y),
          font: e.font,
          font_size: e.type === 'pcb_silkscreen_text' ? (board.silk_text ?? 1) : e.font_size,
          layer: part.layer,
          ...(e.type === 'pcb_silkscreen_text'
            ? { text: e.text.replace('{REF}', part.name), ccw_rotation: 0 }
            : { ccw_rotation: mirror < 0 ? 180 : 0, text: e.text }),
          ...own,
        });
      if (e.type === 'pcb_courtyard_rect') {
        const c = size(e.width, e.height);
        add(e.type, { ...own, layer: part.layer, center: at(e.center.x, e.center.y), width: c.w, height: c.h });
      }
    }
  }

  // ---- planes: each plane net's pads reach its inner layer, through their own holes or a via each ----
  if (board.planes && copper.length < 4)
    refuse('pcb.fit', 'planes need a board of 4 layers or more (board.layers): the outer two carry the tracks', {
      field: 'board.layers',
      got: board.layers,
    });
  const netOf = new Map(); // `${part}.${pin}` -> net, for the pours
  for (const [net, spec] of Object.entries(board.nets || {}))
    for (const pin of Array.isArray(spec) ? spec : spec.pins) {
      if (netOf.has(pin) && netOf.get(pin) !== net)
        refuse(
          'pcb.fit',
          `${pin} is in two nets, ${netOf.get(pin)} and ${net}: a pin is on one net (join the nets, or take it out of one)`,
          { field: `board.nets.${net}`, got: pin },
        );
      netOf.set(pin, net);
    }
  for (const [net, spec] of Object.entries(board.planes || {})) for (const pin of spec.pins) netOf.set(pin, net);
  const { nets: planeNets = null, links = [] } = board.planes ? planeVias(out, add, board, copper) : {};
  if (board.copper) keptCopper(out, add, board, copper, planeNets || {});

  // ---- traces: drawn by rule, or left to the autorouter ----
  // (field: what names the pin, for the refusal: a net, or a track's end)
  const port = (part, name, field = 'board.nets') => {
    const p = ports.get(`${part}.${name}`);
    if (!p) refuse('pcb.name', `no port ${part}.${name}`, { field, got: `${part}.${name}` });
    return p;
  };
  const joined = new Map(); // `${part}.${pin}` -> its group: kept islands sharing a pin (meeting at a pad) are one group
  const groups = unionFind();
  for (const k of board.copper?.islands || []) {
    groups.add(k.id);
    for (const p of k.pins) {
      if (joined.has(p)) groups.join(joined.get(p), k.id);
      joined.set(p, k.id);
    }
  }
  for (const [p, g] of joined) joined.set(p, groups.find(g));
  const stubOf = new Map((board.copper?.stubs || []).map((b) => [b.pin, b]));
  const layStub = (stub, id) => {
    for (const g of board.copper.tracks.filter((x) => x.stub === stub.id))
      add('pcb_trace', {
        route: [
          { route_type: 'wire', x: g.a.x, y: g.a.y, width: g.width, layer: g.layer },
          { route_type: 'wire', x: g.b.x, y: g.b.y, width: g.width, layer: g.layer },
        ],
        source_trace_id: id,
        subcircuit_id: SUB,
        rulecad_kept: true,
      });
    for (const v of board.copper.vias.filter((x) => x.stub === stub.id)) {
      const tr = add('pcb_trace', {
        route: [
          { route_type: 'wire', x: v.x, y: v.y, width: Math.min(v.pad, 0.2), layer: 'top' },
          { route_type: 'via', x: v.x, y: v.y, from_layer: 'top', to_layer: 'bottom' },
        ],
        source_trace_id: id,
        subcircuit_id: SUB,
        rulecad_kept: true,
      });
      add('pcb_via', {
        pcb_trace_id: tr.pcb_trace_id,
        x: v.x,
        y: v.y,
        hole_diameter: v.hole,
        outer_diameter: v.pad,
        layers: copper,
        from_layer: 'top',
        to_layer: 'bottom',
        subcircuit_id: SUB,
      });
    }
  };
  // A pin with pads apart from each other (a USB-C socket's two VBUS pads, both its A4): joined by a track, as its net
  // joins the pin's first pad. Pads that touch (a half hole in its header pad) are one copper already, and a plane net's
  // pads each reach the plane
  const netNamed = (names) =>
    Object.entries(board.nets || {}).find(([, spec]) =>
      (Array.isArray(spec) ? spec : spec.pins).some((p) => names.includes(p)),
    )?.[0];
  const samePin = [...pinPads].flatMap(([pin, pads]) => {
    const net = pads.length > 1 && netNamed(pads[0].names),
      part = pin.slice(0, pin.indexOf('.'));
    if (
      pads.length < 2 ||
      !net ||
      board.planes?.[net] ||
      board.join_pads === false ||
      pads[0].names.some((n) => joined.has(n))
    )
      return []; // (or the source's kept copper joins them)
    return pads
      .slice(1)
      .filter(
        (q, i) =>
          Math.hypot(q.x - pads[i].x, q.y - pads[i].y) > q.reach + pads[i].reach ||
          !q.layers.some((l) => pads[i].layers.includes(l)), // (one each side of the board: they don't touch)
      )
      .map((q) => ({ from: [part, pads[0].key], to: [part, q.key], width: board.track, net }));
  });
  const toRoute = [],
    traces = [...(board.traces || []), ...netTraces(board, port, joined), ...links, ...samePin];
  for (const [nth, t] of traces.entries()) {
    const a = port(...t.from, `board.traces[${nth}].from`),
      b = port(...t.to, `board.traces[${nth}].to`);
    const st = add('source_trace', {
      connected_source_port_ids: [a.source.source_port_id, b.source.source_port_id],
      connected_source_net_ids: [],
      subcircuit_id: SUB,
      display_name: `.${t.from.join(' > .')} to .${t.to.join(' > .')}`,
      min_trace_thickness: t.width,
      ...(t.net ? { rulecad_net: t.net } : {}),
    }); // (the net's name: KiCad's files carry it)
    if (!t.path) {
      // a kept escape (stub) from either pin: laid as part of this connection, which is routed from its end
      const ends = [a, b].map((q, i) => {
        const stub = stubOf.get([t.from, t.to][i].join('.'));
        if (!stub) return q;
        stubOf.delete([t.from, t.to][i].join('.'));
        layStub(stub, st.source_trace_id);
        return { ...q, x: stub.end.x, y: stub.end.y, layers: [stub.end.layer] };
      });
      toRoute.push({ t, a: ends[0], b: ends[1], id: st.source_trace_id });
      continue;
    }
    // A drawn track runs on the layer its first pad is on (a through-hole pad: the front)
    const layer = t.layer ?? (a.layers.length === 1 ? a.layers[0] : 'top'); // or the layer it names
    const pts = [{ x: a.x, y: a.y }, ...t.path, { x: b.x, y: b.y }];
    add('pcb_trace', {
      route: pts.map((q, i) => ({
        route_type: 'wire',
        x: q.x,
        y: q.y,
        width: t.width,
        layer,
        ...(i === 0 ? { start_pcb_port_id: a.pcb.pcb_port_id } : {}),
        ...(i === pts.length - 1 ? { end_pcb_port_id: b.pcb.pcb_port_id } : {}),
      })),
      source_trace_id: st.source_trace_id,
      subcircuit_id: SUB,
    });
  }

  // ---- silkscreen and mounting holes ----
  for (const s of board.silk) {
    if (s.rect)
      add('pcb_silkscreen_rect', {
        pcb_component_id: null,
        layer: s.layer ?? 'top',
        center: { x: s.rect.x, y: s.rect.y },
        width: s.rect.w,
        height: s.rect.h,
        subcircuit_id: SUB,
        stroke_width: Math.max(board.silk_line ?? 0.15, Math.min(s.rect.w, s.rect.h)),
        is_filled: true,
      }); // (a bar: stroked as thick as it is, it's solid)
    else
      add('pcb_silkscreen_text', {
        anchor_alignment: 'center',
        anchor_position: { x: s.x, y: s.y },
        font: 'tscircuit2024',
        font_size: s.size,
        layer: s.layer ?? 'top',
        text: s.text,
        ccw_rotation: s.rotation ?? 0,
        pcb_component_id: null,
        subcircuit_id: SUB,
        ...(s.to ? { rulecad_to: s.to } : {}),
      }); // an arrow to what it names, drawn once the label's place is final
  }
  for (const h of board.holes || [])
    add('pcb_hole', {
      ...drillOf(h),
      x: h.x,
      y: h.y,
      is_covered_with_solder_mask: false,
      subcircuit_id: SUB,
      ...(h.keepout ? { rulecad_keepout: h.keepout } : {}),
    }); // a screw head's room: no track within keepout (mm, from its centre)

  // ---- the autorouter: what the rules don't draw ----
  if (toRoute.length) {
    if (!board.autoroute)
      refuse('pcb.unrouted', `${toRoute.length} connections have no track and the board isn't autorouted`, {
        field: 'board.autoroute',
        got: board.autoroute,
      });
    const routed = given(
      'render, what its route function gave back',
      'o.route',
      await route(out, toRoute, board),
      ROUTED,
    );
    // what the repair after routing did (defaultRouter): its attempts, the most router steps one took (none counted for
    // one read back from the route cache), and how many the safety clock stopped, which the checks warn of
    if (routed.repair) out.find((e) => e.type === 'pcb_board').rulecad_repair = routed.repair;
    for (const r of routed.traces) {
      const t = add('pcb_trace', {
        route: r.route,
        source_trace_id: r.source_trace_id,
        subcircuit_id: SUB,
        rulecad_routed: true,
      });
      for (const v of r.vias)
        add('pcb_via', { pcb_trace_id: t.pcb_trace_id, ...v, layers: copper, subcircuit_id: SUB }); // whose via it is: the checks need it
    }
    // kept copper laid once routed (an island marked after): unseen by the router, so the rest routes as it would
    // without it; smoothing and the checks see it
    if (board.copper?.islands.some((k) => k.after)) keptCopper(out, add, board, copper, planeNets || {}, true);
    if (board.smooth) await smoothRouted(out, board);
    if (board.via_hole_gap) await viaHoleRepair(out, board.via_hole_gap, board.neck);
    if (board.track_gap && board.neck) await gapRepair(out, board.track_gap, board.neck);
    if (board.finish) await finishTracks(out, board);
  }
  if (planeNets) await pours(out, add, board, planeNets, netOf);
  if (board.silk?.length) clearSilkAfter(out, add, board);

  schematic(out, add, placed, { ...board, traces }, port, netOf);
  return out;
}
