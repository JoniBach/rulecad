// Operations on a beam: what is done to a length of a profile once it is cut, each placed by an address on the beam
// and dimensioned from end a. Each is a line on the beam's cut-and-drill sheet and a cut in its solid: a square cut and
// a mitre at an end, a thread tapped in an end bore, holes across it (an access hole for a key, a drilled hole, a seat
// for a head), a milled pocket, a notch in a slot's lips, and deburring. Anything named by a thread takes its sizes
// from @rulecad/fixings (a hole's diameter, a head's seat, the thread to engage in the alloy), drawn as a machine cuts
// it: no hole compensation and no teardrops, which are for printing.
//
// The beam's frame is beam.mjs's: end a at z = 0, end b at z = length, the section in x and y. Units: mm, degrees.
import jscad from '@jscad/modeling';
import { fixingModel, holeModel, counterboreModel, engagement, HEAD_KEYS } from '@rulecad/fixings';
import { pointWhere, pointSegmentDistance } from '@rulecad/fea/geom';
import { outline } from './profile.mjs';
import {
  isNum,
  shown,
  mm2 as mm,
  r3,
  OUT,
  classOfStock,
  passOn,
  reason,
  rethrowUnloaded,
} from '@rulecad/fixings/internal';
import { refuse } from '@rulecad/fea';
/**
 * @typedef {import('./profile.mjs').Solid} Solid a JSCAD solid (geom3)
 */

const { cylinder, cuboid, polygon, roundedRectangle } = jscad.primitives,
  { extrudeLinear } = jscad.extrusions;
const { transform, rotateX, translate } = jscad.transforms,
  { union } = jscad.booleans,
  { geom2 } = jscad.geometries;
const SEGMENTS = 32;
const FACES = ['top', 'bottom', 'front', 'back'];
const CHECKED = '2026-11-15';

/**
 * The operations a beam takes, each with the keys it takes besides op and at. at is an address on the beam: an end
 * (a, b), an end's bore (a.1), or a face's place with a distance from end a (top@120, top@-20 from end b, top@50%).
 * work does it to the op being made: its sizes, its line on the sheet, its findings and what it cuts (OpWork), so a new
 * operation is one entry here, and an op not here is refused.
 * @typedef {(o: object, op: object, c: object) => void} OpWork
 * @type {Readonly<Record<string, { what: string, at: 'end' | 'bore' | 'face', keys: string[], work: OpWork }>>}
 */
export const OPS = Object.freeze({
  cut: { what: 'a square cut to length', at: 'end', keys: [], work: (o, op) => (op.line = `cut end ${op.end} square`) },
  mitre: {
    what: 'an end cut at an angle, about a named face',
    at: 'end',
    keys: ['angle', 'about', 'long'],
    work: mitreOp,
  },
  tap: { what: 'a thread cut in an end bore', at: 'bore', keys: ['thread', 'depth'], work: tapOp },
  access: {
    what: 'a hole across the beam, in line with a slot, for a key',
    at: 'face',
    keys: ['thread', 'head', 'diameter', 'depth', 'through', 'cross'],
    work: holeOp,
  },
  drill: {
    what: 'a hole through one wall or right through, plain or tapped',
    at: 'face',
    keys: ['thread', 'kind', 'diameter', 'depth', 'through', 'cross'],
    work: holeOp,
  },
  counterbore: {
    what: "a seat for a head in a face, with the screw's hole through the wall",
    at: 'face',
    keys: ['thread', 'head', 'diameter', 'depth', 'cross'],
    work: holeOp,
  },
  pocket: {
    what: 'a milled pocket by outline',
    at: 'face',
    keys: ['size', 'outline', 'radius', 'depth'],
    work: pocketOp,
  },
  notch: {
    what: "part of a slot's lips cut away, to load a nut mid-span",
    at: 'face',
    keys: ['length'],
    work: notchOp,
  },
  deburr: {
    what: 'named so the sheet asks for it',
    at: 'end',
    keys: [],
    work: (o, op) => (op.line = `deburr end ${op.end}`),
  },
});
const DRILL_KINDS = ['clearance', 'close', 'loose', 'tap'];

/**
 * The rules operations are checked and sized by, each with what it rests on.
 * @type {Record<string, { value: number, unit: string, rule: string, kind: string, source: string, checked: string }>}
 */
export const OP_DEFAULTS = {
  edge: {
    value: 1,
    unit: 'diameters',
    rule: 'How near an end a hole across the beam may come: its centre at least one diameter from the end, so the metal between its edge and the end is at least half a diameter. A workshop rule of thumb for a hole near an edge in thin metal, not taken from a standard here: a hole nearer may tear out or burst the end under load',
    kind: 'estimate',
    source: 'workshop practice, not checked against a standard',
    checked: CHECKED,
  },
  seat: {
    value: 0.75,
    unit: 'mm',
    rule: 'Room each side of a head in a machined counterbore. DIN 974-1 sets counterbore diameters for socket head screws; this figure is read as about what it gives for M5 (a 10 mm seat round an 8.5 mm head), and was not checked against the standard here',
    kind: 'estimate',
    source: 'DIN 974-1 (not checked here)',
    checked: CHECKED,
  },
  key: {
    value: 0.5,
    unit: 'mm',
    rule: "Room across an access hole round a hex key's corners, where no clearance figure of the thread will do: the hole is the smallest of the thread's clearance holes wider than the key across its corners (head_key / cos 30°) and no wider than the slot it is drilled in, else the corners and this, up to the next tenth of a millimetre",
    kind: 'estimate',
    source: 'a working allowance, not a standard',
    checked: CHECKED,
  },
  radius: {
    value: 1.5,
    unit: 'mm',
    rule: "The corner radius of a milled pocket where none is given: a 3 mm end mill's, a small cutter a workshop commonly has. A milled pocket's inside corners are never sharper than its cutter",
    kind: 'estimate',
    source: 'workshop practice, not checked against a standard',
    checked: CHECKED,
  },
};

// How a machine sizes a hole: the thread's figure as drawn, with no printer's compensation
const MACHINED = { name: 'machining', hole_comp: 0, fit: OP_DEFAULTS.seat.value, layer: 0.01, chamfer: 0 };

// A frame as a 4x4 matrix (JSCAD's, by columns): x along ref, z along axis, from origin
function frameOf({ origin, axis, ref }) {
  const y = [
    axis[1] * ref[2] - axis[2] * ref[1],
    axis[2] * ref[0] - axis[0] * ref[2],
    axis[0] * ref[1] - axis[1] * ref[0],
  ];
  return [...ref, 0, ...y, 0, ...axis, 0, ...origin, 1];
}
// Where a line across the section (from p, along d) is in metal: the spans [t0, t1] along it, from the outline's loops
function spans(loops, p, d) {
  const ts = [];
  for (const loop of loops)
    for (let i = 0; i < loop.length; i++) {
      const q0 = loop[i],
        q1 = loop[(i + 1) % loop.length];
      const s0 = d[0] * (q0[1] - p[1]) - d[1] * (q0[0] - p[0]),
        s1 = d[0] * (q1[1] - p[1]) - d[1] * (q1[0] - p[0]);
      if (s0 > 0 === s1 > 0) continue;
      const k = s0 / (s0 - s1),
        x = q0[0] + k * (q1[0] - q0[0]),
        y = q0[1] + k * (q1[1] - q0[1]);
      ts.push((x - p[0]) * d[0] + (y - p[1]) * d[1]);
    }
  ts.sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i + 1 < ts.length; i += 2) out.push([ts[i], ts[i + 1]]);
  return out;
}

// ---- opsOf's stages: each op read, then what the ops do to each other ----

