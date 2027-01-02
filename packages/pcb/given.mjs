// What the board functions are handed, checked before it is read (issue #1002): the shape of each argument (a circuit
// read from KiCad, a board's Circuit JSON, a rule set's figures, options), written once, and given(), which refuses the
// first value in an argument that is not what is read there, by its own name (circuit.parts[2].pads[0].x). Everything
// pcb refuses goes through @rulecad/fea's refuse(), so it carries a code, the field and the value.
import { refuse } from '@rulecad/fea';
import { isNum, shown } from '@rulecad/fixings/internal';
export { refuse, isNum, shown };

/** What an error says, whatever was thrown. @param {unknown} e @returns {string} */
export const reason = (e) => String(e?.message ?? e);

/**
 * A value whole in a message, as pcb's older messages show it (shown cuts a long one short): NaN and Infinity as
 * themselves, where JSON writes them null, and nothing as nothing.
 * @param {unknown} v @returns {string}
 */
export const whole = (v) => {
  if (v === undefined) return 'nothing';
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  try {
    return JSON.stringify(v) ?? String(v);
  } catch {
    return shown(v); // (a loop of objects can't be JSON)
  }
};

/**
 * What a value must be, for given(): `is`, in words, and `ok`, whether it is; or an object's fields, or what every
 * item of a list, or every value of a map, must be.
 * @typedef {{ is: string, ok: (v: any) => boolean, fields?: Record<string, Shape> | ((v: any) => Record<string, Shape>), items?: Shape, least?: number }} Shape
 */

const isObject = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
/** @type {Shape} */
export const num = { is: 'a number', ok: isNum };
/** @type {Shape} */
export const above0 = { is: 'a number above 0', ok: (v) => isNum(v) && v > 0 };
/** @type {Shape} */
export const from0 = { is: 'a number, 0 or more', ok: (v) => isNum(v) && v >= 0 };
/** @type {Shape} */
export const count = { is: 'a whole number above 0', ok: (v) => Number.isInteger(v) && v > 0 };
/** @type {Shape} */
export const word = { is: 'a word', ok: (v) => typeof v === 'string' && v !== '' };
/** @type {Shape} */
export const text = { is: 'text', ok: (v) => typeof v === 'string' };
/** @type {Shape} */
export const named = { is: 'a name', ok: (v) => (typeof v === 'string' && v !== '') || isNum(v) };
/** @type {Shape} */
export const func = { is: 'a function', ok: (v) => typeof v === 'function' };
/** @param {Record<string, Shape>} fields @param {string} [is] @returns {Shape} */
export const object = (fields = {}, is = 'an object') => ({ is, ok: isObject, fields });
/** @param {Shape} items @param {string} [is] @param {number} [least] the fewest it holds @returns {Shape} */
export const listOf = (items, is = 'a list', least = 0) => ({
  is,
  ok: (v) => Array.isArray(v) && v.length >= least,
  items,
});
/** An object of anything by name, each value of one shape. @param {Shape} items @param {string} [is] @returns {Shape} */
export const mapOf = (items, is = 'an object') => ({ is, ok: isObject, items });
/** One of these words. @param {...string} words @returns {Shape} */
export const oneOf = (...words) => ({ is: words.map((w) => `'${w}'`).join(' or '), ok: (v) => words.includes(v) });
/** The same, or left out, as an option with a default is: null is no value for one. @param {Shape} shape @returns {Shape} */
export const leftOut = (shape) => ({ ...shape, ok: (v) => v === undefined || shape.ok(v) });
/** The same, or nothing at all (null or left out). @param {Shape} shape @returns {Shape} */
export const maybe = (shape) => ({ ...shape, ok: (v) => v == null || shape.ok(v) });

/** A pair of numbers, [x, y]. @type {Shape} */
export const pair = { is: 'a pair of numbers, [x, y]', ok: (v) => Array.isArray(v) && isNum(v[0]) && isNum(v[1]) };
/** Three numbers, [x, y, z]. @type {Shape} */
export const triple = {
  is: 'three numbers, [x, y, z]',
  ok: (v) => Array.isArray(v) && v.length === 3 && v.every(isNum),
};
/** A point, { x, y }. @type {Shape} */
export const point = object({ x: num, y: num }, 'a point, { x, y }');
/** @param {unknown} v @returns {boolean} */
export const isPoint = (v) => isObject(v) && isNum(v.x) && isNum(v.y);
/** A point, or a list of them. @type {Shape} */
export const pointOrPoints = { is: 'a point, { x, y }, or a list of them', ok: (v) => [v].flat().every(isPoint) };

