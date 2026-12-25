// Joins in assemblies (@rulecad/frames' joinModel): "joins": [{ "kind": "blind", "a": "y1.a", "b": "x1.back@120",
// "fitting", "screw", "note" }]. A join names an end of one beam item (a) and a place on another (b), and says how they
// are held. Before the items are built, each join puts its operations on both beams (a tap in a's end, an access hole
// or a clearance hole across b) and its screws into "fasten", so the screws are followed, checked and counted as any
// fasten's are. Once built, the checks: join.geometry (the end meets the face square and flush, where the join says,
// on a slot where the kind needs one), join.end (every beam end is joined or capped), join.stiffness (each join's
// spring for a frame's solve, saying whether it was measured on the joint rig, and when, or is an estimate),
// join.fitting (a kind whose fitting comes later), and join.drop (a beam held by one join and nothing else, a mass on it:
// its drop, from the frame's own solve or on the joint rig, a prediction cad measured turns into the join's spring).
import './kit-sets.mjs'; // (the rule sets the kit's helpers read, loaded before this module runs: issue #509)
import { JOINS, JOIN_SCALE, joinModel } from '@rulecad/frames';
import { placeItems } from '@rulecad/model-link';
import { beamOf, beamPlace, framesContext } from './beams.mjs';
import { joinFitting, fittedStiffness, isCastor } from './fittings.mjs';
import { entryName } from './origin.mjs';
import { joinDropOf } from './framecheck.mjs';
import { mm2 as mm, dot, sub, cross } from './helpers.mjs';

const KEYS = ['kind', 'a', 'b', 'fitting', 'screw', 'brace', 'load', 'nut', 'face', 'shape', 'note'];
const shown = (v) => (v === undefined ? 'nothing' : JSON.stringify(v));
const r3 = (x) => +x.toFixed(3);

/** The working figures of the join checks, each with what it rests on. */
export const JOIN_CHECK = {
  flush: {
    value: 0.05,
    unit: 'mm',
    rule: "An end meets a face flush when it stands off it, or runs into it, by no more than this: far under a cut's tolerance, so a gap a person can see is a failure",
    kind: 'default',
    source: "A working figure of @rulecad/cad, the same as fasten's holes on one axis",
    checked: '2026-11-16',
  },
  place: {
    value: 0.05,
    unit: 'mm',
    rule: 'An end is where its join says, on the face, when its centre is within this of the address',
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-11-16',
  },
  square: {
    value: 0.5,
    unit: 'deg',
    rule: "An end meets a face square when its axis is within this of the face's normal: a beam cut square to ±0.5 mm across 20 mm is about 1.4° out, so this holds the drawing, not the saw",
    kind: 'default',
    source: 'A working figure of @rulecad/cad',
    checked: '2026-11-16',
  },
};

// "y1.a" into its item and the rest
const split = (n) => {
  const s = String(n).trim(),
    i = s.indexOf('.');
  return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)];
};
// (one place written two ways: a face's first slot with or without its number, top@250 and top.1@250, a and a.1)
const placeOf = (p) =>
  String(p)
    .trim()
    .replace(/\s+/g, '')
    .replace(/\.1(?=@|$)/, '');
const sameAt = (p, q) => placeOf(p) === placeOf(q);

/**
 * An assembly's joins worked out before its items are built: each join's operations added to its beams' ops, and its
 * screws added to "fasten" (each marked with its join). Refused by name: a join that is not { kind, a, b }, an end or
 * a place on an item that is not a beam, a join of a beam to itself, and what joinModel refuses.
 * @param {object} a the assembly as read @param {(x: any) => number} num its expressions
 * @returns {{ a: object, joins: object[] }} the assembly with the joins' operations and screws in, and each join worked out
 */
