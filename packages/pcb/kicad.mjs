// A board in KiCad's own files, as KiCad reads them: tscircuit's converter (circuit-json-to-kicad) writes the board,
// and this makes up what it leaves out or reads differently, so KiCad's design-rule check sees the board our checks see.
//  - nets: the converter takes each pad's, track's and via's net from a connectivity key that tscircuit's own core
//    writes and a board built here doesn't. kicadNets() works the nets out (the ports each source trace joins, and the
//    copper laid for it) and names each: its source net's name (GND), the net the board gave the trace (/USB+), else
//    after its first pad (Net-(R4-Pad1))
//  - a hole set off-centre in its pad: KiCad puts the pad at its hole and moves its copper by the drill's offset;
//    tscircuit puts the pad at its copper, the hole moved by hole_offset. The converter writes the copper's place, so
//    the hole lands off by the offset: patchKicadPcb() moves each such pad to its hole
//  - pads with no solder paste written as KiCad's own kind for them (connect), off its paste layer
//  - a courtyard on a turned part written by its corners: the converter leaves its rectangle unturned
//  - castellated pads (a half hole on the edge) marked as KiCad's castellated pads, which may cross the board's edge
//  - a via laid twice at one place (a kept via and the track that names it) written once
//  - text on a back layer mirrored (KiCad plots back text as written: unmirrored, it reads backwards from below)
//  - the rules: kicadProject() writes the project file KiCad reads them from, with the board's own minimums (pcb_board's
//    min_* values, which our checks use), and a custom rule file for exceptions the source has (pads by its edge)
//  - kicadDrc(): KiCad's own design-rule check on all of that, when KiCad is installed
//  - kicadFab(): the Gerber and drill files, plotted by KiCad from the board that check has just passed
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { leastDrill } from './board-basics.mjs'; // (a hole's narrowest drill: a slot's narrow side)
import { LEAST_RING, ringsOf } from './board-shape.mjs';
import { unionFind } from './geometry.mjs';
import { refuse } from './given.mjs';

const KICAD_CENTRE = 100; // where the converter puts the design's (0, 0) on KiCad's page (mm)

/**
 * Circuit JSON with every source port, source trace, pcb trace and via keyed to its net, and a named source net for
 * each, as circuit-json-to-kicad reads them, and its bare pads marked so that it gives them no paste. A copy; the input
 * is unchanged.
 * @param {object[]} json @returns {object[]}
 */
