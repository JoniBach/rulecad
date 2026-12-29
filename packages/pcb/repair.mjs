// After routing: tracks finished and pulled tight, then repairs where a routed track runs too close to a via's hole or
// to another track (viaHoleGaps, viaHoleRepair, gapRepair), and stubs left by a repair taken away.
import { circuitGiven, leftOut, optionsGiven } from './given.mjs';
import { nearestOnSegment, toSegment, traceNets } from './geometry.mjs';

// The design-rule errors tscircuit's checks find on a board, each as its kind and the elements in it, not its
// measurements, which change as tracks move: what each repair compares before and after a change, to keep only a change
// that makes no new error. The checks run on a copy, as they write into the routes they read.
async function designErrors(json) {
  const { runAllChecks } = await import('@tscircuit/checks');
  return (await runAllChecks(structuredClone(json)))
    .filter((e) => /_error$/.test(e.type))
    .map((e) => JSON.stringify([e.type, ...[...new Set(JSON.stringify(e).match(/pcb_[a-z_]+?_\d+/g) || [])].sort()]));
}

// The tracks finished as a fab's engineer asks (@rulecad/smooth's finishCircuit): every track leaving a surface-mount pad
// square to its edge, and every acute corner between tracks of a net filled. Kept tracks are finished too (a redrawn
// one carries rulecad_squared: its first shape, which the checks know as the source's). If the design checks then find
// a new error, the board goes back as it was before finishing
export async function finishTracks(out, board) {
  const { finishCircuit } = await import('@rulecad/smooth');
  const before = new Set(await designErrors(out)),
    was = new Map(out.filter((e) => e.type === 'pcb_trace').map((e) => [e.pcb_trace_id, e]));
  let { json } = finishCircuit(out, { ...(board.clearance ? { clearance: board.clearance } : {}) });
  // A change the design checks then find in a new error is undone (a pair redrawn together, both), the rest kept
  for (let round = 0; round < 6; round++) {
    const fresh = (await designErrors(json)).filter((e) => !before.has(e));
    if (!fresh.length) return void out.splice(0, out.length, ...json);
    const named = new Set(fresh.flatMap((e) => JSON.parse(e).slice(1)));
    const pairs = new Set(
      json
        .filter((e) => e.type === 'pcb_trace' && named.has(e.pcb_trace_id) && e.rulecad_pair)
        .map((e) => e.rulecad_pair),
    );
    const undo = (e) =>
      e.type === 'pcb_trace' && (named.has(e.pcb_trace_id) || (e.rulecad_pair && pairs.has(e.rulecad_pair)));
    let undone = 0;
    json = json.flatMap((e) => {
      if (!undo(e)) return [e];
      if (e.rulecad_fill) {
        undone++;
        return [];
      } // a fill: taken away
      const o = was.get(e.pcb_trace_id);
      if (o && o !== e) {
        undone++;
        return [o];
      } // a redrawn track: as it was
      return [e];
    });
    if (!undone) break; // (a new error in nothing the finish changed: leave the board as it was)
  }
}