// An op read from the list: its entry in OPS and its name for messages, refused where it is no op or takes no such key
function specOf(w, o) {
  if (!o || typeof o !== 'object' || Array.isArray(o))
    refuse('frames.input', `${w} is an operation, { op, at } (got ${shown(o)})`, { field: 'options', got: o });
  const spec = typeof o.op === 'string' && Object.hasOwn(OPS, o.op) ? OPS[o.op] : null;
  if (!spec)
    refuse('frames.name', `${w}: no operation ${shown(o.op)}: there are ${Object.keys(OPS).join(', ')}`, {
      field: 'name',
    });
  const ow = `${w} (${o.op})`;
  for (const k of Object.keys(o))
    if (!['op', 'at', ...spec.keys].includes(k))
      refuse(
        'frames.input',
        `${ow}: no "${k}": ${o.op} takes at${spec.keys.length ? `, ${spec.keys.join(', ')}` : ''}`,
        {
          field: k,
        },
      );
  return { spec, ow };
}

// What an op's address may be, by where it works (OPS' at)
const ADDRESSES = {
  face: 'a face with a distance, top@120, top@-20 or top@50%',
  bore: 'an end (a, b) or one of its bores (a.1)',
  end: 'an end, a or b',
};
// An op's address: at, and the end it is on (null on a face), refused where the op does not work there
function addressOf(ow, spec, o) {
  if (typeof o.at !== 'string')
    refuse('frames.input', `${ow}: at is an address on the beam: ${ADDRESSES[spec.at]} (got ${shown(o.at)})`, {
      field: 'at',
      got: o.at,
    });
  const at = o.at.trim(),
    end = /^[ab](\.|$)/.test(at) ? at[0] : null;
  if (spec.at === 'face' && end)
    refuse(
      'frames.input',
      `${ow}: ${o.op} is on a face, not an end: at is a face's place with a distance (top@120), and ${at} is an end`,
      { field: 'sizes' },
    );
  if (spec.at === 'end' && !/^[ab]$/.test(at))
    refuse('frames.input', `${ow}: ${o.op} is at an end: at is a or b (got ${shown(o.at)})`, {
      field: 'at',
      got: o.at,
    });
  if (spec.at === 'bore' && !end)
    refuse('frames.input', `${ow}: a tap is in an end bore: at is an end (a, b) or a bore (a.1) (got ${shown(o.at)})`, {
      field: 'at',
      got: o.at,
    });
  return { at, end };
}

// A reader of an op's numbers by key: null where one is left out, refused where it is needed or out of range
const numbersOf =
  (ow, o) =>
  (k, { min = 0, open = true, need = false } = {}) => {
    const v = o[k];
    if (v == null) {
      if (need) refuse('frames.input', `${ow}: give ${k}`, { field: 'input' });
      return null;
    }
    if (!isNum(v) || (open ? v <= min : v < min))
      refuse('frames.input', `${ow}: ${k} is a number ${open ? 'above' : 'of at least'} ${min} (got ${shown(v)})`, {
        field: k,
        got: v,
      });
    return v;
  };

// Two ops on one end that cannot both be: a mitre with a square cut, two mitres; a tap at each end that meet
function endClashes(b, out, what, findings) {
  const L = b.length;
  for (const e of ['a', 'b']) {
    const at = out.filter((x) => x.end === e),
      mitres = at.filter((x) => x.op === 'mitre');
    if (mitres.length > 1 || (mitres.length && at.some((x) => x.op === 'cut')))
      refuse('frames.input', `${what}: end ${e} is cut once: one mitre or one square cut`, { field: 'sizes' });
    if (mitres.length && at.some((x) => x.op === 'tap'))
      findings.push({
        level: 'warn',
        code: 'beam.op',
        text:
          `${b.name}: end ${e} is mitred and tapped: a screw in a mitred end bears on a slanted face, so its head or ` +
          'its mate sits on one edge',
        refs: { end: e },
      });
  }
  const deepest = (e) => Math.max(0, ...out.filter((x) => x.op === 'tap' && x.end === e).map((x) => x.depth)),
    taps = { a: deepest('a'), b: deepest('b') };
  if (taps.a && taps.b && taps.a + taps.b > L + 1e-9)
    findings.push({
      level: 'fail',
      code: 'beam.op',
      text:
        `${b.name}: the taps at end a (${mm(taps.a)} mm) and end b (${mm(taps.b)} mm) run into each other in a ` +
        `${mm(L)} mm beam`,
      values: { a: taps.a, b: taps.b, length: L },
    });
}

// The length on each side once ends are mitred: the beam's length is its long side's. Puts each mitre's two lengths
// and its line on the sheet on it
function mitredLengths(b, mitres, what, findings) {
  if (!mitres.length) return;
  const L = b.length,
    [first, second] = mitres,
    short = L - mitres.reduce((s, m) => s + m.cut, 0);
  if (second && first.axis === second.axis && first.long !== second.long)
    refuse(
      'frames.fit',
      `${what}: the mitres at a and b are measured on different sides (${first.long}, ${second.long}): the length is ` +
        'on one side, the long one, so give both the same long',
      { field: 'sizes' },
    );
  if (short <= 1e-9)
    refuse(
      'frames.fit',
      `${what}: mitred so, the short side would be ${mm(short)} mm long: the beam is ${mm(L)} mm on its long side, ` +
        `and the mitres take ${mitres.map((m) => mm(m.cut)).join(' and ')} mm off the other`,
      { field: 'sizes' },
    );
  for (const m of mitres) {
    m.length = L;
    m.shortLength = r3(second && first.axis !== second.axis ? L - m.cut : short);
    m.line =
      `mitre end ${m.end} ${mm(m.angle)}° about ${m.about}: the ${m.long} is the long side, ${mm(L)} mm (the ` +
      `length); the ${m.short} is ${mm(m.shortLength)} mm`;
  }
  findings.push({
    level: 'info',
    code: 'beam.op',
    text:
      `${b.name}: its ${mm(L)} mm is measured on the long side, ${first.long}; mitred, the ${first.short} is ` +
      `${mm(first.shortLength)} mm`,
    values: { long: L, short: first.shortLength },
  });
}

// What a hole near an end tap does to the thread, once both are known: one that crosses it fails
function holesInTaps(b, out, findings) {
  const taps = out.filter((x) => x.op === 'tap');
  for (const [i, x] of out.entries())
    if (x.diameter != null && x.face) for (const t of taps) holeInTap(b, i, x, t, findings);
}
function holeInTap(b, i, x, t, findings) {
  const L = b.length,
    zs = t.end === 'a' ? [0, t.depth] : [L - t.depth, L],
    R = (x.seat?.diameter ?? x.diameter) / 2;
  if (x.distance + R <= zs[0] + 1e-9 || x.distance - R >= zs[1] - 1e-9) return;
  const pl = b.places.find((q) => q.name === x.place);
  for (const bn of t.bores) {
    const bo = b.bores.find((q) => q.name === bn),
      off = Math.abs(pl.normal[0] * (bo.at[1] - pl.at[1]) - pl.normal[1] * (bo.at[0] - pl.at[0]));
    const reach = (bo.at[0] - pl.at[0]) * -pl.normal[0] + (bo.at[1] - pl.at[1]) * -pl.normal[1];
    if (off < R + t.major / 2 && reach - t.major / 2 < x.depth)
      findings.push({
        level: 'fail',
        code: 'beam.op',
        text:
          `${b.name}: the ${x.op} at ${x.at} (Ø${mm(2 * R)} mm, ${mm(x.distance)} mm from end a) crosses the ` +
          `${t.thread} thread tapped ${mm(t.depth)} mm into ${bn}: move it past ` +
          `${mm(t.end === 'a' ? t.depth + R : L - t.depth - R)} mm, or tap shallower`,
        values: { distance: x.distance, depth: t.depth },
        refs: { op: i, at: x.at, tap: t.at },
      });
  }
}

/**
 * A beam's operations, each checked and worked out: where it is (its distance from end a, its frame), its sizes (from
 * @rulecad/fixings where a thread names it), its line on the sheet, and what to know about it. Bad input is refused
 * by name.
 * @param {object} b a beam's model, before its ops (beamModel calls this)
 * @param {object[]} list the operations: { op, at, ... } as OPS lists
 * @param {(b: object, address: string) => object} anchorOf beamAnchor
 * @returns {{ ops: object[], findings: object[] }}
 */
