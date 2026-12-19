// The method of moving asymptotes (Svanberg 1987): the step the optimiser takes under limits (a stress limit, a
// mechanism, voids prevented), and one for other problems with limits.
import { got } from './words.mjs';

/**
 * The method of moving asymptotes (Svanberg 1987): a step of an optimiser for the least of f0(x) under limits
 * fi(x) ≤ 0 (i = 1 … m) with xmin ≤ x ≤ xmax. Each step stands in convex, separable approximations for the objective
 * and the limits, built on the point's gradients and two asymptotes for each variable that move from step to step
 * (closer when a variable turns back, further when it keeps going), and takes the approximate problem's answer. The
 * approximations, the bounds on a step and the asymptotes' rules, with their constants, are those of Svanberg's notes
 * "MMA and GCMMA, two methods for nonlinear optimization" (2007), equations 3.2 to 3.14; a limit that cannot be met
 * within a step is let go at a cost (the notes' y, with c = 1000 and d = 1), so every step has an answer. The answer
 * is the one the notes' own solver comes to: their relaxed subproblem (5.10) at its last relaxation, 10⁻⁷. It is found
 * here by the dual method of the 1987 paper: for given multipliers of the limits the best x is found variable by
 * variable, so the dual is a concave function of the m multipliers alone, maximised by Newton's method. Written from
 * those two papers alone (issue #348), not from the code it replaced, which followed Svanberg's own MATLAB code.
 * @param {{ n: number, m: number, xmin: ArrayLike<number>, xmax: ArrayLike<number>, move?: number }} problem
 *   n variables, m limits, each variable's bounds, and how far a step may move a variable, as a share of its range
 * @returns {(x: Float64Array, f0: number, df0: ArrayLike<number>, f: ArrayLike<number>, df: ArrayLike<number>[], move?: number) => Float64Array}
 *   the step: given the point x, the objective there and its gradient, the limits' values and their gradients, it moves
 *   x (in place, and returns it) to the next point; move, if given, stands for this step's move limit
 */
export function mma({ n, m, xmin, xmax, move = 0.5 }) {
  const span = Float64Array.from({ length: n }, (_, j) => xmax[j] - xmin[j]),
    last = new Float64Array(n), // the points the last two steps started from
    lastButOne = new Float64Array(n);
  const sub = {
    n,
    m,
    lower: new Float64Array(n), // the asymptotes
    upper: new Float64Array(n),
    from: new Float64Array(n), // how far this step may go, each way
    to: new Float64Array(n),
    p: Array.from({ length: m + 1 }, () => new Float64Array(n)), // the approximations: the objective's, then the limits'
    q: Array.from({ length: m + 1 }, () => new Float64Array(n)),
    b: new Float64Array(m), // each limit's approximation, less its constant, may be at most b
    lambda: new Float64Array(m).fill(1), // the limits' multipliers: the last step's are where the next starts
    x: new Float64Array(n),
  };
  let steps = 0;
  return (x, f0, df0, f, df, limit = move) => {
    checkStep({ n, m }, x, f0, df0, f, df);
    steps++;
    moveAsymptotes(sub, x, span, steps <= 2 ? null : { last, lastButOne });
    for (let j = 0; j < n; j++) {
      const { lower, upper } = sub;
      sub.from[j] = Math.max(xmin[j], lower[j] + 0.1 * (x[j] - lower[j]), x[j] - limit * span[j]);
      sub.to[j] = Math.min(xmax[j], upper[j] - 0.1 * (upper[j] - x[j]), x[j] + limit * span[j]);
    }
    lastButOne.set(last);
    last.set(x);
    for (let i = 0; i <= m; i++) {
      const at = approximate(sub, i, x, i ? df[i - 1] : df0, span);
      if (i) sub.b[i - 1] = at - f[i - 1]; // f̃i(x) = Σ (p / (upper − x) + q / (x − lower)) + fi − at ≤ 0
    }
    maximiseDual(sub);
    x.set(sub.x);
    return x;
  };
}

