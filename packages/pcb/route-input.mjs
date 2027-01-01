// The board as the autorouter is given it (routeInput): obstacles, the connections to route and the room to route them
// in; and where a routed track changes layer (layerChanges).
import { refuse } from './given.mjs';
import { holeSize, smtBounds, strips } from './board-basics.mjs';
import { holeShape } from './board-shape.mjs';

// The connections the rules don't draw, routed by tscircuit's capacity autorouter around everything already on the
// board. The board is described to it as tscircuit's own core describes it (pads, holes, the drawn tracks, and which
// of them are connected), and the same solver runs with the same settings, so a board routes as it did there.
// -> { traces: [{ route, source_trace_id, vias }] }
export async function routeInput(json, toRoute, board = {}) {
  const { getFullConnectivityMapFromCircuitJson } = await import('circuit-json-to-connectivity-map');
  const conn = getFullConnectivityMapFromCircuitJson(json);
  // A plane net's pads (GND, 3V3) are joined by the plane, not by tracks: each is joined only to the links routed from it,
  // so a short link between two close pads isn't tied to every pad of the net across the board (the router's topology
  // merging then fails on far-off ones, such as a chip's thermal vias)
  const planeNet = new Set(
    json
      .filter((e) => e.type === 'source_net' && board.planes?.[e.name])
      .map((e) => conn.getNetConnectedToId(e.source_net_id))
      .filter(Boolean),
  );
  const linksAt = new Map();
  for (const { a, b: z, id } of toRoute)
    for (const q of [a, z]) linksAt.set(q.pcb.pcb_port_id, [...(linksAt.get(q.pcb.pcb_port_id) || []), id]);
  const linked = (id, port) => {
    const net = conn.getNetConnectedToId(id);
    if (!net) return [id];
    return planeNet.has(net)
      ? [id, ...(port ? [port, ...(linksAt.get(port) || [])] : [])]
      : [...new Set([id, net, ...conn.getIdsConnectedToNet(net)])];
  };
  const comp = Object.fromEntries(
    json.filter((e) => e.type === 'source_component').map((e) => [e.source_component_id, e.name]),
  );
  const src = Object.fromEntries(json.filter((e) => e.type === 'source_port').map((e) => [e.source_port_id, e]));
  const pcbPort = Object.fromEntries(json.filter((e) => e.type === 'pcb_port').map((e) => [e.pcb_port_id, e]));
  const meta = (e, idKey) => {
    const sp = src[pcbPort[e.pcb_port_id]?.source_port_id];
    return {
      [idKey]: e[idKey],
      pcb_port_id: e.pcb_port_id,
      source_component_name: comp[sp?.source_component_id],
      source_port_name: sp?.name,
    };
  };
  // Pads joined inside their part (a Pico's GND pins) say so: the router may join them on the board too
  const inside = new Map();
  for (const e of json.filter((x) => x.type === 'source_component_internal_connection'))
    for (const id of e.source_port_ids)
      inside.set(id, [...(inside.get(id) || []), e.source_component_internal_connection_id]);
  const joined = (e) => {
    const ids = inside.get(pcbPort[e.pcb_port_id]?.source_port_id);
    return ids ? { offBoardConnectsTo: ids, netIsAssignable: true } : {};
  };
  const b = json.find((e) => e.type === 'pcb_board'),
    obstacles = [];
  for (const kind of ['pcb_smtpad', 'pcb_plated_hole', 'pcb_hole'])
    for (const e of json.filter((x) => x.type === kind)) {
      // by kind, as core lists them
      if (e.type === 'pcb_smtpad' && e.shape === 'polygon') {
        // copper of any shape, as strips the router can see round
        for (const b of strips(e.points, 0.25))
          obstacles.push({
            circuitJsonMetadata: meta(e, 'pcb_smtpad_id'),
            componentId: e.pcb_component_id,
            type: 'rect',
            layers: [e.layer],
            center: { x: b.x, y: b.y },
            width: b.w,
            height: b.h,
            connectedTo: linked(e.pcb_smtpad_id, e.pcb_port_id),
            ...joined(e),
          });
        continue;
      }
      if (e.type === 'pcb_smtpad') {
        const b = smtBounds(e);
        obstacles.push({
          circuitJsonMetadata: meta(e, 'pcb_smtpad_id'),
          componentId: e.pcb_component_id,
          type: 'rect',
          layers: [e.layer],
          center: { x: b.x, y: b.y },
          width: b.w,
          height: b.h,
          connectedTo: linked(e.pcb_smtpad_id, e.pcb_port_id),
          ...joined(e),
        });
      }
      if (e.type === 'pcb_plated_hole')
        obstacles.push({
          circuitJsonMetadata: meta(e, 'pcb_plated_hole_id'),
          componentId: e.pcb_component_id,
          type: 'oval',
          layers: ['top', 'bottom'],
          center: { x: e.x, y: e.y },
          width: holeSize(e).w,
          height: holeSize(e).h,
          connectedTo: linked(e.pcb_plated_hole_id, e.pcb_port_id),
          ...joined(e),
        });
      if (e.type === 'pcb_hole') {
        const { pts, r, kind: form } = holeShape(e),
          keep = e.rulecad_keepout,
          across = (k) => {
            const own = 2 * (r + Math.max(...pts.map((q) => Math.abs(q[k] - e[k]))));
            return keep == null ? own : form === 'slot' ? Math.max(own, 2 * keep) : 2 * keep;
          }; // (a slot by the box round it, turned as it is)
        obstacles.push({
          componentId: e.pcb_component_id,
          obstacleId: e.pcb_hole_id,
          isNonPlatedHole: true,
          type: 'rect',
          ...(form === 'slot' ? {} : { shape: 'circle' }),
          layers: ['top', 'bottom'],
          center: { x: e.x, y: e.y },
          width: across('x'),
          height: across('y'),
          connectedTo: [],
        }); // with a screw head's room round it
      }
    }
  // Tracks already on the board, but a plane's vias inside a big pad: the pad is in the router's way already
  const padOf = new Map(json.filter((e) => e.type === 'pcb_smtpad').map((e) => [e.pcb_port_id, smtBounds(e)]));
  const inPad = (e) => {
    const d = padOf.get(e.route[0].start_pcb_port_id);
    return d && e.route.every((p) => Math.abs(p.x - d.x) <= d.w / 2 && Math.abs(p.y - d.y) <= d.h / 2);
  };
  const vias = json.filter((e) => e.type === 'pcb_via');
  const viaSize = (id, p) =>
    vias.find((v) => v.pcb_trace_id === id && Math.abs(v.x - p.x) < 1e-6 && Math.abs(v.y - p.y) < 1e-6)?.outer_diameter;
  const outer = (e) => e.route.every((p) => p.route_type !== 'wire' || p.layer === 'top' || p.layer === 'bottom'); // the router works on the outer two
  const traces = json
    .filter((e) => e.type === 'pcb_trace' && !inPad(e) && outer(e))
    .map((e) => ({
      type: 'pcb_trace',
      pcb_trace_id: e.pcb_trace_id,
      source_trace_id: e.source_trace_id,
      connection_name: e.source_trace_id,
      connectsTo: [e.route[0].start_pcb_port_id, e.route.at(-1).end_pcb_port_id].filter(Boolean), // a plane's track ends at its via
      route: e.route.map((p) => ({
        route_type: p.route_type,
        x: p.x,
        y: p.y,
        width: p.width,
        layer: p.layer,
        ...(p.route_type === 'via'
          ? { from_layer: p.from_layer, to_layer: p.to_layer, via_diameter: viaSize(e.pcb_trace_id, p) }
          : {}),
      })),
    })); // each via at its real size
  const connections = toRoute.map(({ t, a, b: z, id }) => ({
    name: id,
    source_trace_id: id,
    nominalTraceWidth: t.width,
    width: t.width,
    pointsToConnect: [a, z].map((q) => ({
      x: q.x,
      y: q.y,
      layer: q.layers.length === 1 ? q.layers[0] : 'top',
      ...(q.layers.length === 1 ? { onlyLayer: q.layers[0] } : {}),
      pointId: q.pcb.pcb_port_id,
      pcb_port_id: q.pcb.pcb_port_id,
      port_selector: `${comp[q.source.source_component_id]}.${q.source.name}`,
    })),
  }));
  return fixedTraces({
    bounds: {
      minX: b.center.x - b.width / 2,
      maxX: b.center.x + b.width / 2,
      minY: b.center.y - b.height / 2,
      maxY: b.center.y + b.height / 2,
    },
    ...(b.outline ? { outline: b.outline } : {}), // the router keeps tracks inside a shaped board
    obstacles,
    connections,
    traces,
    layerCount: 2,
    allowBlindAndBuriedVias: false,
    minTraceWidth: 0.15,
    nominalTraceWidth: 0.15, // tscircuit's defaults
    // the board's fab minimums, under the names the router reads
    minViaDiameter: b.min_via_pad_diameter,
    minViaHoleDiameter: b.min_via_hole_diameter,
    minViaPadDiameter: b.min_via_pad_diameter,
    min_via_hole_diameter: b.min_via_hole_diameter,
    min_via_pad_diameter: b.min_via_pad_diameter,
    minTraceToPadEdgeClearance: b.min_trace_to_pad_edge_clearance,
    minTraceToHoleEdgeClearance: b.min_trace_to_hole_edge_clearance,
    minViaHoleEdgeToViaHoleEdgeClearance: b.min_via_hole_edge_to_via_hole_edge_clearance,
    minPlatedHoleDrillEdgeToDrillEdgeClearance: b.min_plated_hole_drill_edge_to_drill_edge_clearance,
    minPadEdgeToPadEdgeClearance: b.min_pad_edge_to_pad_edge_clearance,
    minBoardEdgeClearance: b.min_board_edge_clearance,
    ...(board.clearance ? { defaultObstacleMargin: board.clearance } : {}),
  }); // a board's own clearance, kept from everything in the way
}