export function kicadNets(json) {
  const out = structuredClone(json);
  const { find, join, has } = unionFind();
  for (const e of out)
    if (e.type === 'source_trace') {
      const ids = [...(e.connected_source_port_ids || []), ...(e.connected_source_net_ids || [])];
      join(e.source_trace_id, e.source_trace_id);
      for (const id of ids) join(e.source_trace_id, id);
    }
  for (const e of out)
    if (e.type === 'source_net' || e.type === 'source_port')
      join(e.source_net_id || e.source_port_id, e.source_net_id || e.source_port_id);
  // a pin with more than one pad (a half hole and a header hole) has a port for each: one net. (Pins sharing only a name,
  // as a module's GND pins do, are joined only where the board joins them)
  const pin = new Map();
  for (const e of out)
    if (e.type === 'source_port') {
      const k = `${e.source_component_id}:${e.name}:${e.pin_number}`;
      if (pin.has(k)) join(pin.get(k), e.source_port_id);
      else pin.set(k, e.source_port_id);
    }
  const key = (id) => `net_${find(id)}`;
  // each net's name: its source net's, the board's name for one of its traces, else after its first pad
  const names = new Map();
  for (const e of out) if (e.type === 'source_net') names.set(key(e.source_net_id), e.name);
  for (const e of out)
    if (e.type === 'source_trace' && e.rulecad_net && !names.has(key(e.source_trace_id)))
      names.set(key(e.source_trace_id), e.rulecad_net);
  const part = new Map(out.filter((e) => e.type === 'source_component').map((e) => [e.source_component_id, e.name]));
  for (const e of out)
    if (e.type === 'source_port' && !names.has(key(e.source_port_id)))
      names.set(
        key(e.source_port_id),
        `Net-(${part.get(e.source_component_id) ?? '?'}-Pad${String(e.name ?? e.pin_number).replace(/^pin/, '')})`,
      );
  // one name, one net: KiCad joins nets that share a name (a USB-C socket's A5 and B5 are both its pin 5)
  const taken = new Map();
  for (const [k, n] of names) {
    const c = (taken.get(n) || 0) + 1;
    taken.set(n, c);
    if (c > 1) names.set(k, `${n}_${c}`);
  }
  // a net no trace joins is a pin on its own: no KiCad net (net 0), as KiCad leaves an unconnected pad
  const joined = new Set(out.filter((e) => e.type === 'source_trace').map((e) => key(e.source_trace_id)));
  for (const k of pin.values())
    if (
      [...pin.values()].filter((x) => key(x) === key(k)).length > 1 ||
      out.some((e) => e.type === 'source_port' && e.source_port_id !== k && key(e.source_port_id) === key(k))
    )
      joined.add(key(k)); // (two pads of one pin: a net of their own)
  const nets = new Map(out.filter((e) => e.type === 'source_net').map((e) => [key(e.source_net_id), e]));
  for (const k of joined)
    if (!nets.has(k)) {
      const n = {
        type: 'source_net',
        source_net_id: `rulecad_${k}`,
        name: names.get(k),
        member_source_group_ids: [],
        subcircuit_connectivity_map_key: k,
      };
      out.push(n);
      nets.set(k, n);
    }
  for (const [k, n] of nets) n.subcircuit_connectivity_map_key = k;
  const traceKey = new Map();
  for (const e of out) {
    if (e.type === 'source_trace') {
      e.subcircuit_connectivity_map_key = key(e.source_trace_id);
    } else if (e.type === 'source_port' && joined.has(key(e.source_port_id)))
      e.subcircuit_connectivity_map_key = key(e.source_port_id);
  }
  for (const e of out)
    if (e.type === 'pcb_trace' && e.source_trace_id && has(e.source_trace_id)) {
      e.subcircuit_connectivity_map_key = key(e.source_trace_id);
      traceKey.set(e.pcb_trace_id, e.subcircuit_connectivity_map_key);
    }
  for (const e of out)
    if (e.type === 'pcb_via' && traceKey.has(e.pcb_trace_id))
      e.subcircuit_connectivity_map_key = traceKey.get(e.pcb_trace_id);
  // A pad with no solder paste (bare copper: an edge connector's contact): the converter gives a pad KiCad's paste layer
  // unless it is said to be covered by the mask, and lays it on the mask's layer, open, either way
  for (const e of out) if (e.rulecad_paste === false) e.is_covered_with_solder_mask = true;
  return courtyardCorners(out);
}

// A turned part's courtyard by its corners. The converter writes the part as a turned footprint, whose own points KiCad
// turns with it, and turns the points of a courtyard's outline back for that, but not a courtyard's rectangle: that
// came out turned about the part, its sides swapped or off to the wrong side
function courtyardCorners(json) {
  const turned = new Set(
    json.filter((e) => e.type === 'pcb_component' && (e.rotation ?? 0) % 360 !== 0).map((e) => e.pcb_component_id),
  );
  return json.map((e) => {
    if (e.type !== 'pcb_courtyard_rect' || !(turned.has(e.pcb_component_id) || e.ccw_rotation)) return e;
    const { pcb_courtyard_rect_id: id, center, width, height, ccw_rotation = 0, ...rest } = e,
      t = (ccw_rotation * Math.PI) / 180;
    const corner = ([kx, ky]) => {
      const [x, y] = [(kx * width) / 2, (ky * height) / 2];
      return { x: center.x + x * Math.cos(t) - y * Math.sin(t), y: center.y + x * Math.sin(t) + y * Math.cos(t) };
    };
    return {
      ...rest,
      type: 'pcb_courtyard_outline',
      pcb_courtyard_outline_id: id,
      outline: [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(corner),
    };
  });
}

// Where the S-expression opened at text[start] closes (strings in quotes skipped, as a text may hold a bracket)
function closeOf(text, start) {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      for (i++; i < text.length && text[i] !== '"'; i++) if (text[i] === '\\') i++;
    } else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i;
  }
  return -1;
}