// The first value that is not what is read there: { field, is, got }, or nothing
function wrong(field, v, shape) {
  if (!shape.ok(v)) return { field, is: shape.is, got: v };
  if (v == null) return null;
  const fields = typeof shape.fields === 'function' ? shape.fields(v) : (shape.fields ?? {});
  for (const [k, s] of Object.entries(fields)) {
    const bad = wrong(`${field}.${k}`, v[k], s);
    if (bad) return bad;
  }
  if (!shape.items) return null;
  if (Array.isArray(v))
    for (let i = 0; i < v.length; i++) {
      const bad = wrong(`${field}[${i}]`, v[i], shape.items);
      if (bad) return bad;
    }
  else
    for (const k of Object.keys(v)) {
      const bad = wrong(`${field}.${k}`, v[k], shape.items);
      if (bad) return bad;
    }
  return null;
}
/**
 * Refuses an argument, or a value inside it, that is not what the function reads there. (It looks first and refuses
 * after, however deep the value was: a stack keeps ten calls, and the design's own line is to be among them)
 * @template T
 * @param {string} what the function, or what the message starts with
 * @param {string} field the argument's name @param {T} v what it was given @param {Shape} shape
 * @returns {T} v
 */
export function given(what, field, v, shape) {
  const bad = wrong(field, v, shape);
  if (bad)
    refuse('pcb.input', `${what}: ${bad.field} is ${bad.is} (got ${shown(bad.got)})`, {
      field: bad.field,
      got: bad.got,
    });
  return v;
}
/**
 * A rule set's figures as a function reads them: each named one a number.
 * @template T @param {string} what @param {string} field @param {T} v the rule set's values
 * @param {string} names in one string @returns {T} v
 */
export const figures = (what, field, v, names) =>
  given(what, field, v, object(Object.fromEntries(names.split(' ').map((n) => [n, num])), "a rule set's figures"));
/**
 * Options: an object, or left out.
 * @template T @param {string} what @param {T} o @param {Record<string, Shape>} [fields] @returns {T} o
 */
export const optionsGiven = (what, o, fields = {}) => given(what, 'o', o, object(fields, 'an object of options'));

// ---------- the shapes the functions share ----------

const BOX = object({ min: triple, max: triple }, 'a box, { min, max }');
/** A box on a part, as a footprint's data gives one, its middle (x, y) the part's own where it isn't given. @type {Shape} */
export const ROOM = object({ w: num, h: num, x: maybe(num), y: maybe(num) }, 'a size, { w, h }');
/** A part's 3D model, as pinHeaders and stripModel give one. @type {Shape} */
export const MODEL = object(
  {
    boxes: maybe(listOf(BOX)),
    box: maybe(BOX),
    scale: maybe(triple),
    rotate: maybe(triple),
    offset: maybe(triple),
    turn: maybe(num),
  },
  "a part's 3D model",
);

// (d is held where the function reads it: a rule set cad clone wrote before may hold an unplated slot with none)
const HOLE = (reads) =>
  object({ x: num, y: num, slot: maybe(pair), turn: maybe(num), ...(reads ? { d: num } : {}) }, 'a hole, { x, y, d }');
const PINS = listOf(word, "a list of pins (['U1.3', 'C4.1'])");
const TRACK = object({ a: point, b: point, width: num, layer: word }, 'a track');
const VIA = object({ x: num, y: num, pad: num, hole: num }, 'a via');
const POINTS = listOf(point, 'a list of points');
// These fields, each needed where it is one of the names given and may be left out where it is not
const needing = (fields, names) => {
  const needed = names.split(' ');
  return Object.fromEntries(Object.entries(fields).map(([k, s]) => [k, needed.includes(k) ? s : maybe(s)]));
};
/** A source's copper kept with a moved block (moveGroup's). @param {string} [names] what it must hold @returns {Shape} */
export const keptWith = (names = 'tracks vias islands') =>
  object(
    needing(
      {
        tracks: listOf(TRACK, 'a list of tracks'),
        vias: listOf(VIA, 'a list of vias'),
        islands: listOf(object({ id: maybe(named), pins: PINS })),
        stubs: listOf(object({ id: maybe(named), pin: word, end: point })),
      },
      names,
    ),
    "the source's own copper, { tracks, vias, islands, stubs }",
  );
