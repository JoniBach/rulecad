// frame.tip: whether a frame standing free on its feet tips over, under its weight and what it carries alone, and
// under the side push frame.rack racks it with.
//
// A foot stands on the floor: the floor pushes it up and never pulls it down. The frame solve holds each foot both
// ways (it has to, to be solved at all), so a foot the frame would lift off is held down by the solve, and no figure
// of the solve says the frame tips. This check does not read how the solve shares the load among the feet: it reads
// the sum of what the feet give (their forces and their moments, a fixed foot's moment counting as the floor pulling
// one side of it down), which is the frame's weight and loads whatever the joins' springs, and takes moments about
// each line the frame could tip over: each edge of the outline round its feet, seen from above. Over an edge, the
// weight's moment about it holds the frame down (restoring) and the push's turns it over (overturning); where the
// push's moment is the larger, the feet on the other side lift and the frame falls. The feet are taken at their beam
// ends' axes, so the outline is the smallest it can be: a foot's pad standing wider only adds to what holds it.
//
// A push that lasts a moment (a joint's load marked brief: a belt's push, or a motor's reaction, while it accelerates)
// may only rock a frame on its feet, so the check tells it from the loads that last. Over each edge, a case with a
// brief push is read twice: with its brief pushes taken off (what they add to the feet is their own force and moment,
// so no second solve is needed), and with those of them that turn the frame over that edge put back. A brief push that
// steadies the frame there is in neither reading: nothing says it acts when another does, or that it is still acting
// when the frame would fall. A frame the loads that last tip over fails; one that tips only while a brief push acts is
// warned, the push named. A stalled motor pushes on its stop and back on its own mount, equal and opposite, and turns
// the frame over nothing: its case is read on its weights, as one that lasts.
//
// Only a frame standing free is checked: on its feet, or on its lowest ends where nothing says where it is held.
// Supports said in "frame": { "supports" } are where it is held (bolted to a bench, clamped to a wall), both ways,
// and are not checked for tipping.
// Units: mm, N, N·mm.

import { dot, sub, add, scale, cross, unit } from './check-vectors.mjs';

const n3 = (x, d = 3) => String(+Number(x).toFixed(d)),
  r3 = (x) => +Number(x).toFixed(3),
  fig = (x) => String(+Number(x).toPrecision(3));
const and = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : (xs[0] ?? ''));

// within this many mm of an edge, a foot is on it (it stays down as the frame tips over that edge)
const ON_EDGE = 1;

/**
 * The outline round points on the floor, seen from above: its corners in order round it (Andrew's monotone chain).
 * @param {{ u: number, v: number }[]} pts @returns {number[]} indices of the outline's corners, anticlockwise
 */
function outline(pts) {
  const ix = pts.map((_, i) => i).sort((a, b) => pts[a].u - pts[b].u || pts[a].v - pts[b].v);
  const turn = (o, a, b) =>
    (pts[a].u - pts[o].u) * (pts[b].v - pts[o].v) - (pts[a].v - pts[o].v) * (pts[b].u - pts[o].u);
  const half = (order) => {
    const h = [];
    for (const i of order) {
      while (h.length >= 2 && turn(h[h.length - 2], h[h.length - 1], i) <= 1e-9) h.pop();
      h.push(i);
    }
    h.pop();
    return h;
  };
  return [...half(ix), ...half([...ix].reverse())];
}

/**
 * How a frame standing free on its feet tips over: for each case solved under weight, the moment its weight holds it
 * down with about each edge of its feet's outline, as solved (`hold`), with the case's brief pushes taken off (`last`:
 * the loads that last alone) and, edge by edge, with the brief pushes that turn it over that edge put back
 * (`over[i].with`); the cases the loads that last tip it in (`falls`) and those only a brief push tips it in
 * (`rocks`); and each way it is racked, the least side push at its top that tips it, over which feet, lifting which,
 * in any reading and under the loads that last alone (`last`). Null when the frame is held where
 * "frame": { "supports" } says (`held` then names them) or stands on fewer than two places.
 * @param {object} fm frameModelOf's model (its briefPushes gives a case's brief pushes; without it every case lasts)
 * @param {{ case: { label: string, held?: boolean }, spring: { reactions: Record<string, number[]> } }[]} results each
 *   case's solve
 * @param {{ F: number, top: string[], loadFrom: string } | null} rk rackOf's push, or null where it has no height
 * @param {{ dir: number[], name: string }[]} ways the two ways across the frame it is racked (sideways(down))
 */