// The routed tracks pulled tight (@rulecad/smooth): bend points dropped where a straight run keeps the board's clearance.
// Only the router's tracks move, never drawn or kept ones, with one exception: a kept escape (a source's stub) that a
// routed track turns straight back on is cut back to where the track can leave it cleanly (never its first segment,
// from the pin). Each cut is recorded (rulecad_trimmed on the track, rulecad_shortened on a shortened stub segment) and
// the checks name it. A track the design checks then find in a new error goes back as it was; if a cut is in one, the
// board is smoothed again without cuts
export async function smoothRouted(out, board) {
  const { smoothCircuit } = await import('@rulecad/smooth');
  const before = new Set(await designErrors(out)),
    snapshot = structuredClone(out);
  const run = (withLeads) => {
    const chains = withLeads ? stubChains(out) : new Map();
    const { routes, trimmed } = smoothCircuit(out, {
      movable: (e) => e.rulecad_routed === true,
      ...(board.clearance ? { clearance: board.clearance } : {}),
      leads: (e) => {
        const c = chains.get(e.pcb_trace_id);
        return c && { start: c.start?.lead, end: c.end?.lead };
      },
    });
    const was = new Map(),
      cut = new Set();
    for (const e of out)
      if (e.type === 'pcb_trace' && routes.has(e.pcb_trace_id)) {
        was.set(e.pcb_trace_id, e.route);
        e.route = routes.get(e.pcb_trace_id);
      }
    for (const [id, sides] of trimmed)
      for (const side of ['start', 'end'])
        if (sides[side]) {
          const chain = chains.get(id)[side],
            lead = sides[side],
            k = lead.length,
            track = out.find((x) => x.type === 'pcb_trace' && x.pcb_trace_id === id);
          // the chain's segments, root first: those wholly past the new joint go, the one it lands on is shortened
          const segs = [...chain.segs].reverse(),
            gone = segs.slice(k - 1),
            last = segs[k - 2],
            at = lead[k - 1];
          const end = chain.lead[k - 1],
            moved = Math.hypot(end.x - at.x, end.y - at.y) > 1e-9;
          track.rulecad_trimmed = [
            ...(track.rulecad_trimmed || []),
            ...gone.map((g) => ({ a: { ...g.trace.route[0] }, b: { ...g.trace.route[1] } })),
          ];
          for (const g of gone) {
            out.splice(out.indexOf(g.trace), 1);
            cut.add(g.trace.pcb_trace_id);
          }
          if (moved) {
            last.trace.rulecad_shortened = {
              a: { x: last.trace.route[0].x, y: last.trace.route[0].y },
              b: { x: last.trace.route[1].x, y: last.trace.route[1].y },
            };
            const p = last.trace.route.find((q) => Math.hypot(q.x - end.x, q.y - end.y) < 1e-6);
            p.x = at.x;
            p.y = at.y;
            cut.add(last.trace.pcb_trace_id);
          }
          if (gone.length || moved) track.rulecad_cut = (track.rulecad_cut || 0) + 1; // escapes cut back from this track
          cut.add(id);
        }
    return { was, cut };
  };
  let { was, cut } = run(true);
  const fresh = async () => (await designErrors(out)).filter((x) => !before.has(x));
  if (cut.size && (await fresh()).some((e) => [...cut].some((id) => e.includes(`"${id}"`)))) {
    // a cut in a new error: none, then
    out.splice(0, out.length, ...snapshot);
    ({ was } = run(false));
  }
  for (let round = 0; round < 5 && was.size; round++) {
    // (a track put back can be in the way of one pulled tight round its new path: again)
    let back = 0;
    for (const e of await fresh())
      for (const [id, route] of was)
        if (e.includes(`"${id}"`)) {
          out.find((x) => x.type === 'pcb_trace' && x.pcb_trace_id === id).route = route;
          was.delete(id);
          back++;
        }
    if (!back) break;
  }
}

/**
 * Each via's hole against the tracks of other nets near it: { via, gap (hole edge to track edge, mm), at, kept (the
 * via and the track both a source's own copper), trace, seg (the segment's index) }: the nearest track for each via,
 * or (all) every track segment closer than under
 */
export function viaHoleGaps(json, o = {}) {
  circuitGiven('viaHoleGaps', json, { board: false });
  optionsGiven('viaHoleGaps', o, {
    under: leftOut({ is: 'a number', ok: (v) => typeof v === 'number' && !Number.isNaN(v) }),
  });
  return holeGaps(json, o);
}
/**
 * The same with nothing checked, for the repairs and the checks, which measure a board they have built or checked.
 * @param {object[]} json @param {{ all?: boolean, under?: number }} [o]
 * @returns {{ via: object, gap: number, at: { x: number, y: number }, kept: boolean, trace: object, seg: number }[]}
 */