export function opsOf(b, list, anchorOf, { printed = false } = {}) {
  const what = `${b.name}: ops`,
    out = [],
    findings = [],
    p = b.profile,
    L = b.length,
    // (printed: the printer's holes, @rulecad/fixings' X1C, compensated as a printed hole comes out small)
    MADE = printed ? undefined : MACHINED;
  if (!Array.isArray(list))
    refuse('frames.input', `${what} is a list of operations, [{ op: 'tap', at: 'a' }] (got ${shown(list)})`, {
      field: 'ops',
      got: list,
    });
  if (list.length && p.family === 'printed' && !printed)
    refuse(
      'frames.kind',
      `${what}: ${p.name} is a printed profile: a beam of it is printed ({ printed: true }), and its operations are ` +
        'features of the print',
      { field: 'sizes' },
    );
  const loops = outline(p).loops,
    cls = classOfStock(b.material);
  // what each hole, pocket and notch takes out, in its face's frame, for the checks once every op is known:
  // [index, op, shape]
  const cuts = [];
  list.forEach((o, i) => {
    const { spec, ow } = specOf(`${what}[${i}]`, o),
      { at, end } = addressOf(ow, spec, o),
      num = numbersOf(ow, o);
    const op = { op: o.op, at, end, face: null, place: null, distance: end === 'a' ? 0 : end === 'b' ? L : null };
    if (end) op.anchor = anchorOf(b, end);
    // what the op's work reads: the beam, the op's place in the list and its name for messages, and what it adds to
    const c = { b, p, L, i, at, end, ow, num, MADE, cls, findings, cuts };
    if (spec.at === 'face') Object.assign(c, onFace(b, op, anchorOf, loops));
    spec.work(o, op, c);
    out.push(op);
  });
  const mitres = out.filter((x) => x.op === 'mitre');
  endClashes(b, out, what, findings);
  mitredLengths(b, mitres, what, findings);
  // each hole, pocket and notch against the ends as they are cut (a mitre's slant included), and against each other
  for (const [i, op, shape] of cuts) nearEnd(b, op, i, findings, shape, endPlanes(b, mitres));
  crossings(b, cuts, findings);
  meetings(b, cuts, loops, findings);
  holesInTaps(b, out, findings);
  return { ops: out, findings };
}

// ---- each operation's work (OPS[op].work): c is what opsOf hands it, and onFace's place for an op on a face ----

// An end cut at an angle, about a named face
function mitreOp(o, op, { ow, num, p }) {
  const angle = num('angle', { need: true });
  if (!(angle < 90))
    refuse('frames.input', `${ow}: angle is from square, above 0 and under 90 degrees (got ${shown(angle)})`, {
      field: 'angle',
      got: angle,
    });
  if (!FACES.includes(o.about))
    refuse(
      'frames.input',
      `${ow}: about names the face the angle is seen on: ${FACES.join(', ')} (got ${shown(o.about)})`,
      { field: 'about', got: o.about },
    );
  const across = ['top', 'bottom'].includes(o.about) ? ['front', 'back'] : ['bottom', 'top'],
    long = o.long ?? across[1];
  if (!across.includes(long))
    refuse(
      'frames.input',
      `${ow}: long is the side the length is measured on, square to ${o.about}: ${across.join(' or ')} (got ${shown(o.long)})`,
      { field: 'long', got: o.long },
    );
  const k = across[0] === 'front' ? 0 : 1,
    wide = k === 0 ? p.width : p.height,
    sign = long === across[1] ? 1 : -1;
  Object.assign(op, {
    angle,
    about: o.about,
    long,
    short: across.find((f) => f !== long),
    axis: k,
    sign,
    wide,
    cut: r3(wide * Math.tan((angle * Math.PI) / 180)),
  });
}

// A thread tapped in an end's bores
function tapOp(o, op, { p, b, L, i, at, end, ow, num, MADE, cls, findings }) {
  if (!p.bores.length)
    refuse(
      'frames.fit',
      `${ow}: ${p.name} has no bore in its ends to tap (no bore_diameter): a tap is cut in an end bore, so this profile takes none. Fasten into a slot, or drill and tap across it`,
      { field: 'sizes' },
    );
  // (a whole end's tap goes in the bores made for a thread, where it has any: MISUMI's 3030 taps its M8 centre bore,
  // not its four 4.2 mm corner holes; with none named, in every bore of the end)
  const inEnd = b.bores.filter((x) => x.end === end),
    threaded = inEnd.filter((x) => x.thread);
  const which = at.length > 1 ? b.bores.filter((x) => x.name === at) : threaded.length ? threaded : inEnd;
  if (!which.length)
    refuse('frames.name', `${ow}: ${b.name} has no bore ${at}: it has ${b.bores.map((x) => x.name).join(', ')}`, {
      field: 'name',
    });
  const thread = o.thread ?? which[0].thread;
  if (thread == null)
    refuse('frames.rule', `${ow}: ${p.name}'s bores name no thread (bore_thread): give one, { thread: 'M5' }`, {
      field: 'sizes',
    });
  if (typeof thread !== 'string')
    refuse('frames.input', `${ow}: thread is a thread's name, such as M5 (got ${shown(thread)})`, {
      field: 'thread',
      got: thread,
    });
  let h;
  try {
    h = holeModel(thread, { kind: 'tap', material: cls, printer: MADE, lead: 0 });
  } catch (e) {
    rethrowUnloaded(e);
    passOn(e, `${ow}: ${reason(e, 'hole')}`);
  }
  const fig = fixFigures(thread);
  const depth = num('depth') ?? h.depth,
    bore = which[0].diameter;
  if (bore >= fig.major - 1e-9)
    refuse(
      'frames.fit',
      `${ow}: ${p.name}'s bore is Ø${mm(bore)} mm, as wide as an ${thread} thread (Ø${mm(fig.major)}): no thread can be cut in it. Give a smaller thread, or leave the end cut`,
      { field: 'sizes' },
    );
  Object.assign(op, {
    thread,
    bores: which.map((x) => x.name),
    depth,
    tapDrill: h.diameter,
    major: fig.major,
    pitch: fig.pitch,
    bore,
  });
  op.line = `tap ${thread} in ${which.length > 1 ? `end ${end}'s bores ${op.bores.join(', ')}` : `bore ${op.bores[0]}`}, ${mm(depth)} mm deep (tap drill Ø${mm(h.diameter)} mm; the bore is Ø${mm(bore)})`;
  if (bore < h.diameter - 0.05) op.line += `: drill to Ø${mm(h.diameter)} first`;
  const e = engagement(thread, { depth: Math.min(depth, L), material: cls });
  op.engagement = { depth: e.depth, need: e.need, enough: e.enough, class: e.class };
  for (const f of e.findings)
    if (f.level !== 'pass')
      findings.push({ ...f, text: `${b.name}: the tap at ${at}: ${f.text}`, refs: { ...f.refs, op: i, at } });
  if (depth > L + 1e-9)
    findings.push({
      level: 'fail',
      code: 'beam.op',
      text: `${b.name}: the ${thread} tap at ${at} is ${mm(depth)} mm deep, deeper than the bore, which runs the beam's ${mm(L)} mm: tap it shallower, or through`,
      values: { depth, length: L },
      refs: { op: i, at },
    });
}