export function expandJoins(a, num, context = framesContext(), material = 'pla') {
  const list = a.joins;
  if (list == null) return { a, joins: [] };
  if (!Array.isArray(list))
    throw new Error(`joins is a list: [{ "kind": "blind", "a": "y1.a", "b": "x1.back@120" }] (got ${shown(list)})`);
  if (!list.length) return { a, joins: [] };
  const given = { sets: context?.sets ?? {} }; // (a bought fitting of the workspace's own, beside the kit's)
  const items = a.items || [],
    beams = new Map(items.filter((it) => it.beam).map((it) => [it.id, it])),
    models = new Map();
  const modelOf = (id) => {
    if (!models.has(id)) models.set(id, beamOf(beams.get(id), num, context).model);
    return models.get(id);
  };
  const extra = new Map(),
    fasten = [],
    joins = [],
    first = (a.fasten || []).length,
    added = [],
    ids = new Set(items.map((it) => it.id));
  list.forEach((j, i) => {
    const what = entryName(j, 'join', i);
    if (!j || typeof j !== 'object' || Array.isArray(j))
      throw new Error(`${what} is { "kind", "a", "b" } (got ${shown(j)})`);
    for (const k of Object.keys(j))
      if (!KEYS.includes(k)) throw new Error(`${what}: a join has no "${k}": it takes ${KEYS.join(', ')}`);
    if (!JOINS[j.kind])
      throw new Error(`${what}: kind is one of ${Object.keys(JOINS).join(', ')} (got ${shown(j.kind)})`);
    const ends = {};
    for (const side of ['a', 'b']) {
      if (typeof j[side] !== 'string' || !j[side].includes('.'))
        throw new Error(
          `${what}: ${side} is ${side === 'a' ? "a beam's end, as y1.a" : 'a place on a beam, as x1.back@120 (or an end, x1.b)'} (got ${shown(j[side])})`,
        );
      const [id, rest] = split(j[side]);
      if (!beams.has(id))
        throw new Error(
          `${what}: ${side} is on a beam item of this assembly, and ${id} is ${items.some((it) => it.id === id) ? 'not a beam' : 'not an item'} (beams: ${[...beams.keys()].join(', ') || 'none'})`,
        );
      ends[side] = { id, rest };
    }
    if (ends.a.id === ends.b.id)
      throw new Error(`${what}: a and b are on one beam, ${ends.a.id}: a join is between two beams`);
    const mitre =
      j.kind === 'mitre'
        ? mitreOf(what, beams.get(ends.a.id), ends.a.rest, beams.get(ends.b.id), ends.b.rest, num)
        : null;
    let m;
    try {
      m = joinModel(
        j.kind,
        { beam: modelOf(ends.a.id), end: ends.a.rest },
        { beam: modelOf(ends.b.id), address: ends.b.rest },
        {
          ...(j.screw != null ? { screw: j.screw } : {}),
          ...(j.fitting != null ? { fitting: j.fitting } : {}),
          ...(mitre ? { mitre } : {}),
          given,
        },
      );
    } catch (e) {
      throw new Error(`${what}: ${String(e.message).replace(/^(joinModel|beamAnchor): /, '')}`);
    }
    for (const [side, ops] of [
      ['a', m.a.ops],
      ['b', m.b.ops],
    ]) {
      const id = ends[side].id;
      if (ops.length) extra.set(id, [...(extra.get(id) || []), ...ops]);
    }
    const label = j.note || `${j.kind} join of ${j.a} to ${j.b}`,
      mine = [];
    if (j.face != null && !(j.kind === 'gusset' && j.fitting === 'printed'))
      throw new Error(
        `${what}: face names the face of b a printed gusset lies on: give it on a gusset join with "fitting": "printed", or leave face out`,
      );
    if (j.shape != null && !(j.kind === 'gusset' && j.fitting === 'printed'))
      throw new Error(
        `${what}: shape names a printed gusset's shape (L or T): give it on a gusset join with "fitting": "printed", or leave shape out`,
      );
    if (j.shape != null && !['L', 'T'].includes(j.shape))
      throw new Error(`${what}: shape is a printed gusset's shape, L or T (got ${JSON.stringify(j.shape)})`);
    for (const k of ['brace', 'load', 'nut'])
      if (j[k] != null && !(m.fitting?.printed && j.fitting === 'printed'))
        throw new Error(
          `${what}: ${k} is for a printed fitting: give "fitting": "printed" on a ${Object.keys(JOINS)
            .filter((x) => JOINS[x].printed)
            .join(', ')} join, or leave ${k} out`,
        );
    // a printed fitting: its item, placed from where the beams are, and a fasten for each leg into its beam's slot
    let fitted = null;
    if (m.fitting?.printed && j.fitting === 'printed') {
      fitted = joinFitting(
        j,
        i,
        {
          ia: beams.get(ends.a.id),
          ib: beams.get(ends.b.id),
          A: modelOf(ends.a.id),
          B: modelOf(ends.b.id),
          m,
          ends,
          place: beamPlace,
        },
        num,
        context,
        material,
        ids,
      );
      added.push(fitted.item);
      for (const x of fitted.fasten) {
        mine.push(first + fasten.length);
        fasten.push(x);
      }
      m.stiffness = fittedStiffness(m.stiffness, fitted.model);
    } else if (m.fitting?.bought && m.fitting.fits) {
      // a bought one: its set's item placed the same way, its screws into the set's nuts (an inner or anchor connector's
      // are part of it), its stiffness its set's (joinModel's)
      fitted = joinFitting(
        j,
        i,
        {
          ia: beams.get(ends.a.id),
          ib: beams.get(ends.b.id),
          A: modelOf(ends.a.id),
          B: modelOf(ends.b.id),
          m,
          ends,
          place: beamPlace,
        },
        num,
        context,
        material,
        ids,
      );
      added.push(fitted.item);
      for (const x of fitted.fasten) {
        mine.push(first + fasten.length);
        fasten.push(x);
      }
    }
    // the head: inside b's slot under its lips (blind), or on the lips of the slot across b (end-tap), or on a plain face
    const lips =
      j.kind === 'blind'
        ? { item: ends.b.id, slot: m.b.slot, inside: true }
        : m.b.across?.slot
          ? { item: ends.b.id, slot: m.b.across.slot, inside: false }
          : null;
    for (const sc of m.screws) {
      mine.push(first + fasten.length);
      fasten.push({
        screw: sc.screw,
        through: [ends.b.id],
        into: ends.a.id,
        at: [`${ends.a.id}.${sc.bore}`],
        note: label,
        join: i,
        ...(lips ? { lips } : {}),
      });
    }
    joins.push({
      index: i,
      name: what,
      kind: j.kind,
      a: j.a,
      b: j.b,
      items: [ends.a.id, ends.b.id],
      end: ends.a.rest,
      address: ends.b.rest,
      label,
      fitting: j.fitting ?? null,
      model: m,
      fasten: mine,
      ...(fitted ? { fitted: { item: fitted.item.id, model: fitted.model } } : {}),
    });
  });
  // each beam's own ops first; a join's op where the beam has none like it at that place (a tap of the whole end a
  // covers a tap at a.1; a tap at a.1 does not cover one at a.2, a 20 x 40's other bore)
  const withOps = items.map((it) => {
    const add = extra.get(it.id);
    if (!add) return it;
    const own = it.beam.ops || [],
      ops = [...own];
    for (const op of add)
      if (
        !ops.some(
          (g) =>
            g?.op === op.op &&
            (sameAt(g.at, op.at) ||
              (op.op === 'tap' &&
                (String(g.at).trim() === op.at[0] || (op.at.length === 1 && String(g.at).trim()[0] === op.at)))),
        )
      )
        ops.push(op);
    return { ...it, beam: { ...it.beam, ops } };
  });
  return {
    a: { ...a, items: [...withOps, ...added], ...(fasten.length ? { fasten: [...(a.fasten || []), ...fasten] } : {}) },
    joins,
  };
}