export function holeGaps(json, { all = false, under = Infinity } = {}) {
  const nets = traceNets(json);
  const traceOf = new Map(json.filter((e) => e.type === 'pcb_trace').map((t) => [t.pcb_trace_id, t]));
  const netOf = (t) => (t?.source_trace_id && nets.has(t.source_trace_id) ? nets.find(t.source_trace_id) : null);
  const segs = json
    .filter((e) => e.type === 'pcb_trace')
    .flatMap((t) =>
      t.route
        .slice(1)
        .map((q, i) => [t.route[i], q, t, i])
        .filter(([p, q]) => p.route_type === 'wire' && q.route_type === 'wire' && p.layer === q.layer),
    );
  const out = [];
  for (const v of json.filter((e) => e.type === 'pcb_via')) {
    const vt = traceOf.get(v.pcb_trace_id),
      net = netOf(vt);
    let best = null;
    for (const [a, b, t, i] of segs) {
      if (t === vt || (net != null && netOf(t) === net)) continue;
      if (
        Math.min(a.x, b.x) - 2 > v.x ||
        Math.max(a.x, b.x) + 2 < v.x ||
        Math.min(a.y, b.y) - 2 > v.y ||
        Math.max(a.y, b.y) + 2 < v.y
      )
        continue;
      const { d, p } = nearestOnSegment(v, a, b),
        gap = d - v.hole_diameter / 2 - Math.max(a.width ?? 0, b.width ?? 0) / 2;
      const found = { via: v, gap, at: p, kept: !!(vt?.rulecad_kept && t.rulecad_kept), trace: t, seg: i };
      if (all) {
        if (gap < under) out.push(found);
      } else if (!best || gap < best.gap) best = found;
    }
    if (best) out.push(best);
  }
  return out;
}

