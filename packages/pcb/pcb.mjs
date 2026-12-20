// Boards: a design whose .json says "engine": "pcb". Its main(v) returns a board, described as plain data (parts, the
// tracks the rules draw, silkscreen), which circuit.mjs builds into Circuit JSON (tscircuit's open format, no React);
// from that come a solid (previews, fits, the on-screen copy), checks and the files a fab needs. Designs get it as v.pcb.
//
// The keyboard: keys in a matrix, one diode each, and a Pico beside them. Nothing is autorouted: the keyboard router
// draws every track by rule, from the switch's footprint (mx rules) and our margins (the board's track and clear):
//   columns  on the front copper: down each column from pin 2 to pin 2, jogging between the centre post and the left
//            peg; then below the keys, right, and up a lane beside the Pico to its pin
//   diodes   SOD-123s on the back, under each switch below the centre post, turned half round so that pad 1, the
//            cathode, is on the row's side; the switch's pin 1 runs to the anode (pad 2) up a lane right of the right peg
//   rows     on the back copper: cathode to cathode under each row of switches, then right and up or down a lane
//            beside the Pico to its pin
// Diodes point from the switch to the row (COL2ROW in QMK's terms).
import fs from 'node:fs';
import path from 'node:path';
import {
  circuitJson,
  bounds,
  smtBounds,
  slideClear,
  viaHoleGaps,
  routeStore,
  leastDrill,
  planesReady,
} from './circuit.mjs';
export { bounds, routeStore, planesReady }; // (routeStore: where the autorouter's results are kept, circuit.mjs;
// planesReady: the copper pour solver loaded now, as cad's sandbox does before a board's design runs)
import { createRequire } from 'node:module';
// The published rule sets a footprint's pins come from (a Pico's GPIO, a XIAO's labels): read from @rulecad/rules as
// published, not through @rulecad/cad, which pcb would then depend on (and cad names pcb: a loop), and which copies a
// set into the current folder when it reads one
const loadRuleSet = (name) => createRequire(import.meta.url)(`@rulecad/rules/${name}.json`);
import jscad from '@jscad/modeling';
import { fixingModel } from '@rulecad/fixings';

// A rows × cols grid of keys at the key pitch, centred on the origin: [{ r, c, x, y, n }], n counting from 1, row 0
// at the back (+y)
export function grid(rows, cols, pitch) {
  const keys = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      keys.push({ r, c, n: r * cols + c + 1, x: (c - (cols - 1) / 2) * pitch, y: ((rows - 1) / 2 - r) * pitch });
  return keys;
}

// ---------- footprints, from rules ----------
const pad = (pin, x, y, hole, outer) => ({ pin, x, y, hole, outer }); // plated, round, relative to the part
const hole = (x, y, d) => ({ x, y, d });

// ---------- mounting holes, by thread ----------
// Which figure of a thread's rule set each fit of hole is: ISO 273's close, normal and loose clearance holes
const MOUNT_FITS = { clearance: 'clearance', close: 'clearance_close', loose: 'clearance_loose' };
const shown = (x) =>
  x === undefined ? 'nothing' : typeof x === 'number' ? String(x) : (JSON.stringify(x) ?? String(x)); // (NaN as NaN)

/**
 * A board's mounting hole, named by its screw's thread and sized from the thread's rule set (@rulecad/fixings reads
 * it): { x, y, d, keepout?, thread, fit } as a board's `holes` take them. The fab drills it, so the hole is the figure
 * as it stands, with nothing added for a printer: mount('M2', x, y) is m2.clearance, 2.4 mm.
 * @param {string} thread the screw's thread: 'M2', 'M2.5', 'M3', '4-40'
 * @param {number} x @param {number} y where, in mm, in the board's frame
 * @param {{ fit?: 'clearance' | 'close' | 'loose', d?: number, keepout?: number, set?: object, sets?: object }} [o]
 *   fit: the clearance hole's fit (default the normal one); d: a hole the board's maker gives instead (a Pico's 2.1 mm),
 *   held to pass the thread; keepout: a radius from the hole's centre the router keeps tracks out of (a screw head's
 *   room); set: the thread's figures as a design reads them (v.m2), used first; sets: a workspace's rule sets by name,
 *   whose set for this thread is read before the kit's (cad binds them for v.pcb.mount)
 * @returns {{ x: number, y: number, d: number, keepout?: number, thread: string, fit: string }}
 */
export function mount(thread, x, y, o = {}) {
  const what = 'mount',
    example = "mount('M2', 10, 5) or mount('M2', 10, 5, { fit: 'close' })";
  if (o == null || typeof o !== 'object' || Array.isArray(o))
    throw new Error(`${what}: the options are an object ({ fit, d, keepout }), not ${shown(o)}: ${example}`);
  const known = ['fit', 'd', 'keepout', 'set', 'sets'],
    odd = Object.keys(o).filter((k) => !known.includes(k));
  if (odd.length)
    throw new Error(
      `${what}: no option ${odd.map((k) => `"${k}"`).join(', ')} (there are ${known.join(', ')}): ${example}`,
    );
  for (const [k, n] of [
    ['x', x],
    ['y', y],
  ])
    if (typeof n !== 'number' || !Number.isFinite(n))
      throw new Error(`${what}: ${k} is a number, in mm in the board's frame (got ${shown(n)}): ${example}`);
  const fit = o.fit ?? 'clearance';
  if (!(fit in MOUNT_FITS))
    throw new Error(`${what}: fit is ${Object.keys(MOUNT_FITS).join(', ')} (got ${shown(fit)})`);
  if (o.keepout != null && !(typeof o.keepout === 'number' && o.keepout > 0))
    throw new Error(`${what}: keepout is a radius above 0, in mm from the hole's centre (got ${shown(o.keepout)})`);
  if (o.set != null && (typeof o.set !== 'object' || Array.isArray(o.set)))
    throw new Error(`${what}: set is the thread's figures as a design reads them (v.m2), not ${shown(o.set)}`);
  let m;
  try {
    m = fixingModel(thread, {}, { sets: o.sets });
  } catch (e) {
    throw new Error(`${what}: ${String(e.message).replace(/^fixingModel: /, '')}`);
  } // (a name that is no thread, a thread with no rule set)
  if (m.item !== 'thread')
    throw new Error(
      `${what}: name the thread alone ('${m.thread}'), not ${shown(thread)}: the hole is for any screw on it`,
    );
  if (o.set?.thread != null && String(o.set.thread) !== m.thread)
    throw new Error(`${what}: set is ${shown(o.set.thread)}'s figures, and the hole is for ${m.thread}`);
  const figure = MOUNT_FITS[fit],
    own = o.set?.[figure],
    ruled = m.figures[figure]?.value;
  let d;
  if (o.d != null) {
    if (!(typeof o.d === 'number' && o.d > 0))
      throw new Error(`${what}: d is the hole's diameter, in mm, above 0 (got ${shown(o.d)})`);
    if (o.d <= m.major)
      throw new Error(
        `${what}: a ${o.d} mm hole is no wider than ${m.thread}'s ${m.major} mm thread (${m.set}.major_diameter): the screw would not pass. ${m.thread}'s clearance hole is ${ruled ?? 'not in its rule set'}${ruled != null ? ' mm' : ''}`,
      );
    d = o.d;
  } else {
    d = typeof own === 'number' ? own : ruled;
    if (typeof d !== 'number')
      throw new Error(`${what}: ${m.thread} has no ${figure} in its rule set (${m.set}): give the hole as d`);
  }
  return {
    ...hole(x, y, d),
    ...(o.keepout != null ? { keepout: o.keepout } : {}),
    thread: m.thread,
    fit: o.d != null ? 'given' : fit,
  };
}

// An MX switch, PCB mount: two pins, the centre post and the two fixing pegs
export function mx(name, x, y, m, sch = {}) {
  return {
    name,
    ftype: 'simple_switch',
    mpn: 'Cherry MX (PCB mount)',
    package: 'Cherry MX, PCB mount',
    x,
    y,
    layer: 'top',
    sch,
    pads: [
      pad('pin1', m.pcb_pin1_x, m.pcb_pin1_y, m.pcb_pin_drill, m.pcb_pin_pad),
      pad('pin2', m.pcb_pin2_x, m.pcb_pin2_y, m.pcb_pin_drill, m.pcb_pin_pad),
    ],
    holes: [hole(0, 0, m.pcb_centre_hole), hole(-m.pcb_peg_x, 0, m.pcb_peg_hole), hole(m.pcb_peg_x, 0, m.pcb_peg_hole)],
    courtyard: { w: m.pcb_body, h: m.pcb_body },
  }; // the housing's footprint on the board
}

// A Raspberry Pi Pico on header pins, USB at the back (+y): pins 1 to 20 down its left edge, 21 to 40 up its right
export function pico(name, x, y, p, sch = {}) {
  const pins = [];
  for (let n = 1; n <= 40; n++) {
    const left = n <= 20,
      i = left ? n - 1 : 40 - n;
    pins.push(pad(`pin${n}`, ((left ? -1 : 1) * p.pin_rows) / 2, (19 / 2 - i) * p.pin_pitch, p.pin_hole, p.pin_pad));
  }
  return {
    name,
    ftype: 'simple_chip',
    mpn: 'Raspberry Pi Pico',
    package: 'Raspberry Pi Pico, 0.1 in header pins',
    x,
    y,
    layer: 'top',
    sch,
    pads: pins,
    courtyard: { w: p.width, h: p.length },
  };
}
// Where a Pico pin is, from its centre
export const picoPin = (n, p) => {
  const left = n <= 20,
    i = left ? n - 1 : 40 - n;
  return { x: ((left ? -1 : 1) * p.pin_rows) / 2, y: (19 / 2 - i) * p.pin_pitch };
};
// The Pico's GPIO pins down one edge: [{ pin, gpio }]
export const picoGpio = (side) =>
  Object.entries(loadRuleSet('pico').rules[`gpio_${side}`].pins).map(([pin, gpio]) => ({ pin: Number(pin), gpio }));

// ---------- any board ----------
// Parts for any board, not only keyboards. Each returns a part as circuit.mjs describes it: put them in board.parts, join
// their pins with board.nets, and set board.autoroute. o (all optional): { rotation: 0 | 90 | 180 | 270, layer,
// mpn, labels: { pin1: 'GND', ... }, sch: { x, y }, model: { boxes: [{ min, max }] } (its 3D body in its own frame, z up
// from the board's face, mm) }. Pin labels name the pins in nets ('U1.GND') and on the schematic.
const chip = (name, x, y, o, more) => ({
  name,
  ftype: 'simple_chip',
  x,
  y,
  layer: o.layer ?? 'top',
  rotation: o.rotation ?? 0,
  mpn: o.mpn,
  ...(o.package ? { package: o.package } : {}),
  courtyard: o.courtyard ?? null,
  sch: { x: o.sch?.x ?? x / 2, y: o.sch?.y ?? y / 2, pinLabels: o.labels ?? {} },
  ...(o.model ? { model: o.model } : {}),
  ...more,
});
const pinNo = (p) => Number(p.pin.replace(/\D/g, ''));
// A rule set's pin map ({ "1": "GND", ... }) as pin labels ({ pin1: 'GND', ... })
const labelsFrom = (set, rule) =>
  Object.fromEntries(Object.entries(loadRuleSet(set).rules[rule].pins).map(([n, l]) => [`pin${n}`, l]));

/**
 * Any standard footprint as a part, by its footprinter name: 'jst4_sh', 'pinrow4', 'soic8', '0603', 'sot23' ...
 * (SMD and through-hole). Pins are numbered as the footprint numbers them.
 * @param {string} name @param {string} footprint @param {number} x @param {number} y @param {object} [o]
 */
export const part = (name, footprint, x, y, o = {}) => chip(name, x, y, o, { footprint });

/**
 * A pin header from rules (r: pitch, drill, pad; row_spacing for two rows): o.pins pins per row, o.rows 1 or 2.
 * Two rows are numbered as a DIP: 1 to n down the left, n + 1 to 2n up the right.
 */
// A footprint that takes either switch: a Cherry MX (m: the mx rules) or a Kailh Choc v1 (c: the choc rules), soldered.
// The centre hole is the wider of the two (MX's: a Choc's post sits in it); each side's two locating pegs, 0.42 mm
// apart, share one hole round both of theirs. Each switch's two pins keep their own holes: pin1 is MX's pin 1 and
// Choc's pin 1 (2.7 mm apart, behind the centre), pin2 MX's pin 2 and Choc's pin 2, each pair one pin, joined by a track
export function hybridSwitch(name, x, y, m, c, sch = {}) {
  const pegX = (m.pcb_peg_x + c.pcb_peg_x) / 2,
    pegD = Math.abs(m.pcb_peg_x - c.pcb_peg_x) + Math.max(m.pcb_peg_hole, c.pcb_peg_hole); // round both pegs' holes
  return {
    name,
    ftype: 'simple_switch',
    mpn: 'Cherry MX or Kailh Choc v1 (PCB mount)',
    package: 'Cherry MX / Kailh Choc v1 hybrid, PCB mount',
    x,
    y,
    layer: 'top',
    sch,
    pads: [
      pad('pin1', m.pcb_pin1_x, m.pcb_pin1_y, m.pcb_pin_drill, m.pcb_pin_pad),
      pad('pin1', c.pcb_pin1_x, c.pcb_pin1_y, c.pcb_pin_drill, c.pcb_pin_pad),
      pad('pin2', m.pcb_pin2_x, m.pcb_pin2_y, m.pcb_pin_drill, m.pcb_pin_pad),
      pad('pin2', c.pcb_pin2_x, c.pcb_pin2_y, c.pcb_pin_drill, c.pcb_pin_pad),
    ],
    holes: [hole(0, 0, Math.max(m.pcb_centre_hole, c.pcb_centre_hole)), hole(-pegX, 0, pegD), hole(pegX, 0, pegD)],
    courtyard: { w: Math.max(m.pcb_body, c.pcb_body), h: Math.max(m.pcb_body, c.pcb_body) },
  };
}
// A DO-35 axial diode (a 1N4148: d, the do35 rules) lying flat between its two leads, bent down 0.3 in apart: cathode
// on the left (a square pad, and the band on its body), anode on the right, turned by rotation. Its 3D model is the body
// and the leads, through the board (thickness) and trimmed below it
export function do35(name, x, y, d, { rotation = 0, thickness = 1.6, sch = {}, mpn = '1N4148', layer = 'top' } = {}) {
  const h = d.pitch / 2,
    bl = d.body_length / 2,
    r = d.body_d / 2,
    l = d.lead_d / 2,
    axis = r; // the body's axis, a radius up
  return {
    name,
    ftype: 'simple_diode',
    mpn,
    package: 'DO-35, axial, 0.3 in',
    x,
    y,
    layer,
    rotation,
    sch,
    bom: false,
    place: false,
    pads: [
      { pin: 'cathode', x: -h, y: 0, hole: d.drill, outer: d.pad, rect: { w: d.pad, h: d.pad, offset: [0, 0] } },
      pad('anode', h, 0, d.drill, d.pad),
    ],
    courtyard: null,
    model: {
      boxes: [
        { min: [-bl, -r, 0], max: [bl, r, 2 * r] }, // the glass body (a box round it)
        ...[-1, 1].flatMap((s) => [
          {
            min: [Math.min(s * bl, s * h) - (s > 0 ? 0 : l), -l, axis - l],
            max: [Math.max(s * bl, s * h) + (s > 0 ? l : 0), l, axis + l],
          }, // out along the axis
          { min: [s * h - l, -l, -thickness - d.lead_out], max: [s * h + l, l, axis + l] },
        ]),
      ],
    },
  }; // bent down through the board
}

// A single-row 0.1 in strip's 3D model, for header() parts (its pins along the part's y, as header() lays them):
// kind 'socket', a female socket's body (height tall) on the board; 'pins', a male header's spacer on the board and its
// pins above it (pin_above past the spacer) and through it
export function stripModel(
  n,
  {
    pitch = 2.54,
    kind = 'socket',
    height = 8.5,
    spacer = 2.5,
    pin = 0.64,
    pin_above = 6,
    thickness = 1.6,
    below = 3,
  } = {},
) {
  const half = (n * pitch) / 2,
    ys = Array.from({ length: n }, (_, i) => ((n - 1) / 2 - i) * pitch);
  if (kind === 'socket')
    return {
      boxes: [
        { min: [-pitch / 2, -half, 0], max: [pitch / 2, half, height] },
        ...ys.map((y) => ({ min: [-pin / 2, y - pin / 2, -thickness - below], max: [pin / 2, y + pin / 2, 0] })),
      ],
    };
  return {
    boxes: [
      { min: [-pitch / 2, -half, 0], max: [pitch / 2, half, spacer] },
      ...ys.map((y) => ({
        min: [-pin / 2, y - pin / 2, -thickness - below],
        max: [pin / 2, y + pin / 2, spacer + pin_above],
      })),
    ],
  };
}

export function header(name, x, y, r, o = {}) {
  if (!(Number.isInteger(o.pins) && o.pins > 0))
    throw new Error(
      `header ${name}: how many pins? pins is ${shown(o.pins)}, and it must be a whole number above 0: header('${name}', x, y, r, { pins: 4 })`,
    );
  const n = o.pins,
    two = (o.rows ?? 1) === 2,
    pads = [];
  for (let i = 0; i < n; i++) {
    const py = ((n - 1) / 2 - i) * r.pitch;
    pads.push(pad(`pin${i + 1}`, two ? -r.row_spacing / 2 : 0, py, r.drill, r.pad));
    if (two) pads.push(pad(`pin${2 * n - i}`, r.row_spacing / 2, py, r.drill, r.pad));
  }
  return chip(
    name,
    x,
    y,
    { package: `${two ? '2 × ' : ''}${n}-pin header, ${r.pitch} mm`, ...o },
    { pads: pads.sort((a, b) => pinNo(a) - pinNo(b)) },
  );
}

/** A Seeed Studio XIAO module (any of the family) on header pins, USB at +y, from the xiao rules; pins labelled D0..D10, 5V, GND, 3V3. */
export const xiao = (name, x, y, r, o = {}) =>
  header(name, x, y, r, {
    pins: r.pins / 2,
    rows: 2,
    mpn: 'Seeed Studio XIAO',
    package: 'Seeed Studio XIAO, 0.1 in header pins',
    courtyard: { w: r.width, h: r.length },
    labels: labelsFrom('xiao', 'pins'),
    ...o,
  });

/** A Qwiic / STEMMA QT socket (JST SH, 4 pins, side entry), from the qwiic rules: the plug goes in from +y, the tabs' side. */
export function qwiic(name, x, y, r, o = {}) {
  const n = r.pins,
    smd = (k, x, y, w, h) => ({ pin: `pin${k}`, smd: true, hint: String(k), x, y, w, h });
  const pads = Array.from({ length: n }, (_, i) =>
    smd(i + 1, (i - (n - 1) / 2) * r.pitch, r.pad_y, r.pad_w, r.pad_h),
  ).concat([-1, 1].map((side, i) => smd(n + i + 1, side * r.tab_x, r.tab_y, r.tab_w, r.tab_h)));
  return chip(
    name,
    x,
    y,
    {
      mpn: 'JST SM04B-SRSS-TB',
      package: 'JST SH, 4 pins, side entry',
      labels: { ...labelsFrom('qwiic', 'pins'), pin5: 'TAB1', pin6: 'TAB2' },
      ...o,
    },
    { pads },
  );
}

/** A JST PH socket (2.0 mm, through-hole), from the jstph rules: o.pins pins in a row along x (default 2). */
export function jstph(name, x, y, r, o = {}) {
  const n = o.pins ?? 2;
  return chip(
    name,
    x,
    y,
    { mpn: `JST B${n}B-PH-K-S`, package: `JST PH, ${n} pins`, ...o },
    { pads: Array.from({ length: n }, (_, i) => pad(`pin${i + 1}`, (i - (n - 1) / 2) * r.pitch, 0, r.drill, r.pad)) },
  );
}

