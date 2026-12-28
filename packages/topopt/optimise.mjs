// The optimisation: from an even spread, step by step, to a result: the stiffest part that fills a volume, the lightest
// under a stress limit, or a mechanism, by the optimality criteria or, under limits, by the method of moving asymptotes.
import { jsBackend, material as asMaterial, refuse } from '@rulecad/fea';
import { mma } from './mma.mjs';
import { model } from './model.mjs';
import { anObject, fmt, fmtForce, fmtTravel } from './words.mjs';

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
// A mechanism that barely moves: its output, as made, travels less than this many times the first step's travel (either
// way; the even block it starts from moves its output the way it is pushed). A choice between the failures seen and the
// working layouts. The failures, on Linux: the tests' robust PLA inverter under a 0.15% strain limit, 0.17 times as far
// in one run and 1.4 in another (0.071 mm for 0.051, issue #1004), and a plain one held to its last step, 2.0 times.
// The working layouts: the tests' inverters without a limit, 7 to 34 times (the first step moves 0.05 to 0.2 mm), one
// against springs of 5 N/mm, 5.7 times, and the first one again, given 700 steps, 5.0 times. The margin above 4 is small:
// the two that came nearest to it, both robust on 0.5 mm cells under a 1% limit, moved 4.5 times (with a filter of
// 2.5 mm) and 4.6 times (against springs of 5 N/mm)
const MOVES = 4;
// How many more runs a stress-limited optimisation may take, its cells' centres held to a lower limit each time, while
// its part as drawn reads over the limit at its surface (the tests' cantilever at 30 MPa on 2 mm cells: 3.9% over
// after one more run, within after two)
const CORRECT = 2;
// A robust mechanism under a limit is optimised again without holding it, where it came out in pieces on cells this many
// times smaller than its filter's radius (the thinnest hinge the three copies leave is about that radius). Measured on
// the 40 × 20 mm PLA inverter (issue #1082): on 1 mm cells (1.5 to the filter) every run of 13 was in pieces, and what
// was tried on those cells joined one at most. Without the limit it was still in pieces on 0.8 mm (1.9), and on
// 0.625 mm (2.4) five times of six, and in one piece on 0.5 mm (3 to 5) each time, over eight problems
const HINGE_CELLS = 3;
const INNER = 5; // the stress limits' multipliers are raised every INNER steps
// How far a step may move a cell's density (MOVE), and the change in a step under which the design counts as still
// (STILL, a twentieth of it), where optimise's options give neither. A mechanism takes steps half as long. At 0.2 the
// tests' PLA inverter ended somewhere else for a millionth more volume: its output, as made, moved 0.12, 0.35 and
// 0.70 mm at volumes of 0.29999, 0.3 and 0.300001, and optimised for the worst of its three copies 2.54, 2.53 and
// 4.84 mm, the copy that moved least 1.44, 1.49 and 1.72 mm. At 0.1, and with a robust run's end put right (settles,
// below), that copy moves 1.64 to 1.75 mm at every volume a hair from 0.3 tried on Linux. Its travel as made is most
// often the same, but one run in seventeen ends in a layout whose copy as made moves 2.7 to 3.1 mm: the run improves
// only the copy that moves least. The plain one still varies (0.94 to 1.80 mm as made): it improves its eroded copy
// alone, which moves the same each time, and nothing in it holds the design as made (issue #651; the README's "The
// same run on every machine" has every trial)
const MOVE = { mechanism: 0.1, other: 0.2 },
  STILL = { mechanism: 0.005, other: 0.01 };

/**
 * The optimisation: from an even spread, step by step, until the densities stop changing (less than tol per step)
 * with projection at full sharpness, or steps run out.
 * @param {import('./regions.mjs').Spec} spec
 * @param {{ onStep?: (s: { step: number, steps: number, compliance: number, change: number, beta: number, density: Float64Array }) => void, method?: 'direct' | 'cg' | 'mg', backend?: typeof jsBackend, tol?: number, move?: number }} [options]
 *   move: how far one step may change a cell's density (0.2; 0.1 for a mechanism, so that a robust one's worst copy
 *   moves the same for a millionth more volume); tol: the change in a step under which the design counts as still
 *   (0.01; 0.005 for a mechanism)
 * @returns {{ density: Float64Array, compliance: number, cases: { name: string, compliance: number, deflection: number, stiffness: number }[], volume: number, grey: number, warnings?: string[], steps: number, converged: boolean, history: number[], seconds: number }}
 *   grey: the share of the design cells neither empty nor solid (see grey); under a stress limit, stress also has drawn:
 *   { peak, surface, at, beside?, away?, judged, travel?, apart?, corners?, outline?, loose? }, the peak of the part as drawn
 *   (each cell solid at half density or more, else empty) at the cells' centres and at its surface (MPa), where the
 *   surface peak is (mm), and when it is beside a support or load (within 3 mm, where stress on a few cells reads
 *   higher the smaller they are), which, and the surface peak away from them ({ stress, at }, null if every cell is
 *   beside one); for a mechanism, travel, how far the output of the part as drawn moves (mm); judged, the figure the
 *   limit is judged by (the surface peak, or away from supports and loads when it is beside one), and within (judged
 *   and the optimiser's own peak no more than 2% over the limit; a mechanism's at its input force, and never when any
 *   piece of it is loose as drawn); for the lightest layout, runs (how many times it was optimised: more than once
 *   when a run's surface read over the limit) and held
 *   (the limit the kept run held at the cells' centres: lower than the limit when it is one of those later runs); steps
 *   counts every run's. A flat robust mechanism that came out in pieces under its limit, on cells of a third of its
 *   filter or less, was optimised again without holding it: runs is then 2, and held null when that second layout,
 *   joined, or at least not apart where the first was, is the one given (warnings says so, and when it is in pieces too). For a mechanism, force and travel, the input force that takes it
 *   to the limit (N) and how far
 *   its output moves then (mm), worked out from the larger of peak and drawn.judged, whichever reaches the limit first,
 *   and from the lesser of mechanism.travel and drawn.travel. Both are null, and within false, when drawn.apart is
 *   there: the solid cells do not join the push to the output or to a support, as it says ('output' or 'support', or
 *   'push' when nothing solid takes the push). drawn.corners is true when they join only where cells meet at a corner,
 *   and drawn.outline 'apart' when the shape drawn at half density comes apart between them, or an arm of it is loose:
 *   the force is then of the cells, not of that shape. drawn.loose lists every loose piece of that shape, the largest
 *   first: { size (mm², mm³ for a solid), at (mm), support? (true when it holds one) }; warnings says when the result ends more than a tenth grey, or over its limit, or in
 *   pieces as drawn, or joined only at corners;
 *   mechanism (a problem with an output): { travel, input, advantage, copies?, firstTravel, barelyMoves, joined, apart?,
 *   corners?, outline?, loose?, finer? }, the output's
 *   travel along its direction and the input's along the push (mm), firstTravel how far the first step moved the output
 *   (mm, either way), and barelyMoves true when the output as made travels less than 4 times that, which
 *   warnings also says;
 *   joined, with a limit or without, true when whole cells join its push to its output and a support, so does the shape
 *   drawn from them, and what is loose of that shape (loose, as drawn's above) is only chips: pieces that hold no support
 *   and are smaller than a bar as wide as the filter's radius and four times as long; false when a part made from it would not
 *   hold together, with apart, corners and outline as drawn's above (what is wrong) and finer, the cells to try (mm);
 *   unsupported: with a build direction, the share of the kept regions' material nothing holds up (0: all held up);
 *   each case's deflection is along its load (mm, compliance over the load's size), stiffness the load over that (N/mm);
 *   a twist (forces adding to nothing) has instead its moment (N·mm), the angle it turns (radians) and torsion (N·mm a radian)
 */
