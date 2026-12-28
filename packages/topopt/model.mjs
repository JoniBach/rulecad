// The model: the problem as a function of the design densities, the part made from them analysed by @rulecad/fea, with
// the gradient of each figure; and the virtual temperature, which finds the voids a part encloses.
import {
  grid as makeGrid,
  cellStiffness,
  solve,
  jsBackend,
  centreStress,
  vonMises,
  surfaceStress,
  besideHolds,
  material as asMaterial,
  refuse,
} from '@rulecad/fea';
import { densityFilter, featureCells, featureFilter, overhangFilter, processFilter, tieFilter } from './filters.mjs';
import { checkMaterial, clash } from './regions.mjs';
import { anObject, got } from './words.mjs';

const SUPPORT = 10; // what a kept cell nothing holds up costs, in the part's compliances, over the kept cells

/**
 * The problem as a function of the design densities x (one per cell, 0 to 1), at projection sharpness beta:
 * physical(x, beta) gives the densities the part is made of (filtered, printable, projected, kept and avoided cells
 * set); evaluate(x, beta) analyses it and gives the compliance (summed over the load cases by weight, N·mm), the
 * gradient of the material used (dv), and dc, the gradient with respect to x of what the optimiser minimises: the
 * compliance plus penalty. With a build direction (overhang) and keep regions, penalty is what kept material nothing
 * holds up costs: SUPPORT (10) times the compliance times unsupported (the share of the kept material left hanging,
 * 0 to 1); its gradient, dpenalty, holds its weight (SUPPORT times the compliance) at its value at x, as the optimiser
 * renews it each step. dcompliance is the compliance's own gradient (dc less dpenalty). Without both, penalty is 0 and
 * dc is dcompliance. Cases weighted 0 are only solved with evaluate(x, beta, { all: true }); until then, u gives such a
 * case's displacements as last solved. Every array these give is the caller's to keep: no call changes what an earlier
 * one gave.
 * @param {import('./regions.mjs').Spec} spec
 * @param {{ method?: 'direct' | 'cg' | 'mg', backend?: typeof jsBackend }} [options]
 */
