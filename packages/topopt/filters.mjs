// The filters between the design densities and the part as made: the density filter (the thinnest member), the
// overhang filter (printable without supports), the tie filter (symmetry and extrusion), the draw and tool filters (cast
// and milled parts) and the feature filter (the thinnest member made), each with what carries the gradient back through it.
import { down2, fmt, got, up2 } from './words.mjs';
import { refuse } from '@rulecad/fea';

// A build direction ('+z', '-y', …) on a dim-D grid, as its axis and sign, or refused by name
export function buildAxis(what, up, dim) {
  const ok = typeof up === 'string' && /^[+-][xyz]$/.test(up) && 'xyz'.indexOf(up[1]) < dim;
  if (!ok)
    refuse(
      'topopt.process',
      `${what}: the build direction is ${dim === 3 ? '+x, -x, +y, -y, +z or -z' : '+x, -x, +y or -y'} (got ${got(up)})`,
      { field: what === 'overhang' ? 'overhang' : 'up', got: up },
    );
  return { ax: 'xyz'.indexOf(up[1]), sign: up[0] === '-' ? -1 : 1 };
}

/**
 * The density filter: each cell's filtered density is the weighted average of the cells within radius (weights
 * falling linearly to 0 at the radius). apply filters densities; adjoint carries sensitivities back through it.
 * With pad, the grid is taken to stand in empty space: each cell's average counts the cells past the grid's edges as
 * empty (Clausen and Andreassen 2017), so a member along an edge thins like one anywhere else.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {number} radius in cells @param {{ pad?: boolean }} [options]
 */
export function densityFilter({ nx, ny, nz = 1 }, radius, { pad = false } = {}) {
  const reach = Math.ceil(radius) - 1,
    cells = nx * ny * nz,
    rz = nz > 1 ? reach : 0;
  // Each cell's neighbours and their weights, as flat arrays (row r's are at start[r] to start[r + 1])
  const start = new Int32Array(cells + 1),
    index = [],
    weight = [],
    total = new Float64Array(cells);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const e = (k * ny + j) * nx + i;
        for (let c = Math.max(0, k - rz); c <= Math.min(nz - 1, k + rz); c++)
          for (let b = Math.max(0, j - reach); b <= Math.min(ny - 1, j + reach); b++)
            for (let a = Math.max(0, i - reach); a <= Math.min(nx - 1, i + reach); a++) {
              const w = radius - Math.hypot(a - i, b - j, c - k);
              if (w > 0) {
                index.push((c * ny + b) * nx + a);
                weight.push(w);
                total[e] += w;
              } // total: fewer neighbours at the edges
            }
        start[e + 1] = index.length;
      }
  if (pad) {
    let full = 0;
    for (let c = -rz; c <= rz; c++)
      for (let b = -reach; b <= reach; b++)
        for (let a = -reach; a <= reach; a++) full += Math.max(0, radius - Math.hypot(a, b, c));
    total.fill(full);
  }
  const at = Int32Array.from(index),
    w = Float64Array.from(weight),
    scaled = new Float64Array(cells);
  return {
    apply(x, out) {
      for (let e = 0; e < cells; e++) {
        let s = 0;
        for (let k = start[e]; k < start[e + 1]; k++) s += w[k] * x[at[k]];
        out[e] = s / total[e];
      }
      return out;
    },
    adjoint(x, out) {
      for (let e = 0; e < cells; e++) scaled[e] = x[e] / total[e];
      for (let e = 0; e < cells; e++) {
        let s = 0;
        for (let k = start[e]; k < start[e + 1]; k++) s += w[k] * scaled[at[k]];
        out[e] = s;
      }
      return out;
    },
  };
}

/**
 * The overhang filter (Langelaar 2017): printed layer by layer from the bed, a cell can only be as solid as the
 * material under it: the cell itself and its neighbours along each side, in the layer below (3 cells in 2D, 5 in 3D,
 * so nothing overhangs by more than 45°). Smooth minimum and maximum keep it differentiable. apply gives the printable
 * densities, none above 1; adjoint carries sensitivities back through it.
 * With reach, a cell is also held up by a bridge: a run of up to reach solid cells along its own layer, each way along
 * each axis, ending on a cell that something below holds up (the run's cells and that cell's support, all through the
 * smooth minimum). That's what a printer spans: give reach as half the printer's bridge, in cells.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {string} up the build direction: '+z', '-x', …
 * @param {number} [reach] how many cells a bridge may run from a held cell (0: none)
 */