// ---------- the keyboard ----------
// Keys from a layout file (lib/layout.mjs keys, in key units) -> [{ r, c, x, y, u, n, label }] in mm. The matrix row is
// the layout row; the matrix column comes from lining every row up with the widest one: each row's keys take, in order,
// the columns whose positions they are closest to (so a row with fewer keys leaves the columns it has no key for).
export function fromLayout(list, pitch) {
  const ks = list.map((k, i) => ({ label: k.label, u: k.u, n: i + 1, r: k.index, x: k.x * pitch, y: k.y * pitch }));
  const rows = [...new Set(ks.map((k) => k.r))].sort((a, b) => a - b),
    inRow = (r) => ks.filter((k) => k.r === r).sort((a, b) => a.x - b.x);
  const anchors = inRow(rows.reduce((best, r) => (inRow(r).length > inRow(best).length ? r : best), rows[0])).map(
    (k) => k.x,
  );
  for (const r of rows) {
    const row = inRow(r),
      n = row.length,
      M = anchors.length,
      f = [],
      from = [];
    // f[i][j]: the least total offset placing the first i + 1 keys with key i on column j (columns rising left to right)
    for (let i = 0; i < n; i++) {
      f[i] = [];
      from[i] = [];
      for (let j = 0; j < M; j++) {
        const cost = Math.abs(row[i].x - anchors[j]);
        if (i === 0) {
          f[i][j] = cost;
          continue;
        }
        let best = Infinity,
          at = -1;
        for (let q = 0; q < j; q++)
          if (f[i - 1][q] < best) {
            best = f[i - 1][q];
            at = q;
          }
        f[i][j] = best + cost;
        from[i][j] = at;
      }
    }
    let j = f[n - 1].indexOf(Math.min(...f[n - 1]));
    for (let i = n - 1; i >= 0; i--) {
      row[i].c = j;
      j = from[i][j];
    }
  }
  return ks;
}

// keyboard(v, keys) -> { board (as circuit.mjs describes it), matrix }; v holds the mx, pico, sod123, m2 and jlcpcb rules and
// the board's variables:
//   track, clear      our track width and the gap we keep to anything
//   margin            board edge beyond the keys (and the Pico, beside them)
//   controller        beside: the Pico on the front, right of the keys, every track drawn by rule (the macropad)
//                     under: the Pico on header pins under the board, components down, turned so its two rows of pins
//                     lie in the gaps either side of key row mcu_row + 1, its USB out the mcu_side edge; the matrix is
//                     drawn by rule and the connections to the Pico autorouted
//   mcu_gap, mcu_side, mcu_row, mount_holes (1: an M2 hole in each corner, mount('M2'): m2.clearance), thickness
// matrix: each key's row and column and the GPIO each row and column uses, for checks and firmware.
// Lanes beside the Pico, nearest first: each runs from `from` to `to` (its pin's height) and then in to its pin,
// across every lane nearer than it, so a lane may be given a nearer place only if its run covers none of the other
// lanes' pins. { id: place }, 0 the nearest. (When no lane qualifies, the shortest run takes the place: the checks say)
export function laneOrder(lanes) {
  const out = {},
    left = [...lanes],
    covers = (l, y) => y > Math.min(l.from, l.to) - 1e-9 && y < Math.max(l.from, l.to) + 1e-9;
  for (let place = 0; left.length; place++) {
    const next =
      left.find((l) => left.every((o) => o === l || !covers(l, o.to))) ??
      [...left].sort((a, b) => Math.abs(a.to - a.from) - Math.abs(b.to - b.from))[0];
    out[next.id] = place;
    left.splice(left.indexOf(next), 1);
  }
  return out;
}

export function keyboard(v, keys) {
  const m = v.mx,
    p = v.pico,
    d = v.sod123,
    lane = v.track + v.clear,
    half = m.pitch / 2,
    under = v.controller === 'under';
  const rows = [...new Set(keys.map((k) => k.r))].sort((a, b) => a - b),
    cols = [...new Set(keys.map((k) => k.c))].sort((a, b) => a - b);
  const keyBox = {
    left: Math.min(...keys.map((k) => k.x - (k.u || 1) * half)),
    right: Math.max(...keys.map((k) => k.x + (k.u || 1) * half)),
    top: Math.max(...keys.map((k) => k.y)) + half,
    bottom: Math.min(...keys.map((k) => k.y)) - half,
  };
  const rowY = (r) => keys.find((k) => k.r === r).y;

  // Around each switch (from its centre): the diode on the back below the post, its anode lane right of the right peg,
  // the row line below the diodes; the column lane on the front between the post and the left peg
  const anodeX = m.pcb_peg_x + m.pcb_peg_hole / 2 + v.clear + v.track / 2;
  // On the back, turned half round, the diode's pad 1 (its cathode, as KiCad and assemblers number it) is at -pad_x
  // and its anode at +pad_x: the anode by its switch's pin, the cathode on the row line's side
  const diode = { x: anodeX - d.pad_x, y: -(m.pcb_centre_hole / 2 + v.clear + d.pad_h / 2) };
  const cathodeX = anodeX - 2 * d.pad_x,
    lineY = diode.y - d.pad_h / 2 - v.clear - v.track / 2;
  const jogX = -(m.pcb_centre_hole / 2 + (m.pcb_peg_x - m.pcb_peg_hole / 2 - m.pcb_centre_hole / 2) / 2),
    slant = Math.abs(m.pcb_pin2_x) - Math.abs(jogX);
  const pegEdge = m.pcb_peg_x + m.pcb_peg_hole / 2 + v.clear + v.track / 2; // a track this far from a key's centre clears its pegs
  // Between key rows r and r + 1 the front copper is free from below row r's posts to above row r + 1's pins
  const bandTop = (r) => rowY(r) - m.pcb_centre_hole / 2 - v.clear - v.track / 2;
  const bandBottom = (r) => rowY(r + 1) + m.pcb_pin1_y + m.pcb_pin_pad / 2 + v.clear + v.track / 2;

  // ---- the Pico ----
  const SX = 3,
    SY = 2.5; // schematic grid
  const other = Object.entries(loadRuleSet('pico').rules.other_pins.pins).map(([pin, name]) => ({
    pin: Number(pin),
    gpio: name,
  }));
  const gpio = [...picoGpio('left'), ...picoGpio('right')];
  const pinLabels = Object.fromEntries([...gpio, ...other].map((g) => [`pin${g.pin}`, g.gpio]));
  const sch = { x: (cols.length + 1.5) * SX, y: (-(rows.length - 1) * SY) / 2, pinLabels };
  let left = keyBox.left - v.margin,
    right = keyBox.right + v.margin,
    pico0,
    pinAt,
    pinRows = [];
  if (under) {
    // Its pin rows in the gaps below key rows mcu_row and mcu_row + 1: clear of the row line above (back copper), the
    // next row's pins below and the switch housings either side, and 0.7 in apart
    const r0 = rows[v.mcu_row],
      r1 = rows[v.mcu_row + 1],
      r2 = rows[v.mcu_row + 2];
    if (r2 == null)
      throw new Error(
        `mcu_row ${v.mcu_row}: the Pico's pins need the two gaps below it, and there are ${rows.length} rows`,
      );
    const keep = p.pin_pad / 2 + v.clear + v.track / 2;
    const bodyKeep = m.pcb_body / 2 + v.clear + p.pin_pad / 2; // header joints stay out from under the switch housings
    const hi = (r) => Math.min(rowY(r) + lineY - keep, rowY(r) - bodyKeep),
      lo = (r) =>
        Math.max(rowY(r + 1) + m.pcb_pin1_y + m.pcb_pin_pad / 2 + v.clear + p.pin_pad / 2, rowY(r + 1) + bodyKeep);
    const top = Math.min(hi(r0), hi(r1) + p.pin_rows),
      bottom = Math.max(lo(r0), lo(r1) + p.pin_rows);
    if (top < bottom) throw new Error("the Pico's pin rows don't fit between the key rows");
    const ya = (top + bottom) / 2,
      cy = ya - p.pin_rows / 2,
      toLeft = v.mcu_side !== 'right';
    const cx = toLeft ? left + p.usb_overhang + p.length / 2 : right - p.usb_overhang - p.length / 2;
    // Seen from above the board the Pico is upside down (mirrored), USB towards mcu_side
    pinAt = (n) => {
      const q = picoPin(n, p),
        mx_ = -q.x,
        my = q.y;
      return toLeft ? { x: cx - my, y: cy + mx_ } : { x: cx + my, y: cy - mx_ };
    };
    pico0 = { x: cx, y: cy, toLeft };
    for (const [gap, ys] of [
      [r0, ya],
      [r1, ya - p.pin_rows],
    ]) {
      const xs = Array.from({ length: 40 }, (_, i) => pinAt(i + 1))
        .filter((q) => Math.abs(q.y - ys) < p.pin_pitch / 2)
        .map((q) => q.x)
        .sort((a, b) => a - b);
      pinRows.push({ gap, y: ys, xs, keep });
    }
  } else {
    // Beside the keys, mcu_gap off them, or further out when the lanes to its pins (one a column on the front, one a
    // row on the back, a lane apart) wouldn't fit between the keys and its pins
    const lanesWide = Math.max(cols.length, rows.length) * lane,
      pinsIn = p.width / 2 + picoPin(1, p).x - p.pin_pad / 2 - v.clear - v.track / 2; // the left pins' near edge and clearance, in from the Pico's edge
    const cx = keyBox.right + Math.max(v.mcu_gap, lanesWide + v.clear - pinsIn) + p.width / 2,
      cy = (keyBox.top + keyBox.bottom) / 2;
    pinAt = (n) => {
      const q = picoPin(n, p);
      return { x: cx + q.x, y: cy + q.y };
    };
    pico0 = { x: cx, y: cy };
    right = cx + p.width / 2 + v.margin;
  }
  const picoPart = {
    name: 'U1',
    ftype: 'simple_chip',
    mpn: 'Raspberry Pi Pico',
    package: 'Raspberry Pi Pico, 0.1 in header pins',
    x: pico0.x,
    y: pico0.y,
    layer: 'top',
    sch,
    pads: Array.from({ length: 40 }, (_, i) => {
      const q = pinAt(i + 1);
      return pad(`pin${i + 1}`, q.x - pico0.x, q.y - pico0.y, p.pin_hole, p.pin_pad);
    }),
    courtyard: under ? null : { w: p.width, h: p.length },
  };

  const parts = [picoPart],
    traces = [];
  const pts = (list) => list.map(([x, y]) => ({ x, y })); // a track's corners between its two pads, on the board
  for (const k of keys) {
    parts.push(mx(`K${k.n}`, k.x, k.y, m, { x: k.c * SX, y: -k.r * SY }), {
      name: `D${k.n}`,
      ftype: 'simple_diode',
      footprint: 'sod123',
      package: 'SOD-123',
      mpn: '1N4148W',
      x: k.x + diode.x,
      y: k.y + diode.y,
      layer: 'bottom',
      rotation: 180,
      sch: { x: k.c * SX + 1, y: -k.r * SY - 0.8 },
    });
    traces.push({
      from: [`D${k.n}`, 'anode'],
      to: [`K${k.n}`, 'pin1'],
      width: v.track,
      path: pts([[k.x + anodeX, k.y + m.pcb_pin1_y]]),
    });
  }

  // ---- rows: cathode to cathode along the back ----
  for (const r of rows) {
    const ks = keys.filter((k) => k.r === r).sort((a, b) => a.x - b.x);
    for (let i = 1; i < ks.length; i++) {
      const a = ks[i - 1],
        b = ks[i];
      traces.push({
        from: [`D${a.n}`, 'cathode'],
        to: [`D${b.n}`, 'cathode'],
        width: v.track,
        path: pts([
          [a.x + cathodeX, a.y + lineY],
          [b.x + cathodeX, b.y + lineY],
        ]),
      });
    }
  }

  // ---- columns: pin 2 to pin 2 down the front ----
  // Down the lane between post and left peg; between rows, across the free band to the next key's lane (a key of
  // another column in the way: through the gap between two keys of that row); past the Pico's pins, between two of them
  const corridor = (r, x) => {
    const ks = keys.filter((k) => k.r === r).sort((a, b) => a.x - b.x),
      gaps = [];
    for (let i = 1; i < ks.length; i++) gaps.push([ks[i - 1].x + pegEdge, ks[i].x - pegEdge]);
    gaps.push([-Infinity, ks[0].x - pegEdge], [ks.at(-1).x + pegEdge, Infinity]);
    const ok = gaps.filter(([a, b]) => b - a > 0).map(([a, b]) => Math.min(Math.max(x, a + v.track), b - v.track));
    return ok.sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];
  };
  const throughPins = (pr, a, b, t) => {
    if (Math.max(a, b) < pr.xs[0] - p.pin_pitch / 2 || Math.min(a, b) > pr.xs.at(-1) + p.pin_pitch / 2) return null;
    const mids = pr.xs.slice(1).map((x, i) => (x + pr.xs[i]) / 2);
    return mids.sort((u, w) => Math.abs(u - t) - Math.abs(w - t))[0];
  };
  const columnPath = (A, B) => {
    let x = A.x + jogX;
    const pts = [[x, A.y + m.pcb_pin2_y - slant]];
    for (let r = A.r; r < B.r; r++) {
      const next = rows[rows.indexOf(r) + 1],
        target = next === B.r ? B.x + jogX : corridor(next, x);
      pts.push([x, bandTop(r)]);
      const pr = pinRows.find((q) => q.gap === r),
        xg = pr && throughPins(pr, x, target, target);
      if (xg != null) pts.push([xg, pr.y + pr.keep], [xg, pr.y - pr.keep]);
      pts.push([target, bandBottom(r)]);
      x = target;
      if (next === B.r) break;
      r = next - 1;
    }
    pts.push([x, B.y + m.pcb_pin2_y + slant]);
    return pts;
  };
  for (const c of cols) {
    const ks = keys.filter((k) => k.c === c).sort((a, b) => a.r - b.r);
    for (let j = 1; j < ks.length; j++) {
      const a = ks[j - 1],
        b = ks[j];
      traces.push({ from: [`K${a.n}`, 'pin2'], to: [`K${b.n}`, 'pin2'], width: v.track, path: pts(columnPath(a, b)) });
    }
  }

  // ---- the Pico's connections ----
  const rowPin = {},
    colPin = {};
  if (under) {
    // Each row and column takes the free GPIO nearest it, nearest pairs first; then a track the autorouter finds
    const ends = [
      ...rows.map((r) => ({
        kind: 'row',
        id: r,
        at: keys
          .filter((k) => k.r === r)
          .map((k) => ({ x: k.x + cathodeX, y: k.y + diode.y, sel: [`D${k.n}`, 'cathode'] })),
      })),
      ...cols.map((c) => ({
        kind: 'col',
        id: c,
        at: keys
          .filter((k) => k.c === c)
          .map((k) => ({ x: k.x + m.pcb_pin2_x, y: k.y + m.pcb_pin2_y, sel: [`K${k.n}`, 'pin2'] })),
      })),
    ];
    const free = [...gpio];
    const dist = (e, g) => Math.min(...e.at.map((q) => Math.hypot(q.x - pinAt(g.pin).x, q.y - pinAt(g.pin).y)));
    const left_ = [...ends];
    while (left_.length) {
      if (!free.length) throw new Error(`the Pico has ${gpio.length} GPIO; this matrix needs ${ends.length}`);
      let best = null;
      for (const e of left_)
        for (const g of free) {
          const dd = dist(e, g);
          if (!best || dd < best.dd) best = { e, g, dd };
        }
      left_.splice(left_.indexOf(best.e), 1);
      free.splice(free.indexOf(best.g), 1);
      (best.e.kind === 'row' ? rowPin : colPin)[best.e.id] = best.g;
      const q = pinAt(best.g.pin),
        near = [...best.e.at].sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y))[0];
      traces.push({ from: near.sel, to: ['U1', `pin${best.g.pin}`], width: v.track }); // no path: the autorouter's
    }
  } else {
    // Beside: rows take the free left-edge pins nearest their row lines, top row first and each below the last's
    // (so none cross), columns the pins nearest the lanes' depth below the keys. Every track drawn: a row right along
    // its line then up or down a lane beside the Pico (back copper) to its pin's height and in; a column down below
    // the keys, right, and up or down a lane (front) to its pin's height and in. Each lane runs in to its pin across
    // the lanes nearer the Pico, so those must end before it: lanes are given out nearest first to whichever would
    // cross none of the rest (laneOrder), and the depths below the keys the same way
    const nearPins = pinAt(1).x - p.pin_pad / 2 - v.clear - v.track / 2,
      free = picoGpio('left'),
      take = (pin) =>
        free.splice(
          free.findIndex((g) => g.pin === pin),
          1,
        )[0];
    let above = Infinity; // the last row's pin: the next row's is below it, leaving enough below for the rest
    rows.forEach((r, i) => {
      const y = rowY(r) + lineY,
        rest = rows.length - 1 - i;
      const best = free
        .filter((g) => pinAt(g.pin).y < above && free.filter((o) => pinAt(o.pin).y < pinAt(g.pin).y).length >= rest)
        .sort((a, b) => Math.abs(pinAt(a.pin).y - y) - Math.abs(pinAt(b.pin).y - y))[0];
      if (!best) throw new Error(`the Pico's left edge has no GPIO left for row ${r}`);
      rowPin[r] = take(best.pin);
      above = pinAt(best.pin).y;
    });
    // The columns' pins: the nearest to the runs below the keys, all above them or all below (lanes up or lanes
    // down, not both: their runs would cross each other's lanes), above when there are enough
    const depthLine = keyBox.bottom - ((cols.length + 1) / 2) * lane;
    const byDepth = (list) =>
      [...list].sort((a, b) => Math.abs(pinAt(a.pin).y - depthLine) - Math.abs(pinAt(b.pin).y - depthLine));
    const over = free.filter((g) => pinAt(g.pin).y > depthLine),
      belowLine = free.filter((g) => pinAt(g.pin).y <= depthLine);
    const nearDepth = byDepth(over.length >= cols.length ? over : belowLine.length >= cols.length ? belowLine : free);
    if (nearDepth.length < cols.length)
      throw new Error(
        `${cols.length} columns need ${cols.length} more GPIO on the Pico's left edge; ${nearDepth.length} are left`,
      );
    cols.forEach((c, i) => {
      colPin[c] = nearDepth[i];
    });
    const rowLane = laneOrder(rows.map((r) => ({ id: r, from: rowY(r) + lineY, to: pinAt(rowPin[r].pin).y })));
    for (const r of rows) {
      const last = keys
          .filter((k) => k.r === r)
          .sort((a, b) => a.x - b.x)
          .at(-1),
        pinY = pinAt(rowPin[r].pin).y,
        laneX = nearPins - rowLane[r] * lane;
      traces.push({
        from: [`D${last.n}`, 'cathode'],
        to: ['U1', `pin${rowPin[r].pin}`],
        width: v.track,
        path: pts([
          [last.x + cathodeX, last.y + lineY],
          [laneX, last.y + lineY],
          [laneX, pinY],
        ]),
      });
    }
    // The depths: a lane's run below the keys crosses the lanes further out on its way in, so where their pins are
    // above the runs the nearer lane runs deeper (and ends lower), where below, shallower
    const pinsAbove = cols.filter((c) => pinAt(colPin[c].pin).y > depthLine).length >= cols.length / 2;
    const colLane = laneOrder(cols.map((c) => ({ id: c, from: depthLine, to: pinAt(colPin[c].pin).y })));
    cols.forEach((c) => {
      const last = keys.filter((k) => k.c === c).sort((a, b) => b.r - a.r)[0],
        i = colLane[c],
        depth = keyBox.bottom - (pinsAbove ? cols.length - i : i + 1) * lane,
        laneX = nearPins - i * lane;
      traces.push({
        from: [`K${last.n}`, 'pin2'],
        to: ['U1', `pin${colPin[c].pin}`],
        width: v.track,
        path: pts([
          [last.x + jogX, last.y + m.pcb_pin2_y - slant],
          [last.x + jogX, depth],
          [laneX, depth],
          [laneX, pinAt(colPin[c].pin).y],
        ]),
      });
    });
  }

  // ---- the board ----
  const lanesBelow = under ? 0 : cols.length * lane;
  const top = Math.max(keyBox.top, under ? -Infinity : pico0.y + p.length / 2) + v.margin;
  const bottom = Math.min(keyBox.bottom - lanesBelow, under ? Infinity : pico0.y - p.length / 2) - v.margin;
  const cx = (left + right) / 2,
    cy = (top + bottom) / 2,
    inset = v.margin / 2;
  const corners = v.mount_holes
    ? [
        [left + inset, top - inset],
        [right - inset, top - inset],
        [left + inset, bottom + inset],
        [right - inset, bottom + inset],
      ]
    : [];
  // Silkscreen for whoever solders it: the Pico's outline (on the side it's fitted) with USB marked, each switch's
  // outline, and a bar at each diode's cathode (on the back, between its pads, next to the cathode)
  const silk = v.jlcpcb.silk_line * 2,
    text = v.jlcpcb.silk_text * 2;
  const rect = (x, y, w, ht, layer) => ({ rect: { x, y, w, h: ht }, layer });
  const outline = (x, y, w, ht, layer = 'top') => [
    rect(x, y + ht / 2, w, silk, layer),
    rect(x, y - ht / 2, w, silk, layer),
    rect(x - w / 2, y, silk, ht, layer),
    rect(x + w / 2, y, silk, ht, layer),
  ];
  const usbAt = under
    ? { x: pico0.x + (pico0.toLeft ? -1 : 1) * (p.length / 2 - text * 1.5), y: pico0.y }
    : { x: pico0.x, y: pico0.y + p.length / 2 - text };
  const marks = [
    ...(under ? outline(pico0.x, pico0.y, p.length, p.width, 'bottom') : outline(pico0.x, pico0.y, p.width, p.length)),
    { text: 'USB', x: usbAt.x, y: usbAt.y, size: text, layer: under ? 'bottom' : 'top' },
    ...keys.flatMap((k) => outline(k.x, k.y, m.pcb_body, m.pcb_body)),
    ...keys.map((k) => rect(k.x + cathodeX + d.pad_w / 2 + silk * 2, k.y + diode.y, silk, d.pad_h, 'bottom')),
    ...(v.margin >= text * 2
      ? [
          {
            text: 'rulecad: diodes point to the rows',
            x: (keyBox.left + keyBox.right) / 2,
            y: bottom + v.margin / 2,
            size: text,
            layer: 'bottom',
          },
        ]
      : []),
  ];
  const board = {
    center: { x: cx, y: cy },
    width: right - left,
    height: top - bottom,
    thickness: v.thickness,
    autoroute: under,
    silk_line: v.jlcpcb.silk_line,
    silk_text: v.jlcpcb.silk_text,
    via_hole: 0.3,
    via_pad: 0.3 + 2 * v.jlcpcb.annular,
    fab: v.jlcpcb, // (vias with the ring the fab recommends; the fab's minimums for the router)
    parts,
    traces,
    silk: marks,
    holes: corners.map(([x, y]) => mount('M2', x, y, { set: v.m2 })),
  }; // (the m2 rules' clearance hole, as the fab drills it)
  const matrix = {
    keys: keys.map((k) => ({ key: `K${k.n}`, ...(k.label ? { label: k.label } : {}), row: k.r, col: k.c })),
    rows: Object.fromEntries(rows.map((r) => [r, rowPin[r].gpio])),
    cols: Object.fromEntries(cols.map((c) => [c, colPin[c].gpio])),
    ...(under ? { pico: { x: pico0.x, y: pico0.y, usb: pico0.toLeft ? 'left' : 'right' } } : {}),
  };
  return { board, matrix };
}