// A mitre's cuts from where the two beams are: the angle from square that halves the corner, the face each sees the
// corner on, and the outside of the corner, where each beam's length is measured. Both beams placed by their ends.
function mitreOf(what, ia, ea, ib, eb, num) {
  const fa = beamPlace(ia, num),
    fb = beamPlace(ib, num);
  if (!fa || !fb)
    throw new Error(
      `${what}: a mitre join is cut from where the beams meet: place ${!fa ? ia.id : ib.id} by its ends (from, to)`,
    );
  if (!/^[ab]$/.test(ea))
    throw new Error(`${what}: a mitre join cuts a whole end: a is ${ia.id}.a or ${ia.id}.b (got ${ia.id}.${ea})`);
  const col = (f, k) => [f[k], f[4 + k], f[8 + k]],
    body = (f, e) => col(f, 2).map((c) => (e === 'a' ? c : -c)); // (along the beam, away from the corner)
  const da = body(fa, ea),
    db = body(fb, eb),
    n = cross(da, db),
    nl = Math.hypot(...n),
    phi = (Math.acos(Math.max(-1, Math.min(1, dot(da, db)))) * 180) / Math.PI;
  if (nl < 1e-9)
    throw new Error(
      `${what}: ${ia.id} and ${ib.id} lie along one line, so there is no corner to mitre: a splice joins them end to end`,
    );
  const side = (f, other) => {
    const back = col(f, 0),
      top = col(f, 1),
      u = n.map((c) => c / nl);
    if (Math.abs(Math.abs(dot(u, top)) - 1) < 1e-6)
      return { about: 'top', long: dot(back, other) > 0 ? 'front' : 'back' };
    if (Math.abs(Math.abs(dot(u, back)) - 1) < 1e-6)
      return { about: 'back', long: dot(top, other) > 0 ? 'bottom' : 'top' };
    return null;
  };
  const a = side(fa, db),
    b = side(fb, da);
  if (!a || !b)
    throw new Error(
      `${what}: the corner of ${ia.id} and ${ib.id} lies across ${!a ? ia.id : ib.id}'s faces, not square to one: turn it with roll so a face lies in the corner's plane`,
    );
  return { angle: +(90 - phi / 2).toFixed(6), a, b };
}

// how a join's spring was scaled from its rule's: for the profile's size and its screw (no stiffer than the beam
// itself, where capped), or by one factor for the profile's size
function scaledSaid(k) {
  if (k.scales) {
    if (!Object.values(k.scales).some((x) => Math.abs(x - 1) > 1e-9)) return '';
    return `, scaled for the profile's size and its screw${k.capped?.length ? ', no stiffer than the beam itself' : ''}`;
  }
  return k.scale !== 1 ? `, scaled ${+k.scale.toFixed(2)}× for the profile's size` : '';
}

// What a join's spring rests on, in words: the joint rig's measurement and its date, or an estimate until it is measured
function restsOn(k) {
  const b = k.measured?.bending,
    t = k.measured?.twist;
  if (b && t) return `measured on the joint rig on ${b}${t !== b ? ` (twist on ${t})` : ''}`;
  if (b) return `bending measured on the joint rig on ${b}; twist an estimate until the rig measures it`;
  if (t) return `twist measured on the joint rig on ${t}; bending an estimate until the rig measures it`;
  return 'an estimate, until the joint rig (issue 264) measures it';
}

/** The ends of each beam item a join or an item placed at it covers: Set of "x1.a". */
function covered(s) {
  const out = new Set();
  for (const j of s.joins) {
    out.add(`${j.items[0]}.${j.end[0]}`);
    if (/^[ab]$/.test(j.address)) out.add(`${j.items[1]}.${j.address}`);
  }
  for (const it of s.a.items || [])
    if (typeof it.at === 'string') {
      const m = /^([\w-]+)\.([ab])(\.|$)/.exec(it.at.trim());
      if (m) out.add(`${m[1]}.${m[2]}`);
    }
  return out;
}

/**
 * A built assembly's join findings: join.geometry for each join, its model's own findings (join.fitting), join.stiffness
 * for each, and join.end over the beams. @param {object} s a built assembly @param {Function} f the findings' sink
 */