export function overhangFilter({ nx, ny, nz = 1 }, up, reach = 0) {
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    { ax, sign } = buildAxis('overhang', up, dim);
  const cells = n.reduce((p, c) => p * c, 1),
    stride = [1, nx, nx * ny];
  const P = 40,
    eps = 1e-4,
    xi0 = 0.5,
    halfRootEps = 0.5 * Math.sqrt(eps);
  // Layers in build order, and each cell's supports: the cell below it and that cell's neighbours along each other axis
  const layerOf = (e) => {
    const c = Math.floor(e / stride[ax]) % n[ax];
    return sign > 0 ? c : n[ax] - 1 - c;
  };
  const layers = Array.from({ length: n[ax] }, () => []);
  for (let e = 0; e < cells; e++) layers[layerOf(e)].push(e);
  const supports = new Array(cells),
    chains = new Array(cells);
  for (let e = 0; e < cells; e++) {
    if (layerOf(e) === 0) {
      supports[e] = null;
      chains[e] = [];
      continue;
    }
    const below = e - sign * stride[ax],
      list = [below];
    for (let a = 0; a < dim; a++)
      if (a !== ax) {
        const c = Math.floor(below / stride[a]) % n[a];
        if (c > 0) list.push(below - stride[a]);
        if (c < n[a] - 1) list.push(below + stride[a]);
      }
    supports[e] = Int32Array.from(list);
    // Bridges: along each other axis, each way, the runs of 1 to reach cells (the nearest first)
    const runs = [];
    for (let a = 0; a < dim; a++)
      if (a !== ax) {
        const c = Math.floor(e / stride[a]) % n[a];
        for (const dir of [-1, 1])
          for (let d = 1; d <= reach; d++) {
            if (dir < 0 ? c - d < 0 : c + d >= n[a]) break;
            runs.push(Int32Array.from({ length: d }, (_, k) => e + dir * (k + 1) * stride[a]));
          }
      }
    chains[e] = runs;
  }
  // What's kept from apply for adjoint: each cell's printed density and its P-th power, the sums under the smooth
  // maxima (base: the cells below; support: those and the bridges), the smooth minima's slopes, and each bridge's
  // running minima
  const printed = new Float64Array(cells),
    powP = new Float64Array(cells),
    base = new Float64Array(cells),
    baseSum = new Float64Array(cells);
  const support = new Float64Array(cells),
    sums = new Float64Array(cells),
    dSum = new Float64Array(cells),
    dX = new Float64Array(cells);
  const steps = chains.map((runs) => runs.map((r) => new Float64Array(r.length + 1)));
  let lastX = null;
  const smax = (sum, count) => (sum > 0 ? Math.pow(sum, 1 / (P + Math.log(count) / Math.log(xi0))) : 0);
  const Q = (count) => P + Math.log(count) / Math.log(xi0);
  const smin = (a, b) => {
    const d = a - b;
    return 0.5 * (a + b - Math.sqrt(d * d + eps)) + halfRootEps;
  };
  const dsmin = (a, b) => {
    const d = a - b,
      root = Math.sqrt(d * d + eps);
    return [0.5 * (1 - d / root), 0.5 * (1 + d / root)];
  }; // d/da, d/db
  return {
    apply(x, out) {
      lastX = x;
      for (const layer of layers) {
        // What the layer below holds up, cell by cell (a bridge rests on that, not on another bridge)
        for (const e of layer) {
          const sup = supports[e];
          if (!sup) {
            printed[e] = x[e];
            powP[e] = Math.pow(x[e], P);
            dX[e] = 1;
            base[e] = 1;
            continue;
          }
          let s = 0;
          for (const q of sup) s += powP[q];
          if (s < 1e-200) s = 0; // nothing worth the name below (and no denormals for the gradient to blow up on)
          baseSum[e] = s;
          base[e] = smax(s, sup.length);
        }
        for (const e of layer) {
          const sup = supports[e];
          if (!sup) continue;
          // The cell's support: the cells below, and each bridge's running minimum (the run's cells, from the far end's
          // base), all under one smooth maximum
          let s = baseSum[e],
            count = sup.length;
          chains[e].forEach((run, k) => {
            const m = steps[e][k],
              far = run[run.length - 1];
            let v = base[far];
            m[0] = v;
            for (let t = run.length - 1; t >= 0; t--) {
              v = smin(v, x[run[t]]);
              m[run.length - t] = v;
            }
            s += Math.pow(v, P);
            count++;
          });
          if (s < 1e-200) s = 0; // (again, with the bridges in: a denormal here raised to 1/Q − 1 is infinite, and 0 × that is NaN)
          sums[e] = s;
          support[e] = smax(s, count);
          const d = x[e] - support[e],
            root = Math.sqrt(d * d + eps);
          printed[e] = 0.5 * (x[e] + support[e] - root) + halfRootEps;
          dX[e] = 0.5 * (1 - d / root);
          dSum[e] = 0.5 * (1 + d / root); // d printed / d x, d printed / d support
          // No denser than solid: the smooth minimum adds halfRootEps, and the smooth maximum of solid cells below
          // passes 1, so a held solid cell came out at 1.004 (and the kept regions' unsupported share below 0). Where
          // it is held to 1, it no longer moves with either
          if (printed[e] > 1) {
            printed[e] = 1;
            dX[e] = 0;
            dSum[e] = 0;
          }
          powP[e] = Math.pow(printed[e], P);
        }
      }
      out.set(printed);
      return out;
    },
    // Back from the last layer: each cell's sensitivity, plus what it passes on to the cells holding it up
    adjoint(g, out) {
      const lambda = Float64Array.from(g),
        dBase = new Float64Array(cells);
      out.fill(0);
      for (let L = layers.length - 1; L >= 0; L--) {
        const layer = layers[L];
        dBase.fill(0);
        for (const e of layer) {
          const sup = supports[e];
          if (!sup) {
            out[e] += lambda[e] * dX[e];
            continue;
          }
          out[e] += lambda[e] * dX[e];
          if (!sums[e]) continue;
          const count = sup.length + chains[e].length,
            common = lambda[e] * dSum[e] * (1 / Q(count)) * Math.pow(sums[e], 1 / Q(count) - 1) * P;
          for (const q of sup) if (printed[q] > 0) lambda[q] += (common * powP[q]) / printed[q];
          chains[e].forEach((run, k) => {
            const m = steps[e][k],
              v = m[run.length];
            if (!(v > 0)) return;
            let gv = common * Math.pow(v, P - 1);
            // Back along the run: each step was smin(the running minimum so far, the run cell's density)
            for (let t = 0; t < run.length; t++) {
              const [da, db] = dsmin(m[run.length - t - 1], x_of(run[t]));
              out[run[t]] += gv * db;
              gv *= da;
            }
            dBase[run[run.length - 1]] += gv;
          });
        }
        // What the bridges asked of this layer's bases: on to the cells below
        for (const e of layer) {
          const sup = supports[e];
          if (!sup || !dBase[e] || !baseSum[e]) continue;
          const common = dBase[e] * (1 / Q(sup.length)) * Math.pow(baseSum[e], 1 / Q(sup.length) - 1) * P;
          for (const q of sup) if (printed[q] > 0) lambda[q] += (common * powP[q]) / printed[q];
        }
      }
      return out;
    },
  };
  // (the densities apply was last given: kept for adjoint's bridges)
  function x_of(e) {
    return lastX[e];
  }
}