export function tipOf(fm, results, rk, ways) {
  const kept = fm.supports.filter((sp) => fm.nodeAt(sp.beam, sp.z) != null);
  if (kept.some((sp) => sp.said)) return { held: kept.map((sp) => sp.where) };
  const up = scale(fm.down, -1),
    [e1, e2] = ways.map((w) => w.dir);
  const feet = [];
  for (const sp of kept) {
    const node = fm.nodeAt(sp.beam, sp.z);
    if (!feet.some((x) => x.node === node)) {
      const p = fm.nodes[node];
      feet.push({ where: sp.where, node, p, u: dot(p, e1), v: dot(p, e2) });
    }
  }
  if (!feet.length) return null;
  // the edges the frame can tip over: each with a foot on it, its outward normal on the floor and the axis it turns
  // about as it tips that way (up × the normal: turning about it lifts what lies inside)
  const hull = outline(feet);
  const edges = [];
  const span = Math.max(...feet.map((a) => Math.max(...feet.map((b) => Math.hypot(a.u - b.u, a.v - b.v)))));
  let line = false;
  const flat = (v) => sub(v, scale(up, dot(v, up))),
    mid = scale(
      feet.reduce((t, x) => [t[0] + x.p[0], t[1] + x.p[1], t[2] + x.p[2]], [0, 0, 0]),
      1 / feet.length,
    );
  if (hull.length >= 3) {
    for (let i = 0; i < hull.length; i++) {
      const a = feet[hull[i]],
        b = feet[hull[(i + 1) % hull.length]];
      let n = unit(cross(sub(b.p, a.p), up));
      if (dot(flat(sub(mid, a.p)), n) > 0) n = scale(n, -1); // (outward: away from the middle of the feet)
      edges.push({ q: a.p, n });
    }
  } else if (span > ON_EDGE) {
    // feet in one line: the frame can tip over either end of the line; across it, nothing but the feet's pads holds it
    line = true;
    const [a, b] = [feet[hull[0]], feet[hull[hull.length - 1]]],
      along = unit(flat(sub(b.p, a.p)));
    edges.push({ q: b.p, n: along }, { q: a.p, n: scale(along, -1) });
  } else return null;
  for (const e of edges) {
    e.t = cross(up, e.n);
    e.on = feet.filter((x) => Math.abs(dot(sub(x.p, e.q), e.n)) <= ON_EDGE).map((x) => x.where);
    e.lift = feet.filter((x) => dot(sub(x.p, e.q), e.n) < -ON_EDGE).map((x) => x.where);
  }
  // about each edge: the moment of loads (their force A, their moment M about the origin) turning the frame over it;
  // above 0 tips it, so the weight's hold is the negative
  const turns = (A, M) => edges.map((e) => dot(sub(M, cross(e.q, A)), e.t));
  // the weight in loads summed to the force A, and whether a reading's loads turn the frame over its edge: beyond a
  // hundredth of a mm of its weight's lever
  const weight = (A) => Math.max(0, dot(A, fm.down)),
    beyond = (x) => x.hold < -0.01 * Math.max(x.W, 1e-9);
  // each case: what the feet give, summed, is the weight and loads the other way round
  const cases = results.map((r) => {
    let A = [0, 0, 0],
      M = [0, 0, 0];
    for (const [n, six] of Object.entries(r.spring.reactions)) {
      const F = six.slice(0, 3),
        p = fm.nodes[n];
      A = sub(A, F);
      M = sub(M, [six[3] + cross(p, F)[0], six[4] + cross(p, F)[1], six[5] + cross(p, F)[2]]);
    }
    const W = weight(A),
      hold = turns(A, M).map((t) => -t);
    // the case's brief pushes, each with what it turns the frame over each edge with
    const brief = (r.case.held === false ? (fm.briefPushes?.(r.case) ?? []) : []).map(({ on, load }) => {
      const m = load.moment ?? [0, 0, 0],
        c = cross(fm.nodes[load.node], load.force);
      return { on, A: load.force, M: [m[0] + c[0], m[1] + c[1], m[2] + c[2]] };
    });
    for (const b of brief) b.turn = turns(b.A, b.M);
    // the case with every brief push taken off: the loads that last alone
    const Al = brief.reduce((t, b) => sub(t, b.A), A),
      Wl = brief.length ? weight(Al) : W,
      holdl = hold.map((h, i) => h + brief.reduce((t, b) => t + b.turn[i], 0));
    // (a turn under a billionth of the largest in the case is none: a push along an edge turns the frame over it with
    // nothing but the sums' rounding)
    const none = 1e-9 * Math.max(0, ...holdl.map(Math.abs), ...brief.flatMap((b) => b.turn.map(Math.abs)));
    // over each edge, two readings. `last`: the loads that last alone (it says `less` where a brief push it leaves out
    // turns the frame about that edge either way). `with`: those and the brief pushes that turn the frame over that
    // edge, the ones that steady it there left out (`alone` where there is one), since nothing says two brief pushes
    // act at one time; null where no brief push turns it over that edge. Under the loads that last it `falls`; only
    // while a brief push acts, it `rocks`
    const over = edges.map((_, i) => {
      const tip = brief.filter((b) => b.turn[i] > none),
        steady = brief.some((b) => b.turn[i] < -none);
      const last = { W: Wl, hold: holdl[i], ...(tip.length || steady ? { less: true } : {}) },
        put = tip.length
          ? {
              W: weight(tip.reduce((t, b) => add(t, b.A), Al)),
              hold: holdl[i] - tip.reduce((t, b) => t + b.turn[i], 0),
              brief: tip.map((b) => b.on),
              ...(steady ? { alone: true } : {}),
            }
          : null;
      return { last, with: put, falls: beyond(last), rocks: !beyond(last) && put != null && beyond(put) };
    });
    return { label: r.case.label, W, hold, last: { W: Wl, hold: holdl }, brief, over };
  });
  // under its loads alone, with no push at the top: the cases the loads that last turn it over an edge in, and those
  // only a brief push does (the pushes that turn it that way named)
  const falls = [],
    rocks = [];
  for (const c of cases)
    c.over.forEach((o, i) => {
      const at = { case: c.label, edge: i };
      if (o.falls) falls.push({ ...at, moment: -o.last.hold, W: o.last.W, ...(o.last.less ? { less: true } : {}) });
      else if (o.rocks) rocks.push({ ...at, ...o.with, moment: -o.with.hold, hold: o.last.hold });
    });
  // each way it is racked, both senses: the least push at the top that turns it over an edge, in any reading of any
  // case (`worst`), under the loads that last alone (`last`: the same where no brief push turns it), and in any reading
  // but those with a brief push over an edge that a brief push tips it over by itself, in any case (`pushed`: that edge
  // is warned of by itself, with no push at the top)
  const rocked = new Set(rocks.map((x) => x.edge));
  const pushes = [];
  if (rk)
    for (const { dir, name } of ways) {
      let worst = null,
        last = null,
        pushed = null;
      for (const sense of [1, -1]) {
        const d = scale(dir, sense);
        edges.forEach((e, i) => {
          // the push's moment about the edge per newton: its arm, in mm
          const arm = rk.top.reduce((t, n) => t + dot(cross(sub(fm.nodes[n], e.q), d), e.t), 0) / rk.top.length;
          if (!(arm > 1e-6)) return;
          for (const c of cases) {
            const o = c.over[i],
              read = (x) => ({ ...x, tips: Math.max(0, x.hold) / arm, arm, case: c.label, edge: i, d }),
              lasting = read(o.last),
              full = o.with ? read(o.with) : lasting,
              stands = rocked.has(i) ? lasting : full;
            if (!worst || full.tips < worst.tips) worst = full;
            if (!pushed || stands.tips < pushed.tips) pushed = stands;
            if (!last || lasting.tips < last.tips) last = lasting;
          }
        });
      }
      if (!worst) continue;
      const feetOf = (x) => ({ ...x, on: edges[x.edge].on, lift: edges[x.edge].lift });
      pushes.push({
        name,
        dir,
        ...feetOf(worst),
        last: feetOf(last),
        pushed: feetOf(pushed),
        // (only a brief push brings it this low: the two within a billionth are one figure)
        briefly: worst.tips < last.tips - 1e-9 * Math.max(1, last.tips),
      });
    }
  return { feet, edges, cases, falls, rocks, pushes, line, multi: results.length > 1 };
}