// A routed track closer to a via's hole than the fab allows (JLCPCB measures from the hole, so a small via's thin ring
// leaves less room than the copper clearance): necked down where it passes (to neck, the fab's smallest track) if
// that's room enough, else bowed out round the via by what it lacks, the segment's middle stretch moved off, its ends
// where they were; last, a via still a little close moved away by what it lacks. A change the design checks then find in
// a new error goes back
export async function viaHoleRepair(out, gapMin, neck = 0) {
  const before = new Set(await designErrors(out)),
    tried = new Set();
  const short = () => holeGaps(out, { all: true, under: gapMin - 1e-6 }).filter((g) => g.trace.rulecad_routed);
  const width = (g) => Math.max(g.trace.route[g.seg].width ?? 0, g.trace.route[g.seg + 1].width ?? 0);
  const necked = (r, i) =>
    r.map((q, k) => (k === i || k === i + 1 ? { ...q, width: Math.min(q.width ?? neck, neck) } : q));
  // First, necked down where they pass (nothing moves, so nothing new comes close): every segment that's then far enough
  if (neck)
    for (const g of short())
      if (width(g) > neck && g.gap + (width(g) - neck) / 2 >= gapMin) g.trace.route = necked(g.trace.route, g.seg);
  // Then the rest bowed out round the via (and necked, so the bow is smaller), one per track a round, each checked
  for (let round = 0; round < 6; round++) {
    const was = new Map(),
      done = new Set();
    for (const g of short().sort((x, y) => x.gap - y.gap)) {
      const t = g.trace,
        key = `${t.pcb_trace_id}:${g.via.pcb_via_id}`;
      if (done.has(t.pcb_trace_id) || tried.has(key)) continue; // (one bow a track a round: its segments' places change)
      let r = t.route;
      const w = width(g),
        thin = neck && w > neck ? neck : w,
        a = r[g.seg],
        b = r[g.seg + 1],
        len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1e-6) continue;
      if (thin < w) r = necked(r, g.seg);
      const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len },
        off = { x: g.at.x - g.via.x, y: g.at.y - g.via.y },
        d = Math.hypot(off.x, off.y);
      const n = d > 1e-9 ? { x: off.x / d, y: off.y / d } : { x: -u.y, y: u.x },
        need = gapMin - g.gap - (w - thin) / 2 + 0.01;
      const along = (g.at.x - a.x) * u.x + (g.at.y - a.y) * u.y,
        half = g.via.outer_diameter / 2 + need + 0.15; // the stretch beside the via
      const s0 = Math.max(0, along - half),
        s1 = Math.min(len, along + half),
        ramp = Math.min(need * 2, s0, len - s1);
      const pt = (s, k) => {
        const { start_pcb_port_id, end_pcb_port_id, ...q } = {
          ...r[g.seg],
          width: thin,
          x: a.x + u.x * s + n.x * k,
          y: a.y + u.y * s + n.y * k,
        };
        return q;
      };
      const bow = [ramp > 0 ? pt(s0 - ramp, 0) : null, pt(s0, need), pt(s1, need), ramp > 0 ? pt(s1 + ramp, 0) : null]
        .filter(Boolean)
        .filter((q) => Math.hypot(q.x - a.x, q.y - a.y) > 1e-6 && Math.hypot(q.x - b.x, q.y - b.y) > 1e-6);
      was.set(t.pcb_trace_id, { route: t.route, key });
      t.route = [...r.slice(0, g.seg + 1), ...bow, ...r.slice(g.seg + 1)];
      done.add(t.pcb_trace_id);
    }
    if (!was.size) break;
    // a bow in a new error: the track as it was before it, and that bow not tried again
    for (const e of (await designErrors(out)).filter((x) => !before.has(x)))
      for (const [id, w] of was)
        if (e.includes(`"${id}"`)) {
          out.find((x) => x.type === 'pcb_trace' && x.pcb_trace_id === id).route = w.route;
          tried.add(w.key);
          was.delete(id);
        }
  }
  // Last, a router's via still a little close (its track can't bow: no room): the via nudged (with its own track's ends
  // there) a few hundredths of a millimetre, the first way round that clears every track near it, each move checked
  const vias = new Map(out.filter((e) => e.type === 'pcb_via').map((v) => [v.pcb_via_id, v]));
  for (const g of short()) {
    const v = vias.get(g.via.pcb_via_id),
      own = out.find((e) => e.type === 'pcb_trace' && e.pcb_trace_id === v.pcb_trace_id);
    if (!own?.rulecad_routed || tried.has(`via:${v.pcb_via_id}`)) continue;
    tried.add(`via:${v.pcb_via_id}`);
    const was_ = { x: v.x, y: v.y, route: own.route },
      at = (q) => Math.hypot(q.x - was_.x, q.y - was_.y) < 1e-6;
    const place = (x, y) => {
      v.x = x;
      v.y = y;
      own.route = was_.route.map((q) => (at(q) ? { ...q, x, y } : q));
    };
    const worst = () =>
      Math.min(
        gapMin,
        ...holeGaps(out, { all: true, under: gapMin })
          .filter((h) => h.via === v)
          .map((h) => h.gap),
      );
    let fixed = false;
    for (const step of [0.01, 0.02, 0.03, 0.05]) {
      for (let k = 0; k < 16 && !fixed; k++) {
        const t = (k / 16) * 2 * Math.PI;
        place(was_.x + Math.cos(t) * step, was_.y + Math.sin(t) * step);
        if (worst() >= gapMin - 1e-6 && !(await designErrors(out)).some((x) => !before.has(x))) fixed = true;
      }
      if (fixed) break;
    }
    if (!fixed) place(was_.x, was_.y);
  }
}

