// Copper layers and planes: each plane pin's via or a track to one, then the pours that fill the inner layers.
import { SUB, holeSize, padsByPin, smtBounds } from './board-basics.mjs';
import { insidePoints, toSegment } from './geometry.mjs';
import { refuse, whole } from './given.mjs';

// Copper layers, top to bottom: 2, 4 or 6
export function copperLayers(n) {
  if (![2, 4, 6].includes(n))
    refuse('pcb.input', `a board has 2, 4 or 6 copper layers, not ${typeof n === 'number' ? n : whole(n)}`, {
      field: 'board.layers',
      got: n,
    });
  return ['top', ...Array.from({ length: n - 2 }, (_, i) => `inner${i + 1}`), 'bottom'];
}

// Plane vias. Each pad of a plane net gets to the plane: a plated hole goes through it already (and so does an SMD pad
// with one of its pin's plated holes in it: a chip's centre pad with its thermal vias); an SMD pad gets a via beside it
// and a short track (the nearest clear spot, outward from its part first); failing that, a track to a via of its net nearby; failing that, a link for the router to
// the nearest pad of its net that reaches the plane. Returns { nets: { net: { layer, id } }, links }.
export function planeVias(out, add, board, copper) {
  const b = out.find((e) => e.type === 'pcb_board'),
    clear = board.plane_clearance ?? 0.2,
    via = { hole: board.via_hole ?? 0.3, pad: board.via_pad ?? 0.8 };
  const width = board.plane_track ?? board.track ?? 0.25,
    pins = padsByPin(out),
    nets = {},
    stuck = [];
  const rects = out
    .filter((e) => e.type === 'pcb_smtpad')
    .map((e) => ({ id: e.pcb_smtpad_id, layer: e.layer, ...smtBounds(e) }));
  const circles = [
    ...out
      .filter((e) => e.type === 'pcb_plated_hole')
      .map((e) => ({ id: e.pcb_plated_hole_id, x: e.x, y: e.y, r: Math.max(holeSize(e).w, holeSize(e).h) / 2 })),
    ...out
      .filter((e) => e.type === 'pcb_hole')
      .map((e) => ({ id: e.pcb_hole_id, x: e.x, y: e.y, r: e.hole_diameter / 2 })),
  ];
  const segs = [],
    sameNet = Object.fromEntries(Object.keys(board.planes).map((n) => [n, []])); // plane tracks drawn so far; each net's vias
  const kept = board.copper || { tracks: [], vias: [], islands: [] }; // the source's copper, kept: in the way, and some pads already reach their plane by it
  const laterIds = new Set((kept.islands || []).filter((k) => k.after).map((k) => k.id)); // (laid once routed: not in the router's way)
  for (const g of kept.tracks)
    if ((g.layer === 'top' || g.layer === 'bottom') && !laterIds.has(g.island))
      segs.push({ a: g.a, b: g.b, layer: g.layer, w: g.width });
  for (const v of kept.vias)
    if (!laterIds.has(v.island)) circles.push({ id: `kept${circles.length}`, x: v.x, y: v.y, r: v.pad / 2 });
  const reachedBy = new Set(kept.islands.filter((k) => k.via && board.planes[k.net]).flatMap((k) => k.pins));
  const toRect = (x, y, q) =>
    Math.hypot(Math.max(Math.abs(x - q.x) - q.w / 2, 0), Math.max(Math.abs(y - q.y) - q.h / 2, 0));
  const toSeg = (x, y, a, c) => toSegment({ x, y }, a, c);
  const edge = (x, y) => {
    // how far inside the board
    if (!b.outline)
      return Math.min(
        x - (b.center.x - b.width / 2),
        b.center.x + b.width / 2 - x,
        y - (b.center.y - b.height / 2),
        b.center.y + b.height / 2 - y,
      );
    let d = Infinity;
    for (let i = 0; i < b.outline.length; i++)
      d = Math.min(d, toSeg(x, y, b.outline[i], b.outline[(i + 1) % b.outline.length]));
    return insidePoints(b.outline, { x, y }) ? d : -d;
  };
  const viaFree = (x, y, own) =>
    edge(x, y) >= via.pad / 2 + (b.min_board_edge_clearance ?? 0.2) &&
    rects.every((q) => toRect(x, y, q) >= via.pad / 2 + (q.id === own ? 0.1 : clear)) &&
    circles.every((c) => Math.hypot(x - c.x, y - c.y) >= c.r + via.pad / 2 + clear) &&
    segs.every((g) => toSeg(x, y, g.a, g.b) >= via.pad / 2 + (g.w ?? width) / 2 + clear);
  const trackFree = (a, c, layer, own) => {
    const n = Math.max(2, Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) / 0.05));
    for (let i = 0; i <= n; i++) {
      const x = a.x + ((c.x - a.x) * i) / n,
        y = a.y + ((c.y - a.y) * i) / n;
      if (rects.some((q) => q.id !== own && q.layer === layer && toRect(x, y, q) < width / 2 + clear)) return false;
      if (circles.some((q) => Math.hypot(x - q.x, y - q.y) < q.r + width / 2 + clear)) return false;
      if (segs.some((g) => g.layer === layer && toSeg(x, y, g.a, g.b) < width / 2 + (g.w ?? width) / 2 + clear))
        return false;
    }
    return true;
  };
  const comps = new Map(out.filter((e) => e.type === 'pcb_component').map((e) => [e.pcb_component_id, e.center]));
  for (const [name, spec] of Object.entries(board.planes)) {
    if (!copper.includes(spec.layer) || /^(top|bottom)$/.test(spec.layer))
      refuse(
        'pcb.name',
        `plane ${name}: "${spec.layer}" isn't an inner layer of this board (${copper.slice(1, -1).join(', ')})`,
        { field: `board.planes.${name}.layer`, got: spec.layer },
      );
    const net = add('source_net', {
      name,
      member_source_group_ids: [],
      is_ground: /gnd|ground/i.test(name),
      is_power: /^\+|vcc|vdd|3v3|5v/i.test(name),
      subcircuit_id: SUB,
    });
    nets[name] = { layer: spec.layer, id: net.source_net_id };
    for (const pin of spec.pins) {
      if (reachedBy.has(pin)) continue; // the source's own via, kept, takes it to the plane (keptCopper records it)
      const found = pins.get(pin);
      if (!found) refuse('pcb.name', `plane ${name}: no pin ${pin}`, { field: `board.planes.${name}.pins`, got: pin });
      for (const { e, sp } of found) {
        // (the bare land round a plated hole is one pad with it, on its port: the hole reaches the plane)
        if (e.type === 'pcb_smtpad' && found.some((f) => f.e !== e && f.e.pcb_port_id === e.pcb_port_id)) continue;
        const st = add('source_trace', {
          connected_source_port_ids: [sp.source_port_id],
          connected_source_net_ids: [net.source_net_id],
          subcircuit_id: SUB,
          display_name: `${pin} to ${name}`,
        });
        if (e.type === 'pcb_plated_hole') continue; // its barrel reaches every layer
        const sb = smtBounds(e); // a pad with a plated hole of its own pin in it (a chip's centre pad with its thermal vias) has one too
        if (
          found.some(
            (f) =>
              f.e.type === 'pcb_plated_hole' &&
              Math.abs(f.e.x - sb.x) <= sb.w / 2 &&
              Math.abs(f.e.y - sb.y) <= sb.h / 2,
          )
        )
          continue;
        const pad = { x: e.x ?? smtBounds(e).x, y: e.y ?? smtBounds(e).y, ...smtBounds(e) },
          start = { route_type: 'wire', x: pad.x, y: pad.y, width, layer: e.layer, start_pcb_port_id: e.pcb_port_id };
        const viaAt = (x, y) => ({
          route_type: 'via',
          x,
          y,
          from_layer: e.layer,
          to_layer: e.layer === 'top' ? 'bottom' : 'top',
        });
        const places = [];
        {
          const c = comps.get(e.pcb_component_id) || pad,
            out0 = Math.atan2(pad.y - c.y, pad.x - c.x) || 0;
          const tries = [];
          for (const gap of [0.1, 0.25, 0.45, 0.7, 1, 1.4])
            for (let k = 0; k < 16; k++) {
              const a = out0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8),
                ca = Math.cos(a),
                sa = Math.sin(a);
              const reach =
                Math.min(
                  Math.abs(ca) > 1e-9 ? pad.w / 2 / Math.abs(ca) : Infinity,
                  Math.abs(sa) > 1e-9 ? pad.h / 2 / Math.abs(sa) : Infinity,
                ) +
                gap +
                via.pad / 2;
              tries.push({ x: pad.x + ca * reach, y: pad.y + sa * reach });
            }
          const ok = tries.find(
            (t) => viaFree(t.x, t.y, e.pcb_smtpad_id) && trackFree(pad, t, e.layer, e.pcb_smtpad_id),
          );
          // no room for its own: a short track to a via of the same net already placed, if one is clear to reach
          const shared =
            !ok &&
            sameNet[name]
              .map((v) => ({ ...v, d: Math.hypot(v.x - pad.x, v.y - pad.y) }))
              .filter((v) => v.d <= 3)
              .sort((a, c) => a.d - c.d)
              .find((v) => trackFree(pad, v, e.layer, e.pcb_smtpad_id));
          if (!ok && !shared) {
            stuck.push({ pin, name, x: pad.x, y: pad.y });
            continue;
          }
          segs.push({ a: { x: pad.x, y: pad.y }, b: ok || shared, layer: e.layer });
          if (shared) {
            add('pcb_trace', {
              route: [start, { route_type: 'wire', x: shared.x, y: shared.y, width, layer: e.layer }],
              source_trace_id: st.source_trace_id,
              subcircuit_id: SUB,
            });
            continue;
          }
          places.push(ok);
        }
        const route = [
          start,
          ...places.flatMap((v, i) => [
            { route_type: 'wire', x: v.x, y: v.y, width, layer: e.layer },
            viaAt(v.x, v.y),
            ...(i < places.length - 1 ? [{ route_type: 'wire', x: v.x, y: v.y, width, layer: e.layer }] : []),
          ]),
        ];
        const t = add('pcb_trace', { route, source_trace_id: st.source_trace_id, subcircuit_id: SUB });
        for (const v of places) {
          sameNet[name].push(v);
          add('pcb_via', {
            pcb_trace_id: t.pcb_trace_id,
            x: v.x,
            y: v.y,
            hole_diameter: via.hole,
            outer_diameter: via.pad,
            layers: copper,
            from_layer: e.layer,
            to_layer: viaAt().to_layer,
            subcircuit_id: SUB,
          });
          circles.push({ id: `via${circles.length}`, x: v.x, y: v.y, r: via.pad / 2 });
        }
      }
    }
  }
  // Pads with no room for a via, nor one in reach: a routed track to the nearest pad of the same net that reaches the
  // plane, as a board's power pins between close neighbours are wired. Its source trace to the net goes (the track joins it)
  const reached = new Map(Object.keys(board.planes).map((n) => [n, []]));
  for (const t of out.filter((x) => x.type === 'pcb_trace' && x.route[0].start_pcb_port_id)) {
    const st = out.find((x) => x.source_trace_id === t.source_trace_id),
      n = out.find((x) => x.type === 'source_net' && x.source_net_id === st.connected_source_net_ids?.[0])?.name;
    if (n)
      reached.get(n).push({
        x: t.route[0].x,
        y: t.route[0].y,
        pin: [...pins].find(([, l]) => l.some((q) => q.e.pcb_port_id === t.route[0].start_pcb_port_id))?.[0],
      });
  }
  const links = [];
  for (const s of stuck) {
    const to = reached
      .get(s.name)
      .filter((r) => r.pin && r.pin !== s.pin)
      .sort((a, c) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(c.x - s.x, c.y - s.y))[0];
    if (!to)
      refuse(
        'pcb.fit',
        `no way for ${s.pin} to reach the ${s.name} plane: no room for a via, and no other pad of ${s.name} reaches it`,
        { field: `board.planes.${s.name}.pins`, got: s.pin },
      );
    const i = out.findIndex((x) => x.type === 'source_trace' && x.display_name === `${s.pin} to ${s.name}`);
    if (i >= 0) out.splice(i, 1);
    const cut = (q) => {
      const k = q.indexOf('.');
      return [q.slice(0, k), q.slice(k + 1)];
    };
    links.push({ from: cut(s.pin), to: cut(to.pin), width });
  }
  return { nets, links };
}

