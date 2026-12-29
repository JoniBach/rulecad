// The schematic: each part's ports, the nets they join, and each part at the place the board gives it with wires
// between neighbours.
import { symbols } from 'schematic-symbols';
import { SUB } from './board-basics.mjs';
import { refuse, whole } from './given.mjs';

/**
 * A part's port names, in pad order: a switch's pin1 and pin2, a diode's cathode and anode by its pads (diodePorts), a
 * chip's pins by label.
 * @param {{ ftype: string, pads?: object[], sch?: object }} part @param {object[]} pads its pads
 * @param {string} field where the board has the part, for a refusal: board.parts[0]
 * @returns {{ name: string, n: number, hints: string[] }[]}
 */
export function portNames(part, pads, field) {
  if (part.ftype === 'simple_diode') return diodePorts(part, pads, field);
  return (part.pads || pads).map((p) => {
    const n = Number(p.pin.replace(/\D/g, '')),
      label = part.sch?.pinLabels?.[p.pin];
    return { name: label || p.pin, n, hints: label ? [label, p.pin, String(n)] : [p.pin, String(n)] };
  });
}

// A diode's two ports, each named for the end of the diode its pad is. A pad that says which end it is (do35's
// 'cathode' and 'anode') is that end; otherwise pad 1 is the cathode (K) and pad 2 the anode (A), as KiCad's diode
// footprints and assemblers number them. The cathode is port 1 and the anode port 2, whatever order the pads come in,
// so a KiCad export and a placement file give pad 1 as the cathode, and the band goes at that end.
function diodePorts(part, pads, field) {
  if (pads.length !== 2)
    refuse('pcb.fit', `${part.name}: a diode has two pads, one for each end, and this one has ${pads.length}`, {
      field: `${field}.${part.footprint ? 'footprint' : 'pads'}`,
      got: part.footprint ?? part.pads,
    });
  const said = pads.map((p) =>
    /^(anode|a)$/i.test(p.pin) ? 'anode' : /^(cathode|k)$/i.test(p.pin) ? 'cathode' : null,
  );
  const other = (end) => (end === 'anode' ? 'cathode' : 'anode');
  const byNumber = (p) => (Number(String(p.hint ?? p.pin).replace(/\D/g, '')) === 1 ? 'cathode' : 'anode');
  const ends = said.map((s, i) => s ?? (said[1 - i] ? other(said[1 - i]) : byNumber(pads[i])));
  if (ends[0] === ends[1])
    refuse(
      'pcb.fit',
      `${part.name}: both of the diode's pads are its ${ends[0]}. Name one pad 'cathode' and the other 'anode', or number them 1 (cathode) and 2 (anode)`,
      { field: `${field}.${part.footprint ? 'footprint' : 'pads'}`, got: part.footprint ?? part.pads },
    );
  return ends.map((end) =>
    end === 'cathode'
      ? { name: 'pin1', n: 1, end, hints: ['pin1', 'cathode', 'neg', 'K', '1'] }
      : { name: 'pin2', n: 2, end, hints: ['pin2', 'anode', 'pos', 'A', '2'] },
  );
}

// A net's connections: its pins joined by the shortest set of straight links between them (Prim's minimum spanning
// tree, ties to the earlier pin), so the router gets short, sensible connections to route rather than a long chain
export function netTraces(board, port, joined = new Map()) {
  const diodes = (board.parts || []).filter((q) => q.ftype === 'simple_diode').map((q) => q.name);
  return Object.entries(board.nets || {}).flatMap(([net, spec]) => {
    const field = `board.nets.${net}`;
    const list = Array.isArray(spec) ? spec : spec.pins,
      width = (Array.isArray(spec) ? undefined : spec.width) ?? board.track;
    if (!width)
      refuse(
        'pcb.input',
        `net ${net}: no track width. Give the board a track width (board.track) or the net one ({ pins, width })`,
        { field: 'board.track', got: board.track },
      );
    const pins = list.map((p) => {
      const i = String(p).indexOf('.');
      if (i < 1) refuse('pcb.input', `net ${net}: "${p}" should name a part and a pin, like U1.GND`, { field, got: p });
      return [p.slice(0, i), p.slice(i + 1)];
    });
    // Pins the source's kept copper already joins come in together: only the joins between them are routed
    const at = pins.map((p) => port(...p, field)),
      group = pins.map((p) => joined.get(p.join('.'))),
      links = [];
    // a net on both ends of one diode joins its cathode to its anode: the diode is shorted, and does nothing
    for (const d of diodes) {
      const ends = new Set(pins.flatMap((p, i) => (p[0] === d ? [at[i].source.name] : [])));
      if (ends.size > 1)
        refuse(
          'pcb.fit',
          `net ${net}: it joins both ends of diode ${d} (its cathode and its anode), which shorts the diode: take one of them off the net`,
          { field, got: spec },
        );
    }
    const linked = [],
      take = (i) => {
        for (let j = 0; j < pins.length; j++)
          if (j === i || (group[i] && group[j] === group[i])) if (!linked.includes(j)) linked.push(j);
      };
    take(0);
    while (linked.length < pins.length) {
      let best = null;
      for (const a of linked)
        for (let b = 0; b < pins.length; b++) {
          if (linked.includes(b)) continue;
          const d = Math.hypot(at[a].x - at[b].x, at[a].y - at[b].y);
          if (!best || d < best.d) best = { a, b, d };
        }
      take(best.b);
      links.push({ from: pins[best.a], to: pins[best.b], width, net });
    }
    return links;
  });
}