// A step's inputs, checked before anything moves: a value that is not a number (a NaN from a solve gone wrong) would
// otherwise move x somewhere meaningless without a word
function checkStep({ n, m }, x, f0, df0, f, df) {
  const each = (what, v, length) => {
    if (!v || v.length !== length)
      throw new Error(`mma: ${what} has ${length} values, one a variable (got ${v ? v.length : 'none'})`);
    for (let j = 0; j < length; j++)
      if (!Number.isFinite(v[j])) throw new Error(`mma: ${what} at variable ${j} is not a number (${got(v[j])})`);
  };
  each('x', x, n);
  if (!Number.isFinite(f0)) throw new Error(`mma: the objective is not a number (${got(f0)})`);
  each("the objective's gradient", df0, n);
  if (!f || f.length !== m) throw new Error(`mma: there are ${m} limits, a value each (got ${f ? f.length : 'none'})`);
  for (let i = 0; i < m; i++) {
    if (!Number.isFinite(f[i])) throw new Error(`mma: limit ${i + 1}'s value is not a number (${got(f[i])})`);
    each(`limit ${i + 1}'s gradient`, df?.[i], n);
  }
}

// The asymptotes for a step from x (the notes' 3.11 to 3.14): half the range either side for the first two steps; then
// each moved with x, its distance from x shrunk to 0.7 if the variable turned back, grown 1.2 times if it kept on, kept
// between a hundredth and ten times the range
function moveAsymptotes({ n, lower, upper }, x, span, history) {
  for (let j = 0; j < n; j++) {
    const s = span[j];
    if (!history) {
      lower[j] = x[j] - 0.5 * s;
      upper[j] = x[j] + 0.5 * s;
      continue;
    }
    const { last, lastButOne } = history,
      trend = (x[j] - last[j]) * (last[j] - lastButOne[j]),
      factor = trend < 0 ? 0.7 : trend > 0 ? 1.2 : 1;
    lower[j] = Math.min(x[j] - 0.01 * s, Math.max(x[j] - 10 * s, x[j] - factor * (last[j] - lower[j])));
    upper[j] = Math.max(x[j] + 0.01 * s, Math.min(x[j] + 10 * s, x[j] + factor * (upper[j] - last[j])));
  }
}

// Function i's approximation about x (the notes' 3.3 and 3.4): p / (upper − x) + q / (x − lower) for each variable, its
// slope at x the gradient's, curved a little more than it need be. Returns its sum at x, Σ (p / (upper − x) + q / (x − lower))
function approximate({ n, lower, upper, p, q }, i, x, gradient, span) {
  const pi = p[i],
    qi = q[i];
  let at = 0;
  for (let j = 0; j < n; j++) {
    const toUpper = upper[j] - x[j],
      toLower = x[j] - lower[j],
      rises = Math.max(gradient[j], 0),
      falls = Math.max(-gradient[j], 0),
      least = 1e-5 / span[j];
    pi[j] = toUpper * toUpper * (1.001 * rises + 0.001 * falls + least);
    qi[j] = toLower * toLower * (0.001 * rises + 1.001 * falls + least);
    at += pi[j] / toUpper + qi[j] / toLower;
  }
  return at;
}

const COST = 1000; // what letting a limit go costs in a step's subproblem, a unit at a time (the notes' c)
// The subproblem solved is the notes' relaxed one (their 5.10) at the smallest relaxation they solve it to: a barrier
// EASE × ln of each variable's room to the edges of its step, of each amount let go and of each limit's slack. It
// keeps every variable a little inside its step and every multiplier above 0, which makes the dual smooth; and where
// the objective and the limits have next to no slope (a mechanism whose parts have come apart) it still moves each
// variable a little towards the middle of its step, so a design with nothing to follow can grow back together
const EASE = 1e-7;