export function model(spec, options = {}) {
  anObject('model', spec, 'spec', "a spec, as discretise gives one: an object of the problem's grid, cells and loads");
  const { method, backend = jsBackend } = anObject(
    'model',
    options,
    'options',
    'the options as an object, or leave them out',
  );
  clash(spec);
  spec = { ...spec, material: asMaterial(spec.material) }; // (a spec built by hand may give a rule set's spelling)
  // (a spec built by hand is checked as discretise checks a problem: these three would give cells no stiffness)
  if (!(spec.filter > 0 && Number.isFinite(spec.filter)))
    refuse(
      'topopt.size',
      `filter: the filter's radius is a distance above 0 mm, about the thinnest member (got ${got(spec.filter)})`,
      { field: 'filter', got: spec.filter },
    );
  checkMaterial(spec.material);
  if (!spec.grid?.nz && !(spec.thickness > 0 && Number.isFinite(spec.thickness)))
    refuse(
      'topopt.size',
      `thickness: a flat (2D) spec needs the plate's thickness, in mm above 0 (got ${got(spec.thickness)})`,
      { field: 'thickness', got: spec.thickness },
    );
  const g = makeGrid(spec.grid),
    dim = g.dim,
    cells = g.cells,
    m = g.cellDofs,
    ke = cellStiffness(spec.material.nu, dim);
  const { passive, penal } = spec,
    E = spec.material.E,
    Emin = E * 1e-9,
    ETA = 0.5,
    size = dim === 3 ? g.h : spec.thickness;
  const solver = method || (dim === 3 ? 'mg' : 'direct'),
    tol = solver === 'direct' ? undefined : 1e-6;
  const filter = densityFilter(spec.grid, spec.filter / spec.grid.h, { pad: !!(spec.robust && spec.output) }),
    print = spec.overhang
      ? overhangFilter(spec.grid, spec.overhang, spec.bridge ? Math.floor(spec.bridge / 2 / spec.grid.h) : 0)
      : null;
  // Milled or cast: no undercuts from the tool's side or the mould's draw; symmetric or extruded: cells tied together
  // (milled from more than one side, or with a tool's size, or cast with a draft: processFilter combines them)
  const draw = processFilter(spec.grid, {
    mill: spec.mill,
    cast: spec.cast,
    draft: spec.draft,
    tool: spec.tool ? spec.tool / spec.grid.h : undefined,
  });
  // Enclosed voids prevented: the virtual temperature of the part as made, kept under a limit
  const heat = spec.voids === 'prevented' ? virtualTemperature(spec.grid) : null;
  // The thinnest member (a printer's two lines): opened by a ball, before the overhang or process filter; none where a
  // cell is already as wide
  const r = spec.feature != null ? featureCells(spec.feature, spec.grid.h) : 0,
    open = r ? featureFilter(spec.grid, r) : null;
  const tie =
    spec.symmetry || spec.extrude ? tieFilter(spec.grid, { ...spec.symmetry, extrude: spec.extrude }, passive) : null;
  // Every call below works on arrays of its own and hands back new ones: no figure depends on which call came before
  // it, or on a call made after it to put a shared array back (issue #495). Two things are kept from call to call on
  // purpose: the solver starts from the last answer (last, in evaluate), and the overhang, process and feature filters
  // keep their forward pass for their adjoint (toDesign), which each call runs straight after its own forward pass
  const fixedValue = (p) => (p === 1 ? 1 : 0);
  // Heaviside projection about eta: steeper as beta grows, so densities are pushed to 0 or 1 (Wang, Lazarov, Sigmund 2011)
  const denominator = (beta, eta = ETA) => Math.tanh(beta * eta) + Math.tanh(beta * (1 - eta));
  // (eta: the threshold; 0.5 for the design as made, less for a dilated copy and more for an eroded one)
  const project = (t, beta, eta = ETA) =>
    spec.projection ? (Math.tanh(beta * eta) + Math.tanh(beta * (t - eta))) / denominator(beta, eta) : t;
  const slope = (t, beta, eta = ETA) =>
    spec.projection ? (beta * (1 - Math.tanh(beta * (t - eta)) ** 2)) / denominator(beta, eta) : 1;
  // Kept and avoided cells are set before the overhang filter as well as after it: a kept cell holds up what's above
  // it, an avoided cell holds up nothing, and a kept cell is printed (made) only as far as what's below holds it up,
  // which is what the kept regions' support cost (below) is measured on. The part is analysed with every kept cell solid.
  // layers gives the densities as made (made: filtered and printable, before the projection) and as analysed (phys),
  // each a new array
  const layers = (x, beta, eta = ETA) => {
    const tilde = filter.apply(tie ? tie.apply(x, new Float64Array(cells)) : x, new Float64Array(cells));
    for (let e = 0; e < cells; e++) if (passive[e]) tilde[e] = fixedValue(passive[e]);
    if (open) {
      const opened = open.apply(tilde, new Float64Array(cells));
      for (let e = 0; e < cells; e++) tilde[e] = passive[e] ? fixedValue(passive[e]) : opened[e];
    }
    const made = print
        ? print.apply(tilde, new Float64Array(cells))
        : draw
          ? draw.apply(tilde, new Float64Array(cells))
          : tilde,
      phys = new Float64Array(cells);
    for (let e = 0; e < cells; e++) phys[e] = passive[e] ? fixedValue(passive[e]) : project(made[e], beta, eta);
    return { made, phys };
  };
  const physical = (x, beta, eta = ETA) => layers(x, beta, eta).phys;
  // The material's gradient alone (no solve): what a copy of the design at a threshold is worth per design density
  const volumeGradient = (x, beta, eta = ETA) => {
    const { made } = layers(x, beta, eta);
    const dv = new Float64Array(cells);
    for (let e = 0; e < cells; e++) dv[e] = passive[e] ? 0 : slope(made[e], beta, eta);
    toDesign(dv);
    return dv;
  };
  // Kept regions must print. With a build direction, how much of the kept material nothing holds up (0 to 1), and its
  // cost: a kept cell nothing holds up costs SUPPORT times the part's compliance, shared over the kept cells, so the
  // optimiser puts material in under it. The cost's gradient goes back through the overhang filter to the cells that
  // would hold it up.
  const keptCells = Int32Array.from(Array.from(passive).flatMap((p, e) => (p === 1 ? [e] : [])));
  const unsupported = (made, beta) =>
    print && keptCells.length ? keptCells.reduce((t, e) => t + 1 - project(made[e], beta), 0) / keptCells.length : 0;
  // Back through the overhang filter and the density filter to the design densities (kept and avoided cells don't
  // change: their own densities are fixed). Right after the forward pass (layers) it belongs to, in the same call.
  const toDesign = (d) => {
    const back = new Float64Array(cells);
    if (print) {
      print.adjoint(d, back);
      d.set(back);
    } else if (draw) {
      draw.adjoint(d, back);
      d.set(back);
    }
    for (let e = 0; e < cells; e++) if (passive[e]) d[e] = 0;
    if (open) {
      open.adjoint(d, back);
      for (let e = 0; e < cells; e++) d[e] = passive[e] ? 0 : back[e];
    }
    filter.adjoint(d, back);
    d.set(back);
    if (tie) {
      tie.adjoint(d, back);
      d.set(back);
    }
  };
  let last = null;
  // Each step solves only the load cases it optimises for (weight above 0); every case is solved when all is set
  /**
   * @param {ArrayLike<number>} x the design densities @param {number} beta the projection's sharpness
   * @param {{ all?: boolean, multipliers?: { lam: Float64Array[], mu: number }, eta?: number, limits?: boolean }} [o]
   *   multipliers: the stress limits' own, carried from the step before (none: zero, at the first step)
   */
  const evaluate = (x, beta, { all = false, multipliers, eta = ETA, limits = false } = {}) => {
    const { made, phys } = layers(x, beta, eta),
      scale = new Float64Array(cells);
    for (let e = 0; e < cells; e++) scale[e] = size * (Emin + Math.pow(phys[e], penal) * (E - Emin));
    const active = spec.loads.map((l, c) => (all || l.weight > 0 ? c : -1)).filter((c) => c >= 0);
    const run = solve(g, {
        scale,
        ke,
        fixed: spec.fixed,
        loads: active.map((c) => spec.loads[c].force),
        ...(spec.springs ? { springs: spec.springs } : {}),
        method: solver,
        backend,
        start: last && active.map((c) => last[c]),
        ...(tol ? { tol } : {}),
      }),
      solved = run.u;
    const u = spec.loads.map((_, c) => (active.includes(c) ? solved[active.indexOf(c)] : last?.[c] || null));
    last = u;
    // Compliance, and its gradient with respect to each cell's physical density: −p ρ^(p−1) (E − Emin) size · uₑᵀ kₑ uₑ
    // (the load is fixed, so the adjoint is the displacement itself)
    let compliance = 0;
    const dc = new Float64Array(cells),
      dv = new Float64Array(cells);
    spec.loads.forEach((l, c) => {
      const w = l.weight,
        uc = u[c];
      if (!w || !active.includes(c)) return;
      for (let e = 0; e < cells; e++) {
        let ce = 0;
        const o = e * m;
        for (let a = 0; a < m; a++) {
          let s = 0;
          for (let b = 0; b < m; b++) s += ke[a * m + b] * uc[g.edof[o + b]];
          ce += uc[g.edof[o + a]] * s;
        }
        compliance += w * scale[e] * ce;
        dc[e] -= w * penal * Math.pow(phys[e], penal - 1) * (E - Emin) * size * ce;
      }
    });
    // Back through the projection, the overhang filter and the density filter to the design densities; kept and
    // avoided cells don't change
    const lack = unsupported(made, beta);
    for (let e = 0; e < cells; e++) {
      const s = passive[e] ? 0 : slope(made[e], beta, eta);
      dc[e] *= s;
      dv[e] = s;
    }
    // The kept regions' support penalty, SUPPORT · compliance · unsupported, and its gradient with its weight (SUPPORT
    // times the compliance here) held fixed: on the kept cells, back through the overhang filter to what holds them up
    // (dc is carried back with the penalty in it, as the optimiser has always taken it; the penalty's own share is
    // carried back beside it, so dcompliance, dc less it, is the compliance's alone)
    const dpenalty = new Float64Array(cells),
      weight = print && keptCells.length ? SUPPORT * Math.max(compliance, 1e-12) : 0;
    if (weight) for (const e of keptCells) dc[e] = dpenalty[e] = (-weight / keptCells.length) * slope(made[e], beta);
    toDesign(dc);
    toDesign(dv);
    if (weight) toDesign(dpenalty);
    const dcompliance = weight ? Float64Array.from(dc, (d, e) => d - dpenalty[e]) : Float64Array.from(dc);
    const stress =
      Ss && (!spec.output || all || limits)
        ? stressLimits(
            u,
            active,
            run.again,
            phys,
            multipliers || { lam: active.map(() => new Float64Array(cells * Ss.length)), mu: 1 },
          )
        : null;
    // A mechanism: how far the output moves along its direction under the input (travel), and its gradient: with the
    // adjoint λ from K λ = L (the output's direction), d travel / dρ = −λₑᵀ (dkₑ/dρ) uₑ (Sigmund 1997)
    let mechanism = null;
    if (spec.output && u[0]) {
      const L = spec.output.force,
        u0 = u[0],
        travel = jsBackend.dot(L, u0),
        [lam] = run.again([L]),
        d = new Float64Array(cells);
      let input = 0;
      for (let i = 0; i < u0.length; i++) if (spec.output.input[i]) input += spec.output.input[i] * u0[i];
      input /= Math.hypot(...spec.loads[0].force.filter((v) => v)) || 1; // along the input, per unit of it: the input's travel
      for (let e = 0; e < cells; e++) {
        let t = 0;
        const o = e * m;
        for (let a = 0; a < m; a++) {
          let q = 0;
          for (let b = 0; b < m; b++) q += ke[a * m + b] * u0[g.edof[o + b]];
          t += lam[g.edof[o + a]] * q;
        }
        d[e] = passive[e]
          ? 0
          : -penal * Math.pow(phys[e], penal - 1) * (E - Emin) * size * t * slope(made[e], beta, eta);
      }
      toDesign(d);
      mechanism = { travel, input, d };
    }
    const cases = spec.loads.map((l, c) => {
      if (!u[c]) return { name: l.name, compliance: NaN, deflection: NaN, stiffness: NaN };
      const ci = jsBackend.dot(l.force, u[c]);
      // A twist turns rather than moves: the work it does is its moment times the angle it turns through
      if (l.moment) {
        const angle = ci / l.moment;
        return { name: l.name, compliance: ci, moment: l.moment, angle, torsion: l.moment / angle };
      }
      const deflection = l.size ? ci / l.size : 0;
      return { name: l.name, compliance: ci, deflection, stiffness: deflection ? l.size / deflection : Infinity };
    });
    if (stress) {
      for (let e = 0; e < cells; e++) stress.d[e] *= passive[e] ? 0 : slope(made[e], beta, eta);
      toDesign(stress.d);
    }
    let hot = null;
    if (heat) {
      const h = heat.evaluate(phys),
        d = Float64Array.from(h.d, (v, e) => (passive[e] ? 0 : v * slope(made[e], beta, eta)));
      toDesign(d);
      hot = { value: h.value, max: h.max, d };
    }
    return {
      compliance,
      dc,
      dv,
      u,
      cases,
      unsupported: lack,
      penalty: weight * lack,
      dcompliance,
      dpenalty,
      ...(stress ? { stress } : {}),
      ...(mechanism ? { mechanism } : {}),
      ...(hot ? { heat: hot } : {}),
    };
  };
  // Stress limits on every cell (Senhora, Giraldo-Londoño, Menezes, Paulino 2020): each cell's von Mises stress at its
  // centre, as if solid, over the limit, less 1, times the cell's density, so an empty cell's limit vanishes. They're
  // kept by an augmented Lagrangian: J = Σ (λ h + μ h² / 2) / N, h = max(g, −λ/μ), whose gradient takes one adjoint
  // solve per load case. Every cell in the space is limited, those where supports and loads act too: a load on a
  // point is a stress there, so give supports and loads some area (a hole's edge, a pad).
  const rows = dim === 3 ? 6 : 3,
    Ss = spec.stress ? [centreStress(g.h, spec.material.nu, dim)] : null;
  // (a robust mechanism's cells where it is held, pushed and moved are not limited, as in da Silva, Beck and Sigmund
  // 2019: a force on a small pad is a stress there whatever the layout)
  const limited = Uint8Array.from(passive, (p) => (p >= 0 ? 1 : 0));
  if (spec.robust && spec.output) {
    const acted = new Uint8Array(g.nodes);
    for (let q = 0; q < g.dofs; q++)
      if (spec.fixed[q] || spec.loads.some((l) => l.force[q]) || spec.output.force[q]) acted[Math.floor(q / dim)] = 1;
    for (let e = 0; e < cells; e++)
      for (let k = 0; k < m / dim; k++) if (acted[g.edof[e * m + dim * k] / dim]) limited[e] = 0;
  }
  // (a robust mechanism's limits are relaxed by density cubed, not density: the empty cells between its moving parts
  // stretch far, and as if solid their stress is huge; by density alone those limits held the output still)
  const RQ = spec.robust && spec.output ? 3 : 1;
  const stressLimits = (u, active, again, phys, { lam, mu }) => {
    const P = Ss.length,
      N = Math.max(1, limited.reduce((a, b) => a + b, 0) * active.length * P),
      st = new Float64Array(rows),
      gr = new Float64Array(rows);
    const d = new Float64Array(cells),
      h = active.map(() => new Float64Array(cells * P));
    let J = 0,
      peak = 0;
    const rhs = active.map((c, k) => {
      const r = new Float64Array(g.dofs);
      for (let e = 0; e < cells; e++) {
        if (!limited[e]) continue;
        const o = e * m;
        Ss.forEach((S, pi) => {
          for (let q = 0; q < rows; q++) {
            let t = 0;
            for (let a = 0; a < m; a++) t += S[q * m + a] * u[c][g.edof[o + a]];
            st[q] = E * t;
          }
          const vm = vonMises(st, dim, gr),
            over = vm / spec.stress,
            rq = phys[e] ** RQ,
            ge = rq * (over - 1),
            j = e * P + pi,
            l = lam[k][j],
            he = Math.max(ge, -l / mu);
          h[k][j] = he;
          J += (l * he + (mu / 2) * he * he) / N;
          if (phys[e] >= 0.5) peak = Math.max(peak, vm);
          if (ge <= -l / mu) return;
          const w = (l + mu * he) / N,
            f = (w * rq * E) / spec.stress;
          d[e] += w * RQ * (phys[e] > 0 ? rq / phys[e] : RQ === 1 ? 1 : 0) * (over - 1);
          for (let a = 0; a < m; a++) {
            let t = 0;
            for (let q = 0; q < rows; q++) t += S[q * m + a] * gr[q];
            r[g.edof[o + a]] += f * t;
          }
        });
      }
      return r;
    });
    const adjoint = again(rhs);
    active.forEach((c, k) => {
      const uc = u[c],
        lc = adjoint[k];
      for (let e = 0; e < cells; e++) {
        if (passive[e]) continue;
        let t = 0;
        const o = e * m;
        for (let a = 0; a < m; a++) {
          let q = 0;
          for (let b = 0; b < m; b++) q += ke[a * m + b] * uc[g.edof[o + b]];
          t += lc[g.edof[o + a]] * q;
        }
        d[e] -= penal * Math.pow(phys[e], penal - 1) * (E - Emin) * size * t;
      }
    });
    return { J, d, h, peak };
  };
  // The part as drawn: each cell solid where the design as made is at half density or more, empty where less (kept
  // and avoided cells as set), analysed under every load case. Its peak stress over the limited cells, read at their
  // centres (as the limits read it) and at the part's surface (fea's surfaceStress, the reading cad's strength checks
  // use: at the centres, half a cell inside, a bending part's peak reads 10 to 30% low). A grey design's own peak is
  // of a blurred part; this is the part an outline or surface drawn at half density gives. The surface peak is placed
  // (at, the cell's centre in mm), and where it is beside a support or that case's load (fea's besideHolds, within
  // 3 mm, as cad's analysis says it), beside says which and away gives the surface peak in the cells beside neither
  // (null if there are none): stress at a support or load acting on a few cells reads higher the smaller the cells.
  // judged is the figure the limit is judged by: the surface peak, or away from them when it is beside one. For
  // a mechanism, travel is how far the output of the part as drawn moves (mm), which a grey design's own does not say,
  // and apart, corners, outline and loose say how it is joined (joints, below)
  const drawn = (x, beta) => {
    const phys = physical(x, beta);
    const solid = Float64Array.from(phys, (v) => (v >= 0.5 ? 1 : 0)),
      modulus = Float64Array.from(solid, (v) => (v ? E : Emin)),
      st = new Float64Array(rows),
      S = centreStress(g.h, spec.material.nu, dim);
    const { u } = solve(g, {
      scale: Float64Array.from(modulus, (v) => v * size),
      ke,
      fixed: spec.fixed,
      loads: spec.loads.map((l) => l.force),
      ...(spec.springs ? { springs: spec.springs } : {}),
      method: solver,
      backend,
      ...(tol ? { tol } : {}),
    });
    let peak = 0,
      outside = 0,
      at = -1,
      near = 0,
      clear = 0,
      clearAt = -1,
      cleared = false;
    u.forEach((uc, c) => {
      const surf = surfaceStress(g, uc, modulus, spec.material.nu, solid).cells,
        // (a mechanism's output is held on a pad as its load is: its cells count as beside the load)
        force = spec.output ? spec.loads[c].force.map((f, q) => f || spec.output.force[q]) : spec.loads[c].force,
        mark = besideHolds(g, spec.fixed, force);
      for (let e = 0; e < cells; e++) {
        if (!solid[e] || !limited[e]) continue;
        const o = e * m;
        for (let q = 0; q < rows; q++) {
          let t = 0;
          for (let a = 0; a < m; a++) t += S[q * m + a] * uc[g.edof[o + a]];
          st[q] = E * t;
        }
        peak = Math.max(peak, vonMises(st, dim));
        if (surf[e] > outside) {
          outside = surf[e];
          at = e;
          near = mark[e];
        }
        if (!mark[e]) {
          cleared = true;
          if (surf[e] > clear) {
            clear = surf[e];
            clearAt = e;
          }
        }
      }
    });
    const where = (e) => {
      const index = [e % g.nx, Math.floor(e / g.nx) % g.ny, Math.floor(e / (g.nx * g.ny))];
      return (spec.origin || [0, 0, 0])
        .slice(0, dim)
        .map((o, q) => Math.round((o + (index[q] + 0.5) * g.h) * 100) / 100);
    };
    const beside = near === 1 ? 'support' : near === 2 ? 'load' : null,
      away = cleared ? { stress: clear, at: where(clearAt) } : null;
    return {
      peak,
      surface: outside,
      ...(at >= 0 ? { at: where(at) } : {}),
      ...(beside ? { beside, away } : {}),
      // (every cell beside a support or load: judged on the surface peak, the cautious figure)
      judged: beside && away ? away.stress : outside,
      ...(spec.output ? { travel: jsBackend.dot(spec.output.force, u[0]) } : {}),
      ...(spec.output ? joints(g, solid, phys, spec) : {}),
    };
  };
  // How a mechanism's part as drawn is joined (joints, below), with no analysis of it: for one with no limit to read
  const joined = (x, beta) => {
    const phys = physical(x, beta);
    return joints(
      g,
      Float64Array.from(phys, (v) => (v >= 0.5 ? 1 : 0)),
      phys,
      spec,
    );
  };
  return { physical, evaluate, volumeGradient, drawn, joined, cells, passive, limits: Ss ? cells * Ss.length : 0 };
}