// Where an op on a face is: its place and distance, the walls on its line, and the section from there
function onFace(b, op, anchorOf, loops) {
  const at = op.at,
    L = b.length;
  const a = anchorOf(b, at),
    place = b.places.find((x) => x.name === a.name || (`${x.face}` === a.name && x.name.endsWith('.1')));
  const z = a.distance ?? L / 2;
  Object.assign(op, {
    face: place.face,
    place: place.name,
    slot: place.slot,
    distance: z,
    anchor: { ...a, origin: [a.origin[0], a.origin[1], z] },
  });
  const d = [-place.normal[0], -place.normal[1]],
    runs = spans(loops, place.at, d);
  op.walls = runs.map(([t0, t1]) => [r3(t0), r3(t1)]);
  const wall = runs.length ? runs[0][1] : 0,
    right = runs.length ? runs.at(-1)[1] : 0;
  const sideOf = (x) => (x === 'beam' ? right : wall);
  // the section from this place: how far the beam goes in along the hole's line, and across the face either side
  const thru = extent(loops, place.at, d)[1],
    [c0, c1] = extent(loops, place.at, [place.normal[1], -place.normal[0]]);
  return { place, z, runs, wall, sideOf, thru, c0, c1 };
}

/**
 * The holes across a beam (the access, drill and counterbore operations), each sized its own way from what was asked
 * (size: its diameter, and what that rests on) and said its own way on the sheet (line). beam: what through: 'beam'
 * does, for a message; seated: a counterbore, whose seat is in the face's wall, so it takes no through and is as deep
 * as the wall or its seat.
 * @type {Readonly<Record<string, { beam: string | null, seated: boolean, size: (o: object, c: object) => object,
 *   line: (t: object) => string }>>}
 */
export const HOLE_OPS = Object.freeze({
  drill: {
    beam: 'right through',
    seated: false,
    size: (o, { thread, diameter, deep, MADE }) => {
      const kind = o.kind ?? 'clearance';
      if (!DRILL_KINDS.includes(kind))
        refuse('frames.input', `kind is ${DRILL_KINDS.join(', ')} (got ${shown(o.kind)})`, {
          field: 'kind',
          got: o.kind,
        });
      if (thread == null && kind !== 'clearance')
        refuse('frames.input', `a ${kind} hole is sized by its thread: give thread`, { field: 'input' });
      if (thread == null || diameter != null) return { kind, diameter };
      const h = holeModel(thread, { kind, printer: MADE, lead: 0, depth: deep, through: true });
      return { kind, diameter: h.diameter, rest: h.basis.rule };
    },
    line: (t) =>
      `drill Ø${mm(t.diameter)} mm${t.kind === 'tap' ? ` and tap ${t.thread}` : ''} in ${t.place.name}, ${t.from}, ${t.through === 'beam' ? 'right through' : 'through one wall'} (${mm(t.depth)} mm)`,
  },
  access: {
    beam: "through every wall on its line, to the slot on the far side, where a blind join's head sits",
    seated: false,
    size: (o, { thread, fig, diameter, through, b, p, place }) => {
      const head = o.head ?? 'cap',
        figure = Object.hasOwn(HEAD_KEYS, head) ? HEAD_KEYS[head] : null;
      if (!figure)
        refuse(
          'frames.input',
          `head is the screw's head the key turns, ${Object.keys(HEAD_KEYS).join(', ')} (got ${shown(o.head)})`,
          { field: 'head', got: o.head },
        );
      const key = fig ? (isNum(fig.figures[figure]?.value) ? fig.figures[figure].value : null) : null;
      if (diameter == null && key == null)
        refuse(
          'frames.rule',
          `${thread}'s set names no hex key for a ${head} head (${figure}) to size an access hole for: give a diameter`,
          { field: 'input' },
        );
      if (diameter != null) return { key, diameter };
      // the hole only passes the key: a clearance drill of the thread's where one is wider than the key's corners
      // and no wider than the slot it is drilled in (and, right through, the slot it comes out in), else the
      // key's corners and OP_DEFAULTS.key, up to the next tenth of a millimetre (a drill size)
      const far = through === 'beam' ? farSlot(b, place) : null,
        room = Math.min(...[place.slot, far?.slot].filter(Boolean).map((n) => p.slots[n].opening), Infinity);
      const corners = key / Math.cos(Math.PI / 6),
        fit = ['clearance_close', 'clearance', 'clearance_loose']
          .map((n) => [n, fig.figures[n]?.value])
          .find(([, v]) => isNum(v) && v > corners && v <= room + 1e-9);
      return {
        key,
        diameter: fit ? fit[1] : r3(Math.ceil((corners + OP_DEFAULTS.key.value) * 10 - 1e-6) / 10),
        rest: fit ? `${fig.set}.${fit[0]}` : 'OP_DEFAULTS.key',
      };
    },
    line: (t) =>
      `access hole Ø${mm(t.diameter)} mm in ${t.place.name}, ${t.from}, ${mm(t.depth)} mm deep${t.through === 'beam' ? ' (through to the far side)' : ''}${t.key ? ` for a ${mm(t.key)} mm key` : ''}`,
  },
  counterbore: {
    beam: null,
    seated: true,
    size: (o, { thread, fig, diameter, MADE }) => {
      const c = counterboreModel(thread, {
        printer: MADE,
        ...(o.head ? { head: o.head } : {}),
        ...(diameter != null ? { diameter } : {}),
        ...(o.depth != null ? { depth: o.depth } : {}),
      });
      return {
        seat: { diameter: c.diameter, depth: c.depth, head: c.head },
        diameter: c.hole,
        rest: `${fig.set}.clearance`,
      };
    },
    line: (t) =>
      `counterbore Ø${mm(t.seat.diameter)} x ${mm(t.seat.depth)} mm for ${t.thread} ${t.seat.head} head in ${t.place.name}, ${t.from}, with a Ø${mm(t.diameter)} mm hole through the wall (${mm(t.depth)} mm)`,
  },
});

// What a hole is asked to be: its thread (or null) and what it goes through, refused where neither its thread nor its
// diameter is given
function holeAsked(o, ow, H) {
  const thread = o.thread ?? null,
    through = o.through ?? 'wall';
  if (thread != null && typeof thread !== 'string')
    refuse('frames.input', `${ow}: thread is a thread's name, such as M5 (got ${shown(thread)})`, {
      field: 'thread',
      got: thread,
    });
  if (thread == null && o.diameter == null)
    refuse('frames.input', `${ow}: give a thread (M5) or a diameter in mm`, { field: 'input' });
  if (o.cross != null && typeof o.cross !== 'boolean')
    refuse(
      'frames.input',
      `${ow}: cross is true where the hole is meant to cross one drilled from another face, which says so too (got ${shown(o.cross)})`,
      { field: 'cross', got: o.cross },
    );
  if (!H.seated && !['wall', 'beam'].includes(through))
    refuse(
      'frames.input',
      `${ow}: through is wall (through one wall, the default) or beam (${H.beam}) (got ${shown(o.through)})`,
      { field: 'through', got: o.through },
    );
  return { thread, through };
}

// A tapped hole's thread against the metal it crosses, to its depth: put on the op as engagement, with its findings
function tapEngagement(op, thread, depth, { b, i, at, cls, findings, runs }) {
  const metal = runs
    .filter(([t0]) => t0 < depth + 1e-9)
    .reduce((s, [t0, t1]) => s + Math.max(0, Math.min(t1, depth) - Math.max(t0, 0)), 0);
  const e = engagement(thread, { depth: Math.max(metal, 1e-3), material: cls });
  op.engagement = { depth: r3(metal), need: e.need, enough: e.enough, class: e.class };
  for (const f of e.findings)
    if (f.level !== 'pass')
      findings.push({
        ...f,
        text: `${b.name}: the tapped hole at ${at}: ${f.text}`,
        refs: { ...f.refs, op: i, at },
      });
}

// No hole deeper than the metal it is drilled in (a counterbore's seat included)
function holeTooDeep(op, H, { b, i, at, findings, thru }) {
  const reach = Math.max(op.depth, op.seat ? op.seat.depth : 0);
  if (reach <= thru + 1e-6) return;
  findings.push({
    level: 'fail',
    code: 'beam.op',
    text:
      `${b.name}: the ${op.op} at ${at} is ${mm(reach)} mm deep, and the beam is ${mm(thru)} mm through on its line: ` +
      `a hole cannot go deeper than the metal it is drilled in. Make it ${mm(thru)} mm deep or less` +
      (H.seated ? '' : ", or give through: 'beam' for a hole right through"),
    values: { depth: r3(reach), through: r3(thru) },
    refs: { op: i, at },
  });
}

