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
// Only a frame standing free is checked: on its feet, or on its lowest ends where nothing says where it is held.
// Supports said in "frame": { "supports" } are where it is held (bolted to a bench, clamped to a wall), both ways,
// and are not checked for tipping.
// Units: mm, N, N·mm.

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = (v) => scale(v, 1 / Math.hypot(...v));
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
 * down with about each edge of its feet's outline; and each way it is racked, the least side push at its top that tips
 * it, over which feet, lifting which. Null when the frame is held where "frame": { "supports" } says (`held` then
 * names them) or stands on fewer than two places.
 * @param {object} fm frameModelOf's model
 * @param {{ case: { label: string }, spring: { reactions: Record<string, number[]> } }[]} results each case's solve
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
    const W = Math.max(0, dot(A, fm.down));
    // about each edge: the moment of the loads turning the frame over it (above 0 tips it), so its weight's hold is the
    // negative
    const hold = edges.map((e) => -dot(sub(M, cross(e.q, A)), e.t));
    return { label: r.case.label, W, hold };
  });
  // under its weight alone: a case whose loads turn it over an edge (beyond a hundredth of a mm of its weight's lever)
  const falls = [];
  for (const c of cases)
    c.hold.forEach((h, i) => {
      if (h < -0.01 * Math.max(c.W, 1e-9)) falls.push({ case: c.label, edge: i, moment: -h, W: c.W });
    });
  // each way it is racked, both senses: the least push at the top that turns it over an edge, in any case
  const pushes = [];
  if (rk)
    for (const { dir, name } of ways) {
      let worst = null;
      for (const sense of [1, -1]) {
        const d = scale(dir, sense);
        edges.forEach((e, i) => {
          // the push's moment about the edge per newton: its arm, in mm
          const arm = rk.top.reduce((t, n) => t + dot(cross(sub(fm.nodes[n], e.q), d), e.t), 0) / rk.top.length;
          if (!(arm > 1e-6)) return;
          for (const c of cases) {
            const tips = Math.max(0, c.hold[i]) / arm;
            if (!worst || tips < worst.tips) worst = { tips, arm, hold: c.hold[i], W: c.W, case: c.label, edge: i, d };
          }
        });
      }
      if (worst) pushes.push({ name, dir, ...worst, on: edges[worst.edge].on, lift: edges[worst.edge].lift });
    }
  return { feet, edges, cases, falls, pushes, line, multi: results.length > 1 };
}

/**
 * frame.tip's findings from tipOf: a fail where the frame tips under its weight alone, and each way it is racked, a
 * fail where a push less than frame.rack's tips it over (else a pass with the push that would). An info where it is
 * held where "frame": { "supports" } says, or stands on its feet in one line.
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
      `under its own weight and what it carries${tip.multi ? ` (${x.case})` : ''}, the frame tips over ${edgeSaid(x.edge)}: what it carries and the loads on it turn it over them with ${fig(x.moment)} N·mm more than its weight holds it down with (${fig(x.W)} N in all), lifting ${liftSaid(x.edge)}. Move what it carries in over its feet, widen its base, or bolt it down and say so with "frame": { "supports" }`,
      `tips over ${edgeSaid(x.edge)}`,
      {
        code: 'frame.tip',
        values: { weight: r3(x.W), beyond: r3(x.moment), tips: 0 },
        refs: { case: x.case, on: tip.edges[x.edge].on, lifts: tip.edges[x.edge].lift },
      },
    );
  }
  if (tip.line)
    f(
      'info',
      `the frame stands on ${and(tip.feet.map((x) => x.where))}, in one line: across that line only its feet's pads hold it up, which the frame model does not have, so its tipping is judged along the line alone`,
      null,
      { code: 'frame.tip', refs: { feet: tip.feet.map((x) => x.where) } },
    );
  if (!rk || tip.falls.length) return;
  for (const p of tip.pushes) {
    const over = p.tips < rk.F,
      turning = rk.F * p.arm;
    const text = `pushed ${p.name} at the top with ${n3(rk.F, 1)} N (${rk.loadFrom}), the frame ${over ? 'tips' : 'stands'}: over ${and(p.on)}, the push turns it with ${fig(turning)} N·mm (${n3(rk.F, 1)} N at ${n3(p.arm, 1)} mm above them) and its ${fig(p.W)} N holds it down with ${fig(p.hold)} N·mm${tip.multi ? ` (${p.case})` : ''}, so ${fig(p.tips)} N there tips it, lifting ${and(p.lift)}${over ? `. Widen its base, carry the weight lower or nearer the middle, add weight low down, or bolt it down and say so with "frame": { "supports" }` : `: ${n3(p.tips / rk.F, 2)} times the push`}`;
    f(over ? 'fail' : 'pass', text, over ? `tips ${p.name} at ${fig(p.tips)} N` : null, {
      code: 'frame.tip',
      values: {
        load: r3(rk.F),
        tips: r3(p.tips),
        overturning: r3(turning),
        restoring: r3(p.hold),
        arm: r3(p.arm),
        weight: r3(p.W),
      },
      refs: {
        direction: p.name,
        dir: p.d.map(r3),
        on: p.on,
        lifts: p.lift,
        case: p.case,
        load: rk.loadFrom,
      },
    });
  }
}

/**
 * For frame.rack: the push that tips the frame over pushed this way, standing free (0 where its weight alone tips it;
 * null where it is held down or not found), and a sentence saying so. @param {ReturnType<typeof tipOf>} tip
 * @param {string} name the way, as sideways names it @returns {{ tips: number | null, tipSaid: string }}
 */
export function tipsWay(tip, name) {
  const tips = tip?.falls?.length ? 0 : (tip?.pushes?.find((p) => p.name === name)?.tips ?? null);
  return {
    tips,
    tipSaid:
      tips == null
        ? ''
        : tips === 0
          ? '. Standing free, it tips over under its own loads, with no push (frame.tip)'
          : `. Standing free, ${fig(tips)} N pushed this way at the top tips it over (frame.tip)`,
  };
}