// The drawn tracks become fixed obstacles for the router: each segment a box a track wide (a diagonal one, a run of
// boxes about a track-width long), each via a square. Ported from tscircuit core's withFixedTraces (MIT licence,
// github.com/tscircuit/core), so a board is routed around them as it is there: its notice is in THIRD-PARTY.md.
function fixedTraces(input) {
  const obstacles = [];
  for (const trace of input.traces) {
    const connectedTo = [trace.connection_name ?? trace.pcb_trace_id, ...(trace.connectsTo ?? [])];
    trace.route.forEach((p, i) => {
      if (p.route_type === 'via') {
        const d = p.via_diameter ?? input.minViaPadDiameter ?? input.minViaDiameter ?? 0.6;
        obstacles.push({
          type: 'rect',
          center: { x: p.x, y: p.y },
          width: d,
          height: d,
          layers: ['top', 'bottom'],
          connectedTo,
        });
      }
      const q = trace.route[i + 1];
      if (!q || !['wire', 'via'].includes(p.route_type) || !['wire', 'via'].includes(q.route_type)) return;
      const width = p.route_type === 'wire' ? p.width : q.route_type === 'wire' ? q.width : input.minTraceWidth;
      const layer = p.route_type === 'wire' ? p.layer : p.to_layer;
      const steps = p.x === q.x || p.y === q.y ? 1 : Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / width));
      for (let k = 0; k < steps; k++) {
        const x1 = p.x + ((q.x - p.x) * k) / steps,
          y1 = p.y + ((q.y - p.y) * k) / steps;
        const x2 = p.x + ((q.x - p.x) * (k + 1)) / steps,
          y2 = p.y + ((q.y - p.y) * (k + 1)) / steps;
        obstacles.push({
          type: 'rect',
          center: { x: (x1 + x2) / 2, y: (y1 + y2) / 2 },
          width: Math.abs(x2 - x1) + width,
          height: Math.abs(y2 - y1) + width,
          layers: [layer],
          connectedTo,
        });
      }
    });
  }
  return { ...input, traces: [], obstacles: [...input.obstacles, ...obstacles] };
}

