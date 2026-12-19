// The optimisation: from an even spread, step by step, to a result: the stiffest part that fills a volume, the lightest
// under a stress limit, or a mechanism, by the optimality criteria or, under limits, by the method of moving asymptotes.
import { jsBackend, material as asMaterial } from '@rulecad/fea';
import { mma } from './mma.mjs';
import { model } from './model.mjs';
import { fmt, fmtTravel } from './words.mjs';

// A stress-limited run's sharpening phase: the projection's sharpness at each level, the most steps at each, and the
// grey share it stops under (the share of design cells between a tenth and nine tenths: see grey). 16 and 32 alone
// left the tests' cantilever at 20 MPa 11 to 13% grey: each step up in sharpness takes a grey band off every edge,
// and the steps after it put some back as members slim
const SHARPEN = [16, 32, 64],
  SHARP = [25, 50, 50],
  GREY = 0.1;
const ERODE = 0.7,
  DILATE = 0.3,
  DILATE_EVERY = 10,
  ETA_MADE = 0.5; // the robust formulation: the eroded and dilated copies' thresholds (the design as made at 0.5), and how often a mechanism's dilated volume target follows
const VENT = 10; // voids prevented: the virtual temperature's cap, in the even spread's
// A mechanism that barely moves: its output, as made, travels less than this share of the first step's travel (either
// way; the even block it starts from moves its output the way it is pushed). A choice: on the tests' inverters the
// first step moves 0.05 to 0.2 mm, a working layout 8 to 40 times as far, and the robust PLA inverter that held still
// under a strain limit 0.17 times as far
const MOVES = 1;
// How many more runs a stress-limited optimisation may take, its cells' centres held to a lower limit each time, while
// its part as drawn reads over the limit at its surface (the tests' cantilever at 30 MPa on 2 mm cells: 3.9% over
// after one more run, within after two)
const CORRECT = 2;

/**
 * The optimisation: from an even spread, step by step, until the densities stop changing (less than tol per step)
 * with projection at full sharpness, or steps run out.
 * @param {ReturnType<typeof import('./regions.mjs').discretise>} spec
 * @param {{ onStep?: (s: { step: number, steps: number, compliance: number, change: number, beta: number, density: Float64Array }) => void, method?: 'direct' | 'cg' | 'mg', backend?: typeof jsBackend, tol?: number, move?: number }} [options]
 * @returns {{ density: Float64Array, compliance: number, cases: { name: string, compliance: number, deflection: number, stiffness: number }[], volume: number, grey: number, warnings?: string[], steps: number, converged: boolean, history: number[], seconds: number }}
 *   grey: the share of the design cells neither empty nor solid (see grey); under a stress limit, stress also has drawn:
 *   { peak, surface, at, beside?, away?, judged }, the peak of the part as drawn (each cell solid at half density or
 *   more, else empty) at the cells' centres and at its surface (MPa), where the surface peak is (mm), and when it is
 *   beside a support or load (within 3 mm, where stress on a few cells reads higher the smaller they are), which, and
 *   the surface peak away from them ({ stress, at }, null if every cell is beside one); judged, the figure the limit is
 *   judged by (the surface peak, or away from supports and loads when it is beside one), and, for the lightest
 *   layout, within (judged and the optimiser's own peak no more than 2% over the limit), runs (how many times it was
 *   optimised: more than once when a run's surface read over the limit) and held (the limit the kept run held at the
 *   cells' centres: lower than the limit when it is one of those later runs); steps counts every run's;
 *   warnings says when the result ends more than a tenth grey, or over its limit at its surface;
 *   mechanism (a problem with an output): { travel, input, advantage, copies?, firstTravel, barelyMoves }, the output's
 *   travel along its direction and the input's along the push (mm), firstTravel how far the first step moved the output
 *   (mm, either way), and barelyMoves true when the output as made travels less than that, which warnings also says;
 *   unsupported: with a build direction, the share of the kept regions' material nothing holds up (0: all held up);
 *   each case's deflection is along its load (mm, compliance over the load's size), stiffness the load over that (N/mm);
 *   a twist (forces adding to nothing) has instead its moment (N·mm), the angle it turns (radians) and torsion (N·mm a radian)
 */