/**
 * Ties cells that must be alike: mirror images across the grid's middle planes (mirror: 'x', 'xy', …), the copies of
 * a turn about its middle (turns 2 or 4, about axis: z by default, the 2D grid's own), and every cell along an axis
 * (extrude: 'x', 'y' or 'z', a constant section along it). Each design density is replaced by the average over its
 * group's free cells (passive marks the cells that are not free: nonzero), so the design is the same in every copy.
 * The average is its own adjoint (the matrix is symmetric), so adjoint is apply. Null when nothing is tied.
 * @param {{ nx: number, ny: number, nz?: number }} size
 * @param {{ mirror?: string, turns?: number, axis?: string, extrude?: string }} o @param {Int8Array} [passive]
 */
export function tieFilter({ nx, ny, nz = 1 }, { mirror = '', turns = 1, axis, extrude } = {}, passive) {
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    cells = n.reduce((p, c) => p * c, 1),
    names = 'xyz'.slice(0, dim);
  const bad = [...mirror].find((a) => !names.includes(a));
  if (bad)
    refuse('topopt.symmetry', `symmetry: mirror across ${names.split('').join(', ')} (got "${mirror}")`, {
      field: 'symmetry.mirror',
      got: mirror,
    });
  if (![1, 2, 4].includes(turns))
    refuse(
      'topopt.symmetry',
      `symmetry: turns is 2 or 4, the turns a grid of cubes maps onto itself by (got ${turns})`,
      { field: 'symmetry.turns', got: turns },
    );
  if (extrude != null && !names.includes(extrude))
    refuse('topopt.symmetry', `extrude: along ${names.split('').join(', ')} (got "${extrude}")`, {
      field: 'symmetry.extrude',
      got: extrude,
    });
  const about = dim === 2 ? 'z' : axis || 'z';
  if (!'xyz'.includes(about) || about.length !== 1)
    refuse('topopt.symmetry', `symmetry: turns about x, y or z (got "${axis}")`, { field: 'symmetry.axis', got: axis });
  // The plane a turn is in, and a quarter turn needs it square
  const [p, q] = [0, 1, 2].filter((a) => a < dim && a !== 'xyz'.indexOf(about));
  if (turns === 4 && n[p] !== n[q])
    refuse(
      'topopt.symmetry',
      `symmetry: a quarter turn about ${about} needs a square grid across it (${n[p]} by ${n[q]} cells): make the space as wide both ways`,
      { field: 'symmetry.turns', got: turns },
    );
  if (!mirror && turns === 1 && extrude == null) return null;
  const parent = Int32Array.from({ length: cells }, (_, e) => e),
    find = (e) => {
      while (parent[e] !== e) e = parent[e] = parent[parent[e]];
      return e;
    };
  const join = (a, b) => {
    const ra = find(a),
      rb = find(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };
  const stride = [1, nx, nx * ny],
    ix = (c) => c.reduce((s, v, a) => s + v * stride[a], 0);
  for (let e = 0; e < cells; e++) {
    const c = n.map((_, a) => Math.floor(e / stride[a]) % n[a]);
    for (const a of mirror) {
      const m = [...c];
      m[names.indexOf(a)] = n[names.indexOf(a)] - 1 - c[names.indexOf(a)];
      join(e, ix(m));
    }
    if (turns === 2) {
      const m = [...c];
      m[p] = n[p] - 1 - c[p];
      m[q] = n[q] - 1 - c[q];
      join(e, ix(m));
    }
    if (turns === 4) {
      const m = [...c];
      m[p] = n[q] - 1 - c[q];
      m[q] = c[p];
      join(e, ix(m));
    }
    if (extrude != null) {
      const a = names.indexOf(extrude);
      if (c[a] > 0) {
        const m = [...c];
        m[a] = 0;
        join(e, ix(m));
      }
    }
  }
  // Each group's free cells, as flat arrays (group g's are at start[g] to start[g + 1])
  const groups = new Map();
  for (let e = 0; e < cells; e++)
    if (!passive || !passive[e]) {
      const r = find(e);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r).push(e);
    }
  const lists = [...groups.values()],
    start = new Int32Array(lists.length + 1),
    members = Int32Array.from(lists.flat());
  lists.forEach((l, g) => {
    start[g + 1] = start[g] + l.length;
  });
  const apply = (x, out) => {
    if (out !== x) out.set(x);
    for (let g = 0; g < lists.length; g++) {
      let s = 0;
      for (let k = start[g]; k < start[g + 1]; k++) s += x[members[k]];
      s /= start[g + 1] - start[g];
      for (let k = start[g]; k < start[g + 1]; k++) out[members[k]] = s;
    }
    return out;
  };
  return { apply, adjoint: apply, groups: lists.length };
}