/** A source's own tracks and vias, as fromKicadPcb gives them. @type {Shape} */
export const ROUTING = object(
  { tracks: listOf(TRACK, 'a list of tracks'), vias: listOf(VIA, 'a list of vias') },
  "the source's own { tracks, vias }",
);
/** Placement rules, as learnPlacement gives them. @type {Shape} */
export const PLACEMENT = listOf(
  object({ part: named, anchor: named, pin: named, net: maybe(text), source: num, max: num }, 'a placement rule'),
  'a list of placement rules, as learnPlacement gives them',
);
/**
 * A circuit, as fromKicadPcb reads one: each value held to its kind where it is given, and given where the function
 * reads it. part, pad and all: what the function reads of each part, of each pad and of the circuit itself, by name.
 * @param {{ part?: string, pad?: string | ((pad: any) => string), all?: string, kept?: string, drills?: boolean }} reads
 *   drills: whether it reads the size of the unplated holes
 * @returns {Shape}
 */
export function circuitWith({ part = '', pad = '', all = '', kept, drills = false }) {
  const pads = {
    pin: named,
    x: num,
    y: num,
    w: num,
    h: num,
    angle: num,
    net: text,
    hole: num,
    corner: num,
    hole_offset: pair,
    hole_size: pair,
    joins: PINS,
  };
  const padShape = { ...object({}, 'a pad'), fields: (q) => needing(pads, typeof pad === 'string' ? pad : pad(q)) };
  const parts = {
    ref: { is: 'a name', ok: (v) => typeof v === 'string' || isNum(v) },
    x: num,
    y: num,
    rotation: num,
    pads: listOf(padShape, 'a list of pads'),
    holes: listOf(HOLE(drills)),
    model: object({}, 'a model'),
    courtyard: ROOM,
  };
  const fields = {
    parts: listOf(object(needing(parts, `${part} pads`), "a circuit's part"), "a list of the circuit's parts"),
    nets: mapOf(PINS, 'the nets by name, { GND: [pins] }'),
    planes: mapOf(listOf(word), 'the planes by net, { GND: [layers] }'),
    outline: POINTS,
    cutouts: listOf(POINTS),
    holes: listOf(HOLE(drills)),
    notes: listOf(word, 'a list of notes, in words'),
    placement: PLACEMENT,
    routing: object({
      tracks: maybe(listOf(object({ a: point, b: point, width: num, layer: maybe(word) }, 'a track'))),
      vias: maybe(listOf(VIA, 'a list of vias')),
    }),
    kept: keptWith(kept),
    added: listOf(object({ pin: word, net: word, joins: maybe(PINS) })),
    source: object({ via: maybe(object({ pad: num, hole: num })), clearance: maybe(num) }),
    models: mapOf(object({}, 'a model')),
    layers: num,
  };
  return object(needing(fields, all), 'a circuit, as fromKicadPcb reads one');
}

// A point of a routed track: on a layer, as wide as the track is there, or where a via takes it to another
/** @type {Shape} */
const STEP = {
  ...object({}, "a track's point, { route_type, x, y, width, layer }"),
  fields: (q) => ({
    x: num,
    y: num,
    route_type: oneOf('wire', 'via'),
    ...(q.route_type === 'wire' ? { width: above0, layer: word } : {}),
  }),
};
/** What a route function gives back: each connection's track, its points in turn, and its vias. @type {Shape} */
export const ROUTED = object(
  {
    traces: listOf(
      object(
        {
          route: listOf(STEP, 'a list of points'),
          source_trace_id: maybe(named),
          vias: listOf(
            object({ x: num, y: num, hole_diameter: above0, outer_diameter: above0 }, 'a via'),
            'a list of vias',
          ),
        },
        'a track, { route, source_trace_id, vias }',
      ),
      'a list of tracks',
    ),
  },
  'an object, { traces }',
);

// The elements of a board's Circuit JSON that pcb reads, each by its type, with what it reads of them. (A hole or a pad
// with no size, or one that is NaN, is not refused: the checks find it, and say so)
const real = { is: 'a number', ok: (v) => typeof v === 'number' },
  at = object({ x: real, y: real }, 'a point, { x, y }'),
  SIZE = maybe(real),
  // (a pad's first hint is its number, and it may have none)
  HINTS = maybe(listOf(maybe({ is: 'a word', ok: (v) => typeof v === 'string' || isNum(v) }))),
  ANY = {};