// A hole across the beam (access, drill, counterbore: HOLE_OPS), sized and checked
function holeOp(o, op, c) {
  const { b, p, L, i, ow, num, MADE, findings, cuts, place, z, wall, sideOf } = c,
    H = HOLE_OPS[o.op],
    { thread, through } = holeAsked(o, ow, H);
  const deep = num('depth') ?? sideOf(H.seated ? 'wall' : through),
    given = num('diameter');
  let sized;
  try {
    const fig = thread != null ? fixFigures(thread) : null;
    sized = H.size(o, { thread, fig, diameter: given, deep, through, MADE, b, p, place });
  } catch (e) {
    rethrowUnloaded(e);
    passOn(e, `${ow}: ${reason(e, 'hole', 'counterbore')}`);
  }
  const { diameter, kind = null, rest = null, key = null, seat = null } = sized;
  const depth = H.seated ? Math.max(wall, seat.depth) : deep;
  Object.assign(op, {
    thread,
    kind,
    diameter: r3(diameter),
    depth: r3(depth),
    through: H.seated ? 'wall' : through,
    ...(o.cross ? { cross: true } : {}),
    ...(seat ? { seat } : {}),
    ...(key ? { key } : {}),
    ...(rest ? { rule: rest } : {}),
  });
  const from = `${mm(z)} mm from end a${z > L / 2 ? ` (${mm(L - z)} from end b)` : ''}`;
  op.line = H.line({ diameter, depth, through, key, kind, thread, seat, place, from });
  if (kind === 'tap') tapEngagement(op, thread, depth, c);
  holeChecks(b, op, i, findings, seat ? seat.diameter : diameter, place);
  holeTooDeep(op, H, c);
  cuts.push([i, op, { round: [...(seat ? [[seat.diameter / 2, seat.depth]] : []), [diameter / 2, op.depth]] }]);
}

// A milled pocket in a face, by its size or its outline
function pocketOp(o, op, { b, i, at, ow, num, findings, cuts, place, z, thru, c0, c1 }) {
  const depth = num('depth', { need: true }),
    radius = o.radius != null ? num('radius', { min: 0, open: false }) : OP_DEFAULTS.radius.value;
  if ((o.size == null) === (o.outline == null))
    refuse(
      'frames.input',
      `${ow}: give size, [along, across] in mm, or outline, points [along, across] about the address`,
      { field: 'input' },
    );
  if (o.size != null && !(Array.isArray(o.size) && o.size.length === 2 && o.size.every((v) => isNum(v) && v > 0)))
    refuse('frames.input', `${ow}: size is [along, across] in mm, each above 0 (got ${shown(o.size)})`, {
      field: 'size',
      got: o.size,
    });
  if (
    o.outline != null &&
    !(
      Array.isArray(o.outline) &&
      o.outline.length >= 3 &&
      o.outline.every((q) => Array.isArray(q) && q.length === 2 && q.every(isNum))
    )
  )
    refuse(
      'frames.input',
      `${ow}: outline is three or more points [along, across] in mm, about the address (got ${shown(o.outline)})`,
      { field: 'outline', got: o.outline },
    );
  if (o.size && radius * 2 > Math.min(...o.size) + 1e-9)
    refuse(
      'frames.fit',
      `${ow}: radius ${mm(radius)} mm is more than half the pocket's narrower side (${mm(Math.min(...o.size))} mm)`,
      { field: 'sizes' },
    );
  const along = o.size ? o.size[0] : Math.max(...o.outline.map((q) => q[0])) - Math.min(...o.outline.map((q) => q[0]));
  Object.assign(op, {
    depth,
    ...(o.size ? { size: [...o.size], radius } : { outline: o.outline.map((q) => [...q]) }),
    along,
  });
  op.line = `pocket ${o.size ? `${mm(o.size[0])} x ${mm(o.size[1])} mm, corners R${mm(radius)},` : 'by outline,'} ${mm(depth)} mm deep in ${place.name}, centred ${mm(z)} mm from end a`;
  // its extent across the face, from its address
  const [v0, v1] = o.size
    ? [-o.size[1] / 2, o.size[1] / 2]
    : [Math.min(...o.outline.map((q) => q[1])), Math.max(...o.outline.map((q) => q[1]))];
  const over = Math.max(c0 - v0, v1 - c1);
  if (over > 1e-6)
    findings.push({
      level: 'fail',
      code: 'beam.op',
      text: `${b.name}: the pocket at ${at} is ${mm(v1 - v0)} mm across, and the ${place.face} face is ${mm(c1 - c0)} mm wide: it runs ${mm(over)} mm off ${Math.abs(c0 - v0 - (v1 - c1)) < 1e-6 ? 'each side' : 'one side'}. Make it narrower, or move it across the face`,
      values: { across: r3(v1 - v0), width: r3(c1 - c0), over: r3(over) },
      refs: { op: i, at },
    });
  if (depth > thru + 1e-6)
    findings.push({
      level: 'fail',
      code: 'beam.op',
      text: `${b.name}: the pocket at ${at} is ${mm(depth)} mm deep, and the beam is ${mm(thru)} mm through there: a pocket cannot go deeper than the beam. Make it ${mm(thru)} mm deep or less`,
      values: { depth, through: r3(thru) },
      refs: { op: i, at },
    });
  cuts.push([i, op, { outline: pocketOutline(op), depth, plain: true }]);
}

// A slot's lips cut away, to load a nut mid-span
function notchOp(o, op, { p, i, ow, num, cuts, place, z }) {
  if (!place.slot)
    refuse(
      'frames.fit',
      `${ow}: a notch cuts a slot's lips away, and ${place.name} is a closed face: name a face's place with a slot`,
      { field: 'sizes' },
    );
  const s = p.slots[place.slot],
    length = num('length', { need: true }),
    depth = r3(s.lip + ((s.cavityWidth - s.opening) / 2) * Math.tan((s.lipAngle * Math.PI) / 180));
  Object.assign(op, { length, width: s.cavityWidth, depth });
  op.line = `notch ${place.name}'s lips ${mm(length)} mm long, ${mm(s.cavityWidth)} mm across and ${mm(depth)} mm deep, centred ${mm(z)} mm from end a`;
  cuts.push([
    i,
    op,
    {
      outline: [
        [-length / 2, -s.cavityWidth / 2],
        [length / 2, -s.cavityWidth / 2],
        [length / 2, s.cavityWidth / 2],
        [-length / 2, s.cavityWidth / 2],
      ],
      depth,
      plain: true,
    },
  ]);
}

// A thread's figures through fixings: its set, major diameter, pitch, hex key and clearance figures
function fixFigures(thread) {
  const fx = fixingModel(thread),
    v = (n) => (isNum(fx.figures[n]?.value) ? fx.figures[n].value : null);
  return { set: fx.set, figures: fx.figures, major: fx.major, pitch: fx.pitch, key: v('head_key') };
}