// brief pushes in words ("the brief push on x (5 N) acts"), and as a finding's refs give them
const briefActs = (xs) =>
  and(
    xs.map(
      (x) =>
        `the brief ${x.unit === 'N' ? 'push' : 'torque'} on ${x.joint.id} ` +
        `(${fig(x.value)} ${x.unit}${x.note ? `: ${x.note}` : ''})`,
    ),
  ) + (xs.length > 1 ? ' act' : ' acts');
const briefRefs = (xs) =>
  xs.map((x) => ({ joint: x.joint.id, value: r3(x.value), unit: x.unit, note: x.note ?? null }));

// a case in words: one read without its brief pushes, or without those that steady the frame, says so
const caseSaid = (x) =>
  `${x.case}${x.less ? ', its brief pushes left out' : x.alone ? ', the brief pushes that steady it left out' : ''}`;

/**
 * frame.tip's findings from tipOf: a fail where the frame tips under the loads that last alone, a warn where it tips
 * only while a brief push acts (the push named), and each way it is racked, a fail where a push less than frame.rack's
 * tips it over under the loads that last, a warn where it does so only with a brief push added (else a pass with the
 * push that would; refs.brief names the brief pushes a figure is read with). An info where it is held where
 * "frame": { "supports" } says, or stands on its feet in one line.
 * @param {ReturnType<typeof tipOf>} tip @param {{ F: number, loadFrom: string } | null} rk @param {Function} f the check's finding writer
 */