export function optimise(spec, options = {}) {
  const started = Date.now(),
    limit = spec.stress,
    lightest = limit > 0 && !spec.output,
    first = optimiseOnce(spec, options);
  if (!lightest || !first.stress) return first;
  // The limit is held at the cells' centres (each limit's gradient comes from its own cell), but the part breaks at
  // its surface, which in a bending member reads higher by about a cell's share, and that is the figure cad check's
  // min_safety reads. A settled run whose part as drawn reads over the limit there (away from supports and loads) is
  // run again holding its centres to a lower limit, scaled down by as much as the surface read over, up to CORRECT
  // times, stopping at the first that keeps to the limit or does not settle; of the settled runs, the one that reads
  // lowest at the surface is kept. If that is still over, the result says so, with the figure, where it is and by
  // how much
  const over = (x) => x.stress.drawn.judged > limit * 1.02,
    { onStep } = options;
  let r = first,
    held = limit,
    last = first,
    lastHeld = limit,
    steps = first.steps,
    tried = 0;
  while (tried < CORRECT && last.converged && over(last)) {
    tried++;
    lastHeld = (lastHeld * limit) / last.stress.drawn.judged;
    const done = steps;
    last = optimiseOnce(
      { ...spec, stress: lastHeld },
      {
        ...options,
        ...(onStep ? { onStep: (st) => onStep({ ...st, step: done + st.step, steps: done + st.steps }) } : {}),
      },
      limit,
    );
    steps += last.steps;
    if (last.converged && last.stress.drawn.judged < r.stress.drawn.judged) {
      r = last;
      held = lastHeld;
    }
  }
  const d = r.stress.drawn,
    within = r.stress.peak <= limit * 1.02 && d.judged <= limit * 1.02,
    place = (p) => `(${p.map(fmt).join(', ')})`,
    // (judged away from supports and loads, unless every cell is beside one: then at the surface peak itself)
    clear = d.beside && d.away;
  const warnings = [...(r.warnings || [])];
  if (d.judged > limit * 1.02)
    warnings.push(
      `As drawn, the part's surface peaks at ${fmt(d.judged)} MPa at ${place(clear ? d.away.at : d.at)}${clear ? ` away from supports and loads (${fmt(d.surface)} MPa beside ${d.beside === 'support' ? 'a support' : 'the load'})` : d.beside ? ', beside a support or load, as every cell of the part is' : ''}, ${fmt((d.judged / limit - 1) * 100)}% over the limit of ${fmt(limit)} MPa: the optimiser holds the limit at the cells' centres, half a cell inside the surface, where a bending part reads lower${tried ? `, and ${tried === 1 ? 'a second run' : `${tried} more runs`} holding them lower (down to ${fmt(lastHeld)} MPa) did not bring the surface within it` : first.converged ? '' : ', and the run stopped before it settled'}. This is the figure cad check's min_safety reads: give a lower limit, or smaller cells, and check the part before making it`,
    );
  return {
    ...r,
    stress: { ...r.stress, limit, held, within, runs: 1 + tried },
    ...(warnings.length ? { warnings } : {}),
    steps,
    seconds: (Date.now() - started) / 1000,
  };
}