// A hole across the beam: past the slot's lips, into the side of a bore (how near an end it comes is nearEnd's, once every op is known)
function holeChecks(b, op, i, findings, D, place) {
  const p = b.profile;
  if (place.slot) {
    const s = p.slots[place.slot];
    if (D > s.opening + 1e-9)
      findings.push({
        level: 'warn',
        code: 'beam.op',
        text: `${b.name}: the ${op.op} at ${op.at} (Ø${mm(D)} mm) is wider than ${place.name}'s slot opening (${mm(s.opening)} mm): it breaks into the slot's lips, and a nut there loses its grip. A smaller hole, or a notch if that is meant`,
        values: { diameter: D, opening: s.opening },
        refs: { op: i, at: op.at, slot: place.slot },
      });
  }
  if (op.through === 'beam') {
    const far = farSlot(b, place);
    if (far && op.diameter > p.slots[far.slot].opening + 1e-9)
      findings.push({
        level: 'warn',
        code: 'beam.op',
        text: `${b.name}: the ${op.op} at ${op.at} runs right through and comes out in ${far.name}'s slot (opening ${mm(p.slots[far.slot].opening)} mm) at Ø${mm(op.diameter)} mm: it breaks into that slot's lips`,
        values: { diameter: op.diameter, opening: p.slots[far.slot].opening },
        refs: { op: i, at: op.at, slot: far.slot },
      });
  }
  for (const bo of p.bores) {
    const off = Math.abs(place.normal[0] * (bo.at[1] - place.at[1]) - place.normal[1] * (bo.at[0] - place.at[0])),
      reach = (bo.at[0] - place.at[0]) * -place.normal[0] + (bo.at[1] - place.at[1]) * -place.normal[1];
    if (reach - bo.diameter / 2 > op.depth || off >= op.diameter / 2 + bo.diameter / 2 - 1e-9 || off < 1e-6) continue;
    findings.push({
      level: 'warn',
      code: 'beam.op',
      text: `${b.name}: the ${op.op} at ${op.at} (Ø${mm(op.diameter)} mm) breaks into the side of the bore at ${mm(bo.at[0])}, ${mm(bo.at[1])} (Ø${mm(bo.diameter)}), ${mm(off)} mm off its centre: line the hole up with the bore, or keep it clear`,
      values: { offset: r3(off), diameter: op.diameter, bore: bo.diameter },
      refs: { op: i, at: op.at },
    });
  }
}
// The slotted place on the far side of a beam from a place, on the same line through it (where a hole right through comes out)
function farSlot(b, place) {
  return b.places.find(
    (q) =>
      q.slot &&
      Math.abs(q.normal[0] + place.normal[0]) < 1e-9 &&
      Math.abs(q.normal[1] + place.normal[1]) < 1e-9 &&
      Math.abs(place.normal[0] * (q.at[1] - place.at[1]) - place.normal[1] * (q.at[0] - place.at[0])) < 1e-6,
  );
}
// How far the section reaches from a point p, along a direction d in it: [least, most] over the outline's points
function extent(loops, p, d) {
  let lo = Infinity,
    hi = -Infinity;
  for (const loop of loops)
    for (const q of loop) {
      const t = (q[0] - p[0]) * d[0] + (q[1] - p[1]) * d[1];
      lo = Math.min(lo, t);
      hi = Math.max(hi, t);
    }
  return [lo, hi];
}
// Each end as it is cut, as a plane: f(P) = g·P + c is how far P is inside the metal from that end's cut, in mm
// (g a unit vector). A square end is z = 0 or z = L; a mitre's cut is the plane wedge() takes away, z = za(s) at end a
// and z = L - za(s) at end b, with za(s) = (w/2 - sign s) tan(angle) and s across the section along x (about top or
// bottom) or y (about front or back).
function endPlanes(b, mitres) {
  const L = b.length;
  return ['a', 'b'].map((end) => {
    const m = mitres.find((x) => x.end === end),
      dir = end === 'a' ? 1 : -1,
      base = end === 'a' ? 0 : L;
    if (!m) return { end, g: [0, 0, dir], c: dir * -base, mitre: null };
    const t = m.cut / m.wide,
      k = Math.hypot(1, t),
      g = [0, 0, dir / k];
    g[m.axis] = (m.sign * t) / k;
    return { end, g, c: (end === 'a' ? (-m.wide * t) / 2 : L - (m.wide * t) / 2) / k, mitre: m };
  });
}
// A pocket's edge on its face, as the cutter makes it (its rounded corners too): points [along, across] about its address
function pocketOutline(op) {
  return op.size
    ? geom2.toPoints(
        roundedRectangle({
          size: op.size,
          roundRadius: Math.min(op.radius, Math.min(...op.size) / 2 - 1e-3),
          segments: SEGMENTS,
        }),
      )
    : op.outline;
}
// The end a cut nearest it: how much metal is left between its edge and each end's cut. A hole is its cylinders
// ({ round: [[radius, depth], ...]}, a counterbore's seat and its hole), down the face's normal from the face; a
// pocket or a notch its edge on the face ({ outline: [[along, across], ...], depth }: about its address), cut straight
// down to its depth. Measured square to the cut, so a mitre's slant counts: a hole on the
// top's centre line meets a 45° cut about top where the cut crosses it, half the beam's width from the end.
function nearEnd(b, op, i, findings, shape, planes) {
  const pl = b.places.find((q) => q.name === op.place),
    [nx, ny] = pl.normal,
    z = op.distance;
  const at = (u, v, w) => [pl.at[0] + v * ny + w * nx, pl.at[1] - v * nx + w * ny, z + u]; // (the anchor's frame: x along the beam, y = normal x along, z the normal)
  const half = shape.round ? Math.max(...shape.round.map(([r]) => r)) : 0,
    least = OP_DEFAULTS.edge.value * half;
  for (const { end: e, g, c, mitre } of planes) {
    const f = (P) => g[0] * P[0] + g[1] * P[1] + g[2] * P[2] + c;
    let gap = Infinity;
    if (shape.round) {
      // a cylinder's nearest point to a plane: the nearer end of its axis, less its radius times how far the plane's
      // normal leans off the axis
      const lean = Math.sqrt(Math.max(0, 1 - (g[0] * nx + g[1] * ny) ** 2));
      for (const [r, depth] of shape.round)
        gap = Math.min(gap, Math.min(f(at(0, 0, 0)), f(at(0, 0, -depth))) - r * lean);
    } else for (const [u, v] of shape.outline) for (const w of [0, -shape.depth]) gap = Math.min(gap, f(at(u, v, w)));
    const slide = Math.abs(g[2]),
      cut = mitre ? `end ${e}'s mitre` : `end ${e}`; // (how far the gap grows per mm the op moves along the beam)
    const values = mitre ? { gap: r3(gap), move: r3(-gap / slide) } : { gap: r3(gap) };
    if (gap < -1e-9)
      findings.push({
        level: 'fail',
        code: 'beam.op',
        text: `${b.name}: the ${op.op} at ${op.at} runs off end ${e}${mitre ? ', past its mitre' : ''}: its edge is ${mm(-gap)} mm past ${mitre ? 'the cut' : 'it'}. Move it ${mm(-gap / slide)} mm or more toward the middle`,
        values,
        refs: { op: i, at: op.at, end: e },
      });
    else if (!shape.plain && gap < least - 1e-9)
      findings.push({
        level: 'warn',
        code: 'beam.op',
        text: `${b.name}: the ${op.op} at ${op.at} leaves ${mm(gap)} mm of metal to ${cut}, under the ${mm(least)} mm (half its diameter) a hole near an end wants: it may tear out. ${mitre ? `Move it ${mm((least - gap) / slide)} mm or more toward the middle` : `Move its centre ${mm(2 * half * OP_DEFAULTS.edge.value)} mm or more from the end`}`,
        values: { ...values, least, ...(mitre ? { move: r3((least - gap) / slide) } : {}) },
        rule: 'OP_DEFAULTS.edge',
        refs: { op: i, at: op.at, end: e },
      });
  }
}
// Holes and pockets on one face whose edges cross: two holes that overlap, a hole across a pocket's edge, two pockets
// that run into each other. A hole wholly in a pocket (drilled through its floor), or a smaller hole wholly in a
// larger one (a step), crosses no edge and passes. Each is drawn on the face as its edge: a circle (a counterbore by
// its seat), a pocket's outline (its rounded corners as the cutter makes them). Notches, which only take a slot's
// lips away, are not compared.
function crossings(b, cuts, findings) {
  const shapes = cuts
    .filter(([, op]) => op.op !== 'notch')
    .map(([i, op]) => {
      const pl = b.places.find((q) => q.name === op.place),
        c = pl.at[0] * pl.normal[1] - pl.at[1] * pl.normal[0]; // (where the place is across its face)
      const name = op.seat
        ? `Ø${mm(op.seat.diameter)} mm seat`
        : op.diameter != null
          ? `Ø${mm(op.diameter)} mm`
          : op.size
            ? `${mm(op.size[0])} x ${mm(op.size[1])} mm`
            : 'by outline';
      if (op.op !== 'pocket') return { i, op, name, circle: [op.distance, c, (op.seat?.diameter ?? op.diameter) / 2] };
      return { i, op, name, poly: pocketOutline(op).map(([u, v]) => [op.distance + u, c + v]) };
    });
  const edges = (s) => s.poly.map((q, k) => [q, s.poly[(k + 1) % s.poly.length]]);
  const side = (a, q, p) =>
    Math.sign(Math.round(((q[0] - a[0]) * (p[1] - a[1]) - (q[1] - a[1]) * (p[0] - a[0])) * 1e9));
  const meet = ([a, q], [c, d]) => side(a, q, c) * side(a, q, d) < 0 && side(c, d, a) * side(c, d, q) < 0;
  // where a point is to a polygon: 1 inside, -1 outside, 0 on its edge
  const where = (p, s) => pointWhere(p, s.poly, 1e-6);
  // x's edge both inside y and outside it: they overlap, and neither holds the other (edges that lie along one line,
  // as two square-cornered outlines side by side, cross at no point but overlap all the same)
  const straddles = (x, y) => {
    const at = new Set(
      edges(x).flatMap(([a, q]) =>
        [0, 0.25, 0.5, 0.75].map((k) => where([a[0] + k * (q[0] - a[0]), a[1] + k * (q[1] - a[1])], y)),
      ),
    );
    return at.has(1) && at.has(-1);
  };
  const cross = (x, y) => {
    if (x.circle && y.circle) {
      const d = Math.hypot(x.circle[0] - y.circle[0], x.circle[1] - y.circle[1]);
      return d < x.circle[2] + y.circle[2] - 1e-6 && d > Math.abs(x.circle[2] - y.circle[2]) + 1e-6;
    }
    if (x.circle || y.circle) {
      const [o, s] = x.circle ? [x.circle, y] : [y.circle, x],
        p = [o[0], o[1]];
      return edges(s).some(
        (e) =>
          pointSegmentDistance(p, e[0], e[1]) < o[2] - 1e-6 &&
          Math.max(Math.hypot(e[0][0] - p[0], e[0][1] - p[1]), Math.hypot(e[1][0] - p[0], e[1][1] - p[1])) >
            o[2] + 1e-6,
      );
    }
    return edges(x).some((e) => edges(y).some((f) => meet(e, f))) || straddles(x, y) || straddles(y, x);
  };
  for (const [k, y] of shapes.entries())
    for (const x of shapes.slice(0, k)) {
      if (x.op.face !== y.op.face || !cross(x, y)) continue;
      findings.push({
        level: 'fail',
        code: 'beam.op',
        text: `${b.name}: the ${y.op.op} at ${y.op.at} (${y.name}) runs into the ${x.op.op} at ${x.op.at} (${x.name}): their edges cross, so neither comes out as drawn. Move one clear of the other, or make them one cut`,
        values: { a: y.op.distance, b: x.op.distance },
        refs: { op: y.i, at: y.op.at, with: x.i },
      });
    }
}