/**
 * Load the copper pour solver, which pours the planes, with its geometry (a build of Manifold, WASM), as the first
 * board with planes would; it is kept, and loaded only the first time. Its loader finds its .wasm file by an option it
 * looks up on an object that inherits from Object.prototype (the solver gives it none), so cad's sandbox calls this
 * before a board's design runs, leaving the design nothing to redirect (issue #779). Hands nothing back: the design
 * gets v.pcb, and no way through it to the solver's own module.
 * @returns {Promise<void>}
 */
export async function planesReady() {
  await (await import('@tscircuit/copper-pour-solver')).initializeManifoldGeometry();
}
// The planes: each net's copper filling its inner layer, clear of every other net's holes and vias (tscircuit's copper
// pour solver), joined to its own by thermal spokes
export async function pours(out, add, board, nets, netOf) {
  await planesReady();
  const { CopperPourPipelineSolver } = await import('@tscircuit/copper-pour-solver');
  const b = out.find((e) => e.type === 'pcb_board'),
    comp = new Map(out.filter((e) => e.type === 'source_component').map((e) => [e.source_component_id, e.name]));
  const src = new Map(out.filter((e) => e.type === 'source_port').map((e) => [e.source_port_id, e]));
  const portNet = (id) => {
    const sp = src.get(out.find((e) => e.pcb_port_id === id && e.type === 'pcb_port')?.source_port_id);
    if (!sp) return null;
    for (const k of [sp.name, ...(sp.port_hints || [])]) {
      const n = netOf.get(`${comp.get(sp.source_component_id)}.${k}`);
      if (n) return n;
    }
    return null;
  };
  const traceNet = new Map();
  for (const t of out.filter((e) => e.type === 'source_trace')) {
    const n = t.connected_source_net_ids?.length
      ? out.find((e) => e.source_net_id === t.connected_source_net_ids[0] && e.type === 'source_net')?.name
      : (() => {
          for (const id of t.connected_source_port_ids) {
            const pp = out.find((e) => e.type === 'pcb_port' && e.source_port_id === id);
            const n2 = pp && portNet(pp.pcb_port_id);
            if (n2) return n2;
          }
          return null;
        })();
    traceNet.set(t.source_trace_id, n);
  }
  const pcbTraceNet = new Map(
    out.filter((e) => e.type === 'pcb_trace').map((e) => [e.pcb_trace_id, traceNet.get(e.source_trace_id)]),
  );
  const outline = b.outline || [
    { x: b.center.x - b.width / 2, y: b.center.y - b.height / 2 },
    { x: b.center.x + b.width / 2, y: b.center.y - b.height / 2 },
    { x: b.center.x + b.width / 2, y: b.center.y + b.height / 2 },
    { x: b.center.x - b.width / 2, y: b.center.y + b.height / 2 },
  ];
  const bounds = {
    minX: Math.min(...outline.map((p) => p.x)),
    maxX: Math.max(...outline.map((p) => p.x)),
    minY: Math.min(...outline.map((p) => p.y)),
    maxY: Math.max(...outline.map((p) => p.y)),
  };
  for (const [name, { layer, id }] of Object.entries(nets)) {
    const pads = [
      ...out
        .filter((e) => e.type === 'pcb_plated_hole')
        .map((e) => {
          const { w, h } = holeSize(e),
            key = portNet(e.pcb_port_id) ?? `none:${e.pcb_plated_hole_id}`;
          return e.shape === 'circle'
            ? {
                padId: e.pcb_plated_hole_id,
                connectivityKey: key,
                layer,
                shape: 'circle',
                x: e.x,
                y: e.y,
                radius: w / 2,
                isPlatedHole: true,
              }
            : {
                padId: e.pcb_plated_hole_id,
                connectivityKey: key,
                layer,
                shape: 'pill',
                x: e.x,
                y: e.y,
                width: w,
                height: h,
                radius: Math.min(w, h) / 2,
                ccwRotation: 0,
                isPlatedHole: true,
              };
        }),
      ...out
        .filter((e) => e.type === 'pcb_via')
        .map((e) => ({
          padId: e.pcb_via_id,
          connectivityKey: pcbTraceNet.get(e.pcb_trace_id) ?? `none:${e.pcb_via_id}`,
          layer,
          shape: 'circle',
          x: e.x,
          y: e.y,
          radius: e.outer_diameter / 2,
        })),
      ...out
        .filter((e) => e.type === 'pcb_hole')
        .map((e) => ({
          padId: e.pcb_hole_id,
          connectivityKey: `hole:${e.pcb_hole_id}`,
          layer,
          shape: 'circle',
          x: e.x,
          y: e.y,
          radius: e.hole_diameter / 2,
        })),
      ...out
        .filter((e) => e.type === 'pcb_trace' && e.route.some((p) => p.layer === layer))
        .map((e) => ({
          padId: e.pcb_trace_id,
          connectivityKey: pcbTraceNet.get(e.pcb_trace_id) ?? `none:${e.pcb_trace_id}`,
          layer,
          shape: 'trace',
          width: e.route[0].width,
          segments: e.route.filter((p) => p.route_type === 'wire').map((p) => ({ x: p.x, y: p.y })),
        })),
    ];
    const solver = new CopperPourPipelineSolver({
      pads,
      regionsForPour: [
        {
          shape: 'rect',
          layer,
          bounds,
          outline,
          connectivityKey: name,
          padMargin: board.plane_clearance ?? 0.2,
          traceMargin: board.plane_clearance ?? 0.2,
          board_edge_margin: board.plane_edge ?? 0.3,
          use_thermal_reliefs: true,
          thermal_relief_spoke_width: 0.3,
          thermal_relief_spoke_count: 4,
        },
      ],
    });
    solver.solve();
    if (solver.failed)
      refuse('pcb.fit', `the ${name} plane couldn't be drawn: ${solver.error || 'no reason given'}`, {
        field: `board.planes.${name}`,
        got: board.planes[name],
      });
    for (const shape of solver.getOutput().brep_shapes)
      add('pcb_copper_pour', {
        layer,
        shape: 'brep',
        brep_shape: shape,
        source_net_id: id,
        covered_with_solder_mask: true,
        subcircuit_id: SUB,
      });
  }
}