export function optimise(spec, options = {}) {
  anObject(
    'optimise',
    spec,
    'spec',
    "a spec, as discretise gives one: an object of the problem's grid, cells and loads",
  );
  anObject('optimise', options, 'options', 'the options as an object, or leave them out');
  const started = Date.now(),
    limit = spec.stress,
    lightest = limit > 0 && !spec.output,
    first = optimiseOnce(spec, options);
  if (first.stress && first.mechanism && !first.mechanism.joined && spec.robust) return unheld(spec, options, first);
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
    within = keeps(r.stress.peak, d, limit);
  const warnings = [...(r.warnings || [])];
  if (d.judged > limit * 1.02)
    warnings.push(
      `As drawn, the part's surface peaks at ${surfacePeak(d)}, ${overBy(d.judged, limit)}: the optimiser holds the limit at the cells' centres, half a cell inside the surface, where a bending part reads lower${tried ? `, and ${tried === 1 ? 'a second run' : `${tried} more runs`} holding them lower (down to ${fmt(lastHeld)} MPa) did not bring the surface within it` : first.converged ? '' : ', and the run stopped before it settled'}. This is the figure cad check's min_safety reads: give a lower limit, or smaller cells, and check the part before making it`,
    );
  return {
    ...r,
    stress: { ...r.stress, limit, held, within, runs: 1 + tried },
    ...(warnings.length ? { warnings } : {}),
    steps,
    seconds: (Date.now() - started) / 1000,
  };
}

// A robust mechanism that came out in pieces under its limit, on cells small enough to hold a real hinge: optimised
// again without holding the limit, which then only decides the force it may be pushed with, and that layout kept if it is
// joined, or if its push at least reaches its output and a support where the first's did not. Else the first is kept, and
// says that a looser limit will not help. A tight limit is what broke it: the cheapest way to keep the cells' stress down is to leave the hinges
// grey, and nothing solid then joins the part. On coarser cells the first run stands, and says which cells to give. A
// solid is not run twice: that would take hours, and only flat ones were measured
function unheld(spec, options, first) {
  if (spec.grid.nz || !spansHinge(spec)) return first;
  const { onStep } = options,
    done = first.steps,
    again = optimiseOnce(spec, {
      ...options,
      hold: false,
      ...(onStep ? { onStep: (st) => onStep({ ...st, step: done + st.step, steps: done + st.steps }) } : {}),
    }),
    { joined, apart } = again.mechanism,
    kept = joined || (first.mechanism.apart && !apart) ? again : first,
    warnings = [
      kept === first
        ? 'Held to its limit this mechanism came out in pieces. It was optimised again without holding it, and that layout is in pieces too, so a looser limit will not join it. The layout given is the first'
        : `Held to its limit this mechanism came out in pieces, so it was optimised again without it. ${joined ? '' : 'That layout is in pieces too, so a looser limit will not join it, but its push reaches its output and a support, so it is the one given. '}The layout given is not shaped by the limit, which only decides the force it may be pushed with`,
      // (nor will a looser limit make the first move further)
      ...(kept.warnings ?? []).map((w) => w.replace(LOOSER, '')),
    ];
  return {
    ...kept,
    stress: { ...kept.stress, held: kept === again ? null : spec.stress, runs: 2 },
    warnings,
    steps: done + again.steps,
    seconds: first.seconds + again.seconds,
  };
}

const LOOSER = ', or with a looser stress or strain limit'; // what one that barely moves is told, where a limit shaped it