// ---- holes from two faces that meet inside the beam ----
const MEET = 1e-3; // (mm: holes that share less than this are not said to meet, as a depth is kept to a thousandth)
const dot2 = (a, q) => a[0] * q[0] + a[1] * q[1];
const off2 = (a, q) => [q[0] - a[0], q[1] - a[1]];
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
// A hole as its cylinders, each down its face's normal from the face: where it starts in the section (at), the way it
// goes in (dir), its place along the beam (z), its radius and its depth. A counterbore is two, its seat and its hole.
function cylindersOf(b, op, shape) {
  const pl = b.places.find((q) => q.name === op.place);
  return shape.round.map(([r, depth]) => ({
    at: pl.at,
    dir: [-pl.normal[0], -pl.normal[1]],
    z: op.distance,
    r,
    depth,
  }));
}
// The places along the beam a pair is looked at: both ends and the middle of the stretch they share, where each hole is
// widest in it, and steps between. What they share is as wide as both holes are at one place along the beam: each
// hole's own widest, taken at two places, would make a corner that neither reaches.
const STEPS = 32;
function placesAlong(z0, z1, ...widest) {
  const steps = Array.from({ length: STEPS + 1 }, (_, k) => z0 + ((z1 - z0) * k) / STEPS);
  return [...steps, ...widest.map((z) => clamp(z, z0, z1))];
}
// Half a hole's width across its line, z along the beam
const halfAt = (h, z) => Math.sqrt(Math.max(0, h.r ** 2 - (z - h.z) ** 2));
// Two holes from faces square to each other (the top and the front): where they share space, or null. Along x's axis, y
// is a slab as wide as its chord at each height, and x is one along y's: they meet where each axis passes within the
// other's depth (or within its radius of its end) and the two are nearer along the beam than their chords there reach.
function meetSquare(x, y) {
  const uy = dot2(off2(x.at, y.at), x.dir), // (where y's axis is along x's)
    vx = dot2(off2(y.at, x.at), y.dir); // (and x's along y's)
  const gu = Math.max(0, -uy, uy - x.depth),
    gv = Math.max(0, -vx, vx - y.depth);
  if (gu >= y.r || gv >= x.r) return null;
  const hy = Math.sqrt(y.r ** 2 - gu ** 2),
    hx = Math.sqrt(x.r ** 2 - gv ** 2);
  const move = hx + hy - Math.abs(x.z - y.z);
  if (move < MEET) return null;
  // along the beam, the stretch both reach
  const z0 = Math.max(x.z - hx, y.z - hy),
    z1 = Math.min(x.z + hx, y.z + hy);
  return {
    boxes: placesAlong(z0, z1, x.z, y.z).map((z) => {
      const wy = halfAt(y, z),
        wx = halfAt(x, z);
      return {
        at: x.at,
        e1: x.dir,
        e2: y.dir,
        u: [Math.max(0, uy - wy), Math.min(x.depth, uy + wy)],
        v: [Math.max(-vx, -wx), Math.min(y.depth - vx, wx)],
      };
    }),
    z: (z0 + z1) / 2,
    move,
  };
}
// Two holes from opposite faces (the top and the bottom), on lines side by side: they meet where their depths overlap
// and their edges cross, as two on one face do. One wholly inside the other (a seat from below round a hole from
// above) crosses no edge and passes.
function meetInLine(x, y) {
  const side = [x.dir[1], -x.dir[0]],
    c = dot2(off2(x.at, y.at), side),
    far = dot2(off2(x.at, y.at), x.dir); // (y's face, along x's axis)
  const u = [Math.max(0, far - y.depth), Math.min(x.depth, far)],
    apart = Math.hypot(c, y.z - x.z);
  if (u[1] - u[0] < MEET || apart > x.r + y.r - MEET || apart < Math.abs(x.r - y.r) + MEET) return null;
  const z0 = Math.max(x.z - x.r, y.z - y.r),
    z1 = Math.min(x.z + x.r, y.z + y.r);
  return {
    boxes: placesAlong(z0, z1, x.z, y.z).map((z) => {
      const wx = halfAt(x, z),
        wy = halfAt(y, z);
      return { at: x.at, e1: x.dir, e2: side, u, v: [Math.max(-wx, c - wy), Math.min(wx, c + wy)] };
    }),
    z: (z0 + z1) / 2,
    move: Math.sqrt((x.r + y.r) ** 2 - c ** 2) - Math.abs(y.z - x.z),
  };
}
// Whether a line from a to q passes through a box, given by its two corners
function throughBox(a, q, lo, hi) {
  let t0 = 0,
    t1 = 1;
  for (const k of [0, 1]) {
    const d = q[k] - a[k];
    if (Math.abs(d) < 1e-12) {
      if (a[k] <= lo[k] || a[k] >= hi[k]) return false;
      continue;
    }
    const ta = (lo[k] - a[k]) / d,
      tb = (hi[k] - a[k]) / d;
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
  }
  return t1 - t0 > 1e-9;
}
// Whether the section has metal in a box of it (from at, u along e1 and v along e2): two holes that share space only
// in a tube's hollow, or inside a bore, cut nothing between them. An edge of the outline through the box has metal on
// one side of it; with none, the box is all metal or all air, and its middle says which.
function metalIn(loops, { at, e1, e2, u, v }) {
  const lo = [u[0] + MEET, v[0] + MEET],
    hi = [u[1] - MEET, v[1] - MEET];
  if (lo[0] >= hi[0] || lo[1] >= hi[1]) return false;
  const inBox = (q) => [dot2(off2(at, q), e1), dot2(off2(at, q), e2)];
  for (const loop of loops)
    for (let k = 0; k < loop.length; k++)
      if (throughBox(inBox(loop[k]), inBox(loop[(k + 1) % loop.length]), lo, hi)) return true;
  const mu = (u[0] + u[1]) / 2,
    mv = (v[0] + v[1]) / 2,
    mid = [at[0] + mu * e1[0] + mv * e2[0], at[1] + mu * e1[1] + mv * e2[1]];
  return spans(loops, mid, e1).some(([t0, t1]) => t0 < 0 && t1 > 0);
}
// Holes drilled from two faces that meet inside the beam: one down from the top and one in from the front at the same
// place along it, or one from the top beside one from the bottom. crossings() compares what is on one face, by its edge
// on that face; this compares the holes themselves, as cylinders, each to its own depth, and fails a pair that shares
// space where the section has metal: what is left between them is a thin or broken wall, and neither comes out as
// drawn. A pair that both say cross: true is meant to (two blind joins' key holes at one height on an upright).
function meetings(b, cuts, loops, findings) {
  const holes = cuts
    .filter(([, , shape]) => shape.round)
    .map(([i, op, shape]) => ({ i, op, parts: cylindersOf(b, op, shape) }));
  const said = (h) =>
    `${h.op.op} at ${h.op.at} (Ø${mm(h.op.seat?.diameter ?? h.op.diameter)} mm${h.op.seat ? ' seat' : ''})`;
  for (const [k, y] of holes.entries())
    for (const x of holes.slice(0, k)) {
      if (x.op.face === y.op.face || (x.op.cross && y.op.cross)) continue;
      const met = x.parts
        .flatMap((p) => y.parts.map((q) => (Math.abs(dot2(p.dir, q.dir)) < 1e-9 ? meetSquare(p, q) : meetInLine(p, q))))
        .find((m) => m && m.boxes.some((box) => metalIn(loops, box)));
      if (!met) continue;
      findings.push({
        level: 'fail',
        code: 'beam.op',
        text: `${b.name}: the ${said(y)} meets the ${said(x)} inside the beam, ${mm(met.z)} mm from end a: holes from two faces that run into each other leave a thin or broken wall between them, and neither comes out as drawn. Move one ${mm(met.move)} mm or more along the beam, or stop one short of the other; if they are meant to cross, give both cross: true`,
        values: { a: y.op.distance, b: x.op.distance, at: r3(met.z), move: r3(met.move) },
        refs: { op: y.i, at: y.op.at, with: x.i },
      });
    }
}