// The least loose piece that counts as an arm of a mechanism, in squares (cubes, for a solid) of the filter's radius: a
// member is about that radius wide, and this one four times as long. Measured on the 40 × 20 mm PLA inverter, robust, on
// 0.5 mm cells with a filter of 1.5 mm. The chips beside whole layouts were 0.25 to 6 mm² (up to 2.7 squares), and one
// problem's was 1.5 mm² with Node 24 and 3.25 with Node 22, so one square would part the two. The loose pieces of the
// layouts that lack a member were 9.5 mm² (4.2 squares) and more
const ARM = 4;
/**
 * How a mechanism's part as drawn is joined: from the solid cells that take its push to those at its output and at a
 * support (one is enough here: spec.fixed holds them all as one), and what of the shape drawn is loose from them. Nothing
 * when it is joined every way, in one piece; else
 * - apart: what the push is not joined to through solid cells that share even one node: 'push' (nothing solid takes it),
 *   'output' or 'support'. In pieces between push and output, a part is hardly loaded, so its stress reads next to
 *   nothing at any force; joined to no support, nothing holds it but its springs;
 * - corners: true when it is joined that way, but not by cells that share a side (a face, in a solid). Cells that meet at
 *   a corner carry a force through that one node, a hinge of no width, and the stress there grows as the cells shrink;
 * - outline: 'apart' when the shape drawn at half density (outlines, or surface for a solid) comes apart between them,
 *   whatever the cells do: it is narrower than the cells where they meet at a corner or make a bar one cell thick. And
 *   when a loose piece of it is more than a chip: it holds a support, or is as large as an arm (ARM, below), so the part
 *   lacks a member it was to have (issue #1082's review: an inverter with four supports, one arm of it hanging loose on
 *   its own support, was joined by the other three tests);
 * - loose: the pieces of that shape the pushed one is not joined to, the largest first: size (mm², or mm³ for a solid,
 *   by its grid nodes, each a cell's worth), at (its middle, mm) and support, true when it holds one.
 * The drawn shape is followed over the grid's nodes, as draw.mjs draws it (which no module here may import, as cad keeps
 * densities by their code): a node is inside where the cells round it average half or more, and two are joined along a
 * cell's side, across a flat cell whose four nodes average half or more, and along the diagonals surface cuts a cube by.
 * @param {ReturnType<typeof makeGrid>} g @param {Float64Array} solid each cell, 1 or 0 @param {Float64Array} phys
 * @param {import('./regions.mjs').Spec} spec
 * @returns {{ apart?: 'push' | 'output' | 'support', corners?: true, outline?: 'apart', loose?: { size: number, at: number[], support?: true }[] }}
 */