// Whether a part keeps to its limit, to 2%: the optimiser's own peak at the cells' centres, and the part as drawn's at
// its surface, away from supports and loads
const keeps = (peak, drawn, limit) => peak <= limit * 1.02 && drawn.judged <= limit * 1.02;
const overBy = (stress, limit) => `${fmt((stress / limit - 1) * 100)}% over the limit of ${fmt(limit)} MPa`;
// The surface peak a part as drawn is judged by, as its warnings say it: the figure and where it is (judged away from
// supports and loads, unless every cell is beside one: then at the surface peak itself)
function surfacePeak(d) {
  const clear = d.beside && d.away,
    { at } = clear ? d.away : d;
  return `${fmt(d.judged)} MPa at (${at.map(fmt).join(', ')})${clear ? ` away from supports and loads (${fmt(d.surface)} MPa beside ${d.beside === 'support' ? 'a support' : 'the load'})` : d.beside ? ', beside a support or load, as every cell of the part is' : ''}`;
}

// One run of the optimisation (optimise, above, may run a stress-limited one up to three times); asked, the limit the
// result is reported against, where the run holds a lower one. The run is one loop over a strategy's steps (STRATEGIES,
// below): the strategy analyses the design and moves it, and the loop keeps count, tells onStep and stops
// (hold false: a robust mechanism's limit is reported against, not optimised under: unheld, above)
function optimiseOnce(spec, { onStep, method, backend = jsBackend, tol, move, hold = true } = {}, asked = spec.stress) {
  spec = { ...spec, material: asMaterial(spec.material) }; // (as model() reads it)
  const started = Date.now(),
    m = model(spec, { method, backend }),
    { cells, passive } = m,
    problem = problemOf(spec, passive),
    // (a mechanism's steps are half as long, and it counts as still at half the change: MOVE, above)
    stride = spec.output ? 'mechanism' : 'other',
    ctx = { ...problem, spec, m, cells, passive, hold, move: move ?? MOVE[stride], tol: tol ?? STILL[stride] },
    strategy = STRATEGIES[ctx.kind](ctx);
  const x = new Float64Array(cells);
  for (let e = 0; e < cells; e++) x[e] = passive[e] ? fixedValue(passive[e]) : strategy.initial;
  // The loop's state, which each step reads: the design, the projection's sharpness, the step, the steps since the
  // sharpness last changed, and each step's figure (history: what the strategy watches settle)
  const state = { x, beta: 1, step: 0, sinceBeta: 0, history: [] };
  let converged = false;
  while (strategy.running(state)) {
    state.step++;
    state.sinceBeta++;
    const r = strategy.step(state);
    state.history.push(r.figure);
    if (r.converged) converged = true;
    if (r.stop) break;
    if (r.beta) {
      state.beta = r.beta;
      state.sinceBeta = 0;
    }
    if (!r.x) continue;
    let change = 0;
    for (let e = 0; e < cells; e++) change = Math.max(change, Math.abs(r.x[e] - x[e]));
    x.set(r.x);
    onStep?.({
      step: state.step,
      steps: strategy.steps(state),
      compliance: r.compliance,
      change,
      beta: state.beta,
      density: m.physical(x, state.beta),
      ...r.report,
    });
    const next = strategy.next(state, change, r);
    if (next.beta) {
      state.beta = next.beta;
      state.sinceBeta = 0;
    }
    if (next.stop) {
      converged ||= !!next.converged;
      break;
    }
  }
  // (a strategy may keep an earlier design than the last: the lightest layout's least grey, below)
  const best = strategy.finish?.();
  if (best) {
    x.set(best.x);
    state.beta = best.beta;
  }
  return result(ctx, x, state.beta, {
    asked,
    start: strategy.firstTravel?.() ?? 0,
    steps: state.step,
    converged,
    history: state.history,
    started,
  });
}

// The problem a run is asked: which strategy (kind), checked, with its cells counted (those in the space, kept and
// free) and the material it is to fill (target, in cells; 0 for the lightest layout, which has none)
function problemOf(spec, passive) {
  const inSpace = passive.reduce((s, p) => s + (p !== -2 ? 1 : 0), 0),
    kept = passive.reduce((s, p) => s + (p === 1 ? 1 : 0), 0);
  const free = passive.reduce((s, p) => s + (p === 0 ? 1 : 0), 0);
  // A stress limit asks for the lightest layout that keeps to it; a volume, for the stiffest that fills it
  // (a mechanism with a stress limit is checked against it once optimised, not optimised under it: see the README)
  const mechanism = !!spec.output,
    lightest = spec.stress > 0 && !mechanism,
    vent = spec.voids === 'prevented';
  if (vent && (mechanism || lightest))
    refuse(
      'topopt.option',
      `voids are prevented for the stiffest part that fills a volume, not ${mechanism ? 'a mechanism' : 'under a stress limit'}: leave voids out, or refuse them to have them found`,
      { field: 'voids', got: spec.voids },
    );
  if (lightest && spec.volume != null)
    refuse(
      'topopt.option',
      'give a volume (the stiffest layout that fills it) or a stress limit (the lightest that keeps to it), not both',
      { field: 'volume', got: spec.volume },
    );
  if (!lightest && !(spec.volume > 0 && spec.volume <= 1))
    refuse('topopt.size', `the volume is a share of the space, from 0 to 1 (got ${spec.volume})`, {
      field: 'volume',
      got: spec.volume,
    });
  const target = lightest ? 0 : spec.volume * inSpace;
  if (!lightest && kept > target)
    refuse(
      'topopt.region',
      `the keep regions alone fill ${fmt((kept / inSpace) * 100)}% of the space, more than the volume (${fmt(spec.volume * 100)}%): raise the volume`,
      { field: 'volume', got: spec.volume },
    );
  if (!free)
    refuse('topopt.region', 'no free cells: the keep and avoid regions cover the whole space', {
      field: 'keep',
      got: free,
    });
  // (robust, a mechanism is optimised for the worst of its three copies: worstOfThree, below)
  const kind = lightest ? 'lightest' : mechanism ? (spec.robust ? 'worst' : 'mechanism') : vent ? 'vent' : 'stiffest',
    freeCells = Int32Array.from(Array.from(passive).flatMap((p, e) => (p ? [] : [e])));
  return { kind, inSpace, kept, free, target, freeCells };
}