/**
 * No undercuts from a direction: a tool coming in from one side (milling, from up: '+z' cuts down from above) or a
 * mould drawn off that way (casting) reaches a cell only through the cells between it and that side, so a cell is
 * at least as solid as every cell on its way out. Each cell's density is the smooth maximum of its own and the one
 * before it on that way (a chain along each line, smooth so it has a gradient: Gersborg and Andreassen 2011 ask the
 * same of a casting by a sum along the line). With parting, a mould in two halves: the cells from the parting layer
 * on (towards +) are drawn off one way, those before it the other. apply gives the densities the process can make;
 * adjoint carries sensitivities back through it.
 * With draft (degrees, a mould's), the part also narrows towards the side it is drawn off: every `every` layers in
 * from that side, a cell is at least as solid as its neighbours (the 3 or 9 round it, across the axis) in the layer
 * before, so a wall steps out a cell each `every` layers, `every` the whole layers in 1 / tan(draft): at least the
 * draft asked, at the grid's resolution. Refused by name when no step fits in the grid (a degree on a coarse grid).
 * @param {{ nx: number, ny: number, nz?: number }} size @param {string} from the side the tool comes from, or (with
 * parting) the draw axis, 'z' @param {number} [parting] with a two-part mould, the first layer of the + half (0 to n)
 * @param {{ draft?: number }} [o]
 */
export function drawFilter({ nx, ny, nz = 1 }, from, parting, { draft } = {}) {
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    ax = 'xyz'.indexOf(String(from).at(-1)),
    cells = n.reduce((p, c) => p * c, 1);
  const two = parting != null,
    sign = from[0] === '-' ? -1 : 1;
  if (ax < 0 || ax >= dim || (!two && !/^[+-]/.test(from)))
    refuse(
      'topopt.process',
      `the tool's side is ${dim === 3 ? '+x, -x, +y, -y, +z or -z' : '+x, -x, +y or -y'}${two ? ', or with a parting plane the draw axis, x, y or z' : ''} (got ${from})`,
      { field: 'side', got: from },
    );
  if (two && !(Number.isInteger(parting) && parting >= 0 && parting <= n[ax]))
    refuse('topopt.process', `the parting plane is a layer from 0 to ${n[ax]} (got ${parting})`, {
      field: 'parting',
      got: parting,
    });
  const strides = [1, nx, nx * ny],
    stride = strides[ax],
    eps = 1e-6;
  // A draft: a step out every `every` layers; the longest run of layers a half has must hold at least one step
  const every = draftEvery(draft),
    longest = two ? Math.max(parting, n[ax] - parting) : n[ax];
  if (every && every >= longest)
    refuse(
      'topopt.process',
      `a draft of ${fmt(draft)}° steps out a cell every ${every} layers, and this grid has ${longest} along ${'xyz'[ax]}${two ? ' in its deeper half' : ''}: give it more than ${every} layers there (smaller cells), or more draft`,
      { field: 'draft', got: draft },
    );
  // Each line along the axis as a list of chains, each from the side its tool or mould half comes from inwards
  const chains = [];
  for (let e = 0; e < cells; e++) {
    if (Math.floor(e / stride) % n[ax]) continue;
    const line = Array.from({ length: n[ax] }, (_, k) => e + k * stride);
    if (two) {
      chains.push(Int32Array.from(line.slice(parting).reverse()), Int32Array.from(line.slice(0, parting)));
    } else chains.push(Int32Array.from(sign > 0 ? [...line].reverse() : line));
  }
  const slopeIn = new Float64Array(cells),
    slopePrev = new Float64Array(cells);
  if (!every)
    return {
      apply(x, out) {
        for (const c of chains) {
          let v = 0;
          for (let k = 0; k < c.length; k++) {
            const e = c[k],
              t = x[e];
            if (k === 0) {
              v = t;
              slopeIn[e] = 1;
              slopePrev[e] = 0;
              out[e] = v;
              continue;
            }
            const d = v - t,
              root = Math.sqrt(d * d + eps);
            slopePrev[e] = 0.5 * (1 + d / root);
            slopeIn[e] = 0.5 * (1 - d / root);
            // (never below the larger of the two, so a cell is never less solid than one on its way out, and at most
            // 1: a full cell stays full; past it the chain is solid and nothing before it changes that)
            v = 0.5 * (v + t + root);
            if (v >= 1) {
              v = 1;
              slopePrev[e] = slopeIn[e] = 0;
            }
            out[e] = v;
          }
        }
        return out;
      },
      adjoint(g, out) {
        for (const c of chains) {
          let carry = 0; // what the cells further in ask of this one's output
          for (let k = c.length - 1; k >= 0; k--) {
            const e = c[k],
              total = g[e] + carry;
            out[e] = total * slopeIn[e];
            carry = total * slopePrev[e];
          }
        }
        return out;
      },
    };
  // With a draft, layer by layer from each half's side: what a cell takes from the layer before is that layer's cell
  // under it, or on a step layer the smooth maximum of it and its neighbours across the axis (a chain of pairwise
  // smooth maxima, each never below the larger, at most 1)
  const across = [0, 1, 2].filter((a) => a < dim && a !== ax),
    depth = new Int32Array(cells),
    prev = new Int32Array(cells).fill(-1),
    order = [];
  for (const c of chains)
    for (let k = 0; k < c.length; k++) {
      depth[c[k]] = k;
      if (k) prev[c[k]] = c[k - 1];
    }
  for (let k = 0; k < n[ax]; k++) for (const c of chains) if (k < c.length) order.push(c[k]); // layer by layer
  const ring = new Array(cells); // a step layer's cell: the cells before it, its own first
  for (const e of order) {
    if (!depth[e] || depth[e] % every) continue;
    const p = prev[e],
      list = [p],
      co = across.map((a) => Math.floor(p / strides[a]) % n[a]);
    const offs =
      across.length === 1
        ? [[-1], [1]]
        : [
            [-1, -1],
            [0, -1],
            [1, -1],
            [-1, 0],
            [1, 0],
            [-1, 1],
            [0, 1],
            [1, 1],
          ];
    for (const o of offs)
      if (o.every((d, i) => co[i] + d >= 0 && co[i] + d < n[across[i]]))
        list.push(p + o.reduce((s, d, i) => s + d * strides[across[i]], 0));
    ring[e] = { list: Int32Array.from(list), a: new Float64Array(list.length), b: new Float64Array(list.length) };
  }
  const v = new Float64Array(cells),
    carry = new Float64Array(cells);
  const smax = (a, b) => {
    const d = a - b,
      root = Math.sqrt(d * d + eps);
    let s = 0.5 * (a + b + root),
      da = 0.5 * (1 + d / root),
      db = 0.5 * (1 - d / root);
    if (s >= 1) {
      s = 1;
      da = db = 0;
    }
    return [s, da, db];
  };
  return {
    every,
    apply(x, out) {
      for (const e of order) {
        if (!depth[e]) {
          v[e] = x[e];
          slopeIn[e] = 1;
          slopePrev[e] = 0;
          out[e] = v[e];
          continue;
        }
        let held = v[prev[e]];
        const r = ring[e];
        if (r) {
          held = v[r.list[0]];
          for (let k = 1; k < r.list.length; k++) {
            const [s, da, db] = smax(held, v[r.list[k]]);
            r.a[k] = da;
            r.b[k] = db;
            held = s;
          }
        }
        const [s, dp, dx] = smax(held, x[e]);
        slopePrev[e] = dp;
        slopeIn[e] = dx;
        v[e] = out[e] = s;
      }
      return out;
    },
    adjoint(g, out) {
      carry.fill(0);
      for (let i = order.length - 1; i >= 0; i--) {
        const e = order[i],
          total = g[e] + carry[e];
        out[e] = total * slopeIn[e];
        if (!depth[e]) continue;
        let gh = total * slopePrev[e];
        const r = ring[e];
        if (!r) {
          carry[prev[e]] += gh;
          continue;
        }
        for (let k = r.list.length - 1; k >= 1; k--) {
          carry[r.list[k]] += gh * r.b[k];
          gh *= r.a[k];
        }
        carry[r.list[0]] += gh;
      }
      return out;
    },
  };
}

