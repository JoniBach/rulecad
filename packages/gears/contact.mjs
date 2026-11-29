// The mesh measured, not reckoned: the drawn teeth turned through a pitch, and at each step the driven gear turned
// each way until its outline meets the driver's. The turn between the two meetings is the backlash as drawn (with the
// real fillets, rounds and centre distance); how far the forward meeting is from where the ratio puts it is the
// transmission error; outlines that cross where the ratio puts them interfere; a driven gear that turns half a tooth
// either way and meets nothing has lost contact. Plain 2D geometry: the outlines' edges where the teeth can meet (the
// lens where each gear's teeth reach inside the other's tip circle: by the pitch point for outer gears, round much of
// the ring for a pinion close in a ring), tested for crossing.
import {
  spurProfile,
  internalProfile,
  rackProfile,
  gearModel,
  internalModel,
  rackModel,
  mesh,
  phase,
  rackPhase,
} from './core.mjs';

const DEG = Math.PI / 180;
const fmt = (x, d = 3) => String(+x.toFixed(d));

// Two edges crossing (each strictly through the other)
function crosses([p, q], [r, s]) {
  const d1 = (s[0] - r[0]) * (p[1] - r[1]) - (s[1] - r[1]) * (p[0] - r[0]),
    d2 = (s[0] - r[0]) * (q[1] - r[1]) - (s[1] - r[1]) * (q[0] - r[0]);
  const d3 = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]),
    d4 = (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
// A set of edges filed in square cells of side h, so each edge of the other set is tested only against those near it
// (a pinion close in a ring meets it round much of its turn, and every edge against every edge is slow)
function filed(A, h) {
  const cells = new Map();
  for (const e of A) {
    const [p, q] = e;
    for (let i = Math.floor(Math.min(p[0], q[0]) / h); i <= Math.floor(Math.max(p[0], q[0]) / h); i++) {
      for (let j = Math.floor(Math.min(p[1], q[1]) / h); j <= Math.floor(Math.max(p[1], q[1]) / h); j++) {
        const k = i * 65536 + j,
          list = cells.get(k);
        if (list) list.push(e);
        else cells.set(k, [e]);
      }
    }
  }
  return (B) => {
    for (const e of B) {
      const [r, s] = e;
      for (let i = Math.floor(Math.min(r[0], s[0]) / h); i <= Math.floor(Math.max(r[0], s[0]) / h); i++) {
        for (let j = Math.floor(Math.min(r[1], s[1]) / h); j <= Math.floor(Math.max(r[1], s[1]) / h); j++) {
          const list = cells.get(i * 65536 + j);
          if (list) for (const d of list) if (crosses(d, e)) return true;
        }
      }
    }
    return false;
  };
}
const turn = (pts, a, [cx, cy] = [0, 0], [dx, dy] = [0, 0]) => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return pts.map(([x, y]) => [x * c - y * s + cx + dx, x * s + y * c + cy + dy]);
};
// Only the loop's edges with an end where the mate's teeth can reach (the rest never meet)
const edgesWhere = (pts, by) => {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i],
      q = pts[(i + 1) % pts.length];
    if (by(p) || by(q)) out.push([p, q]);
  }
  return out;
};

/**
 * The mesh of a pair as drawn: backlash, transmission error and interference across one pitch of the driver.
 * a: the driver's parameters (as gearModel takes them); b: the driven's (kind 'internal' for a ring, 'rack' for a rack).
 * @param {object} a @param {object & { kind?: 'external' | 'internal' | 'rack' }} b
 * @param {{ centre?: number, steps?: number }} [o] centre: the axes' distance (default: what they need)
 */