// The result of a run: its final design (x at sharpness beta) analysed as it is, with its copies, how grey it is, the
// part as drawn under a stress limit, and what to warn of; start is a mechanism's first travel (0 for the rest)
function result(
  { spec, m, passive, inSpace, kind, hold },
  x,
  beta,
  { asked, start, steps, converged, history, started },
) {
  const final = m.evaluate(x, beta, { all: true }),
    phys = m.physical(x, beta);
  // (the eroded and dilated copies' travels and, under a limit, peaks too, each on its own cells: what the design does
  // if it is made a little thin or a little thick)
  if (spec.output && final.mechanism)
    final.mechanism.copies = {
      eroded: m.evaluate(x, beta, { all: true, eta: ERODE }).mechanism.travel,
      dilated: m.evaluate(x, beta, { all: true, eta: DILATE }).mechanism.travel,
    };
  if (final.stress && (kind === 'lightest' || (kind === 'worst' && spec.stress > 0)))
    final.stress.copies = {
      eroded: m.evaluate(x, beta, { all: true, eta: ERODE }).stress.peak,
      dilated: m.evaluate(x, beta, { all: true, eta: DILATE }).stress.peak,
    };
  // How grey it is, and under a stress limit, the peak of the part as drawn; a grey stress-limited result is a blurred
  // part, whose peak the part drawn from it need not keep to
  const greyShare = grey(phys, passive),
    drawn = final.stress ? m.drawn(x, beta) : null,
    report = final.stress ? { ...stressReport(spec, final, drawn), drawn } : null;
  const warnings =
    final.stress && greyShare > GREY
      ? [
          `${fmt(greyShare * 100)}% of the design is grey (neither empty nor solid), so its peak stress is a blurred part's: the part drawn from it peaks at ${fmt(drawn.peak)} MPa at the cells' centres and ${fmt(drawn.surface)} MPa at its surface, against the limit of ${fmt(asked)} MPa. Check it again on smaller cells${converged ? '' : ', with more steps'}`,
        ]
      : [];
  // A mechanism that barely moves: its output, as made, travels less than MOVES times as far as the first step's did
  // (the even block the run starts from). Such a layout keeps any stress limit, so it can look like a good result
  const still = !!final.mechanism && final.mechanism.travel < MOVES * start;
  // (the volume a hair either side, as the warning suggests: kept within 0 to 1)
  const hair = [spec.volume + 1e-4, spec.volume - 1e-4].filter((v) => v > 0 && v <= 1).map((v) => Number(v.toFixed(6)));
  if (still)
    warnings.push(
      `This mechanism barely moves: its output ${final.mechanism.travel < 0 ? `goes ${fmtTravel(-final.mechanism.travel)} mm the wrong way` : `travels ${fmtTravel(final.mechanism.travel)} mm, only ${fmtTravel(final.mechanism.travel / start)} times the ${fmtTravel(start)} mm the even block the optimiser started from moved it`}, so it does not do the job asked. Where a mechanism's optimisation ends is that sensitive: run it again with the volume a hair either side (say ${hair.join(' or ')} in place of ${spec.volume})${spec.stress > 0 && hold ? LOOSER : ''}, and check the output's travel before making it`,
    );
  const joints = final.mechanism ? jointsOf(spec, drawn ?? m.joined(x, beta)) : null,
    over = joints && report ? overAtItsPush(spec, report) : null,
    apart = joints && notJoined(spec, joints, !!report),
    chips = joints && looseChips(joints, !!report);
  for (const said of [over, apart, chips]) if (said) warnings.push(said);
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
            ...joints,
          },
        }
      : {}),
    ...(report ? { stress: report } : {}),
    grey: greyShare,
    ...(warnings.length ? { warnings } : {}),
    volume: phys.reduce((s, v, e) => s + (passive[e] !== -2 ? v : 0), 0) / inSpace,
    steps,
    converged,
    history,
    seconds: (Date.now() - started) / 1000,
  };
}

const fixedValue = (p) => (p === 1 ? 1 : 0);

// The strategies, one for each kind of problem: the lightest layout under a stress limit, a mechanism, the worst of a
// robust mechanism's three copies, the stiffest part with its voids prevented, and the stiffest part by the optimality
// criteria. Each is made once a run, from the run's context (the spec, the model m, the cells, the free cells and the
// target volume), and keeps its own state (its optimiser, multipliers and scales) and its own arrays: no strategy
// reads or changes another's. It gives:
//   initial, the free cells' density to start from;
//   step(state), one step: it analyses state.x (the loop's design, which it does not change) and returns the step's
//     record: figure (the number history keeps for the step), compliance, report (more for onStep), x (the next
//     design, a new array; none when the step does not move it) and, where the step decides, converged, stop (end the
//     run on the design as it is) or beta (a new sharpness);
//   running(state), whether to take another step; steps(state), the step count onStep reports;
//   next(state, change, record), after a step has moved the design: a new beta, or stop (with converged);
//   finish(), firstTravel(), optional: an earlier design to keep in place of the last, and a mechanism's first travel.
// To add a strategy, write a function of the context that gives these, add it to STRATEGIES, and choose it by kind in
// problemOf (the README's "Adding a strategy"). The model gives new arrays on each call, so a strategy can analyse as
// many copies as it likes; only the solver's start is carried from call to call, so analyse them in the same order
const STRATEGIES = {
  lightest: lightestLayout,
  worst: worstOfThree,
  mechanism: mechanismTravel,
  vent: ventedStiffest,
  stiffest: optimalityCriteria,
};

