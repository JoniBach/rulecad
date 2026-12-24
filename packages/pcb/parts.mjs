// Parts from rule sets: a key grid, mounting holes by thread, MX and hybrid switches, a Pico or a XIAO, DO-35 diodes,
// headers and connectors, and any standard footprint (part).
import { createRequire } from 'node:module';
import { fixingModel } from '@rulecad/fixings';
import { adoptRuleSets, fixingsRuleSets } from '@rulecad/fixings/internal';
// The published rule sets a footprint's pins come from (a Pico's GPIO, a XIAO's labels): read from @rulecad/rules as
// published, not through @rulecad/cad, which pcb would then depend on (and cad names pcb: a loop), and which copies a
// set into the current folder when it reads one
export const loadRuleSet = (name) => createRequire(import.meta.url)(`@rulecad/rules/${name}.json`);
// (fixings loads its thread sets when asked, issue #509, which mountHole cannot wait for: a board's holes may be for
// any thread, so every thread set fixings reads is read here, each by its name in fixings' index, and handed to it)
adoptRuleSets(fixingsRuleSets.names('thread').map(loadRuleSet));

// A rows × cols grid of keys at the key pitch, centred on the origin: [{ r, c, x, y, n }], n counting from 1, row 0
// at the back (+y)
/** @param {number} rows @param {number} cols @param {number} pitch mm @returns {{ r: number, c: number, n: number, x: number, y: number }[]} */
export function keyGrid(rows, cols, pitch) {
  const keys = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      keys.push({ r, c, n: r * cols + c + 1, x: (c - (cols - 1) / 2) * pitch, y: ((rows - 1) / 2 - r) * pitch });
  return keys;
}
/**
 * The old name of keyGrid, kept for one release (#490): @rulecad/fea's grid is a grid of cells for an analysis, and
 * means another thing, so this one is keyGrid.
 * @deprecated use keyGrid
 * @type {typeof keyGrid}
 */
export const grid = keyGrid;

// ---------- footprints, from rules ----------
export const pad = (pin, x, y, hole, outer) => ({ pin, x, y, hole, outer }); // plated, round, relative to the part
export const hole = (x, y, d) => ({ x, y, d });

// ---------- mounting holes, by thread ----------
// Which figure of a thread's rule set each fit of hole is: ISO 273's close, normal and loose clearance holes
const MOUNT_FITS = { clearance: 'clearance', close: 'clearance_close', loose: 'clearance_loose' };
const shown = (x) =>
  x === undefined ? 'nothing' : typeof x === 'number' ? String(x) : (JSON.stringify(x) ?? String(x)); // (NaN as NaN)

/**
 * A board's mounting hole, named by its screw's thread and sized from the thread's rule set (@rulecad/fixings reads
 * it): { x, y, d, keepout?, thread, fit } as a board's `holes` take them. The fab drills it, so the hole is the figure
 * as it stands, with nothing added for a printer: mountHole('M2', x, y) is m2.clearance, 2.4 mm.
 * @param {string} thread the screw's thread: 'M2', 'M2.5', 'M3', '4-40'
 * @param {number} x @param {number} y where, in mm, in the board's frame
 * @param {{ fit?: 'clearance' | 'close' | 'loose', d?: number, keepout?: number, set?: object, sets?: object }} [o]
 *   fit: the clearance hole's fit (default the normal one); d: a hole the board's maker gives instead (a Pico's 2.1 mm),
 *   held to pass the thread; keepout: a radius from the hole's centre the router keeps tracks out of (a screw head's
 *   room); set: the thread's figures as a design reads them (v.m2), used first; sets: a workspace's rule sets by name,
 *   whose set for this thread is read before the kit's (cad binds them for v.pcb.mountHole)
 * @returns {{ x: number, y: number, d: number, keepout?: number, thread: string, fit: string }}
 */
export function mountHole(thread, x, y, o = {}) {
  const what = 'mountHole',
    example = "mountHole('M2', 10, 5) or mountHole('M2', 10, 5, { fit: 'close' })";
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
/**
 * The old name of mountHole, kept for one release (#490): @rulecad/motors' mount cuts a motor's mount into a part,
 * and means another thing, so this one is mountHole.
 * @deprecated use mountHole
 * @type {typeof mountHole}
 */
export const mount = mountHole;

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

/**
 * A Raspberry Pi Pico on header pins, USB at the back (+y): pins 1 to 20 down its left edge, 21 to 40 up its right
 */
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
/**
 * Where a Pico's pin is, from its centre: pins 1 to 20 down its left edge, 21 to 40 up its right.
 */
export const picoPin = (n, p) => {
  const left = n <= 20,
    i = left ? n - 1 : 40 - n;
  return { x: ((left ? -1 : 1) * p.pin_rows) / 2, y: (19 / 2 - i) * p.pin_pitch };
};
/**
 * The Pico's GPIO pins down one edge: [{ pin, gpio }]
 */
export const picoGpio = (side) =>
  Object.entries(loadRuleSet('pico').rules[`gpio_${side}`].pins).map(([pin, gpio]) => ({ pin: Number(pin), gpio }));

// ---------- any board ----------
// Parts for any board, not only keyboards. Each returns a part as circuit.mjs describes it: put them in board.parts, join
// their pins with board.nets, and set board.autoroute. o (all optional): { rotation: 0 | 90 | 180 | 270, layer,
// mpn, labels: { pin1: 'GND', ... }, sch: { x, y }, model: { boxes: [{ min, max }] } (its 3D body in its own frame, z up
// from the board's face, mm) }. Pin labels name the pins in nets ('U1.GND') and on the schematic.
export const chip = (name, x, y, o, more) => ({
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
/**
 * A DO-35 axial diode (a 1N4148: d, the do35 rules) lying flat between its two leads, bent down 0.3 in apart: cathode
 * on the left (a square pad, and the band on its body), anode on the right, turned by rotation. Its 3D model is the
 * body and the leads, through the board (thickness) and trimmed below it
 */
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

/**
 * A single-row 0.1 in strip's 3D model, for header() parts (its pins along the part's y, as header() lays them): kind
 * 'socket', a female socket's body (height tall) on the board; 'pins', a male header's spacer on the board and its
 * pins above it (pin_above past the spacer) and through it
 */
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