function joints(g, solid, phys, spec) {
  const dim = g.dim,
    cells = [g.nx, g.ny, g.nz].slice(0, dim),
    nodes = cells.map((c) => c + 1),
    index = (at, size) =>
      at.every((c, q) => c >= 0 && c < size[q]) ? at.reduceRight((t, c, q) => t * size[q] + c, 0) : -1,
    place = (k, size) => size.map((c, q) => Math.floor(k / size.slice(0, q).reduce((t, v) => t * v, 1)) % c),
    plus = (at, by) => at.map((c, q) => c + by[q]),
    // every way of choosing one of the values along each axis, x fastest
    ways = (values) => cells.reduce((list) => values.flatMap((v) => list.map((by) => [...by, v])), [[]]),
    around = ways([-1, 0, 1]).filter((by) => by.some(Boolean)),
    side = (by) => by.filter(Boolean).length === 1;
  const level = Float64Array.from({ length: nodes.reduce((t, c) => t * c, 1) }, (_, k) => {
      const round = ways([-1, 0])
        .map((by) => index(plus(place(k, nodes), by), cells))
        .filter((e) => e >= 0);
      // (what is outside the grid counts as empty for an outline, and is left out for a surface)
      return round.reduce((t, e) => t + phys[e], 0) / (dim === 3 ? round.length : 4);
    }),
    drawnTo = (at, by) =>
      side(by) ||
      (dim === 3
        ? !(by.includes(1) && by.includes(-1))
        : [[0, 0], [by[0], 0], [0, by[1]], by].reduce((t, d) => t + level[index(plus(at, d), nodes)], 0) >= 2);
  // The solid cells a support or load acts on
  const pad = (f) =>
      Array.from(solid.keys()).filter(
        (e) => solid[e] && g.edof.subarray(e * g.cellDofs, (e + 1) * g.cellDofs).some((d) => f[d]),
      ),
    pads = [spec.loads[0].force, spec.output.force, spec.fixed].map(pad);
  // Every place reached from some, going from place to place (cells, or the grid's nodes) wherever open says a place may
  // be entered and link that two are joined
  const reach = (from, size, open, link) => {
    const seen = new Set(from),
      stack = [...from];
    while (stack.length) {
      const at = place(stack.pop(), size);
      for (const by of around) {
        const to = index(plus(at, by), size);
        if (to < 0 || seen.has(to) || !open(to) || !link(at, by)) continue;
        seen.add(to);
        stack.push(to);
      }
    }
    return seen;
  };
  // What the push is not joined to, of the output and the supports, given what is reached from it
  const lost = ([push, output, support], seen) => {
    const joins = (list) => list.some((k) => seen.has(k));
    return !push.length ? 'push' : !joins(output) ? 'output' : !joins(support) ? 'support' : null;
  };
  const full = (e) => solid[e] > 0,
    apart = lost(
      pads,
      reach(pads[0], cells, full, () => true),
    );
  if (apart) return { apart };
  const drawn = (k) => level[k] >= 0.5,
    drawnPads = pads.map((list) =>
      list.flatMap((e) => ways([0, 1]).map((by) => index(plus(place(e, cells), by), nodes))).filter(drawn),
    ),
    main = reach(drawnPads[0], nodes, drawn, drawnTo),
    held = new Set(drawnPads[2]),
    met = new Set(main),
    loose = [];
  for (let k = 0; k < level.length; k++) {
    if (!drawn(k) || met.has(k)) continue;
    const piece = [...reach([k], nodes, drawn, drawnTo)];
    for (const n of piece) met.add(n);
    const middle = cells.map((_, q) => piece.reduce((t, n) => t + place(n, nodes)[q], 0) / piece.length);
    loose.push({
      size: piece.length * g.h ** dim,
      at: middle.map((c, q) => Math.round(((spec.origin?.[q] ?? 0) + c * g.h) * 100) / 100),
      ...(piece.some((n) => held.has(n)) ? { support: /** @type {const} */ (true) } : {}),
    });
  }
  loose.sort((a, b) => b.size - a.size);
  const arm = loose.some(({ size, support }) => support || size >= ARM * spec.filter ** dim * (1 - 1e-9));
  return {
    ...(lost(
      pads,
      reach(pads[0], cells, full, (at, by) => side(by)),
    )
      ? { corners: true }
      : {}),
    ...(arm || lost(drawnPads, main) ? { outline: 'apart' } : {}),
    ...(loose.length ? { loose } : {}),
  };
}