/**
 * A milling tool's size: a flat end mill of radius r (cells) cutting from one side reaches a cell only if its whole
 * end fits beside it, so in each layer across the tool's axis the part is closed by a disc of that radius (dilated,
 * then eroded: Sigmund 2007's morphology filters, the smooth maximum and minimum as the log of a mean of
 * exponentials). A pocket narrower than the tool fills, and every inside corner seen from the tool is rounded to at
 * least its radius. After the draw filter, whose layers only grow away from the tool, this is exactly what a flat end
 * mill can cut (Langelaar 2019 models the tool's size the same way). Beyond the grid is empty: the tool may run past
 * its edge. In 2D, from +z or -z: the plate's profile cut through its thickness (a router or end mill along z), its
 * one layer the whole grid. apply gives the densities; adjoint carries sensitivities back through it.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {string} from the tool's side, '+z'
 * @param {number} radius the tool's radius, in cells (at least 1)
 */
export function toolFilter({ nx, ny, nz = 1 }, from, radius) {
  const n = nz > 1 ? [nx, ny, nz] : [nx, ny],
    dim = n.length,
    ax = 'xyz'.indexOf(String(from).at(-1)),
    cells = n.reduce((p, c) => p * c, 1);
  if (ax < 0 || !/^[+-][xyz]$/.test(from))
    refuse(
      'topopt.process',
      `the tool's side is +x, -x, +y, -y, +z or -z${dim === 2 ? ' (z: through the plate)' : ''} (got ${from})`,
      { field: 'side', got: from },
    );
  if (!(radius >= 1))
    refuse(
      'topopt.process',
      `a tool's radius under a cell changes nothing on the grid (got ${fmt(radius)} cells): give a bigger tool or smaller cells`,
      { field: 'tool', got: radius },
    );
  // The layer's own axes (u, and v in 3D or through a plate), padded by R cells each side, and the disc's offsets
  const [ua, va] = [0, 1, 2].filter((a) => a < dim && a !== ax),
    R = Math.floor(radius + 1e-9),
    strides = [1, nx, nx * ny];
  n[2] = n[2] || 1; // (a plate's one layer through its thickness)
  const nu = n[ua],
    nv = va == null ? 1 : n[va],
    pu = nu + 2 * R,
    pv = va == null ? 1 : nv + 2 * R,
    pad = va == null ? 0 : R;
  const offs = [];
  for (let dv = -pad; dv <= pad; dv++)
    for (let du = -R; du <= R; du++) if (du * du + dv * dv <= radius * radius + 1e-9) offs.push([du, dv]);
  const N = offs.length,
    beta = 10 * Math.log(N) + 10; // (a lone solid cell dilates to about 1 − ln N / beta: 0.9 or more)
  // Each cell of a layer, padded: its neighbours' places in the padded layer (for the erosion) and in the grid (for
  // the dilation: -1 beyond it, which is empty)
  const P = pu * pv,
    layers = n[ax],
    inGrid = new Int32Array(P * N).fill(-1);
  const cellOf = (L, u, v) => L * strides[ax] + u * strides[ua] + (va == null ? 0 : v * strides[va]);
  for (let pv0 = 0; pv0 < pv; pv0++)
    for (let pu0 = 0; pu0 < pu; pu0++)
      offs.forEach(([du, dv], k) => {
        const u = pu0 - R + du,
          v = pv0 - pad + dv;
        if (u >= 0 && u < nu && v >= 0 && v < nv) inGrid[(pv0 * pu + pu0) * N + k] = u + v * nu; // (the layer's own index)
      });
  const dil = new Float64Array(layers * P),
    sumD = new Float64Array(layers * P),
    sumE = new Float64Array(cells),
    lx = new Float64Array(nu * nv);
  // (each exponential once a cell, not once an offset: the optimality criteria's bisection applies this some 30 times a step)
  const gD = new Float64Array(P),
    ex = new Float64Array(cells),
    eD = new Float64Array(layers * P); // exp(beta x), exp(beta (1 - dilated)), for adjoint
  const offAt = Int32Array.from(offs, ([du, dv]) => dv * pu + du),
    cellAt = new Int32Array(nu * nv * layers);
  for (let L = 0; L < layers; L++)
    for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) cellAt[L * nu * nv + u + v * nu] = cellOf(L, u, v);
  const padded = (u, v) => (v + pad) * pu + (u + R);
  return {
    apply(x, out) {
      for (let L = 0; L < layers; L++) {
        const base = L * nu * nv,
          LP = L * P;
        for (let q = 0; q < nu * nv; q++) {
          const e = cellAt[base + q];
          ex[e] = Math.exp(beta * x[e]);
          lx[q] = ex[e];
        }
        // Dilated: the log of the mean of exp(beta x) over the disc, on the padded layer (beyond the grid: empty, exp 0 = 1)
        for (let p = 0; p < P; p++) {
          let s = 0;
          for (let k = 0; k < N; k++) {
            const q = inGrid[p * N + k];
            s += q < 0 ? 1 : lx[q];
          }
          sumD[LP + p] = s;
          dil[LP + p] = Math.log(s / N) / beta;
          eD[LP + p] = Math.exp(beta * (1 - dil[LP + p]));
        }
        // Eroded: one less the dilation of one less, over the disc round each cell in the grid
        for (let v = 0; v < nv; v++)
          for (let u = 0; u < nu; u++) {
            const c = LP + padded(u, v),
              e = cellAt[base + u + v * nu];
            let s = 0;
            for (let k = 0; k < N; k++) s += eD[c + offAt[k]];
            sumE[e] = s;
            out[e] = 1 - Math.log(s / N) / beta;
          }
      }
      return out;
    },
    adjoint(g, out) {
      for (let L = 0; L < layers; L++) {
        const base = L * nu * nv,
          LP = L * P;
        gD.fill(0);
        for (let v = 0; v < nv; v++)
          for (let u = 0; u < nu; u++) {
            const c = padded(u, v),
              e = cellAt[base + u + v * nu],
              w = g[e] / sumE[e];
            for (let k = 0; k < N; k++) {
              const p = c + offAt[k];
              gD[p] += w * eD[LP + p];
            }
          }
        for (let q = 0; q < nu * nv; q++) out[cellAt[base + q]] = 0;
        for (let p = 0; p < P; p++) {
          if (!gD[p]) continue;
          const w = gD[p] / sumD[LP + p];
          for (let k = 0; k < N; k++) {
            const q = inGrid[p * N + k];
            if (q >= 0) {
              const e = cellAt[base + q];
              out[e] += w * ex[e];
            }
          }
        }
      }
      return out;
    },
  };
}

