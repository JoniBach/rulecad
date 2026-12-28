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
// A load on a joint (a force on a slide, a torque on a hinge) may act either way: nothing says which, and which way the
// joint's axis is written says nothing of it. So over each edge every such load is taken the way that turns the frame
// over that edge, whichever way it was solved: the check takes them all off what the feet give (what a load adds to
// that sum is its own force and moment, so no second solve is needed) and puts each back the way that tips. Several are
// taken to act at one time, as the solve takes them. Three things are never turned round:
// - a weight (the beams', an item's, a panel's, a payload's): it acts down, and stays in the sum as solved;
// - a motor stalled against its stop: it pushes on the stop and back on its own mount, equal and opposite, so it turns
//   the frame over nothing. Its case has no other joint's load in it, and is read on its weights, as one that lasts;
// - a belt's two pulls: they too are inside the frame. The belt's load is the push of the mass it speeds up, one load.
// And the reactions of one motor that turns several hinges are not added up: it gives its most torque to one of them or
// shares it, so the most it turns the frame with is the largest of them alone.
//
// A push that lasts a moment (a joint's load marked brief: a belt's push, or a motor's reaction, while it accelerates)
// may only rock a frame on its feet, so the check tells it from the loads that last. Over each edge it reads a case
// twice: under the loads that last alone, and with the brief pushes added. A frame the loads that last tip over fails;
// one that tips only while a brief push acts is warned, the push named.
//
// Only a frame standing free is checked: on its feet, or on its lowest ends where nothing says where it is held.
// Supports said in "frame": { "supports" } are where it is held (bolted to a bench, clamped to a wall), both ways,
// and are not checked for tipping.
// Units: mm, N, N·mm.

import { dot, sub, add, scale, cross, unit } from './check-vectors.mjs';
import { oneAtATime } from './check-senses.mjs';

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

// The share of a case's largest moment under which a difference is rounding: the solve gives the feet's sums to about a
// millionth of it, and to five in the worst frame tried, so one frame solved two ways gives one figure to that. (A share
// of the figure itself would not do: what holds a frame near its balance is a small difference of large moments, and
// rounding is a large share of it.)
const ROUNDING = 2e-5;
// a is past b by more than rounding (`slack`), and so for two readings' `key`, each with its own slack
const past = (a, b, slack) => a > b + slack;
const further = (x, y, key) => past(x[key], y[key], Math.max(x.slack, y.slack));

/**
 * The loads on joints that turn the frame over edge i, each the way that does (`k`: 1 as it was solved, -1 the other
 * way), and what they turn it with. Of the pushes one motor makes, the one that turns it the most: it gives its most
 * torque to one of them, or shares it.
 * @param {{ on: object, turn: number[] }[]} loads @param {number} i @param {number} none a turn that is only rounding
 */
function tipping(loads, i, none) {
  const out = [];
  for (const group of oneAtATime(loads.map((b) => b.on))) {
    let most = null;
    for (const b of group.map((n) => loads[n])) {
      const turn = Math.abs(b.turn[i]);
      if (turn > none && !(most && !past(turn, most.turn, none))) most = { b, k: Math.sign(b.turn[i]), turn };
    }
    if (most) out.push(most);
  }
  return out;
}