// Has the part a place of its own on the schematic? Only when its sch gives both x and y as numbers: mx(), pico(),
// hybridSwitch() and do35() hand on an empty sch ({}) when given none, and a sch that only names pins has no place
// either (issue #590: such a part was drawn at no position at all)
const hasPlace = (part) => Number.isFinite(part.sch?.x) && Number.isFinite(part.sch?.y);
// Parts with no place of their own on the schematic (a clone's: their board places would pile them up) go in rows,
// biggest first, with room between for the net labels on their pins: each is given its place, at
function placeInRows(placed) {
  const auto = placed.filter((p) => !hasPlace(p.part)),
    row = { x: 0, y: 0, h: 0 },
    width = Math.max(12, Math.sqrt(auto.length) * 3.5);
  for (const p of [...auto].sort((a, b) => b.sourcePorts.length - a.sourcePorts.length)) {
    const pins = new Set(p.sourcePorts.map((sp) => sp.name)).size;
    const w = 1.9 + 2 * 2.2,
      h = (Math.ceil(pins / 2) + 1) * 0.2 + 0.8; // the box, its pins' labels either side, its title
    if (row.x > 0 && row.x + w > width) {
      row.x = 0;
      row.y -= row.h;
      row.h = 0;
    }
    p.at = { x: row.x + w / 2, y: row.y - h / 2 };
    row.x += w;
    row.h = Math.max(row.h, h);
  }
}