/**
 * The thinnest member a process makes (a printer's two lines, a resin printer's smallest feature): the part opened by
 * a ball of radius r cells (eroded, then dilated: Sigmund 2007's morphology filters, the smooth minimum and maximum as
 * the log of a mean of exponentials, as toolFilter). A member narrower than the ball's 2r + 1 cells goes; one as wide
 * or wider stays, and every outside corner is rounded to r. Beyond the grid is empty, so a member along the grid's
 * edge is held to the same width. A disc in 2D, a ball in 3D. apply gives the densities; adjoint carries
 * sensitivities back through it.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {number} radius in cells, a whole number from 1
 */
export function featureFilter({ nx, ny, nz = 1 }, radius) {
  if (!(Number.isInteger(radius) && radius >= 1))
    refuse('topopt.size', `a feature's radius is a whole number of cells from 1 (got ${radius})`, {
      field: 'radius',
      got: radius,
    });
  const R = radius,
    dim = nz > 1 ? 3 : 2,
    Rz = dim === 3 ? R : 0,
    cells = nx * ny * nz;
  const px = nx + 2 * R,
    py = ny + 2 * R,
    pz = nz + 2 * Rz,
    P = px * py * pz;
  const ball = [];
  for (let dz = -Rz; dz <= Rz; dz++)
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy + dz * dz <= R * R + 1e-9) ball.push([dx, dy, dz]);
  const N = ball.length,
    beta = 10 * Math.log(N) + 10,
    offAt = Int32Array.from(ball, ([dx, dy, dz]) => dx + dy * px + dz * px * py);
  // Each padded cell's ball in the grid (-1 beyond it: empty), and each grid cell's padded place
  const inGrid = new Int32Array(P * N).fill(-1),
    at = new Int32Array(cells);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) at[i + j * nx + k * nx * ny] = i + R + (j + R) * px + (k + Rz) * px * py;
  for (let k = 0; k < pz; k++)
    for (let j = 0; j < py; j++)
      for (let i = 0; i < px; i++) {
        const p = i + j * px + k * px * py;
        for (let q = 0; q < N; q++) {
          const [dx, dy, dz] = ball[q],
            gi = i - R + dx,
            gj = j - R + dy,
            gk = k - Rz + dz;
          if (gi >= 0 && gi < nx && gj >= 0 && gj < ny && gk >= 0 && gk < nz)
            inGrid[p * N + q] = gi + gj * nx + gk * nx * ny;
        }
      }
  const eB = Math.exp(beta),
    F = new Float64Array(cells),
    T = new Float64Array(P),
    E = new Float64Array(P),
    S = new Float64Array(cells),
    gE = new Float64Array(P);
  return {
    radius: R,
    apply(x, out) {
      for (let e = 0; e < cells; e++) F[e] = Math.exp(beta * (1 - x[e]));
      // Eroded, on the padded grid: one less the smooth maximum of one less (beyond the grid: empty, exp(beta))
      for (let p = 0; p < P; p++) {
        let t = 0;
        for (let q = 0; q < N; q++) {
          const g = inGrid[p * N + q];
          t += g < 0 ? eB : F[g];
        }
        T[p] = t;
        E[p] = Math.exp(beta * (1 - Math.log(t / N) / beta));
      }
      // Dilated, back on the grid
      for (let e = 0; e < cells; e++) {
        const c = at[e];
        let s = 0;
        for (let q = 0; q < N; q++) s += E[c + offAt[q]];
        S[e] = s;
        out[e] = Math.log(s / N) / beta;
      }
      return out;
    },
    adjoint(g, out) {
      gE.fill(0);
      for (let e = 0; e < cells; e++) {
        const c = at[e],
          w = g[e] / S[e];
        for (let q = 0; q < N; q++) gE[c + offAt[q]] += w * E[c + offAt[q]];
      }
      out.fill(0);
      for (let p = 0; p < P; p++) {
        if (!gE[p]) continue;
        const w = gE[p] / T[p];
        for (let q = 0; q < N; q++) {
          const e = inGrid[p * N + q];
          if (e >= 0) out[e] += w * F[e];
        }
      }
      return out;
    },
  };
}