// The design's free cells as a list (in the order of the run's free cells), and back: x with its free cells set
const picker =
  ({ freeCells }) =>
  (d) =>
    Float64Array.from(freeCells, (e) => d[e]);
const placer =
  ({ freeCells }) =>
  (x, xf) => {
    const next = Float64Array.from(x);
    freeCells.forEach((e, k) => {
      next[e] = xf[k];
    });
    return next;
  };
// A sharper projection magnifies each change, so the move limit shrinks with it (else the design flickers)
const moveLimit = (move, beta) => move * Math.min(1, 2 / beta);
// Steps until the step count runs out
const counted = (spec) => ({ running: (s) => s.step < spec.steps, steps: () => spec.steps });

// After a step, for every strategy but the lightest layout: sharpen (double the projection's steepness) when the design
// settles or every 50 steps, until it's at its sharpest; then done when nothing moves, or at full sharpness the figure
// has stopped improving (within 0.1% over 10 steps).
// For a robust mechanism that is every one of the 10 steps: its figure, the travel of the copy that moves least, falls
// to nothing at the last sharpening and climbs back in fits and starts, and a step that only happened to match the one
// 10 before it ended the run part way up. On Linux the tests' robust PLA inverter at a volume of 0.300011 stopped so,
// its figure 0.85% apart over those steps and its thin copy at 1.57 mm, where its other runs brought it to 1.64 to
// 1.75 mm; on Windows, solved by multigrid, it ended with its thin copy at 1.55 mm (issue #651). The other strategies
// still compare the first of the 10 with the last, as they always have: the same fault, left for an issue of its own,
// as putting it right moves where their runs stop and so the parts drawn from them
function settles({ spec, tol, kind }) {
  const betaMax = spec.projection ? 16 : 1;
  return (s, change, r) => {
    if (s.beta < betaMax && (change < tol || s.sinceBeta >= 50)) return { beta: s.beta * 2 };
    const latest = s.history.at(-1),
      last = kind === 'worst' ? s.history.slice(-11) : [s.history.at(-11), latest];
    const settled =
      spec.projection &&
      s.history.length > 10 &&
      s.beta >= betaMax &&
      s.sinceBeta > 10 &&
      Math.max(...last) - Math.min(...last) <= 1e-3 * Math.abs(latest);
    // (a mechanism under a limit stops only once the design as made keeps to it: its travel can settle first, and where
    // it stops then rests on the floating point of the machine it runs on, 9% over on one, within the limit on another)
    if (s.beta >= betaMax && (change < tol || settled) && (r.madePeak == null || r.madePeak <= spec.stress * 1.02))
      return { converged: true, stop: true };
    return {};
  };
}

// The stiffest part that fills the volume, by the optimality criteria: scale each cell by √(−dc/dv/λ), within the move
// limit, finding λ by bisection so the physical densities fill exactly the volume
function optimalityCriteria(ctx) {
  const { spec, m, cells, passive, target, kept, free, move } = ctx,
    tried = new Float64Array(cells); // the last design the bisection analysed
  return {
    initial: (target - kept) / free,
    ...counted(spec),
    next: settles(ctx),
    step({ x, beta }) {
      const { compliance, dc, dv } = m.evaluate(x, beta),
        limit = moveLimit(move, beta),
        xnew = new Float64Array(cells);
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
      return { figure: compliance, compliance, x: xnew };
    },
  };
}

// Voids prevented: by the method of moving asymptotes, the stiffest part (compliance over the first step's) that fills
// the volume and keeps its virtual temperature under VENT times the first step's, the even spread, where nothing is
// enclosed. (VENT is a choice, an estimate: in a 12 mm cube of cells, all empty is 5.4, a hollow box 6180 and the same
// box with a 2 × 2 hole 46 (test); on the 12 × 12 × 20 twist the even spread is 21, so the cap is 214. Ten times keeps
// an enclosed void out with room to spare for open pockets)
function ventedStiffest(ctx) {
  const { spec, m, target, kept, free, move } = ctx,
    n = ctx.freeCells.length,
    pick = picker(ctx),
    place = placer(ctx),
    mmaStep = mma({ n, m: 2, xmin: new Float64Array(n), xmax: new Float64Array(n).fill(1) }),
    xf = new Float64Array(n);
  let c0 = 0,
    heat0 = 0;
  return {
    initial: (target - kept) / free,
    ...counted(spec),
    next: settles(ctx),
    step({ x, beta, step }) {
      const { compliance, dc, dv, heat } = m.evaluate(x, beta),
        limit = moveLimit(move, beta);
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
      return { figure: compliance, compliance, x: place(x, xf) };
    },
  };
}

// A mechanism's material, measured on its dilated copy and kept to a target that puts the design as made at the
// volume asked for (the target follows the ratio of the two, re-measured every DILATE_EVERY steps). Each mechanism
// strategy makes its own
function dilatedVolume({ m, passive, target }) {
  let targetD = target;
  return (x, beta, step) => {
    const usedD = m.physical(x, beta, DILATE).reduce((s, v, e) => s + (passive[e] !== -2 ? v : 0), 0),
      dvD = m.volumeGradient(x, beta, DILATE);
    if (step % DILATE_EVERY === 1) {
      const usedI = m.physical(x, beta).reduce((s, v, e) => s + (passive[e] !== -2 ? v : 0), 0);
      targetD = (target * usedD) / Math.max(usedI, 1e-9);
    }
    return { usedD, dvD, targetD };
  };
}