/**
 * A route from the autorouter, cut where it changes layer inside a plated hole or a via: the router marks those as points
 * "through an obstacle", which nothing downstream reads, but the hole's copper already joins the layers, so the route
 * ends there on one layer and a second starts there on the other. A pass through anything else is an error.
 * @param {object[]} route @param {object[]} holes pcb_plated_hole and pcb_via elements @returns {object[][]}
 */
export function layerChanges(route, holes) {
  const pieces = [[]];
  for (const p of route) {
    if (p.route_type !== 'through_obstacle') {
      pieces.at(-1).push(p);
      continue;
    }
    // The router sees a hole or via as a square round its copper, so it may mark the change anywhere in that square,
    // corners included: in it counts, and the track is taken on to the hole's centre on each side, so it joins its copper
    const at = p.start,
      inSquare = (q, h, r) => Math.abs(q.x - h.x) <= r + 1e-6 && Math.abs(q.y - h.y) <= r + 1e-6;
    const hole = holes.find((h) => {
      const r = Math.max(holeSize(h).w, holeSize(h).h) / 2;
      return inSquare(at, h, r) && inSquare(p.end, h, r);
    });
    if (!hole)
      refuse(
        'pcb.unrouted',
        `the autorouter ran a track through a part at (${at.x.toFixed(2)}, ${at.y.toFixed(2)}) mm: move the parts apart or give it more room`,
        { field: 'board.parts', got: { x: at.x, y: at.y } },
      );
    const width = p.width ?? pieces.at(-1).at(-1)?.width;
    pieces
      .at(-1)
      .push(
        { route_type: 'wire', x: at.x, y: at.y, width, layer: p.from_layer },
        { route_type: 'wire', x: hole.x, y: hole.y, width, layer: p.from_layer },
      );
    pieces.push([
      { route_type: 'wire', x: hole.x, y: hole.y, width, layer: p.to_layer },
      { route_type: 'wire', x: p.end.x, y: p.end.y, width, layer: p.to_layer },
    ]);
  }
  return pieces.filter((q) => q.length > 1);
}