export function joinChecks(s, f) {
  if (!s.joins?.length) return;
  const worlds = placeItems(s.motion, s.jointValues);
  const ids = s.motion.items.map((x) => x[0]);
  const world = (n, what) => {
    const { item, frame: r } = s.motion.address(n, what),
      W = worlds[item];
    const pt = (p) => [0, 1, 2].map((k) => W[4 * k] * p[0] + W[4 * k + 1] * p[1] + W[4 * k + 2] * p[2] + W[4 * k + 3]);
    const dir = (v) => [0, 1, 2].map((k) => W[4 * k] * v[0] + W[4 * k + 1] * v[1] + W[4 * k + 2] * v[2]);
    return { at: pt([r[3], r[7], r[11]]), axis: dir([r[2], r[6], r[10]]), ref: dir([r[0], r[4], r[8]]) };
  };
  const { flush, place, square } = Object.fromEntries(Object.entries(JOIN_CHECK).map(([k, v]) => [k, v.value]));
  for (const j of s.joins) {
    const m = j.model,
      [ai, bi] = j.items,
      refs = { join: j.index, kind: j.kind, a: j.a, b: j.b };
    for (const x of m.findings)
      f(
        x.level,
        `${j.label}: ${x.text.startsWith(`${m.says}: `) ? x.text.slice(m.says.length + 2) : x.text}`,
        x.level === 'fail' || x.level === 'warn' ? `${j.label}: ${x.code.split('.')[1]}` : null,
        { code: x.code, refs: { ...refs, ...x.refs } },
      );
    // where it meets: from the bore the screw goes in where there is one, else the end's centre
    const A = world(`${ai}.${m.a.bores[0] ?? j.end[0]}`, j.name),
      B = world(`${bi}.${j.address}`, j.name);
    if (m.b.end == null) {
      const n = B.axis,
        gap = dot(sub(A.at, B.at), n),
        off = sub(
          sub(A.at, B.at),
          n.map((c) => c * gap),
        ),
        along = dot(off, B.ref),
        aside = Math.hypot(...off.map((c, k) => c - B.ref[k] * along));
      const angle = (Math.acos(Math.max(-1, Math.min(1, -dot(A.axis, n)))) * 180) / Math.PI,
        wrong = [];
      const values = { gap: r3(gap), along: r3(along), across: r3(aside), angle: +angle.toFixed(2) };
      const face = `${bi}'s ${m.b.place} face`,
        end = `${ai}'s end ${j.end}`;
      if (Math.abs(gap) > flush)
        wrong.push(
          gap > 0
            ? `${end} stands ${mm(gap)} mm off ${face}: a gap of ${mm(gap)} mm, where it meets flush. Move ${ai} ${mm(gap)} mm toward ${bi}`
            : `${end} runs ${mm(-gap)} mm into ${face}: move ${ai} ${mm(-gap)} mm back, so it meets the face flush`,
        );
      if (angle > square) wrong.push(`${end} meets ${face} ${mm(+angle.toFixed(2))}° from square`);
      // where a's end meets b instead, and the address that says so
      const meets = () =>
        `: it meets ${bi} ${mm(m.b.distance + along)} mm from its end a, so the join says ` +
        `${bi}.${m.b.place.split('.')[0]}@${mm(m.b.distance + along)}, or ${ai} moves`;
      if (Math.hypot(along, aside) > place)
        wrong.push(
          `${end} is ${along ? `${mm(Math.abs(along))} mm ${along > 0 ? 'toward' : 'away from'} ${bi}'s end b` : ''}` +
            `${along && aside > place ? ' and ' : ''}` +
            `${aside > place ? `${mm(aside)} mm across ${m.b.slot ? "the slot's centre line" : 'the face'}` : ''}` +
            ` from ${j.b}${aside <= place && m.b.distance != null ? meets() : ''}`,
        );
      if (wrong.length)
        f('fail', `${j.label}: ${wrong.join('; ')}`, `${j.label}: geometry`, {
          code: 'join.geometry',
          at: A.at.map(r3),
          between: [A.at.map(r3), B.at.map(r3)],
          values,
          refs,
        });
      else if (!m.findings.some((x) => x.code === 'join.geometry'))
        f(
          'pass',
          `${j.label}: ${end} meets ${face} square and flush at ${mm(m.b.distance)} mm from ${bi}'s end a${m.b.slot && JOINS[j.kind].slot ? ", on the slot's centre line" : ''}`,
          null,
          { code: 'join.geometry', at: A.at.map(r3), values, refs },
        );
    } else {
      // end to end (a splice): the ends meet face to face on one axis; at a corner (mitre, cube, a node): the axes meet
      const gap = Math.hypot(...sub(A.at, B.at)),
        angle = (Math.acos(Math.max(-1, Math.min(1, -dot(A.axis, B.axis)))) * 180) / Math.PI;
      if (j.kind === 'splice') {
        const ok = gap <= flush && angle <= square,
          values = { gap: r3(gap), angle: +angle.toFixed(2) };
        f(
          ok ? 'pass' : 'fail',
          `${j.label}: ` +
            (ok
              ? `${ai}'s end ${j.end} meets ${bi}'s end ${j.address} face to face on one axis`
              : `${ai}'s end ${j.end} and ${bi}'s end ${j.address} are ${mm(gap)} mm apart` +
                `${angle > square ? ` and ${mm(+angle.toFixed(2))}° off one axis` : ''}, where a splice meets end to end`),
          ok ? null : `${j.label}: geometry`,
          { code: 'join.geometry', at: A.at.map(r3), between: [A.at.map(r3), B.at.map(r3)], values, refs },
        );
      } else {
        const w = cross(A.axis, B.axis),
          wl = Math.hypot(...w),
          d = sub(B.at, A.at),
          miss = wl < 1e-9 ? Math.hypot(...cross(d, A.axis)) : Math.abs(dot(d, w)) / wl;
        const reach = Math.max(
          ...[ai, bi].map((id) => {
            const o = s.objects.find((x) => x.id === id)?.beam;
            return o ? Math.hypot(o.profile.width, o.profile.height) : 0;
          }),
        );
        const ok = wl > 1e-9 && miss <= place && gap <= reach + flush,
          values = { miss: r3(miss), gap: r3(gap), angle: +angle.toFixed(2) };
        f(
          ok ? 'pass' : 'fail',
          `${j.label}: ` +
            (ok
              ? `the axes of ${ai} and ${bi} meet at the corner, their ends ${mm(gap)} mm apart`
              : wl <= 1e-9
                ? `${ai} and ${bi} lie along one line, where a ${j.kind} join meets at a corner`
                : miss > place
                  ? `the axes of ${ai} and ${bi} pass ${mm(miss)} mm apart, where a ${j.kind} join's meet at the corner`
                  : `${ai}'s end ${j.end} and ${bi}'s end ${j.address} are ${mm(gap)} mm apart, ` +
                    `more than the beams' ${mm(reach)} mm across: they do not meet`),
          ok ? null : `${j.label}: geometry`,
          { code: 'join.geometry', at: A.at.map(r3), between: [A.at.map(r3), B.at.map(r3)], values, refs },
        );
      }
    }
    // the spring this join puts at a's end in a frame's solve: measured on the joint rig with its date, or an estimate
    // until it is, and it says which
    const k = m.stiffness;
    if (k.bought) {
      const set = k.bought.set,
        own = k.bought.own;
      f(
        'info',
        `${j.label}: taken as ${(k.bending / 1e6).toFixed(3)} N·m/mrad in bending and ` +
          `${(k.twist / 1e6).toFixed(2)} N·m/mrad in twist at ${ai}'s end ${j.end}, ` +
          `${own ? `${set}'s own figures from its rule set (${k.kind}: ${k.bought.rule})` : `the ${j.kind} join's ${k.measured?.bending ? 'figures' : 'estimate'}, as ${set} gives none`}` +
          `: ${restsOn(k)}`,
        null,
        {
          code: 'join.stiffness',
          values: { bending: k.bending, twist: k.twist },
          refs: {
            ...refs,
            ...(j.fitted ? { item: j.fitted.item } : {}),
            set,
            kind_of_value: k.kind,
            measured: k.measured,
            end: k.end,
            rests: k.rests,
          },
        },
      );
      continue;
    }
    if (k.fitting) {
      const fm = k.fitting,
        shared = fm.shareKind === 'measured';
      f(
        'info',
        `${j.label}: taken as ${(k.bending / 1e6).toFixed(3)} N·m/mrad in bending, ` +
          (shared
            ? `${j.fitted.item}'s own by finite elements (${(fm.fe / 1e6).toFixed(3)}) times the ` +
              `${+fm.share.toFixed(3)} a printed ${j.kind} join keeps of it, measured on the joint rig on ${k.measured.bending}`
            : `${j.fitted.item}'s own by finite elements`) +
          ` (${fm.linear} N/mm at its screw under ${fm.load} N, ${fm.margin} times under its ` +
          `plastic's strength, ${fm.grams} g), and ${(k.twist / 1e6).toFixed(2)} N·m/mrad in twist ` +
          `at ${ai}'s end ${j.end}: ` +
          (shared
            ? `twist ${k.measured.twist ? `measured on the joint rig on ${k.measured.twist}` : 'an estimate until the rig measures it'}`
            : 'the slot nuts and lips are not in either, so both are an estimate of the joint until the joint rig ' +
              '(issue 264) measures it'),
        null,
        {
          code: 'join.stiffness',
          values: { bending: k.bending, twist: k.twist },
          refs: {
            ...refs,
            item: j.fitted.item,
            kind_of_value: shared && k.measured.twist ? 'measured' : 'estimate',
            measured: k.measured,
            end: k.end,
            rests: k.rests,
          },
        },
      );
      continue;
    }
    f(
      'info',
      `${j.label}: taken as ` +
        (k.end && Math.abs(k.end.ry - k.end.rz) > 1e-9 * k.end.rz
          ? `${(k.end.ry / 1e6).toFixed(2)} N·m/mrad in bending about its section's x, ` +
            `${(k.end.rz / 1e6).toFixed(2)} about its y,`
          : `${(k.bending / 1e6).toFixed(2)} N·m/mrad in bending`) +
        ` and ${(k.twist / 1e6).toFixed(2)} N·m/mrad in twist at ${ai}'s end ${j.end}` +
        `${k.printed ? ", a printed fitting's share of a bought one's" : ''}` +
        scaledSaid(k) +
        `: ${restsOn(k)}`,
      null,
      {
        code: 'join.stiffness',
        values: { bending: k.bending, twist: k.twist },
        refs: { ...refs, kind_of_value: k.kind, measured: k.measured, end: k.end, rests: k.rests },
      },
    );
  }
  // every beam end joined or capped
  const ends = covered(s),
    beams = s.objects.filter((o) => o.beam && !o.unplaced && ids.includes(o.id)),
    open = [];
  for (const o of beams) for (const e of ['a', 'b']) if (!ends.has(`${o.id}.${e}`)) open.push(`${o.id}.${e}`);
  if (open.length)
    f(
      'warn',
      `${open.length} beam end${open.length > 1 ? 's are' : ' is'} neither joined nor capped: ` +
        `${open.join(', ')}. Give each a join, or an item at the end (an end cap or a foot, ` +
        `${'"at": "' + open[0] + '"'})`,
      `${open.length} open end${open.length > 1 ? 's' : ''}`,
      { code: 'join.end', values: { open: open.length }, refs: { ends: open } },
    );
  else f('pass', `every beam end is joined or capped (${beams.length * 2} ends)`, null, { code: 'join.end' });
}