/**
 * A feature (the thinnest member, mm) on a grid of cells h mm: the ball's radius in cells, the least whose 2r + 1
 * cells across are at least the feature. 0 where a cell is already as wide (every member on the grid is at least
 * one), 1 up to three cells. Refused by name past three cells: optimised under a ball of 2 cells, a cantilever came
 * out speckled with loose cells and over twice as flexible (450 against 199), so give cells of at least a third of the
 * feature instead (or a smaller feature).
 * @param {number} feature mm @param {number} h mm
 */
export function featureCells(feature, h) {
  if (!(feature > 0))
    refuse('topopt.size', `a feature is the thinnest member, a distance above 0 mm (got ${feature})`, {
      field: 'feature',
      got: feature,
    });
  const r = Math.max(0, Math.ceil((feature / h - 1) / 2 - 1e-9));
  // (the cells that hold it are at least a third of it, rounded up, and the feature held is at most three cells,
  // rounded down: rounded to the nearest, 4 mm on 1 mm cells asked for 1.33 mm cells, 3.99 mm across, refused again)
  if (r > 1)
    refuse(
      'topopt.size',
      `a feature of ${fmt(feature)} mm is more than three cells (${fmt(3 * h)} mm) across: the optimiser holds members to three cells at most, so give cells of ${fmt(up2(feature / 3))} mm or more, or a feature of ${fmt(down2(3 * h))} mm or less`,
      { field: 'feature', got: feature },
    );
  return r;
}

/**
 * The solid cells of a result in members thinner than 2r + 1 cells: those the feature filter would take away.
 * @param {{ nx: number, ny: number, nz?: number }} size @param {ArrayLike<number>} density
 * @param {{ radius: number, iso?: number }} o
 * @returns {{ count: number, cells: number[] }}
 */
export function thin(size, density, { radius, iso = 0.5 }) {
  const f = featureFilter(size, radius),
    solid = Float64Array.from(density, (d) => (d >= iso ? 1 : 0)),
    kept = f.apply(solid, new Float64Array(solid.length));
  const cells = [];
  for (let e = 0; e < solid.length; e++) if (solid[e] && kept[e] < 0.5) cells.push(e);
  return { count: cells.length, cells };
}