/**
 * The virtual temperature (Liu, Li, Chen, Tong and Cheng 2015, "An identification method for enclosed voids
 * restriction in manufacturability design for additive manufacturing structures", Frontiers of Mechanical Engineering
 * 10, 126-137): empty cells are a good conductor that makes heat, solid ones a poor conductor that makes none, and
 * the grid's outside faces are held at 0. Heat made in a void open to the outside flows out through empty cells and
 * stays cool; heat made in an enclosed void has to cross the solid round it, and the void runs hot. The measure is
 * the p-mean of the cells' temperatures, so one hot pocket shows; its gradient takes one more solve (the adjoint).
 * Cells: conductivity k = ks + (1 - ks)(1 - ρ)³, heat 1 - ρ, conductances face to face (the harmonic mean of the two
 * cells', half a cell to an outside face), solved by conjugate gradients from the last answer.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {{ ks?: number, p?: number }} [o]
 */
export function virtualTemperature({ nx, ny, nz = 1 }, { ks = 1e-4, p = 8 } = {}) {
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    cells = n.reduce((q, c) => q * c, 1),
    stride = [1, nx, nx * ny];
  // Each cell's neighbour along + each axis (-1 at the outside: a face held at 0), and how many outside faces it has
  const next = n.map((m, a) =>
    Int32Array.from({ length: cells }, (_, e) => (Math.floor(e / stride[a]) % m < m - 1 ? e + stride[a] : -1)),
  );
  const outside = Uint8Array.from({ length: cells }, (_, e) =>
    n.reduce((s, m, a) => {
      const c = Math.floor(e / stride[a]) % m;
      return s + (c === 0) + (c === m - 1);
    }, 0),
  );
  const k = new Float64Array(cells),
    T = new Float64Array(cells),
    lam = new Float64Array(cells),
    diag = new Float64Array(cells);
  const r = new Float64Array(cells),
    z = new Float64Array(cells),
    d = new Float64Array(cells),
    Ad = new Float64Array(cells),
    q = new Float64Array(cells),
    rhs = new Float64Array(cells);
  const cond = (a, b) => (2 * k[a] * k[b]) / (k[a] + k[b]);
  const mult = (x, out) => {
    // out = K x
    for (let e = 0; e < cells; e++) out[e] = 2 * outside[e] * k[e] * x[e];
    for (let a = 0; a < dim; a++) {
      const nb = next[a];
      for (let e = 0; e < cells; e++) {
        const f = nb[e];
        if (f < 0) continue;
        const c = cond(e, f),
          t = c * (x[e] - x[f]);
        out[e] += t;
        out[f] -= t;
      }
    }
    return out;
  };
  const cg = (b, x) => {
    // K x = b by conjugate gradients, preconditioned by the diagonal, from x
    diag.fill(0);
    for (let e = 0; e < cells; e++) diag[e] += 2 * outside[e] * k[e];
    for (let a = 0; a < dim; a++) {
      const nb = next[a];
      for (let e = 0; e < cells; e++) {
        const f = nb[e];
        if (f < 0) continue;
        const c = cond(e, f);
        diag[e] += c;
        diag[f] += c;
      }
    }
    mult(x, Ad);
    let bb = 0,
      rz = 0;
    for (let e = 0; e < cells; e++) {
      r[e] = b[e] - Ad[e];
      z[e] = r[e] / diag[e];
      d[e] = z[e];
      rz += r[e] * z[e];
      bb += b[e] * b[e];
    }
    for (let it = 0; it < 20 * cells; it++) {
      let rr = 0;
      for (let e = 0; e < cells; e++) rr += r[e] * r[e];
      if (rr <= 1e-20 * bb) break;
      mult(d, Ad);
      let dAd = 0;
      for (let e = 0; e < cells; e++) dAd += d[e] * Ad[e];
      const alpha = rz / dAd;
      let rz2 = 0;
      for (let e = 0; e < cells; e++) {
        x[e] += alpha * d[e];
        r[e] -= alpha * Ad[e];
        z[e] = r[e] / diag[e];
        rz2 += r[e] * z[e];
      }
      const beta = rz2 / rz;
      rz = rz2;
      for (let e = 0; e < cells; e++) d[e] = z[e] + beta * d[e];
    }
    return x;
  };
  return {
    /** @param {ArrayLike<number>} rho the physical densities @returns {{ value: number, max: number, T: Float64Array, d: Float64Array }} d: the value's gradient by density */
    evaluate(rho) {
      for (let e = 0; e < cells; e++) {
        const v = 1 - rho[e];
        k[e] = ks + (1 - ks) * v * v * v;
        q[e] = v;
      }
      cg(q, T);
      let s = 0,
        max = 0;
      for (let e = 0; e < cells; e++) {
        s += Math.pow(T[e], p);
        max = Math.max(max, T[e]);
      }
      const value = Math.pow(s / cells, 1 / p);
      // The adjoint: K λ = d value / d T (K is symmetric), then d value / d ρ = λ · dq/dρ − λᵀ (dK/dρ) T
      for (let e = 0; e < cells; e++) rhs[e] = (Math.pow(value, 1 - p) * Math.pow(T[e], p - 1)) / cells;
      cg(rhs, lam);
      const dk = new Float64Array(cells),
        g = new Float64Array(cells);
      for (let e = 0; e < cells; e++) dk[e] += 2 * outside[e] * lam[e] * T[e];
      for (let a = 0; a < dim; a++) {
        const nb = next[a];
        for (let e = 0; e < cells; e++) {
          const f = nb[e];
          if (f < 0) continue;
          const sum = k[e] + k[f],
            w = (lam[e] - lam[f]) * (T[e] - T[f]);
          dk[e] += (2 * k[f] * k[f] * w) / (sum * sum);
          dk[f] += (2 * k[e] * k[e] * w) / (sum * sum);
        }
      }
      for (let e = 0; e < cells; e++) {
        const v = 1 - rho[e];
        g[e] = -lam[e] - dk[e] * -3 * (1 - ks) * v * v;
      }
      // (T is kept to start the next call's solve from: the caller is given a copy)
      return { value, max, T: Float64Array.from(T), d: g };
    },
  };
}