// what a beam carries: items placed on it, and on those, and so on
function carriedBy(items, id) {
  const on = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const it of items) {
      const at = typeof it.at === 'string' ? it.at.trim().split('.')[0] : null;
      if (at && on.has(at) && !on.has(it.id)) {
        on.add(it.id);
        grew = true;
      }
    }
  }
  return on;
}

// a support said on the beam, or a foot fitted to one of its ends
function supportsOn(a, id, mine) {
  const out = [];
  for (const addr of Object.keys(a.frame?.supports ?? {})) if (mine(addr)) out.push(`the support at ${addr}`);
  for (const it of a.items || []) {
    const kind = it.fitting?.kind ?? (it.bought && /foot|castor/i.test(it.bought) ? 'foot' : null),
      m = typeof it.at === 'string' ? /^([\w-]+)\.([ab])(\.\d+)?$/.exec(it.at.trim()) : null;
    if (m && m[1] === id && /foot|castor/.test(kind ?? '') && !isCastor(it)) out.push(`${it.id}, a ${kind}`);
  }
  return out;
}

// a fasten, a fit or a joint between what the beam carries (mine) and a part it does not (off), leaving out the joins'
// own screws and a fasten's own fits (its screw's and its nut's: the fasten's)
function partsHolding(s, mine, off) {
  const out = [],
    a = s.a,
    joins = new Set(s.joins.flatMap((x) => x.fasten ?? []));
  (a.fasten || []).forEach((x, i) => {
    if (joins.has(i) || !x) return;
    const parts = [x.into, ...(Array.isArray(x.through) ? x.through : [])];
    if (parts.some(mine) && parts.some(off)) out.push(x.note ?? `the fasten of ${parts.filter(Boolean).join(', ')}`);
  });
  for (const x of s.fits || [])
    if (x.fasten == null && ((mine(x.a) && off(x.b)) || (mine(x.b) && off(x.a))))
      out.push(x.label ?? `the fit of ${x.a} and ${x.b}`);
  for (const x of a.joints || []) if (mine(x.child) && off(x.parent)) out.push(`joint ${x.id}`);
  return out;
}