// One run of the optimisation (optimise, above, may run a stress-limited one up to three times); asked, the limit the
// result is reported against, where the run holds a lower one
function optimiseOnce(spec, { onStep, method, backend = jsBackend, tol = 0.01, move = 0.2 } = {}, asked = spec.stress) {
  spec = { ...spec, material: asMaterial(spec.material) }; // (as model() reads it)
  const started = Date.now(),
    m = model(spec, { method, backend }),
    { cells, passive } = m;
  const inSpace = passive.reduce((s, p) => s + (p !== -2 ? 1 : 0), 0),
    kept = passive.reduce((s, p) => s + (p === 1 ? 1 : 0), 0);
  const free = passive.reduce((s, p) => s + (p === 0 ? 1 : 0), 0);
  // A stress limit asks for the lightest layout that keeps to it; a volume, for the stiffest that fills it
  // (a mechanism with a stress limit is checked against it once optimised, not optimised under it: see the README)
  const mechanism = !!spec.output,
    lightest = spec.stress > 0 && !mechanism,
    vent = spec.voids === 'prevented';
  if (vent && (mechanism || lightest))
    throw new Error(
      `voids are prevented for the stiffest part that fills a volume, not ${mechanism ? 'a mechanism' : 'under a stress limit'}: leave voids out, or refuse them to have them found`,
    );
  if (lightest && spec.volume != null)
    throw new Error(
      'give a volume (the stiffest layout that fills it) or a stress limit (the lightest that keeps to it), not both',
    );
  if (!lightest && !(spec.volume > 0 && spec.volume <= 1))
    throw new Error(`the volume is a share of the space, from 0 to 1 (got ${spec.volume})`);
  const target = lightest ? 0 : spec.volume * inSpace;
  if (!lightest && kept > target)
    throw new Error(
      `the keep regions alone fill ${fmt((kept / inSpace) * 100)}% of the space, more than the volume (${fmt(spec.volume * 100)}%): raise the volume`,
    );
  if (!free) throw new Error('no free cells: the keep and avoid regions cover the whole space');

  const betaMax = spec.projection ? (lightest ? 8 : 16) : 1,
    // The lightest layout settles at a sharpness of 8 with about a third of its cells still grey, so its peak stress is
    // a blurred part's. Once it has settled, a sharpening phase follows: the projection at each of SHARPEN in turn, up
    // to SHARP steps each, the multipliers held and the move limit halved, until under GREY of the design cells are
    // grey and the limit holds. If no design does both, the least grey one that holds the limit is kept (the settled
    // one at the least). A run stopped by its step count before it settled is left as it is
    sharpen = lightest && spec.projection ? SHARPEN : [],
    fixedValue = (p) => (p === 1 ? 1 : 0);
  const x = new Float64Array(cells),
    xnew = new Float64Array(cells);
  for (let e = 0; e < cells; e++) x[e] = passive[e] ? fixedValue(passive[e]) : lightest ? 0.5 : (target - kept) / free;
  const history = [];
  // The lightest layout: the method of moving asymptotes on the material used plus the stress limits' augmented
  // Lagrangian term, its multipliers raised every INNER steps (λ += μ h) and its penalty grown (μ × 1.1, at most 10⁴)
  const INNER = 5,
    freeCells = Int32Array.from(Array.from(passive).flatMap((p, e) => (p ? [] : [e]))),
    n = freeCells.length;
  // A mechanism: the method of moving asymptotes maximising the output's travel (minimising −travel) under the volume
  // Robust, it maximises the least of the three copies' travels by the bound formulation (Bendsøe, Olhoff and Taylor
  // 1983; as in Wang, Lazarov and Sigmund 2011): one more variable, z, is minimised under −travel ≤ z for each copy
  // (travels over the first step's, so z is about 1), so the copy that moves least is always the one improved
  const worst = mechanism && !!spec.robust,
    Z = 100;
  const mmaStep = lightest
    ? mma({ n, m: 0, xmin: new Float64Array(n), xmax: new Float64Array(n).fill(1) })
    : worst
      ? mma({
          n: n + 1,
          m: 4,
          xmin: Float64Array.from({ length: n + 1 }, (_, k) => (k < n ? 0 : -Z)),
          xmax: Float64Array.from({ length: n + 1 }, (_, k) => (k < n ? 1 : Z)),
        })
      : mechanism
        ? mma({ n, m: 1, xmin: new Float64Array(n), xmax: new Float64Array(n).fill(1) })
        : vent
          ? mma({ n, m: 2, xmin: new Float64Array(n), xmax: new Float64Array(n).fill(1) })
          : null;
  const xz = worst ? new Float64Array(n + 1) : null;
  // (the first step's travel, either way, and the scale a mechanism's objective is divided by: that or 1 mm)
  let scaleT = 0,
    start = 0;
  // Robust (da Silva, Beck and Sigmund 2019): the limits hold on the eroded and dilated copies as well as the design as
  // made, each with its own multipliers; the material made least is that of the design as made
  const copies = lightest && spec.robust ? [ETA_MADE, DILATE, ERODE] : [ETA_MADE];
  const synth = worst && spec.stress > 0,
    synthM = synth ? [0, 1, 2].map(() => ({ lam: [new Float64Array(m.limits)], mu: 1 })) : null;
  const multipliers = lightest
    ? copies.map(() => ({ lam: spec.loads.filter((l) => l.weight > 0).map(() => new Float64Array(m.limits)), mu: 10 }))
    : undefined;
  // Voids prevented: by the method of moving asymptotes, the stiffest part (compliance over the first step's) that fills
  // the volume and keeps its virtual temperature under VENT times the first step's, the even spread, where nothing is
  // enclosed. (VENT is a choice, an estimate: in a 12 mm cube of cells, all empty is 5.4, a hollow box 6180 and the same
  // box with a 2 × 2 hole 46 (test); on the 12 × 12 × 20 twist the even spread is 21, so the cap is 214. Ten times keeps
  // an enclosed void out with room to spare for open pockets)
  let c0 = 0,
    heat0 = 0;
  const xf = new Float64Array(n),
    pick = (d) => Float64Array.from(freeCells, (e) => d[e]);
  let step = 0,
    change = 1,
    converged = false,
    beta = 1,
    sinceBeta = 0,
    peak = null,
    madePeak = null,
    targetD = target,
    phase = false,
    level = 0,
    best = null;
  const tried = new Float64Array(cells); // the last design the bisection analysed, and how much it filled
  // (the sharpening phase runs its own steps, past the step count if need be)
  while (phase ? !(level === sharpen.length - 1 && sinceBeta >= SHARP[level]) : step < spec.steps) {
    step++;
    sinceBeta++;
    // A mechanism is optimised robustly (after Wang, Lazarov and Sigmund 2011): its travel on an eroded copy of the
    // design (threshold ERODE), its volume on a dilated one (DILATE), the design as made between them. A hinge that
    // survives erosion has real width, so no hinge is a point. (The design as made is stiffer than the eroded copy
    // it's optimised on, by a hinge width's worth; robust, the worst of the three copies is optimised instead, below.)
    const {
      compliance,
      dc,
      dv,
      stress,
      mechanism: mech,
      heat,
    } = m.evaluate(x, beta, {
      multipliers: multipliers?.[0] ?? synthM?.[0],
      ...(mechanism ? { eta: ERODE } : {}),
      limits: synth,
    });
    // A sharper projection magnifies each change, so the move limit shrinks with it (else the design flickers)
    const limit = move * Math.min(1, 2 / beta) * (phase ? 0.5 : 1);
    if (lightest) {
      const others = copies
          .slice(1)
          .map((eta, k) => m.evaluate(x, beta, { multipliers: multipliers[k + 1], eta }).stress),
        all = [stress, ...others];
      const used = m.physical(x, beta).reduce((s, v, e) => s + (passive[e] !== -2 ? v : 0), 0) / inSpace,
        d = pick(
          all.reduce((t, c) => {
            for (let e = 0; e < cells; e++) t[e] += c.d[e];
            return t;
          }, new Float64Array(cells)),
        ),
        dvf = pick(dv);
      const J = all.reduce((t, c) => t + c.J, 0);
      history.push(used);
      peak = Math.max(...all.map((c) => c.peak));
      // Settled at full sharpness when the material used has stopped changing (within 0.2% over 100 steps) and the
      // limit holds (within 2%): this design, as just analysed. Then sharpened, as above, unless no projection is asked
      if (
        !phase &&
        beta >= betaMax &&
        sinceBeta > 100 &&
        Math.abs(history.at(-101) - used) <= 0.002 * used &&
        peak <= spec.stress * 1.02
      ) {
        converged = true;
        if (!sharpen.length) break;
        phase = true;
        best = { x: Float64Array.from(x), beta, grey: grey(m.physical(x, beta), passive) };
        beta = sharpen[0];
        sinceBeta = 0;
        continue;
      }
      if (phase && peak <= spec.stress * 1.02) {
        const gr = grey(m.physical(x, beta), passive);
        // Sharpened: crisp, and within the limit (this design, as just analysed)
        if (gr < GREY) {
          best = null;
          break;
        }
        if (gr < best.grey) best = { x: Float64Array.from(x), beta, grey: gr };
      }
      xf.set(pick(x));
      mmaStep(
        xf,
        used + J,
        dvf.map((v, k) => v / inSpace + d[k]),
        [],
        [],
        limit,
      );
      xnew.set(x);
      freeCells.forEach((e, k) => {
        xnew[e] = xf[k];
      });
      if (step % INNER === 0 && !phase) {
        multipliers.forEach((mu, c) => {
          mu.lam.forEach((l, k) => {
            for (let j = 0; j < l.length; j++) l[j] += mu.mu * all[c].h[k][j];
          });
          mu.mu = Math.min(1.1 * mu.mu, 1e4);
        });
      }
    } else if (mechanism) {
      history.push(mech.travel);
      // The dilated copy's material, kept to a target that puts the design as made at the volume asked for (the
      // target follows the ratio of the two, re-measured every DILATE_EVERY steps)
      const usedD = m.physical(x, beta, DILATE).reduce((s, v, e) => s + (passive[e] !== -2 ? v : 0), 0),
        dvD = m.volumeGradient(x, beta, DILATE);
      if (step % DILATE_EVERY === 1) {
        const usedI = m.physical(x, beta).reduce((s, v, e) => s + (passive[e] !== -2 ? v : 0), 0);
        targetD = (target * usedD) / Math.max(usedI, 1e-9);
      }
      if (worst) {
        // The eroded copy's travel (already analysed), then the design as made's and the dilated copy's
        const evs = [
            { mechanism: mech, stress },
            m.evaluate(x, beta, { multipliers: synthM?.[1], limits: synth }),
            m.evaluate(x, beta, { eta: DILATE, multipliers: synthM?.[2], limits: synth }),
          ],
          three = evs.map((v) => v.mechanism);
        // Under a stress limit (da Silva, Beck and Sigmund 2019): each copy's limits on every cell, kept by an augmented
        // Lagrangian added to z, as the lightest layout's are
        const Jm = synth ? evs.reduce((t, v) => t + v.stress.J, 0) : 0,
          dJ = synth
            ? evs.reduce((t, v) => {
                for (let e = 0; e < cells; e++) t[e] += v.stress.d[e];
                return t;
              }, new Float64Array(cells))
            : new Float64Array(cells);
        if (synth) {
          peak = Math.max(...evs.map((v) => v.stress.peak));
          madePeak = evs[1].stress.peak;
        }
        if (!scaleT) {
          start = Math.max(...three.map((t) => Math.abs(t.travel)));
          scaleT = start || 1;
          xz[n] = -Math.min(...three.map((t) => t.travel)) / scaleT;
        }
        xz.set(pick(x));
        const grad = (d, last) => {
          const g = new Float64Array(n + 1);
          g.set(pick(d));
          g[n] = last;
          return g;
        };
        const dvz = new Float64Array(n + 1);
        dvz.set(pick(dvD).map((v) => v / targetD));
        mmaStep(
          xz,
          xz[n] + Jm,
          grad(dJ, 1),
          [...three.map((t) => -t.travel / scaleT - xz[n]), usedD / targetD - 1],
          [
            ...three.map((t) =>
              grad(
                t.d.map((v) => -v / scaleT),
                -1,
              ),
            ),
            dvz,
          ],
          limit,
        );
        xf.set(xz.subarray(0, n));
        history[history.length - 1] = Math.min(...three.map((t) => t.travel));
        if (synth && step % INNER === 0)
          synthM.forEach((mu, c) => {
            mu.lam.forEach((l, k) => {
              for (let j = 0; j < l.length; j++) l[j] += mu.mu * evs[c].stress.h[k][j];
            });
            mu.mu = Math.min(1.1 * mu.mu, 1e4);
          });
      } else {
        // (minimising −travel over the first step's, as the worst of three does, so the objective is about 1 whatever
        // the part's units, stiffness and force, as the volume constraint is)
        if (!scaleT) {
          start = Math.abs(mech.travel);
          scaleT = start || 1;
        }
        xf.set(pick(x));
        mmaStep(
          xf,
          -mech.travel / scaleT,
          pick(mech.d).map((v) => -v / scaleT),
          [usedD / targetD - 1],
          [pick(dvD).map((v) => v / targetD)],
          limit,
        );
      }
      xnew.set(x);
      freeCells.forEach((e, k) => {
        xnew[e] = xf[k];
      });
    } else if (vent) {
      history.push(compliance);
      if (step === 1) {
        c0 = compliance;
        heat0 = heat.value;
      }
      const used = m.physical(x, beta).reduce((s, v) => s + v, 0),
        cap = VENT * heat0;
      xf.set(pick(x));
      mmaStep(
        xf,
        compliance / c0,
        pick(dc).map((v) => v / c0),
        [used / target - 1, heat.value / cap - 1],
        [pick(dv).map((v) => v / target), pick(heat.d).map((v) => v / cap)],
        limit,
      );
      xnew.set(x);
      freeCells.forEach((e, k) => {
        xnew[e] = xf[k];
      });
    } else {
      history.push(compliance);
      // Optimality criteria: scale each cell by √(−dc/dv/λ), within the move limit, finding λ by bisection so the
      // physical densities fill exactly the volume
      let lo = 0,
        hi = 1e9,
        triedFilled = NaN;
      tried.fill(-1);
      while ((hi - lo) / (hi + lo) > 1e-3) {
        // as the 88-line code
        const mid = (lo + hi) / 2;
        let same = true;
        for (let e = 0; e < cells; e++) {
          if (passive[e]) {
            xnew[e] = fixedValue(passive[e]);
            continue;
          }
          const b = Math.sqrt(Math.max(0, -dc[e]) / Math.max(1e-30, dv[e]) / mid);
          // (an empty cell stays at its move limit's reach: 0 × an infinite scale, once the bisection's λ has run to
          // nothing on a sharp projection, was not a number, and crashed the next solve)
          xnew[e] = Math.max(0, Math.max(x[e] - limit, Math.min(1, Math.min(x[e] + limit, x[e] > 0 ? x[e] * b : 0))));
          if (xnew[e] !== tried[e]) same = false;
        }
        // (far from the answer every cell is at its move limit, the same design as the last try: not analysed again)
        if (!same) {
          triedFilled = m.physical(xnew, beta).reduce((s, v) => s + v, 0);
          tried.set(xnew);
        }
        if (triedFilled > target) lo = mid;
        else hi = mid;
      }
    }
    change = 0;
    for (let e = 0; e < cells; e++) change = Math.max(change, Math.abs(xnew[e] - x[e]));
    x.set(xnew);
    onStep?.({
      step,
      steps: phase ? step + SHARP.slice(level).reduce((t, k) => t + k, 0) - sinceBeta : spec.steps,
      compliance,
      change,
      beta,
      density: m.physical(x, beta),
      ...(lightest ? { stress: peak, volume: history.at(-1) } : {}),
      ...(mechanism ? { travel: mech.travel } : {}),
    });
    if (lightest) {
      // Sharper every 25 rounds of the multipliers; in the sharpening phase, every SHARP steps
      if (!phase && beta < betaMax && sinceBeta >= 25 * INNER) {
        beta *= 2;
        sinceBeta = 0;
      } else if (phase && sinceBeta >= SHARP[level] && level < sharpen.length - 1) {
        beta = sharpen[++level];
        sinceBeta = 0;
      }
      continue;
    }
    // Sharpen: double the projection's steepness when the design settles (or every 50 steps), until it's at its sharpest
    if (beta < betaMax && (change < tol || sinceBeta >= 50)) {
      beta *= 2;
      sinceBeta = 0;
      continue;
    }
    // Done when nothing moves, or at full sharpness the compliance has stopped improving (within 0.1% over 10 steps)
    const latest = mechanism ? history.at(-1) : compliance;
    const settled =
      spec.projection &&
      history.length > 10 &&
      beta >= betaMax &&
      sinceBeta > 10 &&
      Math.abs(history.at(-11) - latest) <= 1e-3 * Math.abs(latest);
    // (a mechanism under a limit stops only once the design as made keeps to it: its travel can settle first, and where
    // it stops then rests on the floating point of the machine it runs on, 9% over on one, within the limit on another)
    if (beta >= betaMax && (change < tol || settled) && (madePeak == null || madePeak <= spec.stress * 1.02)) {
      converged = true;
      break;
    }
  }
  // Sharpened without getting both crisp and within the limit: the least grey design of the phase that kept the limit
  // (the settled design at the least)
  if (best) {
    x.set(best.x);
    beta = best.beta;
  }
  // The final design, analysed as it is
  const final = m.evaluate(x, beta, { all: true }),
    phys = Float64Array.from(m.physical(x, beta));
  // (the eroded and dilated copies' travels and, under a limit, peaks too, each on its own cells: what the design does
  // if it is made a little thin or a little thick)
  if (mechanism && final.mechanism) {
    final.mechanism.copies = {
      eroded: m.evaluate(x, beta, { all: true, eta: ERODE }).mechanism.travel,
      dilated: m.evaluate(x, beta, { all: true, eta: DILATE }).mechanism.travel,
    };
    m.physical(x, beta);
  }
  if (final.stress && (lightest || synth)) {
    final.stress.copies = {
      eroded: m.evaluate(x, beta, { all: true, eta: ERODE }).stress.peak,
      dilated: m.evaluate(x, beta, { all: true, eta: DILATE }).stress.peak,
    };
    m.physical(x, beta);
  }
  // How grey it is, and under a stress limit, the peak of the part as drawn; a grey stress-limited result is a blurred
  // part, whose peak the part drawn from it need not keep to
  const greyShare = grey(phys, passive),
    drawn = final.stress ? m.drawn(x, beta) : null;
  const warnings =
    final.stress && greyShare > GREY
      ? [
          `${fmt(greyShare * 100)}% of the design is grey (neither empty nor solid), so its peak stress is a blurred part's: the part drawn from it peaks at ${fmt(drawn.peak)} MPa at the cells' centres and ${fmt(drawn.surface)} MPa at its surface, against the limit of ${fmt(asked)} MPa. Check it again on smaller cells${converged ? '' : ', with more steps'}`,
        ]
      : [];
  // A mechanism that barely moves: its output, as made, travels less than MOVES times what the first step's did (the
  // even block the run starts from). Such a layout keeps any stress limit, so it can look like a good result
  const still = !!final.mechanism && final.mechanism.travel < MOVES * start;
  // (the volume a hair either side, as the warning suggests: kept within 0 to 1)
  const hair = [spec.volume + 1e-4, spec.volume - 1e-4].filter((v) => v > 0 && v <= 1).map((v) => Number(v.toFixed(6)));
  if (still)
    warnings.push(
      `This mechanism barely moves: its output ${final.mechanism.travel < 0 ? `goes ${fmtTravel(-final.mechanism.travel)} mm the wrong way` : `travels ${fmtTravel(final.mechanism.travel)} mm`}, less than the ${fmtTravel(start)} mm the even block the optimiser started from moved it, so it does not do the job asked. Where a mechanism's optimisation ends is that sensitive: run it again with the volume a hair either side (say ${hair.join(' or ')} in place of ${spec.volume})${spec.stress > 0 ? ', or with a looser stress or strain limit' : ''}, and check the output's travel before making it`,
    );
  m.physical(x, beta);
  // (the final physical call is after evaluate's, so unsupported comes from the evaluation of this design)
  return {
    density: phys,
    compliance: final.compliance,
    cases: final.cases,
    unsupported: final.unsupported,
    ...(final.mechanism
      ? {
          mechanism: {
            travel: final.mechanism.travel,
            input: final.mechanism.input,
            advantage: final.mechanism.travel / (final.mechanism.input || 1),
            ...(final.mechanism.copies ? { copies: final.mechanism.copies } : {}),
            firstTravel: start,
            barelyMoves: still,
          },
        }
      : {}),
    ...(final.stress ? { stress: { ...stressReport(spec, final), drawn } } : {}),
    grey: greyShare,
    ...(warnings.length ? { warnings } : {}),
    volume: phys.reduce((s, v, e) => s + (passive[e] !== -2 ? v : 0), 0) / inSpace,
    steps: step,
    converged,
    history,
    seconds: (Date.now() - started) / 1000,
  };
}