/**
 * How a frame standing free on its feet tips over: for each case solved under weight, the moment its weight holds it
 * down with about each edge of its feet's outline, as solved (`hold`), and edge by edge two readings (`over[i]`): under
 * the loads that last alone (`last`), and with the brief pushes that turn it over that edge added (`with`), each load on
 * a joint taken the way that tips it, whichever way it was solved; the cases the loads that last tip it in (`falls`) and
 * those only a brief push tips it in (`rocks`); and each way it is racked, the least side push at its top that tips it,
 * over which feet, lifting which, in any reading and under the loads that last alone (`last`). A reading gives what
 * presses on the feet (`W`, in N; `up` where the loads pull up with more than the frame weighs), the joints whose loads
 * turn it (`joints`), and the difference in its figure that is only the solve's rounding (`slack`). Null when the frame
 * is held where "frame": { "supports" } says (`held` then names them) or stands on fewer than two places.
 * @param {object} fm frameModelOf's model (its jointPushes gives a case's loads on joints; with only briefPushes, those
 *   alone are taken either way and every other load as solved; with neither, every load is taken as solved, and lasts)
 * @param {{ case: { label: string, pose?: string }, spring: { reactions: Record<string, number[]> }, senses?: any }[]}
 *   results each case's solve, and `senses` where its pose was solved load by load (solveAll's)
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
  // each case: what the feet give, summed, is the weight and loads the other way round. Where the pose was solved load
  // by load (`senses`), that is the weights alone, and the joints' loads are added; else they are taken off
  const cases = results.map((r) => {
    let A = [0, 0, 0],
      M = [0, 0, 0];
    for (const [n, six] of Object.entries((r.senses?.spring.base ?? r.spring).reactions)) {
      const F = six.slice(0, 3),
        p = fm.nodes[n];
      A = sub(A, F);
      M = sub(M, [six[3] + cross(p, F)[0], six[4] + cross(p, F)[1], six[5] + cross(p, F)[2]]);
    }
    // each load on a joint in the case, with what it turns the frame over each edge with
    const loads = ((fm.jointPushes ?? fm.briefPushes)?.(r.case) ?? []).map(({ on, load }) => {
      const m = load.moment ?? [0, 0, 0],
        c = cross(fm.nodes[load.node], load.force),
        moment = [m[0] + c[0], m[1] + c[1], m[2] + c[2]];
      return { on, A: load.force, turn: turns(load.force, moment) };
    });
    const summed = turns(A, M),
      // the case with none of them on: the weights, and what cancels in the whole
      base = r.senses ? A : loads.reduce((t, b) => sub(t, b.A), A),
      turned = r.senses ? summed : summed.map((t, i) => loads.reduce((u, b) => u - b.turn[i], t)),
      // and as solved, with them all on
      all = r.senses ? loads.reduce((t, b) => add(t, b.A), A) : A,
      as = r.senses ? summed.map((t, i) => loads.reduce((u, b) => u + b.turn[i], t)) : summed,
      // (a turn or a force this small beside the largest in the case is none: a push along an edge turns the frame over
      // it with nothing but the sums' rounding)
      none = ROUNDING * Math.max(0, ...turned.map(Math.abs), ...loads.flatMap((b) => b.turn.map(Math.abs))),
      nil = ROUNDING * Math.max(0, Math.hypot(...base), ...loads.map((b) => Math.hypot(...b.A)));
    // the case under some of them, each its way: what presses on the feet (or `up`: the net pull up, where nothing
    // does), what holds the frame down over edge i, and whether it tips: beyond a hundredth of a mm of its weight's lever
    const read = (i, picked) => {
      const press = dot(
          picked.reduce((t, x) => add(t, scale(x.b.A, x.k)), base),
          fm.down,
        ),
        W = press > nil ? press : 0,
        sum = -picked.reduce((t, x) => t + x.turn, turned[i]),
        hold = Math.abs(sum) <= none ? 0 : sum,
        joints = [...new Set(loads.filter((b) => picked.some((x) => x.b === b)).map((b) => b.on.joint.id))];
      return {
        W,
        hold,
        slack: none,
        ...(press < -nil ? { up: -press } : {}),
        ...(joints.length ? { joints } : {}),
        tips: hold < -0.01 * W - none,
      };
    };
    // over each edge, two readings. `last`: the loads that last alone (it says `less` where it leaves a brief push out
    // that turns the frame about that edge). `with`: those and the brief pushes, null where none turns it. Under the
    // loads that last it `falls`; only while a brief push acts, it `rocks`
    const lasting = loads.filter((b) => !(b.on.brief || !fm.jointPushes)),
      brief = loads.filter((b) => b.on.brief || !fm.jointPushes);
    const over = edges.map((_, i) => {
      const lasts = tipping(lasting, i, none),
        short = tipping(brief, i, none),
        { tips: falls, ...last } = read(i, lasts);
      if (!short.length) return { last, with: null, falls, rocks: false };
      const { tips, ...put } = read(i, [...lasts, ...short]);
      return {
        last: { ...last, less: true },
        with: { ...put, brief: short.map((x) => x.b.on) },
        falls,
        rocks: !falls && tips,
      };
    });
    // (its pose names a case whose loads on joints are read either way: which way they were solved says nothing here)
    const label = (loads.length ? r.case.pose : null) ?? r.case.label;
    return { label, W: Math.max(0, dot(all, fm.down)), hold: as.map((t) => -t), over };
  });
  // under its loads alone, with no push at the top: the cases the loads that last turn it over an edge in, and those
  // only a brief push does (the pushes that turn it that way named)
  const falls = [],
    rocks = [];
  for (const c of cases)
    c.over.forEach((o, i) => {
      const at = { case: c.label, edge: i };
      if (o.falls) falls.push({ ...at, ...o.last, moment: -o.last.hold });
      else if (o.rocks) rocks.push({ ...at, ...o.with, moment: -o.with.hold, hold: o.last.hold });
    });
  // each way it is racked, both senses: the least push at the top that turns it over an edge, in any reading of any
  // case (`worst`), under the loads that last alone (`last`: the same where no brief push turns it), and in any reading
  // but those with a brief push over an edge that a brief push tips it over by itself, in any case, or that lift the
  // whole frame (`pushed`: that is warned of by itself, with no push at the top)
  const rocked = new Set(rocks.map((x) => x.edge)),
    // (with nothing pressing on its feet, a frame this edge does not tip over tips over another, and is warned of there)
    lifted = (x) => !(x.W > 0) && (x.up || x.hold > 0);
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
              read = (x) => ({
                ...x,
                tips: Math.max(0, x.hold) / arm,
                slack: x.slack / arm,
                arm,
                case: c.label,
                edge: i,
                d,
              }),
              lasting = read(o.last),
              full = o.with ? read(o.with) : lasting,
              stands = rocked.has(i) || lifted(full) ? lasting : full;
            if (!worst || further(worst, full, 'tips')) worst = full;
            if (!pushed || further(pushed, stands, 'tips')) pushed = stands;
            if (!last || further(last, lasting, 'tips')) last = lasting;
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
        briefly: further(last, worst, 'tips'), // (only a brief push brings it this low)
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

// a case in words: its pose, the joints whose loads turn the frame over, each its own way, and whether it leaves brief
// pushes out
const caseSaid = (x) =>
  x.case +
  (x.joints?.length
    ? `, with the load${x.joints.length > 1 ? 's' : ''} on ${and(x.joints)}${x.joints.length > 1 ? ' each' : ''} the way that tips it`
    : '') +
  (x.less ? ', its brief pushes left out' : '');

// what presses on the feet, in words, beside what its weight holds a frame down with: the weight in all, or that
// nothing does, where the loads pull up with as much as the frame weighs or more
const pressSaid = (x) =>
  x.W > 0
    ? `(${fig(x.W)} N in all)`
    : x.up
      ? `(the loads on it pull it up with ${fig(x.up)} N more than it weighs, so nothing presses on its feet)`
      : '(nothing presses on its feet)';
// the same in a finding's values and refs: what presses on the feet in N, the net pull up where there is one, and the
// joints whose loads turn it
const pressValues = (x) => ({ weight: r3(x.W), ...(x.up ? { lift: r3(x.up) } : {}) }),
  jointRefs = (x) => (x.joints?.length ? { joints: x.joints } : {});

// of falls or rocks, the one that turns the frame the furthest over each edge, in the edges' first order
function worstEach(list) {
  const by = new Map();
  for (const x of list) if (!by.has(x.edge) || further(x, by.get(x.edge), 'moment')) by.set(x.edge, x);
  return [...by.values()];
}

/**
 * frame.tip's findings from tipOf: a fail where the frame tips under the loads that last alone, a warn where it tips
 * only while a brief push acts (the push named), each once an edge, on the case that turns it the furthest, and each way
 * it is racked, a fail where a push less than frame.rack's tips it over under the loads that last, a warn where it does
 * so only with a brief push added (else a pass with the push that would; refs.brief names the brief pushes a figure is
 * read with, refs.joints every joint whose load it is read with). An info where it is held where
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
  const seen = new Set(tip.falls.map((x) => x.edge));
  for (const x of worstEach(tip.falls))
    f(
      'fail',
      `under its own weight and what it carries${tip.multi ? ` (${caseSaid(x)})` : ''}, the frame tips over ${edgeSaid(x.edge)}: what it carries and the loads on it turn it over them with ${fig(x.moment)} N·mm more than its weight holds it down with ${pressSaid(x)}, lifting ${liftSaid(x.edge)}. ${x.up ? 'Add weight, push up less hard' : 'Move what it carries in over its feet, widen its base'}, or bolt it down and say so with "frame": { "supports" }`,
      `tips over ${edgeSaid(x.edge)}`,
      {
        code: 'frame.tip',
        values: { ...pressValues(x), beyond: r3(x.moment), tips: 0 },
        refs: { case: x.case, on: tip.edges[x.edge].on, lifts: tip.edges[x.edge].lift, ...jointRefs(x) },
      },
    );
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
  for (const x of worstEach((tip.rocks ?? []).filter((y) => !seen.has(y.edge)))) {
    f(
      'warn',
      `while ${briefActs(x.brief)} (${caseSaid(x)}), the frame tips over ${edgeSaid(x.edge)}: its loads then turn it over them with ${fig(x.moment)} N·mm more than its weight holds it down with ${pressSaid(x)}, lifting ${liftSaid(x.edge)}. A push that brief may only rock it on its feet, so this is a warning: under the loads that last alone ${tip.falls.length ? 'it does not tip over them' : 'it stands'}, held down with ${fig(x.hold)} N·mm. ${x.up ? LIFT_FIX : BRIEF_FIX}`,
      `tips over ${edgeSaid(x.edge)} under a brief push`,
      {
        code: 'frame.tip',
        values: { ...pressValues(x), beyond: r3(x.moment), tips: 0, lastingHold: r3(x.hold) },
        refs: {
          case: x.case,
          on: tip.edges[x.edge].on,
          lifts: tip.edges[x.edge].lift,
          ...jointRefs(x),
          brief: briefRefs(x.brief),
        },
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
    sums = `over ${and(x.on)}, the push turns it with ${fig(turning)} N·mm (${n3(rk.F, 1)} N at ${n3(x.arm, 1)} mm above them) and its ${x.W > 0 ? `${fig(x.W)} N holds` : 'weight holds'} it down with ${fig(x.hold)} N·mm${x.W > 0 ? '' : ` ${pressSaid(x)}`}${tip.multi ? ` (${caseSaid(x)})` : ''}, so ${fig(x.tips)} N there tips it, lifting ${and(x.lift)}`;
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
      ...pressValues(x),
      ...(level === 'warn' ? { lastingTips: r3(last.tips) } : {}),
    },
    refs: {
      direction: p.name,
      dir: x.d.map(r3),
      on: x.on,
      lifts: x.lift,
      case: x.case,
      ...jointRefs(x),
      load: rk.loadFrom,
      ...(x.brief?.length ? { brief: briefRefs(x.brief) } : {}),
    },
  });
}

// what to do about a frame only a brief push tips, and one that such a push lifts off its feet (a wider base is no help)
const BRIEF_FIX =
    'Check that it settles back, or widen its base, add weight low down, push less hard, or bolt it down and say so with "frame": { "supports" }',
  LIFT_FIX =
    'Check that it settles back, or add weight, push up less hard, or bolt it down and say so with "frame": { "supports" }';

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