// The least of p / (upper − x) + q / (x − lower) − EASE (ln(x − from) + ln(to − x)), from < x < to: by Newton's
// method from start, kept within a bracket of the root of its slope that shrinks each time
function placeOne(p, q, lower, upper, from, to, start) {
  let lo = from,
    hi = to,
    x = start > from && start < to ? start : (from + to) / 2;
  for (let k = 0; k < 100; k++) {
    const toUpper = upper - x,
      toLower = x - lower,
      room = x - from,
      left = to - x;
    const slope = p / (toUpper * toUpper) - q / (toLower * toLower) - EASE / room + EASE / left;
    if (slope > 0) hi = x;
    else lo = x;
    const bend = (2 * p) / toUpper ** 3 + (2 * q) / toLower ** 3 + EASE / (room * room) + EASE / (left * left);
    let next = x - slope / bend;
    if (!(next > lo && next < hi)) next = (lo + hi) / 2;
    if (Math.abs(next - x) <= 1e-14 * (to - from)) return next;
    x = next;
  }
  return x;
}

// How much of a limit the subproblem lets go for its multiplier l: the least of (COST − l) y + y² / 2 − EASE ln y
const letGo = (l) => (l - COST + Math.sqrt((l - COST) ** 2 + 4 * EASE)) / 2;

// For multipliers lambda: the best x of the subproblem (into sub.x, each from where it was), the dual's value there,
// and its slope: for each limit, its approximation less b, less the amount let go, plus EASE / lambda
function dualAt({ n, m, lower, upper, from, to, p, q, b, x }, lambda) {
  const slope = new Float64Array(m);
  let value = 0;
  for (let j = 0; j < n; j++) {
    let pj = p[0][j],
      qj = q[0][j];
    for (let i = 0; i < m; i++) {
      pj += lambda[i] * p[i + 1][j];
      qj += lambda[i] * q[i + 1][j];
    }
    // without the barrier, the least is where (x − lower) / (upper − x) = √(qj / pj): a first guess where x is not yet
    // within its step
    let start = x[j];
    if (!(start > from[j] && start < to[j])) {
      const sp = Math.sqrt(pj),
        sq = Math.sqrt(qj),
        w = to[j] - from[j];
      start = Math.min(to[j] - 0.01 * w, Math.max(from[j] + 0.01 * w, (lower[j] * sp + upper[j] * sq) / (sp + sq)));
    }
    const xj = placeOne(pj, qj, lower[j], upper[j], from[j], to[j], start),
      toUpper = upper[j] - xj,
      toLower = xj - lower[j];
    x[j] = xj;
    value += pj / toUpper + qj / toLower - EASE * (Math.log(xj - from[j]) + Math.log(to[j] - xj));
    for (let i = 0; i < m; i++) slope[i] += p[i + 1][j] / toUpper + q[i + 1][j] / toLower;
  }
  for (let i = 0; i < m; i++) {
    const y = letGo(lambda[i]);
    value += (COST - lambda[i]) * y + 0.5 * y * y - EASE * Math.log(y) + EASE * Math.log(lambda[i]) - lambda[i] * b[i];
    slope[i] += EASE / lambda[i] - y - b[i];
  }
  return { value, slope };
}

// The dual's curvature at the x dualAt last placed, less its Hessian (positive definite, m × m): through each variable,
// through each amount let go, and from each multiplier's barrier
function curvature({ n, m, lower, upper, from, to, p, q, x }, lambda) {
  const H = Array.from({ length: m }, () => new Float64Array(m)),
    slopes = new Float64Array(m);
  for (let j = 0; j < n; j++) {
    const toUpper = upper[j] - x[j],
      toLower = x[j] - lower[j],
      room = x[j] - from[j],
      left = to[j] - x[j];
    let pj = p[0][j],
      qj = q[0][j];
    for (let i = 0; i < m; i++) {
      pj += lambda[i] * p[i + 1][j];
      qj += lambda[i] * q[i + 1][j];
      slopes[i] = p[i + 1][j] / (toUpper * toUpper) - q[i + 1][j] / (toLower * toLower);
    }
    const bend = (2 * pj) / toUpper ** 3 + (2 * qj) / toLower ** 3 + EASE / (room * room) + EASE / (left * left);
    for (let i = 0; i < m; i++) for (let k = 0; k < m; k++) H[i][k] += (slopes[i] * slopes[k]) / bend;
  }
  for (let i = 0; i < m; i++) {
    const y = letGo(lambda[i]);
    H[i][i] += 1 / (1 + EASE / (y * y)) + EASE / (lambda[i] * lambda[i]);
  }
  return H;
}