/**
 * What holds a beam besides one join at its end, in words: another join, a support or a foot on it, a fasten or a fit
 * between it (or an item it carries) and a part it does not carry, or a joint that mounts it (or an item it carries)
 * on such a part. A beam held by any of these is no cantilever from the join, so it gets no join.drop. The join's own
 * screws and fitting, and the items the beam carries (a hanger, the mass's hook), hold nothing else.
 * @param {object} s a built assembly @param {object} j one of s.joins @param {string} id the beam it holds at an end
 * @returns {string[]} each thing that also holds it, as the assembly names it
 */
export function heldElsewhere(s, j, id) {
  const on = carriedBy(s.a.items || [], id),
    first = (n) => (typeof n === 'string' ? n.trim().split('.')[0] : null),
    mine = (n) => on.has(first(n)),
    off = (n) => first(n) != null && !on.has(first(n));
  const out = [
    ...s.joins.filter((x) => x !== j && x.items.includes(id)).map((x) => x.label),
    ...supportsOn(s.a, id, mine),
    ...partsHolding(s, mine, off),
  ];
  return [...new Set(out)];
}

const at4 = (W, p) => [0, 1, 2].map((r) => W[4 * r] * p[0] + W[4 * r + 1] * p[1] + W[4 * r + 2] * p[2] + W[4 * r + 3]),
  along4 = (W, v) => [0, 1, 2].map((r) => W[4 * r] * v[0] + W[4 * r + 1] * v[1] + W[4 * r + 2] * v[2]);

// whether a beam lies along the bench, as the joint rig's base beam does: both its ends at the assembly's lowest
function benchOf(s, worlds, ids, down) {
  const height = new Map();
  for (const o of s.objects) {
    const W = worlds[ids.indexOf(o.id)];
    if (!o.beam || o.unplaced || !W) continue;
    height.set(
      o.id,
      [at4(W, [0, 0, 0]), at4(W, [0, 0, o.beam.length])].map((p) => -dot(p, down)),
    );
  }
  const lowest = Math.min(...[...height.values()].flat());
  return (id) => height.has(id) && height.get(id).every((h) => h <= lowest + 1);
}

// a load on a beam held out from a join: where it is, how far out along the beam, the force across it, and which of
// the section's axes it bends about (dx, dy: its share along the section's x and y); null where it is not out along it
function loadOut(W, len, e, P, l, down) {
  const root = at4(W, [0, 0, e === 'a' ? 0 : len]),
    tip = at4(W, [0, 0, e === 'a' ? len : 0]);
  const u = [0, 1, 2].map((c) => (tip[c] - root[c]) / len),
    sx = along4(W, [1, 0, 0]),
    sy = along4(W, [0, 1, 0]);
  const L = dot(sub(P, root), u),
    across = down.map((c, q) => c - u[q] * dot(down, u)),
    share = Math.hypot(...across);
  if (!(L > 0) || !(share > 1e-6)) return null;
  return { L, F: l.mass * 9.80665 * share, dx: dot(across, sx) / share, dy: dot(across, sy) / share };
}

// the frame's own solve of a load on the beam a join holds out, where the solve has both beams and the load on it; the
// joins whose spring comes from the same rule move with it (together: each one's spring as a multiple of this one's)
function solvedFor(fm, j, l, together) {
  const [id, host] = j.items;
  if (!fm.beams.has(id) || !fm.beams.has(host)) return null;
  const fl = fm.loads.find((x) => x.index === l.index);
  return fl && (fl.beam ?? fl.mount?.beam)?.id === id ? joinDropOf(fm, j.index, fl, together) : null;
}

// the other joins whose bending spring is written to the same rule as j's, each with its spring as a multiple of j's:
// a figure written back moves them all, so the spring is worked out with them all moving
function sameRule(s, j, rule) {
  const out = new Map();
  for (const q of s.joins) {
    if (q === j) continue;
    const r = writesTo(q);
    if (r.rule === rule.rule && r.per > 0) out.set(q.index, rule.per / r.per);
  }
  return out;
}