// The peak stress against the limit. A mechanism's is at its input force, as made, so also the force that takes its
// peak to the limit and how far its output travels then (the part is linear: both scale with the force)
function stressReport(spec, final) {
  const { peak } = final.stress,
    limit = spec.stress,
    strain = spec.strain != null ? { strain: peak / spec.material.E, strainLimit: spec.strain } : {};
  if (!final.mechanism)
    return { peak, limit, ...strain, ...(final.stress.copies ? { copies: final.stress.copies } : {}) };
  const k = peak > 0 ? limit / peak : Infinity;
  return {
    peak,
    limit,
    ...strain,
    force: spec.loads[0].size * k,
    travel: final.mechanism.travel * k,
    ...(final.stress.copies ? { copies: final.stress.copies } : {}),
  };
}

/**
 * How grey a result is: the share of its design cells (free, inside the space) that are neither empty nor solid,
 * between a tenth and nine tenths. A clear design has a few per cent, on its edges; much more and the outline drawn
 * at half density is a guess at a part, not the part. A process or a tie that leaves no clear part (a 2D section
 * milled from its side: a grey column bends as stiffly as a solid one of its share's height) shows as grey.
 * @param {ArrayLike<number>} density @param {ArrayLike<number>} [passive] nonzero for cells that are not free
 * @returns {number} 0 to 1
 */
export function grey(density, passive) {
  let free = 0,
    mid = 0;
  for (let e = 0; e < density.length; e++)
    if (!passive || !passive[e]) {
      free++;
      if (density[e] > 0.1 && density[e] < 0.9) mid++;
    }
  return free ? mid / free : 0;
}