export function tipCheck(tip, rk, f) {
  if (!tip) return;
  if (tip.held) {
    f(
      'info',
      `the frame is held where "frame": { "supports" } says (${and(tip.held)}), both ways, as bolted or clamped down: it is not checked for tipping over. Standing free, give it feet instead, and frame.tip checks it`,
      null,
      { code: 'frame.tip', refs: { held: tip.held } },
    );
    return;
  }
  const edgeSaid = (i) => and(tip.edges[i].on),
    liftSaid = (i) => (tip.edges[i].lift.length ? and(tip.edges[i].lift) : 'the rest of it');
  const seen = new Set();
  for (const x of tip.falls) {
    if (seen.has(x.edge)) continue;
    seen.add(x.edge);
    f(
      'fail',
      `under its own weight and what it carries${tip.multi ? ` (${caseSaid(x)})` : ''}, the frame tips over ${edgeSaid(x.edge)}: what it carries and the loads on it turn it over them with ${fig(x.moment)} N·mm more than its weight holds it down with (${fig(x.W)} N in all), lifting ${liftSaid(x.edge)}. Move what it carries in over its feet, widen its base, or bolt it down and say so with "frame": { "supports" }`,
      `tips over ${edgeSaid(x.edge)}`,
      {
        code: 'frame.tip',
        values: { weight: r3(x.W), beyond: r3(x.moment), tips: 0 },
        refs: { case: x.case, on: tip.edges[x.edge].on, lifts: tip.edges[x.edge].lift },
      },
    );
  }
  rockFindings(tip, seen, f, edgeSaid, liftSaid);
  if (tip.line)
    f(
      'info',
      `the frame stands on ${and(tip.feet.map((x) => x.where))}, in one line: across that line only its feet's pads hold it up, which the frame model does not have, so its tipping is judged along the line alone`,
      null,
      { code: 'frame.tip', refs: { feet: tip.feet.map((x) => x.where) } },
    );
  if (rk && !tip.falls.length) for (const p of tip.pushes) pushFinding(tip, rk, p, f);
}

// frame.tip's warnings of a frame that tips with no push at the top only while a brief push acts: over an edge the
// loads that last hold it down on (not one in `seen`, which they tip it over), once an edge, on the case that turns
// it over the furthest, the brief pushes named. Where the loads that last tip it over another edge, it does not say
// the frame stands under them, only that they do not tip it over this one
function rockFindings(tip, seen, f, edgeSaid, liftSaid) {
  const rocked = new Map();
  for (const x of tip.rocks ?? [])
    if (!seen.has(x.edge) && !(rocked.get(x.edge)?.moment >= x.moment)) rocked.set(x.edge, x);
  for (const x of rocked.values()) {
    f(
      'warn',
      `while ${briefActs(x.brief)} (${caseSaid(x)}), the frame tips over ${edgeSaid(x.edge)}: its loads then turn it over them with ${fig(x.moment)} N·mm more than its weight holds it down with (${fig(x.W)} N in all), lifting ${liftSaid(x.edge)}. A push that brief may only rock it on its feet, so this is a warning: under the loads that last alone ${tip.falls.length ? 'it does not tip over them' : 'it stands'}, held down with ${fig(x.hold)} N·mm. ${BRIEF_FIX}`,
      `tips over ${edgeSaid(x.edge)} under a brief push`,
      {
        code: 'frame.tip',
        values: { weight: r3(x.W), beyond: r3(x.moment), tips: 0, lastingHold: r3(x.hold) },
        refs: { case: x.case, on: tip.edges[x.edge].on, lifts: tip.edges[x.edge].lift, brief: briefRefs(x.brief) },
      },
    );
  }
}