const DRILLED = {
  x: real,
  y: real,
  hole_diameter: SIZE,
  hole_width: SIZE,
  hole_height: SIZE,
  hole_offset_x: SIZE,
  hole_offset_y: SIZE,
  hole_ccw_rotation: SIZE,
  rect_ccw_rotation: SIZE,
  outer_diameter: SIZE,
};
const RING = object({ vertices: listOf(at, 'a list of points', 1) }, 'a ring, { vertices }');
/** A plane's copper as render pours it. @type {Shape} */
export const POUR = object(
  {
    brep_shape: object(
      { outer_ring: RING, inner_rings: listOf(RING) },
      "a plane's copper, { outer_ring, inner_rings }",
    ),
  },
  "a plane's copper",
);
// (a part's model, and where render puts it)
const PLACED_MODEL = { ...MODEL, fields: { ...MODEL.fields, x: SIZE, y: SIZE, rotation: SIZE } };
const ELEMENTS = {
  pcb_board: { center: at, width: real, height: real, outline: maybe(listOf(at, 'a list of points', 3)) },
  pcb_component: {
    center: at,
    width: real,
    height: real,
    rulecad_body: maybe(object({ center: at, width: real, height: real })),
  },
  pcb_hole: DRILLED,
  pcb_via: DRILLED,
  pcb_plated_hole: { ...DRILLED, port_hints: HINTS },
  pcb_trace: { route: listOf(at, 'a list of points', 1) },
  // (an id that is NaN is equal to nothing, itself among it: the nets' union would look for it for ever)
  source_component: {
    name: maybe(named),
    internally_connected_source_port_ids: maybe(listOf(listOf(word), 'a list of the ports joined inside the part')),
  },
  source_port: { source_port_id: maybe(named), name: maybe(named), port_hints: HINTS },
  source_trace: {
    source_trace_id: maybe(named),
    connected_source_port_ids: maybe(listOf(word)),
    connected_source_net_ids: maybe(listOf(word)),
  },
  source_net: { name: maybe(named) },
  cad_component: { rulecad_model: maybe(PLACED_MODEL) },
};
// (a pad's copper: a polygon by its points, a circle by its radius, any other by its sides)
const smtpad = (e) =>
  e.shape === 'polygon'
    ? { points: listOf(at, 'a list of points', 3), port_hints: HINTS }
    : {
        x: real,
        y: real,
        ...(e.shape === 'circle' ? { radius: real } : { width: real, height: real }),
        port_hints: HINTS,
      };
/**
 * Refuses what is not a board's Circuit JSON (render's): a list of elements, a pcb_board among them where the function
 * reads one (board: false where it does not), each element with what pcb reads of its type.
 * @param {string} what @param {object[]} json @param {{ board?: boolean, field?: string }} [o] @returns {object[]} json
 */
export function circuitGiven(what, json, { board = true, field = 'json' } = {}) {
  given(
    what,
    field,
    json,
    listOf(object({ type: word }, 'an element, { type, ... }'), "a board's Circuit JSON, a list"),
  );
  if (board && !json.some((e) => e.type === 'pcb_board'))
    refuse('pcb.input', `${what}: ${field} is a board's Circuit JSON, and this has no pcb_board in it`, {
      field,
      got: json,
    });
  json.forEach((e, i) => {
    const fields = e.type === 'pcb_smtpad' ? smtpad(e) : (ELEMENTS[e.type] ?? ANY);
    given(what, `${field}[${i}]`, e, object(fields));
  });
  return json;
}
/** A clone's source, { circuit, arranged }, or nothing. @template T @param {string} what @param {T} source @returns {T} */
export const sourceGiven = (what, source) => given(what, 'source', source, maybe(SOURCE));
// (its parts are read where it has an outline to hold them against)
const SOURCE = object(
  {
    circuit: maybe({
      ...object({}, 'a circuit, as fromKicadPcb reads one'),
      fields: (c) =>
        (c.outline ? circuitWith({ part: 'x y rotation', pad: 'x y', all: 'parts' }) : circuitWith({})).fields,
    }),
    arranged: maybe(object({ kept: maybe(keptWith('vias')) })),
  },
  "a clone's source, { circuit, arranged }",
);