// Routed tracks of different nets a hair closer than the fab's least gap (the design checks allow a little; a fab's
// rule doesn't): each routed segment of the pair necked down where they pass (to neck), which opens the gap by half the
// width it loses, each change checked
export async function gapRepair(out, gapMin, neck) {
  const nets = traceNets(out);
  const netOf = (t) => (nets.has(t.source_trace_id) ? nets.find(t.source_trace_id) : t.pcb_trace_id);
  const ps = (p, o) => toSegment(p, o.a, o.b);
  const segs = out
    .filter((e) => e.type === 'pcb_trace')
    .flatMap((t) =>
      t.route
        .slice(1)
        .map((q, i) => ({ t, i, a: t.route[i], b: q }))
        .filter((g) => g.a.route_type === 'wire' && g.b.route_type === 'wire' && g.a.layer === g.b.layer),
    );
  const w = (g) => Math.max(g.a.width ?? 0, g.b.width ?? 0),
    before = new Set(await designErrors(out)),
    was = new Map();
  for (let x = 0; x < segs.length; x++)
    for (let y = x + 1; y < segs.length; y++) {
      const g = segs[x],
        h = segs[y];
      if (g.t === h.t || g.a.layer !== h.a.layer || netOf(g.t) === netOf(h.t)) continue;
      if (Math.min(g.a.x, g.b.x) > Math.max(h.a.x, h.b.x) + 1 || Math.min(h.a.x, h.b.x) > Math.max(g.a.x, g.b.x) + 1)
        continue;
      const d = Math.min(ps(g.a, h), ps(g.b, h), ps(h.a, g), ps(h.b, g)) - w(g) / 2 - w(h) / 2;
      if (d <= 1e-6 || d >= gapMin - 1e-9) continue;
      for (const s of [g, h])
        if (s.t.rulecad_routed && w(s) > neck) {
          if (!was.has(s.t.pcb_trace_id)) was.set(s.t.pcb_trace_id, s.t.route);
          s.t.route = s.t.route.map((q, k) =>
            k === s.i || k === s.i + 1 ? { ...q, width: Math.min(q.width ?? neck, neck) } : q,
          );
          s.a = s.t.route[s.i];
          s.b = s.t.route[s.i + 1];
        }
    }
  for (const e of (await designErrors(out)).filter((x) => !before.has(x)))
    for (const [id, route] of was)
      if (e.includes(`"${id}"`)) {
        out.find((x) => x.type === 'pcb_trace' && x.pcb_trace_id === id).route = route;
        was.delete(id);
      }
}

// Each routed track's kept escape at either end: the stub of the source's track it carries on from (its end not on a
// pad), followed back from the joint segment by segment while it's a single line on one layer, stopping at a via or a
// branch. -> Map(pcb_trace_id -> { start, end }), each { lead: points from the stub's root to the joint, segs: the stub's
// segments, from the joint back }
export function stubChains(out) {
  const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-6;
  const routed = out.filter((e) => e.type === 'pcb_trace' && e.rulecad_routed);
  const kept = out.filter((e) => e.type === 'pcb_trace' && e.rulecad_kept);
  const chains = new Map();
  for (const t of routed)
    for (const side of ['start', 'end']) {
      const J = side === 'start' ? t.route[0] : t.route.at(-1);
      if (J.route_type !== 'wire' || J.start_pcb_port_id || J.end_pcb_port_id) continue; // on a pad: no stub
      if (routed.filter((u) => [u.route[0], u.route.at(-1)].some((p) => near(p, J))).length !== 1) continue; // other tracks meet there
      const mine = kept.filter((k) => k.source_trace_id === t.source_trace_id);
      const lead = [{ x: J.x, y: J.y, layer: J.layer }],
        segs = [],
        used = new Set();
      for (let cur = J; ;) {
        if (mine.some((k) => k.route[1]?.route_type === 'via' && near(k.route[0], cur))) break; // a via: the stub changes layer here
        const next = mine.filter(
          (k) =>
            !used.has(k) &&
            k.route.length === 2 &&
            k.route.every((p) => p.route_type === 'wire' && p.layer === J.layer) &&
            k.route.some((p) => near(p, cur)),
        );
        if (next.length !== 1) break;
        const k = next[0],
          far = near(k.route[0], cur) ? k.route[1] : k.route[0];
        used.add(k);
        segs.push({ trace: k });
        lead.push({ x: far.x, y: far.y, layer: J.layer });
        cur = far;
      }
      if (segs.length >= 2)
        chains.set(t.pcb_trace_id, { ...chains.get(t.pcb_trace_id), [side]: { lead: lead.reverse(), segs } });
    }
  return chains;
}