// frame.tip's finding for one way the frame is racked: the side push at the top against the least that tips it
function pushFinding(tip, rk, p, f) {
  const last = p.last ?? p,
    q = p.pushed ?? p;
  // under the loads that last the push tips it: a fail. Only with a brief push added: a warning (over an edge a brief
  // push tips it over with no push at the top, that is warned of above, and the brief pushes are left out here)
  const level = last.tips < rk.F ? 'fail' : q.tips < rk.F ? 'warn' : 'pass',
    x = level === 'fail' ? last : q,
    over = level !== 'pass',
    turning = rk.F * x.arm;
  const pushed = `pushed ${p.name} at the top with ${n3(rk.F, 1)} N (${rk.loadFrom}), the frame`,
    sums = `over ${and(x.on)}, the push turns it with ${fig(turning)} N·mm (${n3(rk.F, 1)} N at ${n3(x.arm, 1)} mm above them) and its ${fig(x.W)} N holds it down with ${fig(x.hold)} N·mm${tip.multi ? ` (${caseSaid(x)})` : ''}, so ${fig(x.tips)} N there tips it, lifting ${and(x.lift)}`;
  const text =
    level === 'warn'
      ? `${pushed} tips only while ${briefActs(x.brief ?? [])}: ${sums}, ${n3(x.tips / rk.F, 2)} times the push. A push that brief may only rock it on its feet, so this is a warning: under the loads that last alone ${fig(last.tips)} N tips it, ${n3(last.tips / rk.F, 2)} times the push. ${BRIEF_FIX}`
      : `${pushed} ${over ? 'tips' : 'stands'}: ${sums}${over ? `. Widen its base, carry the weight lower or nearer the middle, add weight low down, or bolt it down and say so with "frame": { "supports" }` : `: ${n3(x.tips / rk.F, 2)} times the push`}`;
  const card =
    level === 'pass' ? null : `tips ${p.name} at ${fig(x.tips)} N${level === 'warn' ? ' under a brief push' : ''}`;
  f(level, text, card, {
    code: 'frame.tip',
    values: {
      load: r3(rk.F),
      tips: r3(x.tips),
      overturning: r3(turning),
      restoring: r3(x.hold),
      arm: r3(x.arm),
      weight: r3(x.W),
      ...(level === 'warn' ? { lastingTips: r3(last.tips) } : {}),
    },
    refs: {
      direction: p.name,
      dir: x.d.map(r3),
      on: x.on,
      lifts: x.lift,
      case: x.case,
      load: rk.loadFrom,
      ...(x.brief?.length ? { brief: briefRefs(x.brief) } : {}),
    },
  });
}

// what to do about a frame only a brief push tips
const BRIEF_FIX =
  'Check that it settles back, or widen its base, add weight low down, push less hard, or bolt it down and say so with "frame": { "supports" }';

/**
 * For frame.rack: the push that tips the frame over pushed this way, standing free, in any case (0 where its loads
 * alone tip it; null where it is held down or not found), where only a brief push brings it that low the push that
 * tips it under the loads that last (`lastingTips`, else null), and a sentence saying so.
 * @param {ReturnType<typeof tipOf>} tip @param {string} name the way, as sideways names it
 * @returns {{ tips: number | null, lastingTips: number | null, tipSaid: string }}
 */
export function tipsWay(tip, name) {
  const p = tip?.pushes?.find((x) => x.name === name),
    tips = tip?.falls?.length ? 0 : (p?.tips ?? null),
    // (the loads that last alone take more: a brief push brings it to this)
    lasting = !tip?.falls?.length && p?.briefly ? p.last.tips : null;
  return {
    tips,
    lastingTips: lasting,
    tipSaid:
      tips == null
        ? ''
        : tips === 0
          ? lasting == null
            ? '. Standing free, it tips over under its own loads, with no push (frame.tip)'
            : `. Standing free, it tips over while a brief push acts, with no push at the top; under the loads that last, ${fig(lasting)} N pushed this way there tips it over (frame.tip)`
          : `. Standing free, ${fig(tips)} N pushed this way at the top tips it over${lasting == null ? '' : ` while a brief push acts, ${fig(lasting)} N under the loads that last`} (frame.tip)`,
  };
}