// Maximise the dual over lambda > 0: each round goes along Newton's direction (or, should that fail, the slope's) to
// where the dual stops rising. Leaves the subproblem's answer in sub.x
function maximiseDual(sub) {
  const { m, b } = sub,
    lambda = sub.lambda;
  let here = dualAt(sub, lambda);
  if (!m) return;
  const tol = 1e-10 * (1 + Math.max(...Array.from(b, Math.abs)));
  for (let round = 0; round < 100; round++) {
    if (Math.max(...Array.from(here.slope, Math.abs)) <= tol) break;
    const next =
      climb(sub, lambda, here, solveSmall(curvature(sub, lambda), here.slope)) ?? climb(sub, lambda, here, here.slope);
    if (!next) break;
    const moved = next.lambda.some((l, i) => Math.abs(l - lambda[i]) > 1e-15 * l);
    lambda.set(next.lambda);
    here = next;
    if (!moved) break;
  }
  dualAt(sub, lambda); // (so sub.x is the answer for these multipliers)
}

// Solves H d = r for a small dense H, by Gaussian elimination with partial pivoting
function solveSmall(H, r) {
  const k = r.length,
    A = H.map((row, i) => [...row, r[i]]);
  for (let c = 0; c < k; c++) {
    let best = c;
    for (let i = c + 1; i < k; i++) if (Math.abs(A[i][c]) > Math.abs(A[best][c])) best = i;
    [A[c], A[best]] = [A[best], A[c]];
    for (let i = c + 1; i < k; i++) {
      const f = A[i][c] / A[c][c];
      for (let cc = c; cc <= k; cc++) A[i][cc] -= f * A[c][cc];
    }
  }
  const d = new Float64Array(k);
  for (let i = k - 1; i >= 0; i--) {
    let s = A[i][k];
    for (let c = i + 1; c < k; c++) s -= A[i][c] * d[c];
    d[i] = s / A[i][i];
  }
  return d;
}

// Along a direction from lambda: the point where the dual stops rising, or null if it does not rise that way. No
// multiplier may lose more than 99% of itself in one go (the notes' rule for their own steps). The direction's own
// length is tried first (Newton's step, where the dual is curved as it was); otherwise the top is bracketed, doubling,
// and halved down to (the dual is concave, so its rate along the way falls)
function climb(sub, lambda, here, direction) {
  const longest = Math.max(...Array.from(direction, Math.abs));
  if (!(longest > 0 && Number.isFinite(longest))) return null;
  const unit = Float64Array.from(direction, (d) => d / longest),
    start = here.slope.reduce((s, v, i) => s + v * unit[i], 0);
  if (!(start > 0)) return null;
  let most = Infinity;
  unit.forEach((u, i) => {
    if (u < 0) most = Math.min(most, (0.99 * lambda[i]) / -u);
  });
  const along = (t) => {
    const trial = Float64Array.from(lambda, (l, i) => l + t * unit[i]),
      at = dualAt(sub, trial);
    return { ...at, lambda: trial, rate: at.slope.reduce((s, v, i) => s + v * unit[i], 0) };
  };
  const enough = (at) => Math.abs(at.rate) <= 0.1 * start && at.value >= here.value;
  let lo = 0,
    hi = Math.min(longest, most),
    at = along(hi);
  if (enough(at)) return at;
  for (let k = 0; k < 200 && at.rate > 0 && hi < most; k++) {
    lo = hi;
    hi = Math.min(2 * hi, most);
    at = along(hi);
  }
  if (at.rate > 0) return at.value >= here.value ? at : null; // (as far as it may go: the next round goes on)
  for (let k = 0; k < 100 && hi - lo > 1e-15 * hi; k++) {
    at = along((lo + hi) / 2);
    if (enough(at)) return at;
    if (at.rate > 0) lo = (lo + hi) / 2;
    else hi = (lo + hi) / 2;
  }
  return lo > 0 ? along(lo) : null;
}