// the drop from the frame's own solve: with the join's spring, and with the join held rigid; null where it is not solved
function frameDrop(at, k) {
  let drop, rigid;
  try {
    drop = at.dropAt(k);
    rigid = at.dropAt(Infinity);
  } catch {
    return null; // (the solve refused the load alone: the drop is not predicted, and the finding says so)
  }
  return Number.isFinite(drop) && Number.isFinite(rigid) ? { drop, rigid } : null;
}

/**
 * join.drop: a beam held by one join at one end and by nothing else (heldElsewhere), a mass hung on it (on the beam, or
 * on an item placed on it). Its drop under the mass is a prediction cad measured takes (<beam>.drop=<mm>) and works back
 * to the join's bending spring, written to the rule the spring came from.
 *
 * Where the frame is solved on supports it is given (frame.supports, or its feet), the drop is the frame's own: the load
 * alone (the dial set to 0 with the hook on), with the join's spring, and with the join held rigid, the difference
 * being the join's turning. Every other join whose spring is written to the same rule moves with it in that solve
 * (sameRule), since a figure written back moves them all: so the spring found gives the drop read once it is written.
 * So a post the join hangs from bends and turns in it too, and cad measured finds the spring that gives the drop read
 * by solving the frame again (joinDropOf, springFor).
 *
 * Where it is not (no supports said: the joint rig, whose base beam is clamped to the bench), the beam it hangs from is
 * taken as held along its length, and only where it lies along the bench, its whole length at the assembly's lowest:
 * d = F L³ / (3 E I) + F L² / k, L from b's face to the load along the beam, E I the beam's across the load, k the
 * join's bending spring. Anywhere else the drop is not predicted, and the finding says how to have it predicted.
 * @param {object} s a built assembly @param {Function} f the findings' sink
 * @param {{ model: object } | null} frame what frameChecks gave: the frame's model where it was solved
 */
export function joinDropChecks(s, f, frame) {
  if (!s.joins?.length) return;
  const loads = (s.motion.loads || [])
      .map((l, i) => ({ ...l, index: i, at: s.a.loads?.[i]?.at }))
      .filter((l) => l.mass != null),
    ids = s.motion.items.map((x) => x[0]);
  if (!loads.length) return;
  const worlds = placeItems(s.motion, s.jointValues),
    G = s.motion.gravity,
    g = Math.hypot(...G) || 1,
    down = G.map((c) => c / g);
  // the frame's solve, where it rests on supports given (not guessed at its lowest ends)
  const fm = frame?.model,
    solved = fm?.supports?.length && fm.supports.every((x) => !x.why.startsWith('a lowest end')) ? fm : null,
    onBench = benchOf(s, worlds, ids, down);
  for (const j of s.joins) {
    const [id] = j.items;
    if (heldElsewhere(s, j, id).length) continue;
    const on = carriedBy(s.a.items || [], id),
      mine = loads.filter((l) => on.has(ids[l.item]));
    if (mine.length) dropOfJoin(s, f, j, mine, { worlds, ids, down, solved, onBench });
  }
}

// one join's join.drop findings, a load at a time
function dropOfJoin(s, f, j, mine, { worlds, ids, down, solved, onBench }) {
  const [id, host] = j.items,
    beam = s.objects.find((o) => o.id === id)?.beam,
    W = worlds[ids.indexOf(id)],
    E = beam?.material?.modulus,
    Ix = beam?.figures?.inertiaX?.value,
    Iy = beam?.figures?.inertiaY?.value,
    k = j.model.stiffness.bending;
  if (!(E > 0 && Ix > 0 && Iy > 0 && W)) {
    f(
      'info',
      `${j.label}: ${id} hangs from this join alone, but its profile gives no second moments or its material no modulus, so its drop is not predicted`,
      null,
      { code: 'join.drop', refs: { join: j.index, beam: id } },
    );
    return;
  }
  const rule = writesTo(j),
    name = `${id}.drop`,
    spring = `${(k / 1e6).toFixed(3)} N·m/mrad spring (${restsOn(j.model.stiffness)})`,
    back = `Measure it with a dial indicator and write it back: cad measured ${s.project}/${s.name} ${name}=<mm>, and the spring goes to ${rule.rule}`,
    together = solved ? sameRule(s, j, rule) : new Map(),
    others = together.size,
    held = others
      ? `this join and the ${others} other${others > 1 ? 's' : ''} whose spring is ${rule.rule} held rigid`
      : 'this join held rigid',
    turns = others
      ? `the joins turning on that rule's figure (this one's ${spring})`
      : `the join turning on its ${spring}`;
  let unsaid = false;
  for (const l of mine) {
    const P = at4(worlds[l.item], [l.frame[3], l.frame[7], l.frame[11]]),
      out = loadOut(W, beam.length, j.end[0], P, l, down);
    if (!out) continue;
    const { L, F, dx, dy } = out,
      where = l.at ?? `${id}`,
      said = `${j.label}: ${id} hangs from it alone, so ${l.mass} kg at ${where}, ${mm(L)} mm out from ${host}'s face, drops it`,
      rig = { force: F, arm: L, rule: rule.rule, per: rule.per, unit: rule.unit, what: rule.what, join: j.label };
    // the frame's own solve: the load alone, with the join's spring and with the join rigid
    const at = solved && solvedFor(solved, j, l, together),
      fd = at && frameDrop(at, k);
    let drop, values, text;
    if (fd) {
      const turning = fd.drop - fd.rigid;
      drop = fd.drop;
      values = { drop: n3(drop), rigid: n3(fd.rigid), join: n3(turning), force: n3(F), arm: n3(L), bending: k };
      Object.assign(rig, { rigid: fd.rigid, from: 'frame', spring: k, others });
      Object.defineProperty(rig, 'dropAt', { value: at.dropAt, enumerable: false });
      text =
        `${said} ${n3(drop)} mm in the frame's own solve, held at ` +
        `${solved.supports.map((x) => x.where).join(', ')}: ${n3(fd.rigid)} mm with ${held} (the ` +
        `beam's own bending and all the frame gives under it) and ${n3(turning)} mm more from ` +
        `${turns}. ${back}, worked out from the same solve`;
    } else if (!at && onBench(host)) {
      const beamDrop = ((F * L ** 3) / (3 * E)) * ((dx * dx) / Iy + (dy * dy) / Ix),
        joinDrop = (F * L * L) / k,
        I = Math.round(dx * dx > 0.5 ? Iy : Ix);
      drop = beamDrop + joinDrop;
      values = { drop: n3(drop), beam: n3(beamDrop), join: n3(joinDrop), force: n3(F), arm: n3(L), bending: k };
      Object.assign(rig, { beam: beamDrop, rigid: beamDrop, from: 'rig', spring: k });
      Object.defineProperty(rig, 'dropAt', { value: (q) => beamDrop + (F * L * L) / q, enumerable: false });
      text =
        `${said} ${n3(drop)} mm: ${n3(beamDrop)} mm the beam's own bending (E ${E} MPa, I ${I} ` +
        `mm⁴) and ${n3(joinDrop)} mm the join turning on its ${spring}. This takes ${host} as held ` +
        `along its length, clamped to the bench as the joint rig's base beam is, since the frame ` +
        `is not solved on supports it is given; on any other frame say how it is held ("frame": { ` +
        `"supports" }) and the drop is taken from the frame's solve. ${back}`;
    } else {
      unsaid = true;
      continue;
    }
    f('info', text, null, {
      code: 'join.drop',
      at: P.map(r3),
      values,
      predict: { name, figure: `drop of ${id} at ${where} under ${l.mass} kg`, value: n3(drop), unit: 'mm', rig },
      refs: { join: j.index, kind: j.kind, beam: id, rule: rule.rule, from: rig.from },
    });
  }
  if (unsaid)
    f(
      'info',
      `${j.label}: ${id} hangs from this join alone, but its drop is not predicted: ` +
        (solved
          ? `the frame's solve does not reach ${id} and ${host}, or does not hold under the load alone`
          : `the frame is not solved on supports it is given, and ${host} does not lie along the bench as the joint ` +
            "rig's base beam does, so how much it gives under the load is not known") +
        `. Say how the frame is held ("frame": { "supports": { "${host}.a": "fixed" } }, or fit ` +
        `its feet) and the drop is taken from the frame's solve`,
      null,
      { code: 'join.drop', refs: { join: j.index, beam: id } },
    );
}