/**
 * What a process can make, as one filter: milled from one side or more (mill: '+z' or ['+z', '-x']), each with the
 * tool's radius (tool, cells) if given, or cast (cast: '+z', or { draw, parting } with parting a layer) with its
 * draft (degrees). Milled from several sides (Langelaar 2019's multi-axis machining, one setup a side), a cell is
 * left only if no side's tool can reach it: the smooth minimum of what each side leaves (the smaller where they are
 * alike, so a full cell stays full; within ½√ε = 0.0005 of it elsewhere; at least 0). One side and no tool is drawFilter itself. Null for a part neither milled nor cast.
 * @param {{ nx: number, ny: number, nz?: number }} size
 * @param {{ mill?: string | string[], tool?: number, cast?: string | { draw: string, parting: number }, draft?: number }} o
 */
export function processFilter(size, { mill, tool, cast, draft }) {
  if (tool && !mill)
    refuse('topopt.process', "a tool's radius is for a milled part (mill): a mould has no tool", {
      field: 'tool',
      got: tool,
    });
  if (draft && !cast)
    refuse(
      'topopt.process',
      `a draft is for a cast or moulded part (cast)${mill ? ": a milled part's walls come out straight down the tool's side" : ''}`,
      { field: 'draft', got: draft },
    );
  if (!mill && !cast) return null;
  const cells = size.nx * size.ny * (size.nz || 1),
    eps = 1e-6,
    halfRootEps = 0.5 * Math.sqrt(eps);
  if (cast)
    return typeof cast === 'string'
      ? drawFilter(size, cast, undefined, { draft })
      : drawFilter(size, cast.draw, cast.parting, { draft });
  const sides = [mill].flat();
  if (!sides.length)
    refuse('topopt.process', "mill: give the side or sides the tool comes from, '+z' or ['+z', '-x']", {
      field: 'mill',
      got: mill,
    });
  const twice = sides.find((s, i) => sides.indexOf(s) !== i);
  if (twice) refuse('topopt.process', `mill: the side ${twice} is given twice`, { field: 'mill', got: twice });
  // (a plate, 2D, cut through from +z or -z: every cell is a column through it, so no undercuts, only the tool's size)
  const through = (s) => (!size.nz || size.nz === 1 ? /^[+-]z$/.test(s) : false);
  if (sides.some(through) && !tool)
    refuse(
      'topopt.process',
      "a plate cut through from +z or -z has no undercuts to keep out: give the tool's radius (tool), the one thing that limits its profile",
      { field: 'tool', got: tool },
    );
  const paths = sides.map((s) => ({
    draw: through(s) ? null : drawFilter(size, s),
    tool: tool ? toolFilter(size, s, tool) : null,
    a: new Float64Array(cells),
    b: new Float64Array(cells),
  }));
  if (paths.length === 1 && !tool) return paths[0].draw;
  // Each side's leavings, and the running smooth minimum's slopes (k: the minimum so far, against side k's)
  const slopeRun = paths.map(() => new Float64Array(cells)),
    slopeSide = paths.map(() => new Float64Array(cells)),
    g1 = new Float64Array(cells),
    g2 = new Float64Array(cells);
  const run = new Float64Array(cells),
    add = new Float64Array(cells);
  const one = (p, x) => {
    if (p.draw) p.draw.apply(x, p.a);
    else p.a.set(x);
    if (p.tool) p.tool.apply(p.a, p.b);
    else p.b.set(p.a);
    return p.b;
  };
  const oneBack = (p, g, out) => {
    if (p.tool) p.tool.adjoint(g, g1);
    else g1.set(g);
    if (p.draw) p.draw.adjoint(g1, out);
    else out.set(g1);
    return out;
  };
  return {
    sides,
    apply(x, out) {
      out.set(one(paths[0], x));
      for (let k = 1; k < paths.length; k++) {
        const b = one(paths[k], x),
          sr = slopeRun[k],
          ss = slopeSide[k];
        for (let e = 0; e < cells; e++) {
          const d = out[e] - b[e],
            root = Math.sqrt(d * d + eps);
          let s = 0.5 * (out[e] + b[e] - root) + halfRootEps;
          sr[e] = 0.5 * (1 - d / root);
          ss[e] = 0.5 * (1 + d / root);
          if (s <= 0) {
            s = 0;
            sr[e] = ss[e] = 0;
          }
          out[e] = s;
        }
      }
      return out;
    },
    adjoint(g, out) {
      run.set(g);
      out.fill(0);
      for (let k = paths.length - 1; k >= 1; k--) {
        for (let e = 0; e < cells; e++) {
          g2[e] = run[e] * slopeSide[k][e];
          run[e] *= slopeRun[k][e];
        }
        oneBack(paths[k], g2, add);
        for (let e = 0; e < cells; e++) out[e] += add[e];
      }
      oneBack(paths[0], run, add);
      for (let e = 0; e < cells; e++) out[e] += add[e];
      return out;
    },
  };
}

// A draft (degrees) as the whole layers a wall takes to step out a cell: 1 / tan, rounded down, so at least the draft
// asked (0: no draft). Refused by name outside 0 to 45°.
function draftEvery(draft) {
  if (draft == null || draft === 0) return 0;
  if (!(draft > 0 && draft <= 45))
    refuse('topopt.process', `a draft is an angle in degrees, more than 0 and up to 45 (got ${draft})`, {
      field: 'draft',
      got: draft,
    });
  return Math.max(1, Math.floor(1 / Math.tan((draft * Math.PI) / 180) + 1e-9));
}