export function contact(a, b, { centre, steps = 24 } = {}) {
  const kind = b.kind ?? 'external';
  const ga = gearModel(a),
    gb = kind === 'internal' ? internalModel(b) : kind === 'rack' ? rackModel(b) : gearModel(b);
  const m = mesh(ga, gb, centre === undefined ? {} : { centre }),
    c = centre ?? m.centre,
    mod = ga.module;
  const A = spurProfile(a).loops[0];
  const B =
    kind === 'internal'
      ? internalProfile(b).loops[1]
      : kind === 'rack'
        ? rackProfile(b).loops[0]
        : spurProfile(b).loops[0];
  // where the driven sits, and how it moves: an angle (degrees) about its centre, or along the rack (mm)
  const per = kind === 'rack' ? (Math.PI * ga.pitch) / 360 : m.ratio,
    r2 = kind === 'rack' ? null : gb.pitch / 2;
  const base = kind === 'rack' ? rackPhase(ga, 0) : phase(ga, gb, kind === 'internal' ? 180 : 0);
  const O2 = kind === 'internal' ? [-c, 0] : kind === 'rack' ? null : [c, 0];
  // Where the teeth can meet: the driver's edges inside the driven's tip circle (outside it, for a ring; under the
  // rack's tip line), the driven's inside the driver's tip circle, each with a little to spare for the edges' length.
  // (It was once a circle of 3.5 modules round the pitch point, which missed a pinion fouling its ring further round.)
  const O1 = kind === 'rack' ? [0, c] : [0, 0],
    spare = 0.25 * mod,
    ra1 = ga.tip / 2 + spare;
  const d2 = ([x, y], [px, py]) => (x - px) ** 2 + (y - py) ** 2;
  const inDriven =
    kind === 'rack'
      ? ([, y]) => y < gb.tipLine + spare
      : kind === 'internal'
        ? (p) => d2(p, O2) > (gb.tip / 2 - spare) ** 2
        : (p) => d2(p, O2) < (gb.tip / 2 + spare) ** 2;
  const inDriver = (p) => d2(p, O1) < ra1 * ra1,
    cell = 0.5 * mod;
  const drivenAt = (deg, nudge) =>
    kind === 'rack'
      ? B.map(([x, y]) => [x + per * deg + base + nudge - Math.PI * mod * Math.round(gb.teeth / 2), y]) // the rack under the pinion, its middle under the pitch point
      : turn(B, (m.ratio * deg + base + nudge) * DEG, O2);
  const driverAt = (deg) => turn(A, deg * DEG, O1);
  // the turn (degrees, or mm for a rack) each way from the ratio's place to where the outlines first meet
  const span = kind === 'rack' ? (Math.PI * mod) / 2 : 180 / gb.teeth;
  const meet = (deg, dir) => {
    const D = filed(edgesWhere(driverAt(deg), inDriven), cell),
      hits = (x) => D(edgesWhere(drivenAt(deg, dir * x), inDriver));
    if (!hits(span)) return Infinity;
    let lo = 0,
      hi = span;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (hits(mid)) hi = mid;
      else lo = mid;
    }
    return lo;
  };
  const rows = [];
  for (let i = 0; i < steps; i++) {
    const deg = (i * 360) / ga.teeth / steps,
      D = filed(edgesWhere(driverAt(deg), inDriven), cell);
    const clash = D(edgesWhere(drivenAt(deg, 0), inDriver));
    if (clash) {
      rows.push({ angle: deg, interferes: true });
      continue;
    }
    // the driven pushed on (it lags until its flank meets the driver's: the driver turning +, the driven its way)
    const ahead = meet(deg, Math.sign(per)),
      behind = meet(deg, -Math.sign(per));
    // half a tooth either way and nothing met: no tooth is there to push (or to hold it back)
    if (!Number.isFinite(ahead) || !Number.isFinite(behind)) {
      rows.push({ angle: deg, apart: true });
      continue;
    }
    const toMm = (x) => (kind === 'rack' ? x : x * DEG * r2);
    rows.push({ angle: deg, backlash: toMm(ahead + behind), error: toMm(behind) });
  }
  const out = [],
    f = (level, text, code, values) => out.push({ level, text, code, ...(values ? { values } : {}) });
  const bad = rows.filter((x) => x.interferes),
    apart = rows.filter((x) => x.apart);
  const ok = rows.filter((x) => !x.interferes && !x.apart),
    bl = ok.map((x) => x.backlash),
    te = ok.map((x) => x.error);
  const least = ok.length ? Math.min(...bl) : null,
    most = ok.length ? Math.max(...bl) : null,
    swing = te.length ? Math.max(...te) - Math.min(...te) : 0;
  if (bad.length)
    f(
      'fail',
      `the teeth cross where the ratio puts them at ${bad.length} of ${steps} steps (from ${fmt(bad[0].angle, 2)}° of the driver): they interfere, and jam`,
      'mesh.interference',
      { at: bad.map((x) => x.angle) },
    );
  if (apart.length)
    f(
      'fail',
      `the teeth don't touch at ${apart.length} of ${steps} steps (from ${fmt(apart[0].angle, 2)}° of the driver): turned half a tooth either way, the driven meets nothing, so at the ${fmt(c)} mm centre${centre !== undefined && Math.abs(c - m.centre) > 0.005 ? ` (${fmt(m.centre)} mm is where they mesh)` : ''} they lose contact and slip: bring the axes closer`,
      'mesh.contact',
      { at: apart.map((x) => x.angle), centre: c },
    );
  if (ok.length) {
    if (least < 0.02)
      f(
        'warn',
        `as drawn, the play falls to ${fmt(least)} mm: printed teeth that come out a little fat will bind`,
        'mesh.backlash',
        { least, most },
      );
    else
      f(
        'pass',
        `as drawn, ${fmt(least)}${fmt(most) !== fmt(least) ? ` to ${fmt(most)}` : ''} mm of play at the pitch circle (${fmt(m.backlash)} mm reckoned)`,
        'mesh.backlash',
        { least, most },
      );
    f(
      'info',
      `transmission error ${fmt(swing * 1000, 0)} µm across a tooth, as drawn (outlines of ${A.length / ga.teeth} points a tooth)`,
      'mesh.error',
      { swing },
    );
  }
  // (least and most are null when no step had the teeth touching both ways)
  return { rows, backlash: { least, most }, error: swing, reckoned: m.backlash, findings: out };
}