/**
 * The bending spring that makes a join.drop prediction's drop the one measured: a bisection over the spring's give (one
 * over the spring), solving the drop afresh each step (the frame's solve, or the rig's closed form), at most `steps`
 * times. Refused, with why, where no spring can give it: a drop no more than the beam with the join rigid, or more than
 * the join gives at its softest.
 * @param {{ dropAt: (bending: number) => number, rigid: number, spring: number }} rig the prediction's rig
 * @param {number} drop the drop measured, mm @param {number} [steps]
 * @returns {{ spring: number } | { refused: 'stiff' | 'soft' | 'unsolved', most?: number }}
 */
export function springFor(rig, drop, steps = 80) {
  if (!(drop > rig.rigid)) return { refused: 'stiff' };
  const at = (give) => {
    try {
      const d = rig.dropAt(1 / give);
      return Number.isFinite(d) ? d : NaN;
    } catch {
      return NaN;
    }
  };
  // the give that drops it at least as far: from the spring as it is, four times softer each step, to a millionth of it
  let lo = 0,
    hi = 1 / rig.spring,
    most = at(hi),
    n = 0;
  while (most < drop && n < 10) {
    lo = hi;
    hi *= 4;
    most = at(hi);
    n++;
  }
  if (Number.isNaN(most)) return { refused: 'unsolved' };
  if (most < drop) return { refused: 'soft', most };
  for (; n < steps && hi - lo > 1e-12 * hi; n++) {
    const mid = (lo + hi) / 2,
      d = at(mid);
    if (Number.isNaN(d)) return { refused: 'unsolved' };
    if (d < drop) lo = mid;
    else hi = mid;
  }
  if (hi - lo > 1e-6 * hi) return { refused: 'unsolved' };
  return { spring: 2 / (lo + hi) };
}
const n3 = (x) => +Number(x).toFixed(3);

// The rule a join's measured spring is written to, and what to multiply the spring by to get it: a bought fitting's own
// bending_stiffness; a printed fitting's share of its finite-element figure; else the kind's figure for a 20 mm profile
function writesTo(j) {
  const k = j.model.stiffness,
    key = j.kind.replace(/-/g, '_');
  if (k.bought)
    return {
      rule: `${k.bought.set}.bending_stiffness`,
      per: 1,
      unit: 'N mm/rad',
      what: `${k.bought.set}'s bending stiffness, holding a beam's end`,
    };
  if (k.fitting)
    return {
      rule: `joins.${key}_printed_share`,
      per: 1 / k.fitting.fe,
      unit: '',
      what: `a ${j.kind} join with a printed fitting, as a share of the fitting's own bending stiffness by finite elements (${(k.fitting.fe / 1e6).toFixed(3)} N·m/mrad for ${k.fitting.name})`,
    };
  return {
    rule: `joins.${key}_bending`,
    per: 1 / ((k.scale ?? 1) * (k.printed ? JOIN_SCALE.printed.value : 1)),
    unit: 'N mm/rad',
    what: `a ${j.kind} join's bending stiffness, for a 20 mm series profile`,
  };
}