// A mechanism: the method of moving asymptotes maximising the output's travel (minimising −travel) under the volume.
// It is optimised robustly (after Wang, Lazarov and Sigmund 2011): its travel on an eroded copy of the design
// (threshold ERODE), its volume on a dilated one (DILATE), the design as made between them. A hinge that survives
// erosion has real width, so no hinge is a point. (The design as made is stiffer than the eroded copy it's optimised
// on, by a hinge width's worth; robust, the worst of the three copies is optimised instead: worstOfThree, below.) Its travel
// is over the first step's, as the worst of three's is, so the objective is about 1 whatever the part's units,
// stiffness and force, as the volume constraint is
function mechanismTravel(ctx) {
  const { spec, m, target, kept, free, move } = ctx,
    n = ctx.freeCells.length,
    pick = picker(ctx),
    place = placer(ctx),
    volume = dilatedVolume(ctx),
    mmaStep = mma({ n, m: 1, xmin: new Float64Array(n), xmax: new Float64Array(n).fill(1) }),
    xf = new Float64Array(n);
  // (the first step's travel, either way, and the scale the objective is divided by: that or 1 mm)
  let scaleT = 0,
    start = 0;
  return {
    initial: (target - kept) / free,
    ...counted(spec),
    next: settles(ctx),
    firstTravel: () => start,
    step({ x, beta, step }) {
      const { compliance, mechanism: mech } = m.evaluate(x, beta, { eta: ERODE }),
        limit = moveLimit(move, beta),
        { usedD, dvD, targetD } = volume(x, beta, step);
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
      return { figure: mech.travel, compliance, report: { travel: mech.travel }, x: place(x, xf) };
    },
  };
}

// A robust mechanism: the least of the three copies' travels maximised by the bound formulation (Bendsøe, Olhoff and
// Taylor 1983; as in Wang, Lazarov and Sigmund 2011): one more variable, z, is minimised under −travel ≤ z for each
// copy (travels over the first step's, so z is about 1), so the copy that moves least is always the one improved.
// Under a stress limit (da Silva, Beck and Sigmund 2019): each copy's limits on every cell, kept by an augmented
// Lagrangian added to z, as the lightest layout's are, its multipliers raised every INNER steps
function worstOfThree(ctx) {
  const { spec, m, cells, target, kept, free, move, hold } = ctx,
    n = ctx.freeCells.length,
    pick = picker(ctx),
    place = placer(ctx),
    volume = dilatedVolume(ctx),
    Z = 100,
    mmaStep = mma({
      n: n + 1,
      m: 4,
      xmin: Float64Array.from({ length: n + 1 }, (_, k) => (k < n ? 0 : -Z)),
      xmax: Float64Array.from({ length: n + 1 }, (_, k) => (k < n ? 1 : Z)),
    }),
    xz = new Float64Array(n + 1);
  const synth = hold && spec.stress > 0,
    synthM = synth ? [0, 1, 2].map(() => ({ lam: [new Float64Array(m.limits)], mu: 1 })) : null;
  let scaleT = 0,
    start = 0;
  const grad = (d, last) => {
    const g = new Float64Array(n + 1);
    g.set(pick(d));
    g[n] = last;
    return g;
  };
  return {
    initial: (target - kept) / free,
    ...counted(spec),
    next: settles(ctx),
    firstTravel: () => start,
    step({ x, beta, step }) {
      // The eroded copy's travel, then the design as made's and the dilated copy's
      const {
          compliance,
          mechanism: mech,
          stress,
        } = m.evaluate(x, beta, { multipliers: synthM?.[0], eta: ERODE, limits: synth }),
        limit = moveLimit(move, beta),
        { usedD, dvD, targetD } = volume(x, beta, step);
      const evs = [
          { mechanism: mech, stress },
          m.evaluate(x, beta, { multipliers: synthM?.[1], limits: synth }),
          m.evaluate(x, beta, { eta: DILATE, multipliers: synthM?.[2], limits: synth }),
        ],
        three = evs.map((v) => v.mechanism);
      const Jm = synth ? evs.reduce((t, v) => t + v.stress.J, 0) : 0,
        dJ = synth
          ? evs.reduce((t, v) => {
              for (let e = 0; e < cells; e++) t[e] += v.stress.d[e];
              return t;
            }, new Float64Array(cells))
          : new Float64Array(cells);
      if (!scaleT) {
        start = Math.max(...three.map((t) => Math.abs(t.travel)));
        scaleT = start || 1;
        xz[n] = -Math.min(...three.map((t) => t.travel)) / scaleT;
      }
      xz.set(pick(x));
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
      if (synth && step % INNER === 0)
        raise(
          synthM,
          evs.map((v) => v.stress),
        );
      return {
        figure: Math.min(...three.map((t) => t.travel)),
        compliance,
        report: { travel: mech.travel },
        x: place(x, xz.subarray(0, n)),
        // (the design as made's peak: the run stops only once it keeps to the limit, see settles)
        madePeak: synth ? evs[1].stress.peak : null,
      };
    },
  };
}

// Raise each copy's stress multipliers (λ += μ h) and grow its penalty (μ × 1.1, at most 10⁴), from its stress limits
// as last analysed (one for each copy, in the same order)
function raise(multipliers, stresses) {
  multipliers.forEach((mu, c) => {
    mu.lam.forEach((l, k) => {
      for (let j = 0; j < l.length; j++) l[j] += mu.mu * stresses[c].h[k][j];
    });
    mu.mu = Math.min(1.1 * mu.mu, 1e4);
  });
}