/**
 * Every text on a back layer (B.SilkS, B.Fab, ...) mirrored, as KiCad wants it: read from below, the right way round.
 * A text already mirrored is left as it is. Without this, a back label the converter writes unmirrored plots reading
 * backwards, and KiCad's check warns of "non-mirrored text on back layer".
 * @param {string} text a .kicad_pcb @returns {string}
 */
export function mirrorBackText(text) {
  const out = [];
  let from = 0;
  for (const m of text.matchAll(/\((?:gr_text|fp_text|property|gr_text_box|fp_text_box)\b/g)) {
    const start = m.index,
      end = start >= from ? closeOf(text, start) : -1;
    if (end < 0) continue;
    const item = text.slice(start, end + 1);
    if (!/\(layer\s+"?B\.\w+"?[\s)]/.test(item) || /\(justify[^()]*\bmirror\b/.test(item)) continue;
    let fixed;
    const justify = item.match(/\(justify[^()]*\)/),
      effects = item.indexOf('(effects');
    if (justify) fixed = item.replace(justify[0], `${justify[0].slice(0, -1)} mirror)`);
    else if (effects >= 0) {
      const e = closeOf(item, effects);
      fixed = `${item.slice(0, e)} (justify mirror)${item.slice(e)}`;
    } else fixed = `${item.slice(0, -1)} (effects (justify mirror)))`;
    out.push(text.slice(from, start), fixed);
    from = end + 1;
  }
  return out.join('') + text.slice(from);
}

// A drill offset as KiCad reads it: in its pad's own frame, turned with the pad. The converter writes it in its
// footprint's frame, which is the pad's only when the pad stands square to its footprint; a pad turned on its part (a
// clone's part at 45°, whose pads are turned one by one) or on a part turned a quarter (its pads laid square to the
// board, the footprint turned) had its hole put off by the turn between them
function padFrameOffsets(text) {
  const r4 = (n) => Math.round(n * 1e4) / 1e4,
    out = [];
  let from = 0;
  for (const m of text.matchAll(/\(footprint\b/g)) {
    const start = m.index,
      end = start >= from ? closeOf(text, start) : -1;
    if (end < 0) continue;
    const item = text.slice(start, end + 1),
      turn = Number(item.match(/\(at -?[\d.e-]+ -?[\d.e-]+(?: (-?[\d.e-]+))?\)/)?.[1] ?? 0); // (the footprint's own, its first)
    const fixed = item.replace(
      /(\(pad "[^"]*" thru_hole \w+\s*\(at -?[\d.e-]+ -?[\d.e-]+(?: (-?[\d.e-]+))?\)(?:(?!\(pad )[\s\S])*?\(drill [^()]*\(offset )(-?[\d.e-]+) (-?[\d.e-]+)\)/g,
      (all, head, angle, dx, dy) => {
        // from the footprint's frame to the pad's: turned by the footprint's angle less the pad's (KiCad's angles turn
        // counter-clockwise on screen, its y down)
        const t = ((turn - Number(angle ?? 0)) * Math.PI) / 180;
        if (Math.abs(Math.sin(t)) < 1e-9 && Math.cos(t) > 0) return all; // (no turn between them)
        const [x, y] = [Number(dx), Number(dy)];
        return `${head}${r4(x * Math.cos(t) + y * Math.sin(t))} ${r4(-x * Math.sin(t) + y * Math.cos(t))})`;
      },
    );
    out.push(text.slice(from, start), fixed);
    from = end + 1;
  }
  return out.join('') + text.slice(from);
}

// Bare copper as KiCad's own kind of pad for it, connect: the surface pads the converter gave no paste layer (kicadNets).
// It names a pad's id after its number and place, so a mounting hole's two lands, one each side, came out as one: the
// second gets an id of its own
function barePads(text) {
  const ids = new Set();
  return text.replace(
    /\(pad "[^"]*" smd (?:(?!\(pad )[\s\S])*?\(layers ([^()]*)\)(?:(?!\(pad )[\s\S])*?\(uuid ([\da-f-]+)\)/g,
    (all, layers, id) => {
      if (layers.includes('.Paste')) return all;
      let own = id;
      for (let n = 0; ids.has(own); n++) own = id.slice(0, -1) + n.toString(16);
      ids.add(own);
      return all.replace(' smd ', ' connect ').replace(id, own);
    },
  );
}

/**
 * The converter's .kicad_pcb made right for KiCad (see the top of this file): pads with an off-centre hole moved to
 * their hole, castellated pads marked, a via laid twice written once, text on the back mirrored.
 * @param {string} text @param {object[]} json @returns {string}
 */
export function patchKicadPcb(text, json) {
  text = mirrorBackText(text);
  const r4 = (n) => Math.round(n * 1e4) / 1e4;
  // a pad with a drill offset: at its hole (the copper keeps its place: the offset is now from the hole to it)
  text = text.replace(
    /(\(pad "[^"]*" thru_hole \w+\s*\(at )(-?[\d.e-]+) (-?[\d.e-]+)((?: -?[\d.e-]+)?\)(?:(?!\(pad )[\s\S])*?\(drill [^()]*\(offset (-?[\d.e-]+) (-?[\d.e-]+)\))/g,
    (all, head, x, y, rest, dx, dy) => `${head}${r4(Number(x) - Number(dx))} ${r4(Number(y) - Number(dy))}${rest}`,
  );
  text = padFrameOffsets(text);
  if (json.some((e) => e.rulecad_paste === false)) text = barePads(text);
  // Pads found by where their footprint puts them (the hole, now), in footprint coordinates
  const comp = new Map(json.filter((e) => e.type === 'pcb_component').map((e) => [e.pcb_component_id, e]));
  const at = (e) => {
    const c = comp.get(e.pcb_component_id);
    return c && { x: e.x + (e.hole_offset_x ?? 0) - c.center.x, y: -(e.y + (e.hole_offset_y ?? 0) - c.center.y), e };
  };
  const holes = json
    .filter((e) => e.type === 'pcb_plated_hole')
    .map(at)
    .filter(Boolean);
  const find = (x, y) => holes.find((p) => Math.abs(p.x - Number(x)) < 1e-3 && Math.abs(p.y - Number(y)) < 1e-3)?.e;
  // castellated: the half hole and every other pad of its pin (a header pad joined to it reaches the edge with it), as
  // KiCad's castellated pads, which may cross the board's edge
  const edgePins = new Set(
    holes
      .filter((p) => p.e.port_hints?.includes('castellated'))
      .map((p) => `${p.e.pcb_component_id}:${p.e.port_hints?.[1]}`),
  );
  // a rectangular pad with rounded corners (rect_border_radius): KiCad's rounded rectangle, which the converter leaves square
  text = text.replace(/\(pad "[^"]*" thru_hole (\w+)\s*\(at (-?[\d.e-]+) (-?[\d.e-]+)[^)]*\)/g, (all, shape, x, y) => {
    const e = find(x, y);
    if (!e) return all;
    let out = all;
    if (shape === 'rect' && e.rect_border_radius)
      out =
        out.replace(' thru_hole rect', ' thru_hole roundrect') +
        `\n      (roundrect_rratio ${r4(e.rect_border_radius / Math.min(e.rect_pad_width, e.rect_pad_height))})`;
    if (edgePins.has(`${e.pcb_component_id}:${e.port_hints?.[1]}`)) out += '\n      (property pad_prop_castellated)';
    return out;
  });
  // the drill and place origin at the design's own (0, 0), so plots and our placement file share one frame
  text = text.replace(/\(setup\b/, `(setup\n\t\t(aux_axis_origin ${KICAD_CENTRE} ${KICAD_CENTRE})`);
  // a via twice at one place, the same size, layers and net: once
  const seen = new Set();
  text = text.replace(
    /\n  \(via\s*\(at (-?[\d.e-]+) (-?[\d.e-]+)\)\s*\(size ([\d.]+)\)\s*\(drill ([\d.]+)\)\s*\(layers ([^)]*)\)\s*(\(net \d+\))?[\s\S]*?\n  \)/g,
    (all, x, y, size, drill, layers, net) => {
      const k = [r4(Number(x)), r4(Number(y)), size, drill, layers, net].join(' ');
      if (seen.has(k)) return '';
      seen.add(k);
      return all;
    },
  );
  return text;
}

const CURVE_ERROR = 0.005; // how far inside a curve KiCad's straight pieces of it may run (mm)
/**
 * The least copper round a hole that KiCad is told of (its one figure for vias and plated pads): the vias' own, or a
 * plated pad's where that is less and passes the kit's own check (pcb.ring). A pad that fails it counts as the fab's
 * least, so KiCad fails it too. A plated hole in a surface pad of its pin is held to a via's figures by that check, and
 * counts as a via does here, by its own ring.
 * @param {object[]} json @param {number} vias the vias' least ring @param {number} annular the fab's least for a plated
 *   hole's
 */
function leastAnnular(json, vias, annular) {
  const plated = ringsOf(json).filter((h) => h.e.type === 'pcb_plated_hole');
  return Math.min(
    vias,
    ...plated.map((h) => {
      if (!h.via && h.ring < annular - 1e-9) return annular;
      return Math.max(0, h.own - (h.e.shape === 'circle' ? 0 : CURVE_ERROR));
    }),
  );
}

/**
 * KiCad's project file (.kicad_pro) with the board's own design rules, and a custom rules file (.kicad_dru):
 * minimums from pcb_board's min_* values (what our checks use), the default net class at the board's clearance and
 * track. edgeExempt: parts whose pads may come as close to the board's edge as the source has them ({ ref, edge }).
 * annular: the fab's least ring round a plated hole (the board's own, where it names its fab, when not given).
 * @param {object[]} json
 * @param {{ clearance?: number, track?: number, edgeExempt?: { ref: string, edge: number }[], annular?: number }} [o]
 * @returns {{ pro: string, dru: string }}
 */
export function kicadProject(json, { clearance, track, edgeExempt = [], annular } = {}) {
  const b = json.find((e) => e.type === 'pcb_board') || {};
  const via = json.find((e) => e.type === 'pcb_via');
  const vias = json.filter((e) => e.type === 'pcb_via'),
    holes = json
      .filter((e) => e.type === 'pcb_plated_hole' || e.type === 'pcb_hole' || e.type === 'pcb_via')
      .map(leastDrill) // (a slot by its narrow side)
      .filter(Boolean);
  const viaPad = Math.min(b.min_via_pad_diameter ?? 0.3, ...vias.map((v) => v.outer_diameter)),
    viaHole = Math.min(b.min_via_hole_diameter ?? 0.2, ...vias.map((v) => v.hole_diameter));
  const gap = clearance ?? b.min_trace_to_pad_edge_clearance ?? 0.1;
  const rules = {
    min_clearance: gap,
    min_track_width: Math.min(
      b.min_trace_width ?? 0.1,
      ...json.filter((e) => e.type === 'pcb_trace').flatMap((t) => t.route.map((p) => p.width ?? Infinity)),
    ),
    min_via_diameter: viaPad,
    min_through_hole_diameter: Math.min(viaHole, ...holes),
    min_via_annular_width: leastAnnular(
      json,
      Math.min(...vias.map((v) => (v.outer_diameter - v.hole_diameter) / 2), (viaPad - viaHole) / 2),
      annular ?? b.rulecad_annular_min ?? LEAST_RING,
    ),
    min_copper_edge_clearance: b.min_board_edge_clearance ?? 0.2,
    min_hole_clearance: b.min_trace_to_hole_edge_clearance ?? 0.2,
    min_hole_to_hole: b.min_via_hole_edge_to_via_hole_edge_clearance ?? 0.1,
    min_silk_clearance: 0,
    min_microvia_diameter: 0.2,
    min_microvia_drill: 0.1,
    allow_blind_buried_vias: false,
    allow_microvias: false,
    max_error: 0.005,
    use_height_for_length_calcs: true,
  };
  const pro = {
    board: {
      design_settings: {
        defaults: {},
        rules,
        track_widths: [0],
        via_dimensions: [{ diameter: 0, drill: 0 }],
        rule_severities: {},
      },
    },
    meta: { filename: 'board.kicad_pro', version: 3 },
    net_settings: {
      classes: [
        {
          name: 'Default',
          clearance: gap,
          track_width: track ?? 0.15,
          via_diameter: via?.outer_diameter ?? viaPad,
          via_drill: via?.hole_diameter ?? viaHole,
          microvia_diameter: 0.2,
          microvia_drill: 0.1,
          diff_pair_gap: 0.2,
          diff_pair_width: 0.2,
          diff_pair_via_gap: 0.25,
          wire_width: 6,
          bus_width: 12,
          line_style: 0,
          pcb_color: 'rgba(0, 0, 0, 0.000)',
          schematic_color: 'rgba(0, 0, 0, 0.000)',
          priority: 2147483647,
        },
      ],
      meta: { version: 3 },
    },
  };
  const dru =
    [
      '(version 1)',
      ...edgeExempt.map(
        (x) =>
          `(rule "${x.ref}: its pads by the edge, as the source has them"\n  (condition "A.Parent == '${x.ref}' && A.Type == 'Pad'")\n  (constraint edge_clearance (min ${x.edge}mm)))`,
      ),
    ].join('\n') + '\n';
  return { pro: JSON.stringify(pro, null, 2) + '\n', dru };
}

// kicad-cli, where KiCad installs it (KICAD_CLI names another), or null when KiCad isn't installed
export function kicadCli(env = process.env) {
  const candidates = [
    env.KICAD_CLI,
    '/Applications/KiCad/KiCad.app/Contents/MacOS/kicad-cli',
    '/usr/bin/kicad-cli',
    '/usr/local/bin/kicad-cli',
    'C:\\Program Files\\KiCad\\bin\\kicad-cli.exe',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

// The board written where KiCad reads it, for fn({ cli, dir, board }); gone afterwards
async function onKicadBoard(json, o, fn) {
  const cli = kicadCli();
  if (!cli) return null;
  const { CircuitJsonToKicadPcbConverter } = await import('circuit-json-to-kicad');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-kicad-'));
  try {
    const netted = kicadNets(json),
      pcb = new CircuitJsonToKicadPcbConverter(netted);
    pcb.runUntilFinished();
    const { pro, dru } = kicadProject(netted, o),
      board = path.join(dir, 'board.kicad_pcb');
    fs.writeFileSync(board, patchKicadPcb(pcb.getOutputString(), netted));
    fs.writeFileSync(path.join(dir, 'board.kicad_pro'), pro);
    fs.writeFileSync(path.join(dir, 'board.kicad_dru'), dru);
    return await fn({ cli, dir, board });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// kicad-cli's design-rule check, KiCad pouring the planes (extra: more arguments, as --save-board)
function runDrc(cli, dir, board, extra = []) {
  const version = execFileSync(cli, ['version'], { encoding: 'utf8' }).trim();
  execFileSync(
    cli,
    [
      'pcb',
      'drc',
      '--refill-zones',
      ...extra,
      '--format',
      'json',
      '--severity-all',
      '-o',
      path.join(dir, 'drc.json'),
      board,
    ],
    { stdio: 'pipe' },
  );
  const d = JSON.parse(fs.readFileSync(path.join(dir, 'drc.json'), 'utf8'));
  const all = [...d.violations, ...d.unconnected_items].filter((x) => x.type !== 'lib_footprint_issues'); // (KiCad's library has no "tscircuit" footprints: nothing about the board)
  return {
    version,
    errors: all.filter((x) => x.severity === 'error'),
    warnings: all.filter((x) => x.severity !== 'error'),
  };
}

/**
 * KiCad's own design-rule check on the board, as a second opinion: its files written as kicadFiles() writes them
 * (KiCad pours the planes itself, by its rules), checked by kicad-cli. -> { version, errors: [{ type, description,
 * items }], warnings } or null when KiCad isn't installed.
 * @param {object[]} json
 * @param {{ clearance?: number, track?: number, edgeExempt?: { ref: string, edge: number }[], annular?: number }} [o]
 */
export async function kicadDrc(json, o = {}) {
  return onKicadBoard(json, o, ({ cli, dir, board }) => runDrc(cli, dir, board));
}

/**
 * Whether a board's fab files must come from KiCad: plated slots (the Gerber writer's own are not relied on), or rounded pads
 * beside a copper plane (it plots them square, so their corners reach into a plane cut round the true shape).
 * @param {object[]} json @returns {boolean}
 */
export function needsKicadFab(json) {
  const plated = json.filter((e) => e.type === 'pcb_plated_hole');
  return (
    plated.some((e) => e.hole_width != null && e.hole_height != null && e.hole_width !== e.hole_height) ||
    (plated.some((e) => e.rect_border_radius) && json.some((e) => e.type === 'pcb_copper_pour'))
  );
}

/**
 * Every hole the board's design has, found in KiCad's drill files: its place, its size, and a slot's length. Excellon text
 * in mm with its zero at the design's. -> what's wrong, in words ([] when they agree).
 * @param {object[]} json @param {string} pth @param {string} npth @returns {string[]}
 */
export function drillMismatches(json, pth, npth) {
  const read = (text) => {
    const tools = new Map(),
      out = [];
    let size = null;
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim(),
        tool = line.match(/^T(\d+)(?:[A-Z]\S*?)?C([\d.]+)/),
        pick = line.match(/^T(\d+)$/),
        at = line.match(/^X(-?[\d.]+)Y(-?[\d.]+)(?:G85X(-?[\d.]+)Y(-?[\d.]+))?/);
      if (tool) tools.set(tool[1], Number(tool[2]));
      else if (pick) size = tools.get(pick[1]);
      else if (at)
        out.push({
          x: (Number(at[1]) + (at[3] != null ? Number(at[3]) : Number(at[1]))) / 2,
          y: (Number(at[2]) + (at[4] != null ? Number(at[4]) : Number(at[2]))) / 2,
          d: size,
          run: at[3] != null ? Math.hypot(Number(at[3]) - Number(at[1]), Number(at[4]) - Number(at[2])) : 0,
          used: false,
        });
    }
    return out;
  };
  const near = 0.011,
    wrong = [];
  const compare = (text, all, kind) => {
    const found = read(text),
      seen = new Set(),
      wanted = all.filter((h) => {
        const k = [h.x.toFixed(3), h.y.toFixed(3), h.d, h.run].join();
        return !seen.has(k) && seen.add(k);
      }); // (a via laid twice is drilled once)
    for (const h of wanted) {
      const f = found.find((q) => !q.used && Math.hypot(q.x - h.x, q.y - h.y) < near);
      if (!f) {
        wrong.push(`no ${kind} hole at (${h.x.toFixed(3)}, ${h.y.toFixed(3)})`);
        continue;
      }
      f.used = true;
      if (Math.abs(f.d - h.d) > near || Math.abs(f.run - h.run) > near)
        wrong.push(
          `${kind} hole at (${h.x.toFixed(3)}, ${h.y.toFixed(3)}): ${f.d} mm${f.run ? ' slot' : ''} in the file, ${h.d} mm${h.run ? ` slot running ${h.run.toFixed(3)} mm` : ''} in the design`,
        );
    }
    for (const f of found.filter((q) => !q.used))
      wrong.push(`a ${kind} hole at (${f.x.toFixed(3)}, ${f.y.toFixed(3)}) the design doesn't have`);
  };
  const hole = (e) => {
    const w = e.hole_width,
      h = e.hole_height,
      slot = e.hole_shape !== 'circle' && w != null && h != null;
    return {
      x: e.x + (e.hole_offset_x ?? 0),
      y: e.y + (e.hole_offset_y ?? 0),
      d: slot ? Math.min(w, h) : (e.hole_diameter ?? w),
      run: slot ? Math.abs(w - h) : 0,
    };
  };
  compare(pth, json.filter((e) => e.type === 'pcb_plated_hole' || e.type === 'pcb_via').map(hole), 'plated');
  compare(npth, json.filter((e) => e.type === 'pcb_hole').map(hole), 'unplated');
  return wrong;
}

/**
 * Throws when KiCad's check found text on a back layer that isn't mirrored (KiCad counts it only a warning, but a
 * back label plotted so reads backwards): patchKicadPcb mirrors them all, so one left is a fault to see, not to plot.
 * @param {{ type: string, items?: { description?: string }[] }[]} warnings KiCad's design-rule check's warnings
 */
export function unmirroredBackText(warnings) {
  const found = warnings.filter((x) => x.type === 'nonmirrored_text_on_back_layer');
  if (found.length)
    refuse(
      'pcb.fab',
      `no fab files: ${found.length} texts on the back of the board aren't mirrored, so they would read backwards from below (first: ${found[0].items?.[0]?.description ?? found[0].description})`,
      { field: 'json', got: found[0] },
    );
}

/**
 * The Gerber and drill files, plotted by KiCad from the very board its design-rule check has just passed, planes poured,
 * named as a fab expects: { 'name.GTL': text, ..., 'name-PTH.DRL': text, 'name-NPTH.DRL': text }. Throws if the check
 * finds an error (allow(finding): one that's accepted, the source's own) or text on the back that isn't mirrored, or
 * the drill files aren't the design's holes;
 * null when KiCad isn't installed.
 * @param {object[]} json @param {string} name
 * @param {{ clearance?: number, track?: number, edgeExempt?: object[], annular?: number, allow?: (x: any) => boolean }} [o]
 */
export async function kicadFab(json, name, o = {}) {
  return onKicadBoard(json, o, ({ cli, dir, board }) => {
    const drc = runDrc(cli, dir, board, ['--save-board']),
      errors = drc.errors.filter((x) => !o.allow?.(x));
    if (errors.length)
      refuse(
        'pcb.fab',
        `no fab files: KiCad's design-rule check found ${errors.length} errors on the board it would plot (first: ${errors[0].description})`,
        { field: 'json', got: errors[0] },
      );
    unmirroredBackText(drc.warnings);
    const copper = json.find((e) => e.type === 'pcb_board')?.num_layers ?? 2,
      inner = Array.from({ length: copper - 2 }, (_, i) => `In${i + 1}.Cu`);
    const layers = [
      'F.Cu',
      ...inner,
      'B.Cu',
      'F.Paste',
      'B.Paste',
      'F.SilkS',
      'B.SilkS',
      'F.Mask',
      'B.Mask',
      'Edge.Cuts',
    ];
    const plots = path.join(dir, 'plots'),
      drills = path.join(dir, 'drills');
    fs.mkdirSync(plots);
    fs.mkdirSync(drills);
    execFileSync(
      cli,
      [
        'pcb',
        'export',
        'gerbers',
        '--layers',
        layers.join(','),
        '--use-drill-file-origin',
        '--no-x2',
        '--no-netlist',
        '-o',
        `${plots}/`,
        board,
      ],
      { stdio: 'pipe' },
    );
    execFileSync(
      cli,
      [
        'pcb',
        'export',
        'drill',
        '--format',
        'excellon',
        '--excellon-separate-th',
        '--excellon-units',
        'mm',
        '--excellon-zeros-format',
        'decimal',
        '--excellon-oval-format',
        'alternate',
        '--drill-origin',
        'plot',
        '-o',
        `${drills}/`,
        board,
      ],
      { stdio: 'pipe' },
    );
    const ext = {
      F_Cu: 'GTL',
      B_Cu: 'GBL',
      F_Paste: 'GTP',
      B_Paste: 'GBP',
      F_Silkscreen: 'GTO',
      B_Silkscreen: 'GBO',
      F_Mask: 'GTS',
      B_Mask: 'GBS',
      Edge_Cuts: 'GKO',
    };
    const out = {};
    for (const f of fs.readdirSync(plots)) {
      if (f.endsWith('.gbrjob')) continue;
      const layer = f.replace(/^board-/, '').replace(/\.[^.]+$/, ''),
        inn = layer.match(/^In(\d+)_Cu$/),
        e = inn ? `G${inn[1]}` : ext[layer];
      if (!e) refuse('pcb.fab', `no fab files: KiCad plotted a layer we can't name (${f})`, { field: 'json', got: f });
      out[`${name}.${e}`] = fs.readFileSync(path.join(plots, f), 'utf8');
    }
    if (Object.keys(out).length !== layers.length)
      refuse('pcb.fab', `no fab files: KiCad plotted ${Object.keys(out).length} of ${layers.length} layers`, {
        field: 'json',
        got: Object.keys(out),
      });
    const pth = fs.readFileSync(path.join(drills, 'board-PTH.drl'), 'utf8'),
      npth = fs.readFileSync(path.join(drills, 'board-NPTH.drl'), 'utf8');
    const wrong = drillMismatches(json, pth, npth);
    if (wrong.length)
      refuse(
        'pcb.fab',
        `no fab files: KiCad's drill files aren't the design's holes (${wrong.length}; first: ${wrong[0]})`,
        { field: 'json', got: wrong },
      );
    return { ...out, [`${name}-PTH.DRL`]: pth, [`${name}-NPTH.DRL`]: npth };
  });
}