// ---------- the cuts ----------
// A wedge that takes an end off at a mitre, in the beam's frame
function wedge(b, m) {
  const L = b.length,
    w = m.wide,
    E = Math.max(b.profile.width, b.profile.height) + 2,
    t = m.cut / w,
    H = E;
  // z of the cut at s across the section (s along x for a mitre about top or bottom, along y about front or back)
  const za = (s) => (w / 2 - m.sign * s) * t,
    M = (w / 2 + E) * t + 1;
  let g = extrudeLinear(
    { height: H },
    polygon({
      points: [
        [-E, -M],
        [E, -M],
        [E, za(E)],
        [-E, za(-E)],
      ],
    }),
  );
  g = translate([0, H / 2, 0], rotateX(Math.PI / 2, g)); // (x, z) in the beam, across y
  if (m.axis === 1) g = transform([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], g); // across x instead: swap x and y
  if (m.end === 'b') g = transform([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, L, 1], g); // (a mirror: JSCAD turns the faces back out)
  return g;
}

/**
 * The cutters a beam's operations take out of its solid, in the beam's frame. Mitres alone where only the envelope
 * matters (a link's box); every hole, pocket and notch for a preview. up: the way up as the beam prints (a printed
 * beam's), so a hole lying on its side is a teardrop with its point that way and prints with no support.
 * @param {object} b a beam's model, with its ops @param {{ envelope?: boolean, up?: number[] | null }} [o]
 * @returns {Solid[]} JSCAD geom3s to subtract
 */
export function opCutters(b, { envelope = false, up = null } = {}) {
  const out = [];
  for (const op of b.ops ?? []) {
    if (op.op === 'mitre') {
      out.push(wedge(b, op));
      continue;
    }
    if (envelope) continue;
    if (op.op === 'tap')
      for (const bn of op.bores) {
        // the tapped length, drawn over the thread's roots (its major diameter), as a screw drawn whole fits it
        const bo = b.bores.find((x) => x.name === bn),
          d = Math.min(op.depth, b.length);
        out.push(
          cylinder({
            radius: op.major / 2,
            height: d + OUT,
            segments: SEGMENTS,
            center: [bo.at[0], bo.at[1], op.end === 'a' ? (d - OUT) / 2 : b.length - (d - OUT) / 2],
          }),
        );
      }
    const f = op.anchor && op.face ? frameOf(op.anchor) : null;
    if (!f) continue;
    // a hole down the face's normal; on its side as the beam prints, a teardrop: its point toward up, 45° each side
    const u = up ? [f[0] * up[0] + f[1] * up[1] + f[2] * up[2], f[4] * up[0] + f[5] * up[1] + f[6] * up[2]] : null,
      side = u && Math.hypot(...u) > 0.1 ? u.map((c) => c / Math.hypot(...u)) : null;
    const down = (r, depth) => {
      const c = cylinder({ radius: r, height: depth + OUT, segments: SEGMENTS, center: [0, 0, (OUT - depth) / 2] });
      if (!side) return c;
      const [ux, uy] = side,
        k = Math.SQRT1_2,
        tip = polygon({
          points: [
            [r * Math.SQRT2 * ux, r * Math.SQRT2 * uy],
            [r * (k * ux - k * uy), r * (k * uy + k * ux)],
            [r * (k * ux + k * uy), r * (k * uy - k * ux)],
          ],
        }); // (the point, then the tangents a quarter turn either side of it, counter-clockwise)
      return union(c, translate([0, 0, -depth], extrudeLinear({ height: depth + OUT }, tip)));
    };
    if (op.op === 'access' || op.op === 'drill') out.push(transform(f, down(op.diameter / 2, op.depth)));
    if (op.op === 'counterbore')
      out.push(transform(f, down(op.seat.diameter / 2, op.seat.depth)), transform(f, down(op.diameter / 2, op.depth)));
    if (op.op === 'pocket') {
      const face = op.size
        ? roundedRectangle({
            size: op.size,
            roundRadius: Math.min(op.radius, Math.min(...op.size) / 2 - 1e-3),
            segments: SEGMENTS,
          })
        : polygon({ points: op.outline });
      out.push(transform(f, translate([0, 0, -op.depth], extrudeLinear({ height: op.depth + OUT }, face))));
    }
    if (op.op === 'notch')
      out.push(
        transform(f, cuboid({ size: [op.length, op.width, op.depth + OUT], center: [0, 0, (OUT - op.depth) / 2] })),
      );
  }
  return out;
}