// ---- the schematic: each part at the place the board gives it, wires between neighbours, labels to the chip ----
export function schematic(out, add, placed, board, port, netOf = new Map()) {
  const sch = new Map(),
    named = new Set(); // the drawn pins that carry their net's name already (one for all of a pin's pads)
  placeInRows(placed);
  for (const { part, comp, sourcePorts, at } of placed) {
    const s = hasPlace(part) ? part.sch : at;
    if (part.ftype === 'simple_chip') {
      // a box: pins 1 to 20 down the left, 21 to 40 up the right, 0.2 apart
      // laid out here, a pin with several pads (a chip's centre pad and its thermal holes) is drawn once
      const shown = at
        ? sourcePorts.filter((sp, i) => sourcePorts.findIndex((o) => o.name === sp.name) === i)
        : sourcePorts;
      const half = Math.ceil(shown.length / 2),
        size = { width: 1.9, height: (half + 1) * 0.2 };
      const c = add('schematic_component', {
        center: { x: s.x, y: s.y },
        rotation: 0,
        size,
        pin_spacing: 0.2,
        port_labels: part.sch?.pinLabels || {},
        source_component_id: comp.source_component_id,
        is_box_with_pins: true,
        schematic_group_id: 'schematic_group_0',
      });
      add('schematic_text', {
        text: at ? `${part.name}${part.value ? ` ${part.value}` : ''}` : (part.mpn ?? part.name),
        schematic_component_id: c.schematic_component_id,
        anchor: 'left',
        rotation: 0,
        position: { x: s.x - size.width / 2, y: s.y - size.height / 2 - 0.23 },
        color: '#006464',
        font_size: 0.18,
      });
      shown.forEach((sp, i) => {
        const left = i < half,
          k = left ? i : shown.length - 1 - i,
          side = left ? 'left' : 'right';
        const center = { x: s.x + (left ? -1 : 1) * (size.width / 2 + 0.4), y: s.y + size.height / 2 - 0.2 * (k + 1) };
        const sp2 = add('schematic_port', {
          schematic_component_id: c.schematic_component_id,
          center,
          source_port_id: sp.source_port_id,
          facing_direction: side,
          distance_from_component_edge: 0.4,
          side_of_component: side,
          pin_number: sp.pin_number,
          true_ccw_index: i,
          display_pin_label: sp.name.replace(/^pin/, ''),
        });
        sch.set(sp.source_port_id, sp2);
        // laid out here: each pin labelled with its net, in place of wires across the sheet
        const net = at && [sp.name, ...(sp.port_hints || [])].map((k) => netOf.get(`${part.name}.${k}`)).find(Boolean);
        if (net) {
          named.add(sp2);
          add('schematic_net_label', {
            text: net.replace(/^\//, ''),
            anchor_position: center,
            center,
            anchor_side: left ? 'right' : 'left',
            source_port_id: sp.source_port_id,
          });
        }
      });
      for (const sp of sourcePorts)
        if (!sch.has(sp.source_port_id))
          sch.set(sp.source_port_id, sch.get(shown.find((o) => o.name === sp.name).source_port_id)); // its other pads: drawn as one
      continue;
    }
    const symbol = symbols[part.ftype === 'simple_diode' ? 'diode_down' : 'spst_switch_right'];
    const c = add('schematic_component', {
      center: { x: s.x, y: s.y },
      rotation: 0,
      size: symbol.size,
      source_component_id: comp.source_component_id,
      is_box_with_pins: true,
      symbol_name: part.ftype === 'simple_diode' ? 'diode_down' : 'spst_switch_right',
      schematic_group_id: 'schematic_group_0',
    });
    // one symbol pin per pin: a pin with more than one pad (a hybrid switch's) draws its other pads as that one
    const firsts = sourcePorts.filter((sp, i) => sourcePorts.findIndex((o) => o.name === sp.name) === i);
    if (firsts.length > symbol.ports.length)
      refuse(
        'pcb.fit',
        `${part.name}: ${whole(part.ftype)} is drawn on the schematic with ${symbol.ports.length} pins, and this part has ${firsts.length}: give a part of more pins ftype 'simple_chip'`,
        { field: `board.parts[${board.parts.indexOf(part)}].ftype`, got: part.ftype },
      );
    firsts.forEach((sp, i) => {
      // (the diode symbol's first port is its anode, at the top: each diode port goes to its own end of the symbol)
      const k = part.ftype === 'simple_diode' ? (sp.port_hints.includes('anode') ? 0 : 1) : i;
      const q = symbol.ports[k],
        center = { x: s.x + q.x - symbol.center.x, y: s.y + q.y - symbol.center.y };
      sch.set(
        sp.source_port_id,
        add('schematic_port', {
          schematic_component_id: c.schematic_component_id,
          center,
          source_port_id: sp.source_port_id,
          facing_direction: part.ftype === 'simple_diode' ? (k ? 'down' : 'up') : k ? 'right' : 'left',
          distance_from_component_edge: 0.4,
        }),
      );
    });
    for (const sp of sourcePorts)
      if (!sch.has(sp.source_port_id))
        sch.set(sp.source_port_id, sch.get(firsts.find((o) => o.name === sp.name).source_port_id));
  }
  // A wire between two parts' pins (L-shaped), or for a connection to the chip, a label at each end naming the pin
  // (only a chip laid out here has its nets' names on its pins: a switch or a diode laid out here has a symbol, and
  // keeps its wires and labels as one placed by its board does; so does a chip's pin joined by a drawn track of no net)
  for (const t of board.traces) {
    const a = port(...t.from),
      b = port(...t.to),
      pa = sch.get(a.source.source_port_id),
      pb = sch.get(b.source.source_port_id);
    if (named.has(pa) && named.has(pb)) continue; // both carry their net's name already
    const chip = [a, b].find((q) => placed.find((p) => p.sourcePorts.includes(q.source)).part.ftype === 'simple_chip');
    if (chip || t.net) {
      // a net's ends are labelled with the net's name
      // At the chip, the label points out from its side of the box; at the matrix, it hangs below the pin
      for (const [q, sp] of [
        [pa, a],
        [pb, b],
      ]) {
        if (named.has(q)) continue;
        add('schematic_net_label', {
          text: t.net?.replace(/^\//, '') ?? chip.source.name, // (as on a chip laid out here)
          anchor_position: q.center,
          center: q.center,
          anchor_side: q.side_of_component === 'left' ? 'right' : q.side_of_component === 'right' ? 'left' : 'top',
          source_port_id: sp.source.source_port_id,
        });
      }
      continue;
    }
    const corner = { x: pb.center.x, y: pa.center.y };
    add('schematic_trace', {
      source_trace_id: `${pa.schematic_port_id}-${pb.schematic_port_id}`,
      junctions: [],
      edges: [
        { from: pa.center, to: corner },
        { from: corner, to: pb.center },
      ].filter((e) => e.from.x !== e.to.x || e.from.y !== e.to.y),
    });
  }
  add('schematic_group', {
    is_subcircuit: true,
    subcircuit_id: SUB,
    name: 'board',
    center: { x: 0, y: 0 },
    width: 0,
    height: 0,
    schematic_component_ids: [],
    source_group_id: 'source_group_0',
  });
}