// The lightest layout: the method of moving asymptotes on the material used plus the stress limits' augmented
// Lagrangian term, its multipliers raised every INNER steps and its penalty grown. Robust (da Silva, Beck and Sigmund
// 2019): the limits hold on the eroded and dilated copies as well as the design as made, each with its own
// multipliers; the material made least is that of the design as made.
// It settles at a sharpness of 8 with about a third of its cells still grey, so its peak stress is a blurred part's.
// Once it has settled, a sharpening phase follows: the projection at each of SHARPEN in turn, up to SHARP steps each,
// the multipliers held and the move limit halved, until under GREY of the design cells are grey and the limit holds. If
// no design does both, the least grey one that holds the limit is kept (the settled one at the least). A run stopped by
// its step count before it settled is left as it is. The sharpening phase runs its own steps, past the step count if
// need be
function lightestLayout(ctx) {
  const { spec, m, cells, passive, inSpace, move } = ctx,
    n = ctx.freeCells.length,
    pick = picker(ctx),
    place = placer(ctx),
    betaMax = spec.projection ? 8 : 1,
    sharpen = spec.projection ? SHARPEN : [],
    mmaStep = mma({ n, m: 0, xmin: new Float64Array(n), xmax: new Float64Array(n).fill(1) }),
    xf = new Float64Array(n);
  const copies = spec.robust ? [ETA_MADE, DILATE, ERODE] : [ETA_MADE],
    multipliers = copies.map(() => ({
      lam: spec.loads.filter((l) => l.weight > 0).map(() => new Float64Array(m.limits)),
      mu: 10,
    }));
  let phase = false,
    level = 0,
    best = null;
  return {
    initial: 0.5,
    running: (s) => (phase ? !(level === sharpen.length - 1 && s.sinceBeta >= SHARP[level]) : s.step < spec.steps),
    steps: (s) => (phase ? s.step + SHARP.slice(level).reduce((t, k) => t + k, 0) - s.sinceBeta : spec.steps),
    step({ x, beta, step, sinceBeta, history }) {
      const { compliance, dv, stress } = m.evaluate(x, beta, { multipliers: multipliers[0] }),
        limit = moveLimit(move, beta) * (phase ? 0.5 : 1);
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
      const J = all.reduce((t, c) => t + c.J, 0),
        peak = Math.max(...all.map((c) => c.peak)),
        record = { figure: used, compliance, report: { stress: peak, volume: used } };
      // Settled at full sharpness when the material used has stopped changing (within 0.2% of what it was 100 steps
      // before) and the limit holds (within 2%): this design, as just analysed. Then sharpened, as above, unless no
      // projection is asked
      if (
        !phase &&
        beta >= betaMax &&
        sinceBeta > 100 &&
        Math.abs(history.at(-100) - used) <= 0.002 * used &&
        peak <= spec.stress * 1.02
      ) {
        if (!sharpen.length) return { ...record, converged: true, stop: true };
        phase = true;
        best = { x: Float64Array.from(x), beta, grey: grey(m.physical(x, beta), passive) };
        return { ...record, converged: true, beta: sharpen[0] };
      }
      if (phase && peak <= spec.stress * 1.02) {
        const gr = grey(m.physical(x, beta), passive);
        // Sharpened: crisp, and within the limit (this design, as just analysed)
        if (gr < GREY) {
          best = null;
          return { ...record, stop: true };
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
      if (step % INNER === 0 && !phase) raise(multipliers, all);
      return { ...record, x: place(x, xf) };
    },
    // Sharper every 25 rounds of the multipliers; in the sharpening phase, every SHARP steps
    next(s) {
      if (!phase && s.beta < betaMax && s.sinceBeta >= 25 * INNER) return { beta: s.beta * 2 };
      if (phase && s.sinceBeta >= SHARP[level] && level < sharpen.length - 1) return { beta: sharpen[++level] };
      return {};
    },
    // Sharpened without getting both crisp and within the limit: the least grey design of the phase that kept the
    // limit (the settled design at the least)
    finish: () => best,
  };
}

// The peak stress against the limit. A mechanism's is at its input force, as made, with whether it keeps to the limit
// there, the force that takes it to the limit and how far its output travels then (the part is linear: both scale with
// the force). A bar that bends has its stress at its surface and almost none at its middle, so the force rests on the
// larger of two readings: the design's at its cells' centres (peak), and the part as drawn's at its surface
// (drawn.judged, which cad check judges a part by). By the centres alone the README's robust inverter was given 5.2
// times the force its surface can take (issue #996). The travel is the lesser of the design's and the part as drawn's: a
// design that ends partly grey can move its output five times as far as the part drawn from it does, and that part,
// pushed until its output had gone as far, would be over its limit. Where the part as drawn comes apart no force or
// travel is given: the centres' alone, of a design still grey, was 40 and 233 N on two runs stopped early
function stressReport(spec, final, drawn) {
  const { peak } = final.stress,
    limit = spec.stress,
    strain = spec.strain != null ? { strain: peak / spec.material.E, strainLimit: spec.strain } : {};
  if (!final.mechanism)
    return { peak, limit, ...strain, ...(final.stress.copies ? { copies: final.stress.copies } : {}) };
  const read = !drawn.apart && drawn.judged > 0,
    k = limit / Math.max(peak, drawn.judged),
    made = final.mechanism.travel,
    travel = made * drawn.travel > 0 && Math.abs(made) < Math.abs(drawn.travel) ? made : drawn.travel;
  return {
    peak,
    limit,
    ...strain,
    // (in pieces as drawn, no part made from it keeps to anything, whatever its cells read; a loose chip counts too, as
    // the part drawn is not the one piece that was analysed until it is taken out)
    within: read && !drawn.outline && !drawn.loose && keeps(peak, drawn, limit),
    force: read ? spec.loads[0].size * k : null,
    travel: read ? travel * k : null,
    ...(final.stress.copies ? { copies: final.stress.copies } : {}),
  };
}

// What a mechanism's result warns of its strength at its input force: that its surface cannot be read, or that it is
// over its limit there, by how much and where, and the force it may be pushed with (null when it keeps to the limit)
function overAtItsPush(spec, { peak, limit, force, travel, drawn }) {
  if (force != null && keeps(peak, drawn, limit)) return null;
  const push = fmtForce(spec.loads[0].size);
  if (force == null)
    return `The force this mechanism can take cannot be given: as drawn (each cell solid at half density or more, else empty) ${APART[drawn.apart] ?? 'it has no stress to read'}. Give it more steps, more volume or smaller cells (${finerCells(spec)} mm${spansHinge(spec) ? ', with a smaller filter' : ''}), and do not judge its strength by the peak at its cells' centres`;
  const surface = drawn.judged > limit * 1.02,
    said = surface
      ? `as drawn, its surface peaks at ${surfacePeak(drawn)}, ${overBy(drawn.judged, limit)}${peak > drawn.judged ? ` (and its cells' centres, as optimised, at ${fmt(peak)} MPa)` : ''}`
      : `its cells' centres, as optimised, peak at ${fmt(peak)} MPa, ${overBy(peak, limit)}`;
  return `At its input force of ${push} N this mechanism is over its limit: ${said}. Push it with no more than ${fmtForce(force)} N, its output then ${fmtTravel(travel)} mm along, and check the part (cad check's min_safety reads its surface) before making it`;
}
const APART = {
  push: 'it comes apart, with nothing solid where it is pushed, so its surface stress says nothing',
  output: 'it comes apart, with no solid cells joining its push to its output, so its surface stress says nothing',
  support: 'no solid cells join its push to a support, so only its springs hold it',
};
// The cells to try where a mechanism is not joined: half the size, or as many as a hinge takes across the filter where that
// is smaller still, in mm to two figures (never rounded up, which would leave a hinge short of them)
function finerCells({ grid: { h }, filter }) {
  const size = Math.min(h / 2, filter / HINGE_CELLS),
    unit = 10 ** (Math.floor(Math.log10(size)) - 1);
  return Number((Math.floor(size / unit + 1e-9) * unit).toPrecision(2));
}
// Whether a filter already spans the cells a hinge needs: then cells too large are not what keeps the part apart. Three
// cells across a filter of 3 mm did not join the 40 × 20 mm inverter in 3 runs of 4 at a volume of 0.3, where 0.5 mm
// cells and one of 1.5 to 2.5 mm did: a hinge that wide is stiff for a part that size
const spansHinge = ({ grid: { h }, filter }) => filter / h >= HINGE_CELLS - 1e-9;
// What to give a mechanism that is not joined, as its warnings say it
const wider = (spec, finer) =>
  spansHinge(spec)
    ? `Its filter's radius is already ${fmt(spec.filter / spec.grid.h)} cells, so its hinges may be too wide for a part this size: give it a smaller filter and smaller cells with it (${finer} mm), or more volume`
    : `Give it smaller cells, so that a hinge is three or more across: ${finer} mm`;
// How a mechanism's part as drawn is joined, as its result gives it: joined, or what is wrong (model.mjs, joints) and the
// cells to try, with the pieces that are loose either way
const jointsOf = (spec, { apart, corners, outline, loose }) => ({
  joined: !(apart || corners || outline),
  ...(apart ? { apart } : {}),
  ...(corners ? { corners } : {}),
  ...(outline ? { outline } : {}),
  ...(loose ? { loose } : {}),
  ...(apart || corners || outline ? { finer: finerCells(spec) } : {}),
});
// A loose piece as a warning says it: its size, where it is, and that it holds a support when it does
const pieceOf = ({ size, at, support }) =>
  `about ${fmt(size)} ${at.length === 3 ? 'mm³' : 'mm²'} at (${at.map(fmt).join(', ')})${support ? ', which holds a support' : ''}`;
// What a mechanism's result warns of how its part as drawn is joined, whether it has a limit, and keeps to it, or not:
// its cells can hold together by one node, which the part made from them does not
function notJoined(spec, { joined, apart, corners, outline, loose, finer }, limited) {
  if (joined) return null;
  // (under a limit, overAtItsPush has said so)
  if (apart)
    return limited
      ? null
      : `This mechanism cannot be made as drawn (each cell solid at half density or more, else empty): ${LOOSE[apart]}. Give it more steps, more volume or smaller cells (${finer} mm${spansHinge(spec) ? ', with a smaller filter' : ''})`;
  return outline
    ? `The shape drawn from this mechanism (at half density) comes apart: ${corners ? 'its push, output and supports are joined only where cells meet at a corner, a hinge of no width' : `${loose ? `its largest loose piece is ${pieceOf(loose[0])}, joined` : 'it is joined'} to the rest by a bar one cell thick, which is drawn thinner than its cells or not at all, or by nothing`}. ${limited ? 'So it does not count as within its limit, and the force given is read on the cells, not on that shape: do not trust it for a part made from it. ' : ''}${wider(spec, finer)}`
    : `This mechanism is joined only where cells meet at a corner, a hinge of no width: the shape drawn from it is hardly joined there, and the stress there grows as the cells shrink${limited ? ', so it may take much less than the force given' : ''}. ${wider(spec, finer)}`;
}
// What it warns of loose chips beside a shape that otherwise holds together (in pieces, notJoined has said so)
function looseChips({ outline, loose }, limited) {
  if (outline || !loose) return null;
  const one = loose.length === 1,
    named = loose.slice(0, 3).map(pieceOf).join('; ');
  return `The shape drawn from this mechanism (at half density) has ${one ? 'a loose chip' : `${loose.length} loose chips`} beside it: ${named}${loose.length > 3 ? `; and ${loose.length - 3} smaller` : ''}. ${one ? 'It carries' : 'They carry'} nothing. Take ${one ? 'it' : 'them'} out of the part before making it${limited ? `: it does not count as within its limit with ${one ? 'it' : 'them'} there, and the force given is for the part without ${one ? 'it' : 'them'}` : ''}`;
}
const LOOSE = {
  push: 'nothing is solid where it is pushed',
  output: 'no solid cells join its push to its output',
  support: 'no solid cells join its push to a support, so only its springs hold it',
};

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