// ---------- footprints from KiCad ----------
// A pad's copper turned by deg (counter-clockwise, y up) about its centre (x, y): its outline as points relative to the
// part, the corners rounded to r (KiCad's oval and rounded pads), as circuit.mjs takes copper of any shape
function turnedPad(x, y, w, h, deg, r) {
  const a = (deg * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  const outline = r > 0 ? shape.rounded(w, h, Math.min(r, w / 2, h / 2), { segments: 4 }) : shape.rect(w, h);
  const pts = outline.map((q) => [r4(x + q.x * c - q.y * s), r4(y + q.x * s + q.y * c)]);
  return pts.filter((q, i) => {
    const n = pts[(i + 1) % pts.length];
    return q[0] !== n[0] || q[1] !== n[1];
  }); // (a stadium's arcs meet: one point where they do)
}

// One KiCad pad (the text from its name to its layers) as fromKicad gives it, or null for a pad with nothing to place
function kicadPad(name, kind, shape_, rest, holes) {
  const at = rest.match(/\(at\s+([-\d.]+)\s+([-\d.]+)(?:\s+([-\d.]+))?\)/),
    sz = rest.match(/\(size\s+([-\d.]+)\s+([-\d.]+)\)/);
  if (!at || !sz) return null;
  const deg = turnOf(Number(at[3] || 0)),
    turn = deg % 180 === 90;
  const p = {
    name,
    shape: shape_,
    rest,
    deg,
    turn,
    quarter: deg % 90 === 0,
    size: [Number(sz[1]), Number(sz[2])], // (KiCad's own, before any turn)
    w: Number(turn ? sz[2] : sz[1]),
    h: Number(turn ? sz[1] : sz[2]),
    x: r4(Number(at[1])),
    y: r4(-Number(at[2])),
    drill: rest.match(/\(drill\s+(oval\s+)?([-\d.]+)(?:\s+([-\d.]+))?/),
  };
  if (kind === 'np_thru_hole') {
    if (p.drill) holes.push({ x: p.x, y: p.y, d: Number(p.drill[2]) });
    return null;
  } // a locating peg's hole: unplated, nothing to connect
  if (!name) return null; // (an unnamed plated pad: mechanical)
  if (kind === 'smd') return kicadSmdPad(p);
  return kind === 'thru_hole' ? kicadPlatedPad(p) : null;
}

// An SMD pad: a rectangle, or turned by other than a quarter, its copper as points, turned
function kicadSmdPad({ name, shape, rest, deg, quarter, size, w, h, x, y }) {
  const round = shape === 'circle' || (shape === 'oval' && w === h); // (the same however it's turned)
  if (quarter || round) return { pin: name, smd: true, x, y, w, h };
  const ratio = rest.match(/\(roundrect_rratio\s+([\d.]+)\)/),
    short = Math.min(...size);
  const r = shape === 'oval' ? short / 2 : shape === 'roundrect' ? (ratio ? Number(ratio[1]) : 0.25) * short : 0;
  return { pin: name, smd: true, x, y, points: turnedPad(x, y, size[0], size[1], deg, r) };
}

// A plated pad: round, or with rect for oval, rectangular or square copper, a slotted hole or a hole off its centre
function kicadPlatedPad({ name, shape, rest, deg, turn, quarter, w, h, x, y, drill }) {
  if (!drill) throw new Error(`fromKicad: pad "${name}" is a through-hole pad with no drill`);
  // A hole set off the pad's centre: KiCad drills at the pad's place and moves its copper by the offset, turned with
  // the pad. Here a pad sits at its copper, with the hole's offset from it
  const off = rest.match(/\(offset\s+([-\d.]+)\s+([-\d.]+)\)/),
    ox = off ? Number(off[1]) : 0,
    oy = off ? -Number(off[2]) : 0,
    t = (deg * Math.PI) / 180,
    o = [r4(ox * Math.cos(t) - oy * Math.sin(t)), r4(ox * Math.sin(t) + oy * Math.cos(t))];
  // An oval pad keeps its oval copper, a slotted hole its slot ([w, h], turned with the pad)
  const d = Number(drill[2]),
    long = Number(drill[3]),
    slot = drill[1] && drill[3] && long !== d ? (turn ? [long, d] : [d, long]) : null;
  // Copper that isn't a ring: an oval or rectangular pad, or a square one (KiCad's rect or roundrect with equal
  // sides, which often marks pin 1), with its corners: square for rect, KiCad's share of the shorter side for
  // roundrect, round all the way (no corner given) for an oval
  const rectangular = ['rect', 'roundrect'].includes(shape),
    oval = (shape === 'oval' && w !== h) || rectangular,
    ratio = rest.match(/\(roundrect_rratio\s+([\d.]+)\)/),
    corner =
      shape === 'rect' ? 0 : shape === 'roundrect' ? r4((ratio ? Number(ratio[1]) : 0.25) * Math.min(w, h)) : null;
  if (!quarter && (oval || slot))
    throw new Error(
      `fromKicad: pad "${name}" is turned ${deg}°, and a through-hole pad that isn't round can turn only by quarter turns here: turn it in KiCad to 0°, 90°, 180° or 270° and turn the part instead`,
    );
  return {
    pin: name,
    x: r4(x + o[0]),
    y: r4(y + o[1]),
    hole: slot ? Math.min(...slot) : d,
    outer: Math.max(w, h),
    ...(oval || slot || o[0] || o[1]
      ? {
          rect: {
            w,
            h,
            offset: [r4(-o[0]), r4(-o[1])],
            ...(slot ? { slot } : {}),
            ...(corner != null ? { corner } : {}),
          },
        }
      : {}),
  };
}

/**
 * A KiCad footprint (.kicad_mod text, KiCad 6 or later) as pad data: { pads, courtyard: { w, h } }, in mm, y up
 * (KiCad's y is down). Keep the result in a rule set's "footprints" (with its source), and place it with footprint():
 * a design never reads files. SMD pads: { pin, smd: true, x, y, w, h } (a pad turned a quarter: its w and h swapped),
 * or, turned by any other angle, { pin, smd: true, x, y, points: [[x, y], ...] } (its copper's outline, rounded as
 * KiCad's oval and rounded pads are; its solder paste is the outline drawn in, as a plain pad's). Plated holes:
 * { pin, x, y, hole, outer }; one that isn't round (oval, rectangular or square copper, a slotted hole, a hole off its
 * pad's centre) has rect: { w, h, offset: [x, y], slot?: [w, h], corner? }: its copper's size, the hole's place from
 * the copper's centre (x, y), a slotted hole's size, and its corners' radius (0 for KiCad's rect, its share of the
 * shorter side for roundrect; none for an oval, whose ends are round).
 * Unplated holes in holes: [{ x, y, d }].
 * Pads named alike (several GND pads) keep their name; unnamed plated pads (mechanical) are left out. Text that isn't
 * a footprint, a KiCad 5 footprint ("(module"), one with nothing on it, and a through-hole pad that isn't round turned
 * by other than a quarter turn are refused; so is text of more than 64 MB, the most that is read.
 * @param {string} text @returns {{ pads: object[], holes?: object[], courtyard: { w: number, h: number } | null }}
 */
export function fromKicad(text) {
  notTooLong(text, 'fromKicad: the KiCad footprint');
  if (typeof text === 'string' && /^\s*\(module\s/.test(text))
    throw new Error(
      'fromKicad: this is a KiCad 5 footprint (it starts with "(module"): open it in KiCad 6 or later, save it, and import the saved file',
    );
  if (typeof text !== 'string' || !/^\s*\(footprint\s/.test(text))
    throw new Error('fromKicad: not a KiCad footprint (a .kicad_mod starts with "(footprint")');
  const pads = [],
    holes = [];
  // Each pad's start, then all up to the "(layers" that follows it. (As one pattern, every pad with no "(layers" after
  // it read on to the text's end: text of the most that is read, made of such pads, took a day.)
  const start = /\(pad\s+"([^"]*)"\s+(smd|thru_hole|np_thru_hole)\s+(\w+)/g;
  for (let m; (m = start.exec(text));) {
    const end = text.indexOf('(layers', start.lastIndex);
    if (end === -1) break;
    const p = kicadPad(m[1], m[2], m[3], text.slice(start.lastIndex, end), holes);
    if (p) pads.push(p);
    start.lastIndex = end + '(layers'.length;
  }
  if (!pads.length && !holes.length) throw new Error('fromKicad: the footprint has no pads');
  // The courtyard's corners, measured as they are read. (Kept as a list and spread as arguments to find the largest,
  // a courtyard of a hundred thousand corners overflowed the stack.)
  const min = [Infinity, Infinity],
    max = [-Infinity, -Infinity];
  let corners = 0;
  for (const el of kicadElements(text))
    if (/^\(fp_(?:line|rect|poly)/.test(el) && /\(layer\s+"F\.CrtYd"\)/.test(el))
      for (const m of el.matchAll(/\((?:start|end|xy)\s+([-\d.]+)\s+([-\d.]+)\)/g)) {
        corners++;
        for (const k of [0, 1]) {
          min[k] = Math.min(min[k], Number(m[k + 1]));
          max[k] = Math.max(max[k], Number(m[k + 1]));
        }
      }
  return {
    pads,
    ...(holes.length ? { holes } : {}),
    courtyard: corners ? { w: +(max[0] - min[0]).toFixed(3), h: +(max[1] - min[1]).toFixed(3) } : null,
  };
}

// A footprint's text cut into its elements: at each line's end that only blank space parts from the "(fp_", "(pad",
// "(model" or "(zone" that starts the next (the line's end and the blank space left out). Each element's start is
// found, and the blank space before it walked back over once. (As one pattern, split at "a line's end, blank space,
// then an element", every line's end in a run of blank lines read the whole run again: 128 KB of them took a minute.)
function* kicadElements(text) {
  const start = /\((?:fp_|pad|model|zone)/g;
  let from = 0;
  for (let m; (m = start.exec(text));) {
    let cut = -1;
    for (let i = m.index - 1; i >= from && /\s/.test(text[i]); i--) if (text[i] === '\n') cut = i;
    if (cut === -1) continue;
    yield text.slice(from, cut);
    from = m.index;
  }
  yield text.slice(from);
}

/**
 * A part from footprint data (fromKicad's, kept in a rule set): pads as given, pins named by pad name (GND pads
 * alike are joined in the part); data.labels ({ pin1: 'GND' }) and data.mpn name them. o: as part() (rotation,
 * layer, mpn, labels, sch). A plated pad's rect (oval copper, its hole's offset and slot) is kept; data from before
 * the slot moved into rect (slot beside it, no offset) is read the same.
 */
export function footprint(name, data, x, y, o = {}) {
  const pads = data.pads.map((p) => {
    const hint = String(p.pin);
    if (p.smd && p.points) return { pin: `pin${p.pin}`, smd: true, hint, x: p.x, y: p.y, points: p.points };
    if (p.smd) return { pin: `pin${p.pin}`, smd: true, hint, x: p.x, y: p.y, w: p.w, h: p.h };
    const slot = p.rect?.slot ?? p.slot;
    const rect =
      p.rect || slot ? { w: p.outer, h: p.outer, offset: [0, 0], ...p.rect, ...(slot ? { slot } : {}) } : null;
    return { ...pad(`pin${p.pin}`, p.x, p.y, p.hole, p.outer), ...(rect ? { rect } : {}) };
  });
  return chip(
    name,
    x,
    y,
    { courtyard: data.courtyard, mpn: data.mpn, labels: data.labels, ...o },
    { pads, ...(data.holes?.length ? { holes: data.holes.map((h) => hole(h.x, h.y, h.d)) } : {}) },
  );
}

// ---------- whole boards from KiCad: clones ----------
// A published board (a .kicad_pcb, KiCad 6 or later) read as a circuit: its parts with their pads, its nets, its planes and
// its outline. Keep the result in a rule set's "circuit" (cad clone writes it, with the source and its licence), and
// build boards from it with clone(): the circuit stays the source's, and the layout is redrawn by rules. sameCircuit()
// checks that a board still joins exactly the pins the source joins.

// KiCad's files from elsewhere (a board cad clone downloads, its parts' models) are read whole, so each reader stops
// at a size first: past 64 MB of text (a large board is a few MB, KiCad's largest models about as much), the file is
// refused, named, before it is parsed into many times its size.
const KICAD_TEXT_MB = 64;
function notTooLong(text, what) {
  if (typeof text === 'string' && text.length > KICAD_TEXT_MB * 1024 * 1024)
    throw new Error(`${what} is more than ${KICAD_TEXT_MB} MB of text, the most @rulecad/pcb reads`);
}

// Text within that size can still be made to unfold: every bracketed list takes 60 bytes or more once read, however
// short it is in the text ("(a)" is three characters), and took some 200 as lists were first read here, so that 20 MB
// of them filled the memory. A large board has a few hundred thousand lists, and 64 MB of a filled zone's corners as
// KiCad writes them some three million: past four million the file is refused, the limit said.
const KICAD_LISTS = 4_000_000;
const counted = (n) => n.toLocaleString('en-GB'); // 4,000,000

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

// KiCad's files are S-expressions: (name value (child ...) ...) as nested arrays, strings unquoted
function sexpr(text) {
  // What is read and not yet in a closed list, and where in it each list still open starts. A list is cut out of it
  // when it closes, at exactly its size: an array added to an item at a time keeps room for many more than it holds.
  const read = [],
    open = [];
  let lists = 0;
  // (word by word, not all the words at once: those are an array several times the text's size)
  for (const t of kicadWords(text)) {
    if (t === '(') {
      if (++lists > KICAD_LISTS)
        throw new Error(
          `the KiCad file has more than ${counted(KICAD_LISTS)} bracketed lists, the most @rulecad/pcb reads`,
        );
      open.push(read.length);
    } else if (t === ')') {
      if (!open.length) throw new Error('not a KiCad file: a ")" closes nothing');
      read.push(read.splice(open.pop()));
    } else read.push(t[0] === '"' ? t.slice(1, -1).replace(/\\(.)/g, '$1') : t);
  }
  if (open.length) throw new Error('not a KiCad file: a "(" is never closed');
  return read[0];
}
const kidsOf = (l, name) => l.filter((c) => Array.isArray(c) && c[0] === name);
const kidOf = (l, name) => kidsOf(l, name)[0];
const r4 = (n) => Math.round(n * 1e4) / 1e4 || 0; // 0.1 mm to the micron, and never -0
const turnOf = (deg) => (((Math.round(deg * 1e3) / 1e3) % 360) + 360) % 360;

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
  const pt = (l) => to({ x: Number(l[1]), y: Number(l[2]) }),
    netOf = (e) => {
      const n = kidOf(e, 'net');
      return n ? (n[2] ?? names.get(n[1]) ?? null) : null;
    };
  return {
    tracks: kidsOf(root, 'segment').map((g) => ({
      a: pt(kidOf(g, 'start')),
      b: pt(kidOf(g, 'end')),
      width: Number(kidOf(g, 'width')[1]),
      layer: layer(kidOf(g, 'layer')[1]),
      net: netOf(g),
    })),
    vias: kidsOf(root, 'via').map((v) => ({
      ...pt(kidOf(v, 'at')),
      pad: Number(kidOf(v, 'size')[1]),
      hole: Number(kidOf(v, 'drill')[1]),
      net: netOf(v),
    })),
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

/**
 * A KiCad board (.kicad_pcb text, KiCad 6 or later) as a circuit, in mm, y up, centred on the outline's bounds:
 * { layers, width, height, outline, parts, nets, planes, holes, source }. Each part keeps its place on the source
 * board ({ ref, footprint, value, mpn, lcsc, x, y, rotation, layer }) and its pads in its own frame, as seen from
 * the side it's on ({ pin, x, y, w, h, angle, smd, shape, net } and, for holes, hole, hole_offset, castellated), and its
 * unplated holes (holes: [{ x, y, d }], a socket's locating pegs). The board's own holes (a mounting hole) are in holes.
 * nets: { name: ['U1.3', 'C4.1'] }, part and pad, for nets joining two pads or more. planes: nets the source fills on
 * whole layers ({ GND: ['In1.Cu', 'B.Cu'] }). routing: the source's own tracks and vias (for keeping its layout of an
 * area: moveGroup with keep). source: what the file says beyond the circuit (counts, its commonest via and clearance).
 * Text of more than 64 MB is refused, with that limit said: a large board is a few MB. So is text that holds more than
 * 4 million bracketed lists (a large board has a few hundred thousand).
 * @param {string} text @returns {object}
 */
export function fromKicadPcb(text) {
  notTooLong(text, 'the KiCad board');
  const root = sexpr(text);
  if (root?.[0] !== 'kicad_pcb') throw new Error('not a KiCad board: a .kicad_pcb starts with (kicad_pcb');
  if (!kidOf(root, 'footprint'))
    throw new Error(
      'no footprints in this board: KiCad 6 or later is needed (older files call them "module": open and save it in KiCad 6+)',
    );
  const layers = kidOf(root, 'layers')
    .slice(1)
    .filter((l) => l[2] === 'signal')
    .map((l) => l[1]);
  const num = Number,
    pieces = [],
    holes = [],
    raw = [];
  const edge = (l, place) => {
    // a line or an arc on Edge.Cuts, as straight pieces in the board's frame
    if (kidOf(l, 'layer')?.[1] !== 'Edge.Cuts') return;
    const pt = (k) => {
      const p = kidOf(l, k);
      return p && place(num(p[1]), num(p[2]));
    };
    const a = pt('start'),
      b = pt('end'),
      m = pt('mid');
    if (!a || !b) return;
    if (!m) return pieces.push({ a, b });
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
    let t1 = at(b),
      tm = at(m);
    const norm = (t) => (((t - t0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    t1 = norm(t1);
    tm = norm(tm);
    const sweep = tm < t1 ? t1 : t1 - 2 * Math.PI,
      n = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 16)));
    let prev = a;
    for (let i = 1; i <= n; i++) {
      const t = t0 + (sweep * i) / n,
        q = i === n ? b : { x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) };
      pieces.push({ a: prev, b: q });
      prev = q;
    }
  };
  for (const g of root) if (Array.isArray(g) && ['gr_line', 'gr_arc'].includes(g[0])) edge(g, (x, y) => ({ x, y }));
  for (const g of kidsOf(root, 'gr_rect'))
    if (kidOf(g, 'layer')?.[1] === 'Edge.Cuts') {
      const s = kidOf(g, 'start'),
        e = kidOf(g, 'end'),
        [x0, y0, x1, y1] = [s[1], s[2], e[1], e[2]].map(num);
      pieces.push(
        { a: { x: x0, y: y0 }, b: { x: x1, y: y0 } },
        { a: { x: x1, y: y0 }, b: { x: x1, y: y1 } },
        { a: { x: x1, y: y1 }, b: { x: x0, y: y1 } },
        { a: { x: x0, y: y1 }, b: { x: x0, y: y0 } },
      );
    }
  for (const f of kidsOf(root, 'footprint')) {
    const at = kidOf(f, 'at'),
      fx = num(at[1]),
      fy = num(at[2]),
      deg = num(at[3] || 0),
      t = (deg * Math.PI) / 180,
      c = Math.cos(t),
      s = Math.sin(t);
    const bottom = kidOf(f, 'layer')?.[1] === 'B.Cu';
    const place = (x, y) => ({ x: fx + x * c + y * s, y: fy - x * s + y * c }); // KiCad's frame: y down, angles counter-clockwise on screen
    for (const l of [...kidsOf(f, 'fp_line'), ...kidsOf(f, 'fp_arc')]) edge(l, place);
    const props = Object.fromEntries(kidsOf(f, 'property').map((p) => [String(p[1]).trim(), p[2]]));
    const ref = props.Reference ?? kidsOf(f, 'fp_text').find((x) => x[1] === 'reference')?.[2];
    const pads = [],
      own = []; // own: the part's unplated holes (a socket's locating pegs), in its frame
    for (const p of kidsOf(f, 'pad')) {
      const [, name, kind, shape] = p,
        pa = kidOf(p, 'at'),
        sz = kidOf(p, 'size'),
        drill = kidOf(p, 'drill');
      if (kind === 'np_thru_hole') {
        own.push({
          x: r4(bottom ? -num(pa[1]) : num(pa[1])),
          y: r4(-num(pa[2])),
          d: num(drill[1]),
          at: place(num(pa[1]), num(pa[2])),
        });
        continue;
      }
      if (!name) continue; // unnamed pads are mechanical: no net
      // A pad's place in the part's frame, y up, seen from the side the part is on: (x, -y) on top; a part on the back
      // is stored mirrored by KiCad, and turned the other way, so (-x, -y) with the turn negated (see rotation below)
      const px = num(pa[1]),
        py = num(pa[2]),
        angle = turnOf((num(pa[3] || 0) - deg) * (bottom ? -1 : 1));
      const pad = {
        pin: name,
        x: r4(bottom ? -px : px),
        y: r4(-py),
        w: num(sz[1]),
        h: num(sz[2]),
        angle,
        smd: kind === 'smd',
        shape,
        net: kidOf(p, 'net')?.[2] || null,
      };
      const ratio = kidOf(p, 'roundrect_rratio'); // rounded corners, as a share of the shorter side
      if (shape === 'roundrect' && ratio) pad.corner = r4(num(ratio[1]) * Math.min(pad.w, pad.h));
      if (shape === 'oval' && pad.w !== pad.h) pad.corner = r4(Math.min(pad.w, pad.h) / 2); // an oval: round ends, a rectangle's corners rounded all the way
      if (drill) {
        const d = drill.slice(1),
          oval = d[0] === 'oval',
          ds = d.filter((x) => !Array.isArray(x) && x !== 'oval').map(num),
          off = kidOf(drill, 'offset');
        pad.hole = Math.min(...ds);
        if (oval && ds.length > 1 && ds[0] !== ds[1]) pad.hole_size = [ds[0], ds[1]];
        if (off && (num(off[1]) || num(off[2]))) {
          // KiCad drills at the pad's position and moves its copper by the offset (turned with the pad)
          const t = ((num(pa[3] || 0) - deg) * Math.PI) / 180,
            ox = num(off[1]),
            oy = -num(off[2]); // y up
          const o = [(ox * Math.cos(t) - oy * Math.sin(t)) * (bottom ? -1 : 1), ox * Math.sin(t) + oy * Math.cos(t)];
          pad.x = r4(pad.x + o[0]);
          pad.y = r4(pad.y + o[1]);
          pad.hole_offset = [r4(-o[0]), r4(-o[1])]; // the copper's centre, and the hole from it
        }
      }
      if (p.some((x) => Array.isArray(x) && x[0] === 'property' && x[1] === 'pad_prop_castellated'))
        pad.castellated = true;
      pads.push(pad);
    }
    if (!pads.length) {
      holes.push(...own.map((h) => ({ ...h.at, d: h.d })));
      continue;
    } // a mounting hole (a board's), a logo: nothing to connect
    const attr = kidOf(f, 'attr') || []; // parts the source keeps off its BOM and placement files (edge pads, test points)
    const m3 = kidOf(f, 'model'),
      xyz = (k) => {
        const v = kidOf(kidOf(m3, k) || [], 'xyz');
        return v ? v.slice(1).map(Number) : null;
      };
    const model = m3 && {
      path: m3[1],
      offset: xyz('offset') || [0, 0, 0],
      scale: xyz('scale') || [1, 1, 1],
      rotate: xyz('rotate') || [0, 0, 0],
    }; // its 3D model, as KiCad finds it
    raw.push({
      ref,
      footprint: f[1],
      value: props.Value,
      mpn: props.MPN ?? props['Manufacturer Part Number'],
      lcsc: props.LCSC,
      x: fx,
      y: fy,
      rotation: turnOf(bottom ? -deg : deg),
      layer: bottom ? 'bottom' : 'top',
      pads,
      ...(model ? { model } : {}),
      ...(attr.includes('exclude_from_bom') ? { bom: false } : {}),
      ...(attr.includes('exclude_from_pos_files') ? { place: false } : {}),
      ...(own.length ? { holes: own.map(({ at, ...h }) => h) } : {}),
    });
  }
  // The outline: the loops on Edge.Cuts, the biggest outside (counter-clockwise, y up); without one closed loop, its bounds
  const found = loops(pieces);
  const all = pieces.flatMap((p) => [p.a, p.b]);
  if (!all.length) throw new Error('no board outline: nothing is drawn on Edge.Cuts');
  const xs = all.map((p) => p.x),
    ys = all.map((p) => p.y),
    cx = (Math.min(...xs) + Math.max(...xs)) / 2,
    cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const to = (p) => ({ x: r4(p.x - cx), y: r4(cy - p.y) }); // into the circuit's frame: centred, y up
  let outline = null,
    cutouts = [];
  if (found) {
    const shapes = found
      .map((l) => l.map(to))
      .map((l) => (area(l) < 0 ? l.reverse() : l))
      .sort((a, b) => area(b) - area(a));
    [outline, ...cutouts] = shapes;
  }
  const parts = raw.map((p) => ({ ...p, ...to(p) }));
  const nets = {};
  for (const p of parts) for (const q of p.pads) if (q.net) (nets[q.net] ||= new Set()).add(`${p.ref}.${q.pin}`);
  const planes = {};
  for (const z of kidsOf(root, 'zone')) {
    const net = kidOf(z, 'net_name')?.[1],
      on = [...(kidOf(z, 'layers')?.slice(1) || []), ...(kidOf(z, 'layer') ? [kidOf(z, 'layer')[1]] : [])];
    if (net) planes[net] = [...new Set([...(planes[net] || []), ...on])];
  }
  return {
    layers: layers.length,
    copper: layers,
    width: r4(Math.max(...xs) - Math.min(...xs)),
    height: r4(Math.max(...ys) - Math.min(...ys)),
    thickness: num(kidOf(kidOf(root, 'general') || [], 'thickness')?.[1]) || null,
    outline,
    cutouts,
    parts,
    nets: Object.fromEntries(
      Object.entries(nets)
        .filter(([, s]) => s.size > 1)
        .map(([k, s]) => [k, [...s]]),
    ),
    planes,
    holes: holes.map((h) => ({ ...to(h), d: h.d })),
    routing: sourceCopper(root, to),
    source: {
      generator: kidOf(root, 'generator')?.[1],
      version: kidOf(root, 'version')?.[1],
      tracks: kidsOf(root, 'segment').length + kidsOf(root, 'arc').length,
      vias: kidsOf(root, 'via').length,
      ...commonest(root),
    },
  };
}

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

// A part's pads on the board (the circuit's frame), as render places them: turned, and mirrored in x on the back
export function padsOnBoard(part) {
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

/**
 * The circuit with one part on a new footprint: the same pins, so the same nets, with pads where you put them (each
 * { pin, x, y, w, h, angle, smd, hole, ... } as fromKicadPcb gives them, in the part's frame). Every pin the part had must
 * have a pad, and no other: its circuit can't change, only its shape. Returns a new circuit.
 * @param {object} circuit @param {string} ref @param {object[]} pads
 */
export function withFootprint(circuit, ref, pads) {
  const part = circuit.parts.find((p) => p.ref === ref);
  if (!part) throw new Error(`withFootprint: no part ${ref} in the circuit`);
  const had = new Map(part.pads.map((q) => [q.pin, q.net])),
    given = new Set(pads.map((q) => q.pin));
  const missing = [...had.keys()].filter((n) => !given.has(n)),
    extra = [...given].filter((n) => !had.has(n));
  if (missing.length || extra.length)
    throw new Error(
      `withFootprint: ${ref}'s new pads must have the same pins as before${missing.length ? `; missing ${missing.join(', ')}` : ''}${extra.length ? `; not on ${ref}: ${extra.join(', ')}` : ''}`,
    );
  return {
    ...circuit,
    parts: circuit.parts.map((p) =>
      p.ref === ref
        ? {
            ...p,
            footprint: `${p.footprint} (reshaped)`,
            pads: pads.map((q) => ({ angle: 0, smd: false, shape: 'circle', ...q, net: had.get(q.pin) })),
          }
        : p,
    ),
  };
}

/**
 * New pins on a clone's part, declared: each pad { pin, net, ...pad } joins an existing net of the source (a reset line
 * from a test point to the edge), or with `joins: ['U3.13']` a new net to pins the source leaves unconnected (a spare
 * GPIO brought out). The circuit is then the source's plus these; `added` lists them, and sameCircuit (given them)
 * checks the rest is unchanged and names each one. @param {object} circuit @param {string} ref @param {object[]} pads
 */
export function addPins(circuit, ref, pads) {
  const part = circuit.parts.find((p) => p.ref === ref);
  if (!part) throw new Error(`addPins: no part ${ref} in the circuit`);
  const have = new Set(part.pads.map((q) => q.pin)),
    nets = { ...circuit.nets },
    added = [...(circuit.added || [])];
  for (const q of pads) {
    if (have.has(q.pin)) throw new Error(`addPins: ${ref} already has a pin ${q.pin}`);
    if (!q.joins && !nets[q.net])
      throw new Error(`addPins: no net ${q.net} in the source (give joins: [...] for a new net)`);
    if (q.joins)
      for (const x of q.joins) {
        const owner = Object.entries(nets).find(([, n]) => n.includes(x));
        if (owner) throw new Error(`addPins: ${x} is already on ${owner[0]}`);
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

/**
 * Silkscreen labels moved clear of copper and of each other: each slides across its reading direction (a level label up
 * or down, a turned one left or right), a step at a time up to reach, to the nearest place clear of every pad by gap. A
 * label with nowhere clear stays put, marked clash: true. The fab trims silkscreen off copper, so a label on a pad loses
 * letters. A label with `to: { x, y }` (or a list of such, to choose from) points at it: it goes to the nearest place
 * to where it's asked for (within `near` mm) that is clear of pads, of surface-mount parts' bodies and of other labels,
 * inside `area` ({ minX, maxX, minY, maxY }), with a small triangle beside it pointing at the spot: for a pin with no
 * room for its label beside it.
 * o: { reach = 1.5, step = 0.1, gap = 0.15, char = 0.75 (a character's width over its height), area, near = 6 }.
 * @param {object[]} silk { text, x, y, size, rotation, to } @param {object} circuit @param {object} [o]
 */
export function clearLabels(
  silk,
  circuit,
  { reach = 1.5, step = 0.1, gap = 0.15, char = 0.75, area = null, near = 6 } = {},
) {
  const padBoxes = (p) =>
    padsOnBoard(p).map((q) => {
      const t = turnOf(p.rotation + q.angle) % 180 === 90;
      return { x: q.bx, y: q.by, w: t ? q.h : q.w, h: t ? q.w : q.h };
    });
  const copper = circuit.parts.flatMap((p) => [
    ...padBoxes(p),
    ...padsOnBoard({ ...p, pads: (p.holes || []).map((h) => ({ ...h, w: h.d, h: h.d, angle: 0 })) }).map((h) => ({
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
  const min = o.anchor ?? 4,
    anchors = circuit.parts.filter((p) => p.pads.length >= min),
    rules = [];
  const anchorPads = anchors.flatMap((a) =>
    padsOnBoard(a)
      .filter((q) => q.net)
      .map((q) => ({ ...q, ref: a.ref })),
  );
  for (const p of circuit.parts.filter((x) => x.pads.length < min)) {
    let best = null; // on its most particular net (the fewest pins: a crystal's pin before GND), then the nearest pad
    for (const q of padsOnBoard(p))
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

/**
 * The circuit with some parts moved, each small part going with the anchor its placement rule names (turned with it,
 * kept the same way round): moves { U3: { x, y, rotation } } (any of the three; rotation in quarter turns from above).
 * Parts not moved, and not following a moved anchor, stay where the source put them. Returns a new circuit.
 * @param {object} circuit @param {Record<string, { x?: number, y?: number, rotation?: number }>} moves @param {object[]} [rules]
 */
export function arrange(circuit, moves, rules = circuit.placement || learnPlacement(circuit)) {
  const byRef = new Map(circuit.parts.map((p) => [p.ref, p])),
    follow = new Map(rules.map((r) => [r.part, r.anchor]));
  for (const ref of Object.keys(moves)) if (!byRef.has(ref)) throw new Error(`arrange: no part ${ref} in the circuit`);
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
export function moveGroup(circuit, refs, { turn = 0, dx = 0, dy = 0 } = {}, { keep = false } = {}) {
  const set = new Set(refs),
    missing = refs.filter((r) => !circuit.parts.some((p) => p.ref === r));
  if (missing.length) throw new Error(`moveGroup: no part ${missing.join(', ')} in the circuit`);
  if (turn % 90) throw new Error(`moveGroup: turn in quarter turns (0, 90, 180, 270), not ${turn}`);
  const t = (turn * Math.PI) / 180,
    c = Math.round(Math.cos(t)),
    s = Math.round(Math.sin(t));
  const at = ({ x, y }) => ({ x: r4(c * x - s * y + dx), y: r4(s * x + c * y + dy) });
  let kept = circuit.kept;
  if (keep) {
    // the source's copper wholly within the group, moved with it
    if (!circuit.routing)
      throw new Error("moveGroup: keep needs the source's tracks (circuit.routing, from fromKicadPcb)");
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
    padsOnBoard(p).map((q) => {
      const turned = turnOf(p.rotation + q.angle) % 180 === 90;
      return {
        ref: p.ref,
        pin: q.pin,
        net: q.net,
        x: q.bx,
        y: q.by,
        w: turned ? q.h : q.w,
        h: turned ? q.w : q.h,
        layer: q.smd ? p.layer : null,
      };
    }),
  );
  const onSeg = (pt, g) => {
    const dx = g.b.x - g.a.x,
      dy = g.b.y - g.a.y,
      l = dx * dx + dy * dy,
      u = l ? Math.max(0, Math.min(1, ((pt.x - g.a.x) * dx + (pt.y - g.a.y) * dy) / l)) : 0;
    return Math.hypot(pt.x - g.a.x - u * dx, pt.y - g.a.y - u * dy) <= near;
  };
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
    up = nodes.map((_, i) => i),
    find = (i) => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    },
    join = (i, j) => {
      up[find(i)] = find(j);
    };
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
export function placementChecks(circuit, rules = circuit.placement || learnPlacement(circuit)) {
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
    const pin = padsOnBoard(a).filter((q) => q.pin === r.pin),
      mine = padsOnBoard(p).filter((q) => q.net === r.net);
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

/**
 * Does the board join exactly the pins the circuit joins? Each of the circuit's nets (but planes) must be one group of
 * pins on the board, with no other net's pins in it. Findings as checks() gives them ({ level, text, code, values }):
 * pcb.circuit when it is the same, else pcb.circuit.extra, .missing, .split and .shorted, one for each kind of fault.
 * @param {object[]} json Circuit JSON (render's) @param {object} circuit @param {{ planes?: string[] }} [o]
 */
export function sameCircuit(json, circuit, o = {}, added = []) {
  const onBoard = new Set(json.filter((e) => e.type === 'source_net').map((e) => e.name)); // nets the board has planes for
  const left = { ...clone(circuit, o).nets },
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
  const up = new Map(),
    find = (a) => {
      while (up.get(a) !== a) a = up.get(a);
      return a;
    };
  const join = (a, b) => {
    up.set(find(a), find(b));
  };
  const comp = new Map(json.filter((e) => e.type === 'source_component').map((e) => [e.source_component_id, e]));
  const name = new Map(
    json
      .filter((e) => e.type === 'source_port')
      .map((e) => [e.source_port_id, `${comp.get(e.source_component_id)?.name}.${e.name}`]),
  );
  for (const id of name.keys()) up.set(id, id);
  for (const c of comp.values())
    for (const g of c.internally_connected_source_port_ids || []) g.forEach((id) => join(id, g[0]));
  for (const t of json.filter((e) => e.type === 'source_trace')) {
    t.connected_source_port_ids.forEach((id) => join(id, t.connected_source_port_ids[0]));
    for (const n of t.connected_source_net_ids || []) {
      if (!up.has(n)) up.set(n, n);
      join(t.connected_source_port_ids[0], n);
    } // a pad joined to a plane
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

// ---------- 3D models of parts ----------
// A model within the text limit can still be made to unfold: a face of many corners is fanned into a triangle for
// every two characters of its list, each some hundred bytes once read, so a model of 12 MB filled the memory. Two
// million triangles (the most cad reads of any mesh; a part's model has thousands) and three points for each are the
// most that is read: past that the model is refused, the limit said.
const WRL_TRIANGLES = 2_000_000;
// What a list in a model's text holds between its commas, one at a time (never all of them at once as an array)
function* listed(list) {
  for (let at = 0; at <= list.length;) {
    const comma = list.indexOf(',', at),
      end = comma === -1 ? list.length : comma;
    yield list.slice(at, end);
    at = end + 1;
  }
}

/**
 * A VRML model (KiCad's .wrl) as triangles, in mm: [[x, y, z] x3, ...]. KiCad's models are in tenths of an inch, z up
 * out of the board, x and y as the footprint's (y towards its top). Faces with more than three corners are fanned.
 * Text of more than 64 MB is refused, with that limit said, and so is a model of more than 2 million triangles, or
 * of three times as many points in one shape (a part's model has thousands).
 * @param {string} text @param {number} [unit] mm per model unit (KiCad's: 2.54)
 * @param {{ triangles?: number }} [limits] the most triangles to read, if not 2 million
 * @returns {number[][][]}
 */
export function wrlMesh(text, unit = 2.54, { triangles: most = WRL_TRIANGLES } = {}) {
  notTooLong(text, 'the VRML model');
  const out = [],
    tooMany = (n, what) => new Error(`the VRML model has more than ${counted(n)} ${what}, the most @rulecad/pcb reads`);
  // Each "coordIndex [ ... ]" with the "point [ ... ]" that follows it, found by walking the text once. (As one pattern
  // for the pair, every "coordIndex [" with no "]" or no points after it read on to the text's end: a model of 256 KB
  // of them took ten seconds, and one of the most that is read a week.)
  const index = /coordIndex\s*\[/g,
    points = /point\s*\[/g;
  for (let at = 0; ;) {
    index.lastIndex = at;
    if (!index.exec(text)) break;
    const corners = index.lastIndex,
      cornersEnd = text.indexOf(']', corners);
    if (cornersEnd === -1) break;
    points.lastIndex = cornersEnd + 1;
    if (!points.exec(text)) break;
    const places = points.lastIndex,
      placesEnd = text.indexOf(']', places);
    if (placesEnd === -1) break;
    at = placesEnd + 1;
    const pts = [];
    for (const p of listed(text.slice(places, placesEnd))) {
      // (a point is three numbers: what is too short to hold three is none, and no more than a fourth piece is cut,
      // which is enough to know that there are not three)
      if (p.length < 5) continue;
      const xyz = p
        .trim()
        .split(/\s+/, 4)
        .map((n) => Number(n) * unit);
      if (xyz.length === 3 && xyz.every(Number.isFinite) && pts.push(xyz) > 3 * most)
        throw tooMany(3 * most, 'points in one shape');
    }
    let face = [];
    for (const x of listed(text.slice(corners, cornersEnd))) {
      const n = Number(x.trim());
      if (n === -1) {
        if (out.length + face.length - 2 > most) throw tooMany(most, 'triangles');
        for (let i = 1; i + 1 < face.length; i++) out.push([pts[face[0]], pts[face[i]], pts[face[i + 1]]]);
        face = [];
      } else if (Number.isInteger(n) && pts[n] && face.push(n) - 2 > most) throw tooMany(most, 'triangles in one face');
    }
  }
  return out;
}

/**
 * A STEP model's size: the box round every point it lists ({ min: [x, y, z], max }, mm), with no geometry kernel. For a
 * model whose shape can't be shared (no licence) only its size is used, which is a fact about the part. Text of more
 * than 64 MB is refused, with that limit said.
 * @param {string} text @returns {{ min: number[], max: number[] } | null}
 */
export function stepBounds(text) {
  notTooLong(text, 'the STEP model');
  const k = /SI_UNIT\s*\(\s*\.MILLI\.\s*,\s*\.METRE\.\s*\)/i.test(text)
    ? 1
    : /INCH/i.test(text)
      ? 25.4
      : /SI_UNIT\s*\(\s*\$\s*,\s*\.METRE\./i.test(text)
        ? 1000
        : 1;
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const m of text.matchAll(
    /CARTESIAN_POINT\s*\(\s*'[^']*'\s*,\s*\(\s*([-\d.Ee+]+)\s*,\s*([-\d.Ee+]+)\s*,\s*([-\d.Ee+]+)\s*\)/g,
  ))
    for (let i = 0; i < 3; i++) {
      const v = Number(m[i + 1]) * k;
      min[i] = Math.min(min[i], v);
      max[i] = Math.max(max[i], v);
    }
  return Number.isFinite(min[0]) ? { min: min.map(r4), max: max.map(r4) } : null;
}

// A box as triangles
/**
 * Pin headers under a board, for its 3D model: at each hole, a square pin through the board and a plastic spacer under
 * it, sized as a standard 2.54 mm male header (pin 0.64 mm square; spacer 2.54 mm square, 2.5 mm tall; 6 mm of pin
 * below it, 3 mm above). Give the result as a part's `model`: { boxes } in the part's frame, z from the board's top.
 * @param {{ x, y }[]} holes in the part's frame @param {object} [o] { thickness = 1.6, pitch = 2.54, pin = 0.64, spacer = 2.5, below = 6, above = 3 }
 */
export function pinHeaders(
  holes,
  { thickness = 1.6, pitch = 2.54, pin = 0.64, spacer = 2.5, below = 6, above = 3 } = {},
) {
  const bottom = -thickness - spacer; // the spacer's underside, from the board's top
  return {
    boxes: holes.flatMap(({ x, y }) => [
      { min: [x - pitch / 2, y - pitch / 2, bottom], max: [x + pitch / 2, y + pitch / 2, -thickness] },
      { min: [x - pin / 2, y - pin / 2, bottom - below], max: [x + pin / 2, y + pin / 2, -thickness + above] },
    ]),
  };
}

function boxMesh({ min: [x0, y0, z0], max: [x1, y1, z1] }) {
  const v = [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y1, z0],
    [x0, y1, z0],
    [x0, y0, z1],
    [x1, y0, z1],
    [x1, y1, z1],
    [x0, y1, z1],
  ];
  return [
    [0, 2, 1],
    [0, 3, 2],
    [4, 5, 6],
    [4, 6, 7],
    [0, 1, 5],
    [0, 5, 4],
    [1, 2, 6],
    [1, 6, 5],
    [2, 3, 7],
    [2, 7, 6],
    [3, 0, 4],
    [3, 4, 7],
  ].map((f) => f.map((i) => v[i]));
}

/**
 * Each part's 3D model on the board, as triangles in the board's frame (board bottom at z = 0, top at thickness): the
 * model's own scale, turn and offset as KiCad applies them, then the part's place; a part on the back hangs below,
 * turned over. meshes: { file: triangles } for models with a mesh; a model with only a box is drawn as that box, and
 * one with boxes (pinHeaders) as those.
 * @param {object[]} json render's @param {{ thickness: number, meshes?: object }} o @returns {number[][][]}
 */
export function partModels(json, { thickness, meshes = {} }) {
  const rad = Math.PI / 180,
    out = [];
  for (const c of json.filter((e) => e.type === 'cad_component' && e.rulecad_model)) {
    const m = c.rulecad_model,
      tris = m.mesh ? meshes[m.mesh] : m.box ? boxMesh(m.box) : m.boxes ? m.boxes.flatMap(boxMesh) : null;
    if (!tris) continue;
    const [sx, sy, sz] = m.scale ?? [1, 1, 1],
      [rx, ry, rz] = (m.rotate ?? [0, 0, 0]).map((a) => -a * rad),
      [ox, oy, oz] = m.offset ?? [0, 0, 0];
    const turn = (v) => {
      // KiCad's model turn: about x, then y, then z
      let [x, y, z] = v;
      [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
      [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
      [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
      return [x, y, z];
    };
    const back = m.layer === 'bottom',
      t = (m.rotation * Math.PI) / 180,
      ct = Math.cos(t),
      st = Math.sin(t),
      tt = (m.turn * Math.PI) / 180;
    const place = (v) => {
      let [x, y, z] = turn([v[0] * sx, v[1] * sy, v[2] * sz]);
      x += ox;
      y += oy;
      z += oz;
      if (m.turn) [x, y] = [x * Math.cos(tt) - y * Math.sin(tt), x * Math.sin(tt) + y * Math.cos(tt)]; // a part at an angle that isn't a quarter turn
      if (back) {
        x = -x;
        y = -y;
      } // the part's own frame on the back is the footprint's turned half round (as its pads are)
      const m1 = back ? -1 : 1;
      return [r4(m.x + m1 * (ct * x - st * y)), r4(m.y + (st * x + ct * y)), r4(back ? -z : thickness + z)];
    };
    for (const tri of tris) out.push(tri.map(place));
  }
  return out;
}

// ---------- board shapes ----------
// Outlines for board.outline: closed polygons, counter-clockwise, centred on at (default the origin). Curves are cut
// into segments (default 8 per quarter circle: fine for a router and a fab, which mills them as arcs anyway).
const arc = (cx, cy, r, a0, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + (Math.PI / 2) * (i / n);
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
export const shape = {
  rect: (w, h, { at = [0, 0] } = {}) =>
    shape.polygon(
      [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [w / 2, h / 2],
        [-w / 2, h / 2],
      ],
      { at },
    ),
  // corners rounded to radius r
  rounded: (w, h, r, { at = [0, 0], segments = 8 } = {}) => {
    if (r > Math.min(w, h) / 2)
      throw new Error(
        `shape.rounded: a corner radius of ${r} mm is more than half the shorter side (${Math.min(w, h) / 2} mm of ${w} x ${h}), so the outline would cross itself: make it ${Math.min(w, h) / 2} or less`,
      );
    if (r <= 0) return shape.rect(w, h, { at });
    const x = w / 2 - r,
      y = h / 2 - r;
    return [
      ...arc(x, -y, r, -Math.PI / 2, segments),
      ...arc(x, y, r, 0, segments),
      ...arc(-x, y, r, Math.PI / 2, segments),
      ...arc(-x, -y, r, Math.PI, segments),
    ].map((p) => ({ x: p.x + at[0], y: p.y + at[1] }));
  },
  // corners cut at 45 degrees, b along each side
  bevelled: (w, h, b, { at = [0, 0] } = {}) =>
    shape.polygon(
      [
        [-w / 2 + b, -h / 2],
        [w / 2 - b, -h / 2],
        [w / 2, -h / 2 + b],
        [w / 2, h / 2 - b],
        [w / 2 - b, h / 2],
        [-w / 2 + b, h / 2],
        [-w / 2, h / 2 - b],
        [-w / 2, -h / 2 + b],
      ],
      { at },
    ),
  // a ring from radius r0 to r1, open by gap at angle (radians) so it is one outline: for a contact ring's copper
  ring: (r0, r1, { gap = 0.3, angle = 0, segments = 48, at = [0, 0] } = {}) => {
    const a0 = angle + gap / r1 / 2,
      a1 = angle + Math.PI * 2 - gap / r1 / 2,
      b0 = angle + gap / r0 / 2,
      b1 = angle + Math.PI * 2 - gap / r0 / 2;
    const arcAt = (r, s, e) =>
      Array.from({ length: segments + 1 }, (_, i) => {
        const a = s + ((e - s) * i) / segments;
        return [at[0] + r * Math.cos(a), at[1] + r * Math.sin(a)];
      });
    return [...arcAt(r1, a0, a1), ...arcAt(r0, b1, b0)];
  },
  circle: (d, { at = [0, 0], segments = 32 } = {}) =>
    Array.from({ length: segments }, (_, i) => ({
      x: at[0] + (d / 2) * Math.cos((Math.PI * 2 * i) / segments),
      y: at[1] + (d / 2) * Math.sin((Math.PI * 2 * i) / segments),
    })),
  polygon: (points, { at = [0, 0] } = {}) => points.map(([x, y]) => ({ x: x + at[0], y: y + at[1] })),
};
// Is the point inside the polygon? (even-odd rule)
export function inside(points, x, y) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i],
      b = points[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}
// How far the point is from the nearest side of the outline (a closed list of points), in mm
function toEdge(points, x, y) {
  let d = Infinity;
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length],
      dx = b.x - a.x,
      dy = b.y - a.y,
      l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l)) : 0;
    d = Math.min(d, Math.hypot(x - a.x - t * dx, y - a.y - t * dy));
  }
  return d;
}
// Do two line segments (a-b and c-d) cross, each passing through the other (not where they only touch)?
function segmentsCross(a, b, c, d) {
  const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}
// How near two line segments (a-b and c-d) come, in mm: 0 where they cross or touch
function segmentGap(a, b, c, d) {
  if (segmentsCross(a, b, c, d)) return 0;
  return Math.min(
    toEdge([c, d], a.x, a.y),
    toEdge([c, d], b.x, b.y),
    toEdge([a, b], c.x, c.y),
    toEdge([a, b], d.x, d.y),
  );
}
// A pad's or a hole's whole shape, as the edge test takes it: a core (one point, the two ends of a slot's middle line,
// or a rectangle's or polygon's corners), in the board's frame, and how far the shape reaches round it (r: a circle's
// or a slot's radius, a rounded rectangle's corner radius). deg turns it counter-clockwise about its centre (cx, cy)
function coreShape(cx, cy, corners, r, deg = 0) {
  const a = (Number(deg || 0) * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return { pts: corners.map(([x, y]) => ({ x: cx + x * c - y * s, y: cy + x * s + y * c })), r };
}
// a slot, a pill or an oval (taken as a slot: the oval's ellipse lies inside it): two circles at its ends and the band
const slotShape = (cx, cy, w, h, deg) => {
  const r = Math.min(w, h) / 2,
    l = Math.abs(w - h) / 2;
  return coreShape(cx, cy, w >= h ? [[-l, 0], [l, 0]] : [[0, -l], [0, l]], r, deg); // prettier-ignore
};
// a rectangle, its corners rounded to br (none: square corners)
const rectShape = (cx, cy, w, h, br, deg) => {
  const r = Math.max(0, Math.min(br ?? 0, w / 2, h / 2)),
    x = w / 2 - r,
    y = h / 2 - r;
  return coreShape(cx, cy, [[-x, -y], [x, -y], [x, y], [-x, y]], r, deg); // prettier-ignore
};
// A hole as the fab drills it (a plated hole's drill, off its pad's centre where it's set off): a circle, a slot or a
// rectangle. kind says which, w and h its size before any turn
function holeShape(e) {
  const x = e.x + (e.hole_offset_x ?? 0),
    y = e.y + (e.hole_offset_y ?? 0),
    deg = e.hole_ccw_rotation ?? e.ccw_rotation ?? 0;
  if (e.hole_width != null && e.hole_height != null && e.hole_shape !== 'circle') {
    const [w, h] = [e.hole_width, e.hole_height];
    return e.hole_shape === 'rect'
      ? { ...rectShape(x, y, w, h, 0, deg), kind: 'rect', w, h }
      : { ...slotShape(x, y, w, h, deg), kind: 'slot', w, h };
  }
  const d = e.hole_diameter ?? e.hole_width ?? 0;
  return e.hole_shape === 'square'
    ? { ...rectShape(x, y, d, d, 0, 0), kind: 'rect', w: d, h: d }
    : { ...coreShape(x, y, [[0, 0]], d / 2), kind: 'circle', w: d, h: d };
}
// A pad's copper (a surface pad, or the copper round a plated hole; an unplated hole, its hole), its whole shape
function copperShape(e) {
  if (e.type === 'pcb_hole') return holeShape(e);
  if (e.type === 'pcb_smtpad') {
    if (e.shape === 'circle') return coreShape(e.x, e.y, [[0, 0]], e.radius);
    if (e.shape === 'polygon') return { pts: e.points.map((q) => ({ x: q.x, y: q.y })), r: 0 };
    if (e.shape === 'pill' || e.shape === 'rotated_pill') return slotShape(e.x, e.y, e.width, e.height, e.ccw_rotation);
    return rectShape(e.x, e.y, e.width, e.height, e.corner_radius ?? e.rect_border_radius, e.ccw_rotation);
  }
  if (e.shape === 'circle') return coreShape(e.x, e.y, [[0, 0]], e.outer_diameter / 2);
  if (e.shape === 'oval' || e.shape === 'pill')
    return slotShape(e.x, e.y, e.outer_width, e.outer_height, e.ccw_rotation);
  if (e.shape === 'hole_with_polygon_pad')
    return coreShape(
      e.x,
      e.y,
      e.pad_outline.map((q) => [q.x, q.y]),
      0,
      e.ccw_rotation,
    );
  if (e.rect_pad_width != null)
    return rectShape(e.x, e.y, e.rect_pad_width, e.rect_pad_height, e.rect_border_radius, e.rect_ccw_rotation);
  return coreShape(e.x, e.y, [[0, 0]], 0); // (a shape this doesn't know: its centre, as before)
}
// Has a via or a plated hole a size for its copper (the pad round its hole)? Each shape by the fields copperShape reads
const copperSized = (e) =>
  e.type === 'pcb_via' || e.shape === 'circle'
    ? e.outer_diameter > 0
    : e.shape === 'oval' || e.shape === 'pill'
      ? e.outer_width > 0 && e.outer_height > 0
      : e.shape === 'hole_with_polygon_pad'
        ? e.pad_outline?.length >= 3
        : e.rect_pad_width > 0 && e.rect_pad_height > 0;
// The narrowest copper ring round a via's or a plated hole's hole, in mm (below 0, the hole breaks out of its pad), or
// null where the hole or its copper has no size. A round hole in a round pad: the pad's diameter less the hole's,
// halved. Any other (a slot, a hole in a rectangular or oval pad, a hole off its pad's centre): for each point of the
// hole's core (its centre, a slot's two ends, a square hole's corners), how far it lies inside the copper, less the
// hole's radius; the shapes being convex, the narrowest ring is at one of those points (a slot is measured on its
// narrow side, an off-centre hole on its thin side)
function ringOf(e) {
  if (!(leastDrill(e) > 0) || !copperSized(e)) return null;
  if (e.type === 'pcb_via' || (e.shape === 'circle' && e.hole_diameter != null && !e.hole_offset_x && !e.hole_offset_y))
    return (e.outer_diameter - e.hole_diameter) / 2;
  const bore = holeShape(e),
    copper = copperShape(e),
    n = copper.pts.length;
  // how far a point lies inside the copper: its rounding less the point's distance from the copper's core (a point,
  // a slot's middle line or a polygon; inside a polygon, the distance to its nearest side counts the other way)
  const depth = (q) => copper.r - (n >= 3 && inside(copper.pts, q.x, q.y) ? -1 : 1) * toEdge(copper.pts, q.x, q.y);
  return Math.min(...bore.pts.map(depth)) - bore.r;
}
// How far a shape (coreShape's) reaches past the edge of an outline (a closed list of points), in mm: above 0, it
// crosses the edge by that much; 0 or below, it is inside, that far clear of the edge
function reachPast(outline, s) {
  const from = s.pts.map((q) => (inside(outline, q.x, q.y) ? 1 : -1) * toEdge(outline, q.x, q.y)); // inward
  if (from.some((f) => f < 0)) return s.r - Math.min(...from); // a corner outside: the farthest out, and its rounding
  let near = Infinity, // every corner inside: how near the outline's sides come to the core's (0 where they cross)
    crossed = false;
  const n = s.pts.length,
    sides = n < 3 ? [[0, n - 1]] : s.pts.map((_, i) => [i, (i + 1) % n]);
  for (const [i, k] of sides)
    for (let j = 0; j < outline.length; j++) {
      const c = outline[j],
        d = outline[(j + 1) % outline.length];
      crossed ||= segmentsCross(s.pts[i], s.pts[k], c, d);
      near = Math.min(near, segmentGap(s.pts[i], s.pts[k], c, d));
    }
  // The outline cuts into the core (a notch in the board poking into a pad between its corners): the shape crosses the
  // edge even with square corners (r 0), by as deep as the outline's corners reach into it
  const deep =
    n < 3 ? 0 : Math.max(0, ...outline.filter((q) => inside(s.pts, q.x, q.y)).map((q) => toEdge(s.pts, q.x, q.y)));
  if (crossed || deep > 1e-9) return s.r + Math.max(deep, 1e-3);
  return s.r - near;
}

// ---------- building ----------
// render(board) -> Circuit JSON (circuit.mjs)
export const render = (board, options) => circuitJson(board, options); // options.route: a router in place of the autorouter

// The board as a solid (previews, fits, the on-screen copy, the model page): the bare board, drilled, bottom at z = 0. Its
// copper is drawn in the 2D views (views), not in 3D. The board is a 2D outline with its holes, extruded: its faces
// triangulate cleanly (cylinders subtracted from a block leave long slivers).
export function solids(json, { thickness, smooth = 16, models }) {
  // models: { file: triangles }, the parts' meshes (cad loads them) // smooth: segments per hole (a board without the variable gets 16)
  const { rectangle, circle, polygon } = jscad.primitives,
    { subtract } = jscad.booleans,
    { hull } = jscad.hulls,
    { extrudeLinear } = jscad.extrusions;
  const b = json.find((e) => e.type === 'pcb_board');
  // each hole as the fab drills it (holeShape: off-centre in its pad where it's set off, turned as it is): a round hole
  // as a circle; a slot as a stadium, two half circles of its width joined by a band, its length and width as given (a
  // slot used to be cut as a round hole as wide as its size along x); a rectangular hole as its rectangle
  const drills = json
    .filter((e) => e.type === 'pcb_hole' || e.type === 'pcb_plated_hole' || e.type === 'pcb_via')
    .map((e) => {
      const h = holeShape(e),
        round = (q) => circle({ center: [q.x, q.y], radius: h.r, segments: smooth });
      if (h.kind === 'slot')
        return h.pts[0].x === h.pts[1].x && h.pts[0].y === h.pts[1].y ? round(h.pts[0]) : hull(...h.pts.map(round));
      if (h.kind === 'rect') return polygon({ points: h.pts.map((q) => [q.x, q.y]) });
      return round(h.pts[0]);
    });
  const outline = b.outline
    ? polygon({ points: b.outline.map((p) => [p.x, p.y]) })
    : rectangle({ center: [b.center.x, b.center.y], size: [b.width, b.height] });
  const board = extrudeLinear({ height: thickness }, drills.length ? subtract(outline, ...drills) : outline);
  const parts = models ? partModels(json, { thickness, meshes: models }) : [];
  return { board, ...(parts.length ? { components: jscad.geometries.geom3.fromPoints(parts) } : {}) }; // the parts' 3D models, where there are any
}

// What a built board tells the parts around it, as numbers an assembly can use (board.pico_y): its outline (centre and
// size, mm, in the layout's frame) and, with the Pico under it, the Pico's centre
export function outputs(json, matrix) {
  const b = json.find((e) => e.type === 'pcb_board');
  return {
    board_x: b.center.x,
    board_y: b.center.y,
    board_w: b.width,
    board_d: b.height,
    ...(b.outline ? { board_outline: b.outline } : {}),
    ...(matrix?.pico ? { pico_x: matrix.pico.x, pico_y: matrix.pico.y } : {}),
    ...Object.fromEntries(Object.entries(matrix?.place || {}).filter(([, n]) => typeof n === 'number')),
  }; // (where a board puts what an assembly mounts on it: matrix.place, numbers by name)
}

/**
 * A board's mounting holes (the board's own holes, not a part's): [{ x, y, d }] in mm, in the board's frame (as
 * board_x and board_y). A case reads them to put its bosses under them; a holes fit checks screws find their inserts.
 */
/**
 * Where a board's parts are, by name: { U1: { x, y, w, h, layer } } in mm, in the board's frame (w and h as placed,
 * so a turned part's are swapped). A case reads them to put openings over a USB socket, a light or a button.
 */
export function parts(json) {
  const names = Object.fromEntries(
    json.filter((e) => e.type === 'source_component').map((e) => [e.source_component_id, e.name]),
  );
  return Object.fromEntries(
    json
      .filter((e) => e.type === 'pcb_component')
      .map((e) => [
        names[e.source_component_id],
        { x: e.center.x, y: e.center.y, w: e.width, h: e.height, layer: e.layer, rotation: e.rotation ?? 0 },
      ]),
  );
}

export const holes = (json) =>
  json.filter((e) => e.type === 'pcb_hole' && !e.pcb_component_id).map((e) => ({ x: e.x, y: e.y, d: e.hole_diameter }));

// ---------- checks ----------
const mm = (x) => String(Number(x.toFixed(3))); // 0.30000000000000004 reads as 0.3
// A board finding in the kit's one shape (finding-type.mjs): its level, its words, its code (pcb.<what was checked>, the
// same whatever the words say; the README lists them beside each check) and the numbers behind it (values: lengths in
// mm, to the micron)
const finding = (level, code, text, values = {}) => ({ level, text, code, values });
// A length for values: to the micron, or null where there is none to give (no pad to measure to, a board with no size),
// as JSON can't hold Infinity or NaN
const measured = (x) => (Number.isFinite(x) ? r4(x) : null);
export { viaHoleGaps }; // (in circuit.mjs, which repairs by it)

// A source board's nearest track to its edge, copper to edge (mm): what its own layout allows there
export function sourceEdgeGap(circuit) {
  const edges = [circuit.outline, ...(circuit.cutouts || [])]
    .filter((o) => o?.length)
    .flatMap((o) => o.map((p, i) => [p, o[(i + 1) % o.length]]));
  const ps = (p, a, b) => {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      l = dx * dx + dy * dy,
      t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
  };
  const gaps = (circuit.routing?.tracks || []).map(
    (g) =>
      Math.min(...edges.map(([a, b]) => Math.min(ps(g.a, a, b), ps(g.b, a, b), ps(a, g.a, g.b), ps(b, g.a, g.b)))) -
      g.width / 2,
  );
  return gaps.length && edges.length ? Math.min(...gaps) : null;
}

// The rules KiCad checks a board by: its own clearance, and a clone's pads by the edge where the source has them
// (inherited: the design-rule errors already said to be the source's)
function kicadRules(json, inherited) {
  const edgeExempt = [...new Set(inherited.map((e) => e.message?.match(/^SMT pad (\w+)\./)?.[1]).filter(Boolean))].map(
    (ref) => ({ ref, edge: 0 }),
  );
  return { clearance: json.find((e) => e.type === 'pcb_board')?.min_trace_to_pad_edge_clearance, edgeExempt };
}
// A KiCad finding that is the source's own: a kept track by the edge no nearer than the source's nearest (KiCad's place
// is 100 mm in, y down)
function kicadSourceEdge(json, source) {
  const srcEdge = source?.circuit ? sourceEdgeGap(source.circuit) : null;
  const keptSegs = json
    .filter((e) => e.type === 'pcb_trace' && e.rulecad_kept)
    .flatMap((t) => t.route.slice(1).map((q, i) => [t.route[i], q]));
  const onKept = (pos) =>
    keptSegs.some(([a, b]) => {
      const p = { x: pos.x - 100, y: 100 - pos.y },
        dx = b.x - a.x,
        dy = b.y - a.y,
        l = dx * dx + dy * dy,
        t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
      return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) < 0.02;
    });
  return (x) =>
    x.type === 'copper_edge_clearance' &&
    srcEdge != null &&
    x.items.some((i) => /^Track /.test(i.description) && onKept(i.pos)) &&
    Number(x.description.match(/actual ([\d.]+) mm/)?.[1]) >= srcEdge - 1e-3;
}
// The design-rule errors a clone has where its source has them, for kicadRules
async function sourceErrors(json, source) {
  if (!source?.circuit) return [];
  const { runAllChecks } = await import('@tscircuit/checks'),
    same = asSource(json, source.circuit, source.arranged?.kept);
  return (await runAllChecks(structuredClone(json))).filter((e) => same(e));
}

/**
 * Is the board fit to make? tscircuit's own design checks, the fab's limits, the matrix, KiCad's check when it is
 * installed, and for a clone (source: { circuit, arranged }) the source's circuit and placement. Runs BOARD_CHECKS in
 * order on the board's context (boardContext).
 * @param {object[]} json the board's circuit JSON
 * @param {{ jlcpcb: object }} v the design's values: jlcpcb, the fab's limits
 * @param {object} [matrix] the keys' matrix ({ keys, rows, cols }) or direct wiring ({ direct })
 * @param {{ circuit: object, arranged?: object }} [source] a clone's source (its own checks join these)
 * @returns {Promise<import('./finding-type.mjs').Finding[]>}
 */
export async function checks(json, v, matrix, source) {
  const ctx = await boardContext(json, v, matrix, source),
    out = [];
  for (const run of BOARD_CHECKS) out.push(...(await run(ctx)));
  return out;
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
 * @property {{ found: object[], inherited: object[], unread: Error | null }} drc tscircuit's design-rule findings:
 *   those to judge (found), those the source has too (inherited), and why its checks could not read the board
 * @property {() => Promise<null | { failed: any } | { version: string, errors: object[], warnings: object[], inherited: object[] }>} kicad
 *   KiCad's design-rule check, run once when first asked: null when KiCad isn't installed, { failed } when it did not
 *   run; its errors the source has too are taken out into inherited
 */

/**
 * The context the board checks read (see BoardContext), for running a check alone.
 * @param {object[]} json @param {{ jlcpcb: object }} v @param {object} [matrix]
 * @param {{ circuit: object, arranged?: object }} [source]
 * @param {{ kicadDrc?: (json: object[], rules: object) => Promise<any> }} [options] kicadDrc: KiCad's check in place
 *   of kicad.mjs's (a test's, to run without KiCad)
 * @returns {Promise<BoardContext>}
 */
export async function boardContext(json, v, matrix, source, { kicadDrc } = {}) {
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
    kicad: () => (kicad ??= kicadOpinion(json, source, drc.inherited, kicadDrc)),
  };
}

// tscircuit's design-rule errors and warnings, sorted: those the checks here judge in their place (a part's box past a
// curved edge when its pads are inside, a castellated pin's pads, a plane's connections, which planeChecks checks pad
// by pad) are left out; those a clone's source has too (same, keptByEdge) are inherited, said and not failed.
// (tscircuit's checks throw on what they can't read, such as a hole with no size: unread, said as a failure, and the
// checks after still run, so that the fault is named)
async function designRuleErrors(json, source, board, halves, same) {
  const { runAllChecks } = await import('@tscircuit/checks');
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
    board.outline && padsOf(id).every((e) => (e.points || [e]).every((q) => inside(board.outline, q.x, q.y)));
  const onEdge = (e) => {
    const t = JSON.stringify(e);
    return [...halves].some((id) => new RegExp(`${id}(?!\\d)`).test(t));
  };
  const keptByEdge = keptTrackByEdge(json, source),
    planeNames = new Set(json.filter((e) => e.type === 'source_net').map((e) => e.name));
  let unread = null;
  const all = await runAllChecks(json).catch((e) => {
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
  return { found, inherited, unread };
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
      const outside = s.pts.every((q) => !inside(edge, q.x, q.y) && toEdge(edge, q.x, q.y) >= s.r - 1e-6);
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
// errors), and its kept tracks as near the edge as the source's are taken out of the errors into inherited
async function kicadOpinion(json, source, inherited, kicadDrc) {
  const run = kicadDrc ?? (await import('./kicad.mjs')).kicadDrc;
  const kicad = await (async () => run(json, kicadRules(json, inherited)))().catch((e) => ({ failed: e }));
  if (!kicad || kicad.failed) return kicad;
  const asSrcEdge = kicadSourceEdge(json, source);
  return {
    ...kicad,
    errors: kicad.errors.filter((x) => !asSrcEdge(x)),
    inherited: kicad.errors.filter(asSrcEdge).map((x) => ({ message: `KiCad: ${x.description}` })),
  };
}

// ---------- the board checks, in the order they run ----------

// tscircuit's own design checks: every error on the board or found by them, once each (but those judged in their
// place, and those the source has too: drc.found)
function designRules({ json, drc: { found, unread } }) {
  const problems = [...json, ...found].filter((e) => /_error$/.test(e.type));
  const seen = new Set(),
    errors = problems.filter((e) => !seen.has(e.message) && seen.add(e.message));
  if (unread)
    return [
      finding(
        'fail',
        'pcb.drc.unread',
        `tscircuit's design checks couldn't read the board (${unread.message}): see below`,
      ),
    ];
  if (errors.length)
    return [
      finding(
        'fail',
        'pcb.drc',
        `${errors.length} design-rule errors: ${errors
          .slice(0, 3)
          .map((e) => e.message)
          .join('; ')}`,
        { errors: errors.length },
      ),
    ];
  return [
    finding('pass', 'pcb.drc', "tscircuit's design checks: no errors (traces, clearances, holes, board edge)", {
      errors: 0,
    }),
  ];
}

// Connections between pads: as many tracks as connections (the router names a net's pieces after its connections). To
// a plane: a track to a via, or the pad's own hole
function routed({ json, traces }) {
  const toPlane = json.filter((e) => e.type === 'source_trace' && e.connected_source_net_ids?.length);
  const planeIds = new Set(toPlane.map((t) => t.source_trace_id)),
    tracked = new Set(traces.map((t) => t.source_trace_id));
  const holePorts = new Set(
    json
      .filter((e) => e.type === 'pcb_plated_hole')
      .map((e) => json.find((p) => p.type === 'pcb_port' && p.pcb_port_id === e.pcb_port_id)?.source_port_id),
  );
  const unrouted =
    json.filter((e) => e.type === 'source_trace').length -
    planeIds.size -
    traces.filter((t) => !planeIds.has(t.source_trace_id)).length +
    toPlane.filter((t) => !tracked.has(t.source_trace_id) && !holePorts.has(t.connected_source_port_ids[0])).length;
  const vias = json.filter((e) => e.type === 'pcb_via').length;
  return [
    unrouted > 0
      ? finding('fail', 'pcb.routed', `${unrouted} connections have no track`, { unrouted })
      : finding('pass', 'pcb.routed', `every connection is routed (${traces.length} tracks, ${vias} vias)`, {
          unrouted: 0,
          tracks: traces.length,
          vias,
        }),
  ];
}

// Each plane net's vias and holes inside its plane's copper
function planeCopper({ json }) {
  return planeChecks(json);
}

// A clone's own routing, kept: every track and via of it on the board exactly as the source has it (smoothing and
// repair move only the router's tracks), but for escapes cut back where a routed track turned straight back on them:
// each of those a piece of the source's own track, named with how much went
function keptRouting({ source, traces }) {
  const keptCu = source?.arranged?.kept;
  if (!keptCu?.tracks?.length) return [];
  const key = (x, y) => `${x.toFixed(4)},${y.toFixed(4)}`,
    seg = (layer, width, a, b) => `${layer} ${width} ${key(a.x, a.y)} ${key(b.x, b.y)}`;
  const tracksAt = new Set(
      keptCu.tracks.flatMap((g) => [seg(g.layer, g.width, g.a, g.b), seg(g.layer, g.width, g.b, g.a)]),
    ),
    viasAt = new Set(keptCu.vias.map((q) => key(q.x, q.y)));
  const theirs = (layer, width, a, b) => tracksAt.has(seg(layer, width, a, b));
  const laid = traces.filter((t) => t.rulecad_kept),
    isVia = (t) => t.route[1]?.route_type === 'via';
  const { moved, squared, cutBy } = keptTracksMoved(laid, isVia, theirs, viasAt, key);
  const gone = traces.flatMap((t) => (t.rulecad_trimmed || []).map((g) => ({ ...g, track: t })));
  const strays = gone.filter((g) => !theirs(g.a.layer, g.a.width, g.a, g.b));
  cutBy.push(...gone.map((g) => Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y)));
  const escapes = traces.reduce((n, t) => n + (t.rulecad_cut || 0), 0);
  const vias = laid.filter(isVia).length,
    short = laid.filter((t) => t.rulecad_shortened).length,
    total = cutBy.reduce((n, d) => n + d, 0);
  return [
    moved.length || strays.length
      ? finding(
          'fail',
          'pcb.kept',
          `${moved.length + strays.length} of the source's own tracks and vias aren't where the source has them`,
          { moved: moved.length + strays.length },
        )
      : finding(
          'pass',
          'pcb.kept',
          `the source's own routing as it was: ${laid.length - vias - short} tracks and ${vias} vias exactly where the source has them${cutBy.length ? `, but for ${escapes} escapes cut back where a routed track turned straight back on them (${gone.length} segments gone, ${short} shortened: ${mm(total)} mm of track in all)` : ''} ${squared ? `; ${squared} of them redrawn by the finish (to leave a pad square, or rejoined)` : ''} (only the router's tracks are tidied)`,
          {
            moved: 0,
            tracks: laid.length - vias - short,
            vias,
            escapes,
            gone: gone.length,
            shortened: short,
            cut: r4(total),
            squared,
          },
        ),
  ];
}

// The kept tracks and vias not where the source has them (moved), those redrawn by the finish to leave a pad square
// (squared, a count), and how much of each source segment cut back from one of its ends went (cutBy)
function keptTracksMoved(laid, isVia, theirs, viasAt, key) {
  const along = (o, p) => {
    const dx = o.b.x - o.a.x,
      dy = o.b.y - o.a.y,
      l = Math.hypot(dx, dy);
    return (
      Math.abs((p.x - o.a.x) * dy - (p.y - o.a.y) * dx) / l < 1e-4 &&
      ((p.x - o.a.x) * dx + (p.y - o.a.y) * dy) / l > -1e-4 &&
      ((p.x - o.a.x) * dx + (p.y - o.a.y) * dy) / l < l + 1e-4
    );
  };
  let squared = 0;
  const cutBy = [],
    moved = [];
  for (const t of laid) {
    if (isVia(t)) {
      if (!viasAt.has(key(t.route[0].x, t.route[0].y))) moved.push(t);
      continue;
    }
    const [p, q] = t.route,
      w = p.width,
      layer = p.layer;
    if (t.route.length === 2 && theirs(layer, w, p, q)) continue;
    const sq = t.rulecad_squared; // the source's segment, redrawn to leave its pad square: the same ends
    if (sq && theirs(sq.a.layer ?? layer, sq.a.width ?? w, sq.a, sq.b)) {
      squared++; // (its pad end left square, or joined to the next square, by the finish)
      continue;
    }
    const o = t.rulecad_shortened; // a piece of the source's segment, from one of its ends
    if (
      o &&
      t.route.length === 2 &&
      theirs(layer, w, o.a, o.b) &&
      along(o, p) &&
      along(o, q) &&
      [p, q].some((end) => [o.a, o.b].some((e) => key(e.x, e.y) === key(end.x, end.y)))
    ) {
      cutBy.push(Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y) - Math.hypot(q.x - p.x, q.y - p.y));
      continue;
    }
    moved.push(t);
  }
  return { moved, squared, cutBy };
}

// A repair after routing is held to a count of the router's steps, the same on every machine; the clock only stops
// one that runs far past that (circuit.mjs repairLimits). Where it did, this board may come out otherwise elsewhere
function repairCut({ board }) {
  const cut = board?.rulecad_repair?.cut;
  if (!cut) return [];
  return [
    finding(
      'warn',
      'pcb.repair.cut',
      `routing: ${cut} ${cut === 1 ? 'repair was' : 'repairs were'} cut short by the clock (this machine was too slow to finish ${cut === 1 ? 'it' : 'them'} in time), so this board may come out otherwise on another machine: build it again on a less busy one`,
      { cut },
    ),
  ];
}

// What a fab's engineer flags in tracks: one leaving a surface-mount pad at an angle (a small part can tombstone, drawn
// up on one end as its solder melts) and acute corners between tracks of a net (acid traps). A board that asks for
// finishing (finish: true) fails on any left; others are told. Those the source's own routing has are told apart
async function finish({ json, board }) {
  const { unfinished } = await import('@rulecad/smooth');
  const u = unfinished(json),
    asked = !!board?.rulecad_finish,
    at = (l) =>
      l
        .slice(0, 4)
        .map((x) => `${mm(x.at.x)}, ${mm(x.at.y)}`)
        .join('; ');
  const ours = { exits: u.exits.filter((l) => !l.kept), acute: u.acute.filter((l) => !l.kept) },
    theirs = { exits: u.exits.filter((l) => l.kept), acute: u.acute.filter((l) => l.kept) };
  const say = (x) =>
    [
      x.exits.length && `${x.exits.length} tracks leave an SMD pad at an angle (${at(x.exits)})`,
      x.acute.length && `${x.acute.length} acute corners between tracks (${at(x.acute)})`,
    ]
      .filter(Boolean)
      .join('; ');
  const counts = (x) => ({ exits: x.exits.length, acute: x.acute.length });
  const out = [
    !ours.exits.length && !ours.acute.length
      ? finding(
          'pass',
          'pcb.finish',
          `finish: every track leaves its SMD pad square to the pad's edge, and no tracks meet at an acute angle${theirs.exits.length || theirs.acute.length ? ", but where the source's own routing has them" : ''}`,
          { ...counts(ours), asked },
        )
      : finding(
          asked ? 'fail' : 'warn',
          'pcb.finish',
          `finish: ${say(ours)}${asked ? '' : ' (finish: true on the board squares and fills them)'}`,
          { ...counts(ours), asked },
        ),
  ];
  if (theirs.exits.length || theirs.acute.length)
    out.push(
      finding(
        'warn',
        'pcb.finish.source',
        `finish, as the source's own routing has them (no room to change without moving other copper): ${say(theirs)}`,
        counts(theirs),
      ),
    );
  return out;
}

// Tracks and the gaps between them, measured from the board as drawn (not the design's variables): the narrowest
// track, and the nearest two tracks of different connections come on one layer, edge to edge
function tracksAndGaps({ json, traces, jlcpcb: jlc }) {
  const segs = traces
    .flatMap((t) =>
      t.route.slice(1).map((q, i) => ({
        a: t.route[i],
        b: q,
        id: t.source_trace_id ?? t.pcb_trace_id,
        w: Math.max(t.route[i].width ?? 0, q.width ?? 0),
        layer: q.layer ?? t.route[i].layer,
      })),
    )
    .filter((g) => g.a.route_type !== 'via' && g.b.route_type !== 'via' && g.a.layer === g.b.layer);
  const widths = segs.map((g) => g.w).filter((w) => w > 0),
    narrow = widths.length ? Math.min(...widths) : null;
  if (narrow == null) return [];
  const tight = nearestTracks(json, segs);
  const thinTrack = narrow < jlc.track_min - 1e-9,
    closeGap = tight && tight.d < jlc.gap_min - 1e-9;
  const values = {
    width: r4(narrow),
    gap: tight ? r4(tight.d) : null,
    track_min: jlc.track_min,
    gap_min: jlc.gap_min,
    ...(closeGap && { at: tight.at.map(r4) }),
  };
  return [
    thinTrack || closeGap
      ? finding(
          'fail',
          'pcb.tracks',
          [
            thinTrack && `a track ${mm(narrow)} mm wide, under JLCPCB's ${jlc.track_min} mm`,
            closeGap &&
              `two tracks ${mm(tight.d)} mm apart near (${mm(tight.at[0])}, ${mm(tight.at[1])}), under JLCPCB's ${jlc.gap_min} mm`,
          ]
            .filter(Boolean)
            .join('; '),
          values,
        )
      : finding(
          'pass',
          'pcb.tracks',
          `tracks ${mm(narrow)} mm or wider${tight ? `, ${mm(tight.d)} mm or more apart` : ''}, measured on the board: over JLCPCB's ${jlc.track_min} / ${jlc.gap_min} mm`,
          values,
        ),
  ];
}

// The nearest two track segments of different nets on one layer, edge to edge: { d, at } or null. Tracks of one net
// may run close or meet: connections are grouped into nets by the ports and nets they share
function nearestTracks(json, segs) {
  const segGap = (g, h) => {
    const pts = [
      [g.a, h],
      [g.b, h],
      [h.a, g],
      [h.b, g],
    ].map(([p, o]) => {
      const dx = o.b.x - o.a.x,
        dy = o.b.y - o.a.y,
        l = dx * dx + dy * dy,
        t = l ? Math.max(0, Math.min(1, ((p.x - o.a.x) * dx + (p.y - o.a.y) * dy) / l)) : 0;
      return Math.hypot(p.x - o.a.x - t * dx, p.y - o.a.y - t * dy);
    });
    return Math.min(...pts) - (g.w + h.w) / 2;
  };
  const crosses = (g, h) => {
    const o = (p, q, s) => Math.sign((q.x - p.x) * (s.y - p.y) - (q.y - p.y) * (s.x - p.x));
    return o(g.a, g.b, h.a) * o(g.a, g.b, h.b) < 0 && o(h.a, h.b, g.a) * o(h.a, h.b, g.b) < 0;
  };
  const parent = new Map(),
    root = (x) => {
      while (parent.get(x) !== x) x = parent.get(x);
      return x;
    },
    join = (x, y) => {
      parent.set(root(x), root(y));
    };
  for (const t of json.filter((e) => e.type === 'source_trace')) {
    const ends = [t.source_trace_id, ...(t.connected_source_port_ids || []), ...(t.connected_source_net_ids || [])];
    for (const e of ends) if (!parent.has(e)) parent.set(e, e);
    for (const e of ends.slice(1)) join(ends[0], e);
  }
  const netOf = (id) => (parent.has(id) ? root(id) : id);
  const byLayer = new Map();
  for (const g of segs) byLayer.set(g.layer, [...(byLayer.get(g.layer) || []), g]);
  let tight = null;
  for (const list of byLayer.values())
    for (let x = 0; x < list.length; x++)
      for (let y = x + 1; y < list.length; y++) {
        const g = list[x],
          h = list[y];
        if (g.id === h.id || netOf(g.id) === netOf(h.id)) continue;
        const d = crosses(g, h) ? -1 : segGap(g, h);
        if (d <= 1e-6) continue; // touching: two pieces of one net meeting at a pad (the design checks catch real shorts)
        if (!tight || d < tight.d) tight = { d, at: [(g.a.x + g.b.x) / 2, (g.a.y + g.b.y) / 2] };
      }
  return tight;
}

// A board that can't be made: no size, a hole through its edge (edgeHoles), two parts of one name. (A pin in two nets
// is refused as the board is built)
function makeable({ json, board, edgeHoles, holeName }) {
  const named = json.filter((e) => e.type === 'source_component').map((e) => e.name),
    twice = named.filter((n, i) => named.indexOf(n) !== i);
  const holeSize = ({ s, copper }) =>
    s.kind === 'slot'
      ? `a ${mm(s.w)} × ${mm(s.h)} mm slot`
      : s.kind === 'rect'
        ? `${mm(s.w)} × ${mm(s.h)} mm`
        : `${mm(s.w)} mm${copper ? ' across its copper' : ''}`;
  const holeText = (h) =>
    `${holeName(h.e)} (${holeSize(h)}) ${h.outside ? "is outside the board's edge" : `breaks through the board's edge by ${mm(h.past)} mm`} at (${mm(h.x)}, ${mm(h.y)})`;
  const broken = [
    !(board.width > 0 && board.height > 0) && `the board is ${mm(board.width)} × ${mm(board.height)} mm`,
    edgeHoles.length &&
      (edgeHoles.length === 1
        ? holeText(edgeHoles[0])
        : `${edgeHoles.length} holes break through the board's edge: ${edgeHoles.slice(0, 3).map(holeText).join(', ')}${edgeHoles.length > 3 ? ', …' : ''}`),
    twice.length && `two parts named ${[...new Set(twice)].join(', ')}`,
  ].filter(Boolean);
  return broken.length
    ? [
        finding('fail', 'pcb.makeable', `the board can't be made as drawn: ${broken.join('; ')}`, {
          width: measured(board.width),
          height: measured(board.height),
          edge_holes: edgeHoles.length,
          named_twice: [...new Set(twice)],
        }),
      ]
    : [];
}

// Vias and plated holes against the fab's sizes, each measured from the board: the hole, the pad, and the ring
// between them (under the recommended ring a warning, under the least a failure). A via's ring and a plated hole's
// have their own figures (JLCPCB asks a via's pad only 0.1 mm wider than its hole). A clone's vias as its source
// has them are the source's design: said, not failed (asSourceVia)
function ringsAndVias({ json, jlcpcb: jlc, asSourceVia }) {
  // (a plated hole sharing its pin with a surface pad of its part is a via in that pad, such as a chip's thermal vias
  // under its exposed pad: a via's figures)
  const padPins = new Set(
    json.filter((e) => e.type === 'pcb_smtpad').map((e) => `${e.pcb_component_id}:${e.port_hints?.[0]}`),
  );
  const inPad = (e) =>
    e.type === 'pcb_plated_hole' &&
    e.port_hints?.slice(1).some((h) => padPins.has(`${e.pcb_component_id}:${String(h).replace(/^pin/, '')}`));
  // every via's and plated hole's ring, by ringOf: slots and holes in rectangular or oval pads, off-centre or not, too
  // (it used to take only a round hole in a round pad). One with no size for its hole or its pad is refused by
  // undrillable
  const rings = json
    .filter((e) => e.type === 'pcb_via' || e.type === 'pcb_plated_hole')
    .map((e) => ({ e, ring: ringOf(e), via: e.type === 'pcb_via' || inPad(e) }))
    .filter((h) => h.ring != null);
  if (!rings.length) return [];
  const leastOf = (h) => (h.via ? (jlc.via_annular_min ?? jlc.annular_min ?? 0.18) : (jlc.annular_min ?? 0.18)),
    wantOf = (h) => (h.via ? (jlc.via_annular ?? jlc.annular) : jlc.annular);
  const badVias = rings.filter(
      (h) => h.via && !asSourceVia(h.e) && (h.e.hole_diameter < jlc.via_hole || h.e.outer_diameter < jlc.via_pad),
    ),
    thinRings = rings.filter((h) => !asSourceVia(h.e) && h.ring < leastOf(h) - 1e-9),
    smallRings = rings.filter((h) => !asSourceVia(h.e) && h.ring >= leastOf(h) - 1e-9 && h.ring < wantOf(h) - 1e-9);
  if (badVias.length)
    return [
      finding(
        'fail',
        'pcb.via.size',
        `${badVias.length} vias under JLCPCB's ${jlc.via_hole} mm hole in a ${jlc.via_pad} mm pad (${mm(badVias[0].e.hole_diameter)} in ${mm(badVias[0].e.outer_diameter)})`,
        {
          vias: badVias.length,
          hole: badVias[0].e.hole_diameter,
          pad: badVias[0].e.outer_diameter,
          via_hole: jlc.via_hole,
          via_pad: jlc.via_pad,
        },
      ),
    ];
  if (thinRings.length) return [thinRingsFinding(thinRings, jlc)];
  if (smallRings.length) return [smallRingsFinding(smallRings, jlc)];
  const inherited = rings.filter((h) => asSourceVia(h.e) && h.ring < wantOf(h)).length;
  const vias = rings.filter((h) => h.via),
    plated = rings.filter((h) => !h.via);
  return [
    finding(
      'pass',
      'pcb.ring',
      `${vias.length} vias (rings ${vias.length ? leastRing(vias) : '-'} mm or more) and ${plated.length} plated holes (${plated.length ? leastRing(plated) : '-'} mm or more): JLCPCB recommends ${jlc.via_annular ?? jlc.annular} and ${jlc.annular}${inherited ? `; ${inherited} as the source has them` : ''}`,
      {
        vias: vias.length,
        via_ring: vias.length ? leastRingOf(vias) : null,
        plated: plated.length,
        plated_ring: plated.length ? leastRingOf(plated) : null,
        as_source: inherited,
      },
    ),
  ];
}
const ringKind = (list) =>
  list.every((h) => h.via) ? 'vias' : list.every((h) => !h.via) ? 'plated holes' : 'vias and plated holes';
const leastRingOf = (list) => r4(Math.min(...list.map((h) => h.ring))),
  leastRing = (list) => mm(Math.min(...list.map((h) => h.ring)));
// Rings under JLCPCB's least (below 0 there is no ring: a hole set off its pad's centre, or wider than its pad, breaks
// out of it)
function thinRingsFinding(list, jlc) {
  const t = Math.min(...list.map((h) => h.ring)),
    thin = t < 0 ? `no ring (a hole breaks out of its pad by ${mm(-t)} mm)` : `a ${mm(t)} mm ring`,
    figures = [...new Set(list.map((h) => (h.via ? 'vias' : 'plated holes')))]
      .map((k) =>
        k === 'vias'
          ? `${jlc.via_annular_min ?? jlc.annular_min} mm for vias`
          : `${jlc.annular_min} mm for plated holes`,
      )
      .join(', ');
  return finding(
    'fail',
    'pcb.ring',
    `${list.length} ${ringKind(list)} with ${thin}, under JLCPCB's least (${figures})`,
    { holes: list.length, vias: list.filter((h) => h.via).length, ring: r4(t) },
  );
}
// Rings above JLCPCB's least, under what it recommends
function smallRingsFinding(list, jlc) {
  return finding(
    'warn',
    'pcb.ring',
    `${list.length} ${ringKind(list)} with a ${leastRing(list)} mm ring: above JLCPCB's least, under what it recommends (${[...new Set(list.map((h) => (h.via ? `${jlc.via_annular ?? jlc.annular} mm for vias` : `${jlc.annular} mm for plated holes`)))].join(', ')})`,
    { holes: list.length, vias: list.filter((h) => h.via).length, ring: leastRingOf(list) },
  );
}

// A via's hole to a track of another net (JLCPCB measures it from the hole's edge, not the via's pad: a small via's
// thin ring leaves less room than the copper clearance suggests). A clone's kept vias as the source has them are said
function viaHoleToTrack({ json, jlcpcb: jlc, asSourceVia }) {
  if (!(jlc.via_hole_track && json.some((e) => e.type === 'pcb_via'))) return [];
  const close = viaHoleGaps(json).filter((g) => g.gap < jlc.via_hole_track - 1e-6);
  const own = close.filter((g) => !(g.kept && asSourceVia(g.via)));
  return [
    own.length
      ? finding(
          'fail',
          'pcb.via.track',
          `${own.length} tracks closer than JLCPCB's ${jlc.via_hole_track} mm to a via's hole (${mm(Math.min(...own.map((g) => g.gap)))} mm at ${mm(own[0].at.x)}, ${mm(own[0].at.y)})`,
          {
            tracks: own.length,
            gap: r4(Math.min(...own.map((g) => g.gap))),
            at: [r4(own[0].at.x), r4(own[0].at.y)],
            least: jlc.via_hole_track,
          },
        )
      : finding(
          'pass',
          'pcb.via.track',
          `every via's hole ${jlc.via_hole_track} mm or more from tracks of other nets${close.length ? `, but ${close.length} as the source has them` : ''}`,
          { tracks: 0, least: jlc.via_hole_track, as_source: close.length },
        ),
  ];
}

// Silkscreen the fab can print: lines no thinner than silk_line, text no smaller than silk_text
function silkscreen({ json, jlcpcb: jlc }) {
  if (!json.some((e) => /^pcb_silkscreen_/.test(e.type))) return [];
  const silkLines = json.filter(
    (e) =>
      (e.type === 'pcb_silkscreen_path' ||
        e.type === 'pcb_silkscreen_rect' ||
        e.type === 'pcb_silkscreen_line' ||
        e.type === 'pcb_silkscreen_circle') &&
      e.stroke_width != null &&
      e.stroke_width < jlc.silk_line,
  );
  const silkTexts = json.filter(
    (e) => e.type === 'pcb_silkscreen_text' && e.font_size != null && e.font_size < jlc.silk_text,
  );
  const values = {
    lines: silkLines.length,
    texts: silkTexts.length,
    line: silkLines.length ? r4(Math.min(...silkLines.map((e) => e.stroke_width))) : null,
    text: silkTexts.length ? r4(Math.min(...silkTexts.map((e) => e.font_size))) : null,
    silk_line: jlc.silk_line,
    silk_text: jlc.silk_text,
  };
  return [
    silkLines.length || silkTexts.length
      ? finding(
          'fail',
          'pcb.silkscreen',
          `silkscreen the fab can't print: ${[silkLines.length && `${silkLines.length} lines under ${jlc.silk_line} mm (${mm(Math.min(...silkLines.map((e) => e.stroke_width)))})`, silkTexts.length && `${silkTexts.length} texts under ${jlc.silk_text} mm high (${mm(Math.min(...silkTexts.map((e) => e.font_size)))})`].filter(Boolean).join(', ')}`,
          values,
        )
      : finding(
          'pass',
          'pcb.silkscreen',
          `silkscreen: lines ${jlc.silk_line} mm or wider, text ${jlc.silk_text} mm or taller (JLCPCB's least)`,
          values,
        ),
  ];
}

// A hole, via or plated hole with no size for its drill (or a via's or plated hole's for its pad) is refused by name:
// it can't be drilled as drawn (drilled.unsized)
function undrillable({ drilled: { unsized }, holeName }) {
  if (!unsized.length) return [];
  const which = unsized.map((e) => (e.type === 'pcb_via' ? `a via at (${mm(e.x)}, ${mm(e.y)})` : holeName(e)));
  return [
    finding(
      'fail',
      'pcb.drill.unsized',
      `${unsized.length} ${unsized.length === 1 ? 'hole has' : 'holes have'} no size to drill (or no size for the copper round it), so the fab can't make it: ${which.slice(0, 3).join(', ')}${which.length > 3 ? ', …' : ''}. Give each its hole's size, and a plated hole or via its pad's`,
      { holes: unsized.length },
    ),
  ];
}

// Unplated holes against the fab's least for them (each by its narrowest drill)
function unplatedHoles({ drilled: { sized }, jlcpcb: jlc }) {
  const unplated = sized.filter((e) => e.type === 'pcb_hole').map(leastDrill),
    npth = jlc.npth_min ?? 0.5;
  if (!(unplated.length && Math.min(...unplated) < npth - 1e-9)) return [];
  return [
    finding(
      'fail',
      'pcb.drill.unplated',
      `an unplated hole of ${mm(Math.min(...unplated))} mm, under JLCPCB's ${npth} mm for unplated holes`,
      { drill: r4(Math.min(...unplated)), least: npth },
    ),
  ];
}

// The smallest drill on the board against the fab's least. No tick while a hole has no size (undrillable says so)
function smallestDrill({ drilled: { sized, unsized }, jlcpcb: jlc }) {
  const drills = sized.map(leastDrill);
  const values = () => ({ holes: drills.length, drill: r4(Math.min(...drills)), least: jlc.drill_min });
  if (drills.length && Math.min(...drills) < jlc.drill_min)
    return [
      finding(
        'fail',
        'pcb.drill',
        `a hole ${mm(Math.min(...drills))} mm across, under JLCPCB's ${jlc.drill_min} mm`,
        values(),
      ),
    ];
  if (drills.length && !unsized.length)
    return [
      finding(
        'pass',
        'pcb.drill',
        `${drills.length} holes, smallest ${mm(Math.min(...drills))} mm (JLCPCB: ${jlc.drill_min} mm)`,
        values(),
      ),
    ];
  return [];
}

// A shaped board: every pad and hole inside it, by its whole shape. Its holes and round plated pads are makeable's
// (edgeHoles), and so are left out here; half holes and parts that reach past the edge as the source has them too
function shapedBoard({ json, board, halves, reaching, edgeHoles }) {
  if (!board.outline) return [];
  const pads = json.filter(
    (e) =>
      ['pcb_smtpad', 'pcb_plated_hole', 'pcb_hole'].includes(e.type) &&
      !halves.has(e.pcb_plated_hole_id) &&
      !reaching.has(e.pcb_component_id),
  );
  const circles = new Set(
    json.filter(
      (e) =>
        e.type === 'pcb_hole' || (e.type === 'pcb_plated_hole' && e.shape === 'circle' && e.outer_diameter != null),
    ),
  );
  // each pad by its whole copper (copperShape): a round pad as a circle, a rectangular one by its corners, turned as it
  // is, its rounded corners as rounded, a pill as a slot, a polygon by its corners and sides; the copper of a plated
  // hole in a rectangular or pill pad the same (its hole is makeable's)
  const outside = pads.filter((e) => !circles.has(e) && reachPast(board.outline, copperShape(e)) > 1e-6);
  if (outside.length) {
    const x = outside[0].x ?? outside[0].points[0].x,
      y = outside[0].y ?? outside[0].points[0].y;
    return [
      finding(
        'fail',
        'pcb.outline',
        `${outside.length} pads or holes outside the board's outline (first at ${mm(x)}, ${mm(y)} mm)`,
        { outside: outside.length, at: [r4(x), r4(y)], points: board.outline.length },
      ),
    ];
  }
  if (edgeHoles.length)
    return [
      finding(
        'info',
        'pcb.outline',
        `shaped board (${board.outline.length} points): its pads are inside it, but not its holes (above)`,
        { outside: 0, edge_holes: edgeHoles.length, points: board.outline.length },
      ),
    ];
  return [
    finding(
      'pass',
      'pcb.outline',
      `shaped board (${board.outline.length} points): all ${pads.length} pads and holes inside it`,
      { outside: 0, pads: pads.length, points: board.outline.length },
    ),
  ];
}

// JLCPCB's rules for half holes: big enough, far enough apart
function castellatedHoles({ castellated, jlcpcb: jlc }) {
  if (!castellated.length) return [];
  const small = castellated.filter((e) => e.hole_diameter < (jlc.castellated_drill_min ?? 0.6));
  let gap = Infinity;
  for (const a of castellated)
    for (const c of castellated)
      if (a !== c) gap = Math.min(gap, Math.hypot(a.x - c.x, a.y - c.y) - (a.hole_diameter + c.hole_diameter) / 2);
  const values = {
    holes: castellated.length,
    under: small.length,
    drill: r4(Math.min(...castellated.map((e) => e.hole_diameter))),
    gap: Number.isFinite(gap) ? r4(gap) : null, // (one hole alone: no gap)
    drill_min: jlc.castellated_drill_min ?? 0.6,
    gap_min: jlc.castellated_gap_min ?? 0.6,
  };
  return [
    small.length || gap < (jlc.castellated_gap_min ?? 0.6)
      ? finding(
          'fail',
          'pcb.castellated',
          `castellated holes: ${small.length ? `${small.length} under JLCPCB's ${jlc.castellated_drill_min ?? 0.6} mm` : `${mm(gap)} mm apart, under JLCPCB's ${jlc.castellated_gap_min ?? 0.6} mm`}`,
          values,
        )
      : finding(
          'pass',
          'pcb.castellated',
          `${castellated.length} castellated holes on the edge, ${mm(Math.min(...castellated.map((e) => e.hole_diameter)))} mm or more, ${mm(gap)} mm apart (JLCPCB: ${jlc.castellated_drill_min ?? 0.6} / ${jlc.castellated_gap_min ?? 0.6} mm). Order with castellated holes`,
          values,
        ),
  ];
}

// The board's size against JLCPCB's lowest price
function price({ board, jlcpcb: jlc }) {
  const size = `${board.width.toFixed(1)} × ${board.height.toFixed(1)} mm`,
    values = { width: r4(board.width), height: r4(board.height), cheap_size: jlc.cheap_size };
  return [
    Math.max(board.width, board.height) <= jlc.cheap_size
      ? finding(
          'pass',
          'pcb.price',
          `${size}: within JLCPCB's lowest price (${jlc.cheap_size} × ${jlc.cheap_size} mm)`,
          values,
        )
      : finding('info', 'pcb.price', `${size}: over ${jlc.cheap_size} × ${jlc.cheap_size} mm, priced by quote`, values),
  ];
}

// The keys' wiring: a matrix (each key its own row and column, each GPIO used once), or keys wired straight to a GPIO
// each, no matrix (every key its own pin)
function wiring({ matrix }) {
  if (matrix?.direct) {
    const gpio = Object.values(matrix.direct);
    const values = { wiring: 'direct', keys: gpio.length, gpio: new Set(gpio).size };
    return [
      new Set(gpio).size === gpio.length
        ? finding(
            'pass',
            'pcb.wiring',
            `direct wiring: ${gpio.length} keys, each on a GPIO of its own (${Object.entries(matrix.direct)
              .map(([k, g]) => `${k} ${g}`)
              .join(', ')})`,
            values,
          )
        : finding('fail', 'pcb.wiring', 'direct wiring: two keys share a GPIO', values),
    ];
  }
  if (!matrix) return [];
  const cells = new Set(matrix.keys.map((k) => `${k.row},${k.col}`)),
    gpio = [...Object.values(matrix.rows), ...Object.values(matrix.cols)];
  const values = {
    wiring: 'matrix',
    keys: matrix.keys.length,
    cells: cells.size,
    rows: Object.keys(matrix.rows).length,
    cols: Object.keys(matrix.cols).length,
    gpio: new Set(gpio).size,
  };
  return [
    cells.size === matrix.keys.length && new Set(gpio).size === gpio.length
      ? finding(
          'pass',
          'pcb.wiring',
          `matrix: ${matrix.keys.length} keys on ${Object.keys(matrix.rows).length} rows × ${Object.keys(matrix.cols).length} columns, ${gpio.length} GPIO (rows ${Object.values(matrix.rows).join(' ')}; columns ${Object.values(matrix.cols).join(' ')})`,
          values,
        )
      : finding('fail', 'pcb.wiring', 'matrix: two keys share a row and column, or a GPIO is used twice', values),
  ];
}

// KiCad's own design-rule check, a second opinion (kicad(): its errors the source has too are asTheSource's)
async function kicadCheck(ctx) {
  const kicad = await ctx.kicad();
  if (!kicad)
    return [
      finding('info', 'pcb.kicad.missing', "KiCad isn't installed: its design-rule check, a second opinion, skipped"),
    ];
  if (kicad.failed)
    return [
      finding(
        'warn',
        'pcb.kicad.failed',
        `KiCad's design-rule check didn't run: ${String(kicad.failed.message || kicad.failed).split('\n')[0]}`,
      ),
    ];
  const by = (list) =>
    Object.entries(
      list.reduce((m, x) => ((m[x.type.replace(/_/g, ' ')] = (m[x.type.replace(/_/g, ' ')] || 0) + 1), m), {}),
    )
      .map(([t, n]) => `${n} ${t}`)
      .join(', ');
  const values = { version: kicad.version, errors: kicad.errors.length, warnings: kicad.warnings.length };
  return [
    kicad.errors.length
      ? finding(
          'fail',
          'pcb.kicad',
          `KiCad ${kicad.version}'s design-rule check: ${kicad.errors.length} errors (${by(kicad.errors)}); first: ${kicad.errors[0].description}`,
          values,
        )
      : finding(
          'pass',
          'pcb.kicad',
          `KiCad ${kicad.version}'s design-rule check, its own planes poured: no errors${kicad.warnings.length ? ` (warnings: ${by(kicad.warnings)})` : ''}`,
          values,
        ),
  ];
}

// What a clone has where its source has it, said and not failed: tscircuit's (drc.inherited), then KiCad's
async function asTheSource(ctx) {
  const kicad = await ctx.kicad(),
    inherited = [...ctx.drc.inherited, ...(kicad?.inherited ?? [])];
  if (!inherited.length) return [];
  return [
    finding(
      'info',
      'pcb.inherited',
      `as the source has them, so not failed: ${[...new Set(inherited.map((e) => e.message.replace(/ \(.*$/, '').replace(/\. Try moving.*$/, '')))].slice(0, 4).join('; ')}${inherited.length > 4 ? ` (${inherited.length} in all)` : ''}`,
      { errors: inherited.length },
    ),
  ];
}

// A clone against its source: the same circuit, and the parts placed by the source's rules
function sameAsSource({ json, source }) {
  if (!source?.circuit) return [];
  return [
    ...sameCircuit(json, source.circuit, {}, source.arranged?.added || []),
    ...placementChecks(source.arranged || source.circuit, source.circuit.placement || learnPlacement(source.circuit)),
  ];
}

// tscircuit's warnings, on the board or from its checks (drc.found), by kind: none about the copper
function tscircuitNotes({ json, drc: { found } }) {
  const notes = new Set(
    [...json, ...found]
      .filter((e) => /_warning$/.test(e.type))
      .map((e) => e.type.replace(/^(source|pcb)_|_warning$/g, '').replace(/_/g, ' ')),
  );
  return notes.size
    ? [
        finding('info', 'pcb.notes', `tscircuit notes, none about the copper: ${[...notes].join(', ')}`, {
          kinds: [...notes],
        }),
      ]
    : [];
}

/**
 * The board checks, in the order checks() runs them. Each takes the board's context (boardContext) and returns its
 * findings, or a promise of them. Frozen: checks() runs this list, so a change to it would change checks() for
 * everything that imports pcb.
 * @type {readonly ((ctx: BoardContext) => import('./finding-type.mjs').Finding[] | Promise<import('./finding-type.mjs').Finding[]>)[]}
 */
export const BOARD_CHECKS = Object.freeze([
  designRules,
  routed,
  planeCopper,
  keptRouting,
  repairCut,
  finish,
  tracksAndGaps,
  makeable,
  ringsAndVias,
  viaHoleToTrack,
  silkscreen,
  undrillable,
  unplatedHoles,
  smallestDrill,
  shapedBoard,
  castellatedHoles,
  price,
  wiring,
  kicadCheck,
  asTheSource,
  sameAsSource,
  tscircuitNotes,
]);

// A clone's findings that the source has too: a pad whose centre is as far from the edge as on the source (to 0.02 mm),
// a part that reaches past the outline there too, and the source's own vias, kept, where they touch its pads. Returns a test for a design-rule error, with .reaching:
// the board's components that reach past it as on the source.
function asSource(json, circuit, kept) {
  const src = new Map(),
    past = new Set(),
    so = circuit.outline;
  if (!so) return null;
  for (const p of circuit.parts) {
    for (const q of padsOnBoard(p)) {
      src.set(`${p.ref}.pin${q.pin}`, toEdge(so, q.bx, q.by));
      if (!inside(so, q.bx, q.by)) past.add(p.ref);
    }
    for (const h of padsOnBoard({ ...p, pads: p.holes || [] })) if (!inside(so, h.bx, h.by)) past.add(p.ref); // its unplated holes too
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
  const at = new Map();
  for (const e of json.filter((x) => (x.type === 'pcb_smtpad' || x.type === 'pcb_plated_hole') && x.pcb_port_id)) {
    const port = json.find((x) => x.type === 'pcb_port' && x.pcb_port_id === e.pcb_port_id),
      name = `${comp.get(e.pcb_component_id)}.${sp.get(port?.source_port_id)?.name}`;
    const c = e.type === 'pcb_smtpad' ? smtBounds(e) : e;
    if (!at.has(name)) at.set(name, c);
  }
  const test = (e) => {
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
  return test;
}

// Each plane net's vias and holes inside its plane's copper (the pour leaves a clear ring round the others)
function planeChecks(json) {
  const nets = json.filter((e) => e.type === 'source_net'),
    out = [];
  if (!nets.length) return out;
  const inRing = (ring, p) => inside(ring.vertices, p.x, p.y);
  const covered = (pours, p) =>
    pours.some((q) => inRing(q.brep_shape.outer_ring, p) && !q.brep_shape.inner_rings.some((r) => inRing(r, p)));
  const port = new Map(json.filter((e) => e.type === 'pcb_port').map((e) => [e.source_port_id, e.pcb_port_id]));
  for (const n of nets) {
    const pours = json.filter((e) => e.type === 'pcb_copper_pour' && e.source_net_id === n.source_net_id);
    const st = json.filter((e) => e.type === 'source_trace' && e.connected_source_net_ids?.includes(n.source_net_id));
    const ids = new Set(st.map((t) => t.source_trace_id)),
      pts = [];
    for (const t of json.filter((e) => e.type === 'pcb_trace' && ids.has(e.source_trace_id)))
      for (const v of json.filter((e) => e.type === 'pcb_via' && e.pcb_trace_id === t.pcb_trace_id)) pts.push(v);
    for (const t of st) {
      // a pin's hole (a castellated pin's header pad, not its half hole on the edge)
      const h = json.find(
        (e) =>
          e.type === 'pcb_plated_hole' &&
          e.pcb_port_id === port.get(t.connected_source_port_ids[0]) &&
          !e.port_hints?.includes('castellated'),
      );
      if (h) pts.push(h);
    }
    const miss = pts.filter((p) => !covered(pours, p));
    out.push(
      !pours.length
        ? finding('fail', 'pcb.plane.missing', `plane ${n.name}: no copper drawn`, { net: n.name })
        : miss.length
          ? finding(
              'fail',
              'pcb.plane',
              `plane ${n.name}: ${miss.length} of its vias and holes are outside its copper (first at ${mm(miss[0].x)}, ${mm(miss[0].y)} mm)`,
              { net: n.name, layer: pours[0].layer, outside: miss.length, at: [r4(miss[0].x), r4(miss[0].y)] },
            )
          : finding(
              'pass',
              'pcb.plane',
              `plane ${n.name} on ${pours[0].layer}: all ${st.length} pads reach it (${pts.length} vias and holes inside its copper)`,
              { net: n.name, layer: pours[0].layer, outside: 0, pads: st.length, holes: pts.length },
            ),
    );
  }
  return out;
}

// ---------- files ----------
// The fab files: Gerbers (KiCad's Protel names, which JLCPCB reads), drill files, BOM and placement -> { name: text }
const PROTEL = {
  F_Cu: 'GTL',
  B_Cu: 'GBL',
  F_Mask: 'GTS',
  B_Mask: 'GBS',
  F_SilkScreen: 'GTO',
  B_SilkScreen: 'GBO',
  F_Paste: 'GTP',
  B_Paste: 'GBP',
  Edge_Cuts: 'GKO',
};
export async function fabFiles(json, name, { source } = {}) {
  // Rounded pads and slots are more than the Gerber writer draws: it plots a rounded pad square, so its corners reach
  // into a plane cut round the true shape, and it can't drill a slot. KiCad plots those boards, and checks the very copper
  // it plots first; without KiCad they aren't made at all
  const { kicadFab, needsKicadFab } = await import('./kicad.mjs');
  if (needsKicadFab(json)) {
    const made = await kicadFab(json, name, {
      ...kicadRules(json, await sourceErrors(json, source)),
      allow: kicadSourceEdge(json, source),
    });
    if (!made)
      throw new Error(
        'this board has slotted holes, or rounded pads beside a copper plane: its fab files need KiCad (install it, or name kicad-cli in KICAD_CLI)',
      );
    const { convertCircuitJsonToPickAndPlaceCsv } = await import('circuit-json-to-pnp-csv');
    return { ...made, [`${name}-bom.csv`]: bom(json), [`${name}-cpl.csv`]: convertCircuitJsonToPickAndPlaceCsv(json) };
  }
  const {
    convertSoupToGerberCommands,
    stringifyGerberCommandLayers,
    convertSoupToExcellonDrillCommands,
    stringifyExcellonDrill,
  } = await import('./vendor/circuit-json-to-gerber/dist/index.js'); // (tscircuit's writer, copied as published: vendor/README.md)
  const { convertCircuitJsonToPickAndPlaceCsv } = await import('circuit-json-to-pnp-csv');
  const out = {};
  for (const [layer, text] of Object.entries(stringifyGerberCommandLayers(convertSoupToGerberCommands(json)))) {
    const ext = PROTEL[layer] ?? (layer.match(/^In(\d+)_Cu$/) ? `G${layer.match(/\d+/)[0]}` : null);
    if (ext) out[`${name}.${ext}`] = text;
  } // fab notes (B_Fab) stay out
  out[`${name}-PTH.DRL`] = stringifyExcellonDrill(
    convertSoupToExcellonDrillCommands({ circuitJson: json, is_plated: true }),
  );
  out[`${name}-NPTH.DRL`] = stringifyExcellonDrill(
    convertSoupToExcellonDrillCommands({ circuitJson: json, is_plated: false }),
  );
  out[`${name}-bom.csv`] = bom(json);
  out[`${name}-cpl.csv`] = convertCircuitJsonToPickAndPlaceCsv(json);
  return out;
}

// The BOM in JLCPCB's columns (Comment, Designator, Footprint, LCSC Part #), one line per kind of part. A part's LCSC
// number comes with it when it has one (a clone's parts keep the source's); otherwise it's blank until parts are chosen
// for assembly, and a hand-soldered board doesn't need them.
function bom(json) {
  const lines = new Map(),
    q = (x) => `"${String(x).replace(/"/g, '""')}"`;
  for (const c of json.filter((e) => e.type === 'source_component' && !e.exclude_from_bom)) {
    const lcsc = c.supplier_part_numbers?.jlcpcb?.[0] ?? '',
      comment = c.display_value || c.manufacturer_part_number || c.name;
    const footprint = lcsc ? '' : c.rulecad_package || ''; // the part's own package (a part with an LCSC number is known by that)
    const key = `${comment}|${footprint}|${lcsc}`;
    if (!lines.has(key)) lines.set(key, { comment, footprint, lcsc, refs: [] });
    lines.get(key).refs.push(c.name);
  }
  return (
    [
      'Comment,Designator,Footprint,LCSC Part #',
      ...[...lines.values()].map((l) => [l.comment, l.refs.join(','), l.footprint, l.lcsc].map(q).join(',')),
    ].join('\n') + '\n'
  );
}

// KiCad's own files, to check with kicad-cli or finish by hand: { 'name.kicad_pcb': text, 'name.kicad_sch': text }
export async function kicadFiles(json, name, { clearance, track, edgeExempt: exempt, source } = {}) {
  const edgeExempt = exempt ?? kicadRules(json, await sourceErrors(json, source)).edgeExempt;
  const { CircuitJsonToKicadPcbConverter, CircuitJsonToKicadSchConverter } = await import('circuit-json-to-kicad');
  const { kicadNets, patchKicadPcb, kicadProject } = await import('./kicad.mjs');
  const netted = kicadNets(json); // (see kicad.mjs: what the converter leaves out, made up)
  const pcb = new CircuitJsonToKicadPcbConverter(netted);
  pcb.runUntilFinished();
  const sch = new CircuitJsonToKicadSchConverter(json);
  sch.runUntilFinished();
  const { pro, dru } = kicadProject(netted, { clearance, track, edgeExempt });
  return {
    [`${name}.kicad_pcb`]: patchKicadPcb(pcb.getOutputString(), netted),
    [`${name}.kicad_sch`]: sch.getOutputString(),
    [`${name}.kicad_pro`]: pro,
    [`${name}.kicad_dru`]: dru,
  };
}

// The 2D views for the model page, as SVG drawings: [[name, svg]]. "Group: view" names group into one tab with a
// choice inside it (Board: both sides, front, back).
export async function views(json) {
  const { convertCircuitJsonToPcbSvg, convertCircuitJsonToSchematicSvg } = await import('circuit-to-svg');
  return [
    ['Board: both sides', convertCircuitJsonToPcbSvg(json)], // the model page makes front and back from its layers
    ['Schematic', convertCircuitJsonToSchematicSvg(json)],
  ].map(([name, svg]) => [name, light(svg)]);
}

/**
 * A drawing made lighter for a link, looking the same: numbers in attributes rounded to 0.01 (the drawings are
 * 800 px wide, so that's invisible; text keeps every digit), tscircuit's data-* attributes gone but each element's
 * copper layer (data-pcb-layer, which the model page uses to show one side), and empty style tags gone.
 * A board's link was mostly its drawings' 15-digit coordinates, which don't compress.
 * @param {string} svg @returns {string}
 */
export function light(svg) {
  const round = (v) => v.replace(/-?\d+\.\d{3,}/g, (n) => String(Math.round(Number(n) * 100) / 100));
  return svg
    .replace(/ data-(?!pcb-layer=)[\w-]+="[^"]*"/g, '')
    .replace(/<style><\/style>/g, '')
    .replace(/(<[^>]+>)/g, (tag) => tag.replace(/="([^"]*)"/g, (_, v) => `="${round(v)}"`));
}

// The schematic as a PNG
export async function schematicPng(json, out, width = 1600) {
  const { convertCircuitJsonToSchematicSvg } = await import('circuit-to-svg'),
    { Resvg } = await import('@resvg/resvg-js');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(
    out,
    new Resvg(convertCircuitJsonToSchematicSvg(json), { fitTo: { mode: 'width', value: width } }).render().asPng(),
  );
  return out;
}

// The board drawn from above as a PNG (front copper, back copper, silkscreen, holes)
export async function png(json, out, width = 1600) {
  const { convertCircuitJsonToPcbSvg } = await import('circuit-to-svg'),
    { Resvg } = await import('@resvg/resvg-js');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(
    out,
    new Resvg(convertCircuitJsonToPcbSvg(json), { fitTo: { mode: 'width', value: width } }).render().asPng(),
  );
  return out;
}
