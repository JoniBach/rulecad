// A small case or two for each package's Web Worker (issue #510), shared by test/worker-entries.test.mjs (Node) and
// test/worker.browser.mjs (headless Chrome): run(w) asks the worker, node() asks the package itself, and plain() puts
// either answer in a form to compare (imp imports a package by name, as the place it runs in can) (typed arrays as lists, numbers that are not finite as words), less the fields in
// drop (a run's time). It imports nothing at its top, so that a page can load it: node() imports the package
// when it is called.

/** A box's twelve triangles, from lo to hi (mm), facing out. */
function box(lo, hi) {
  const [x0, y0, z0] = lo,
    [x1, y1, z1] = hi;
  const p = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
  const quads = [
    [0, 2, 3, 1], // bottom, facing down
    [4, 5, 7, 6], // top
    [0, 1, 5, 4], // front (y0)
    [2, 6, 7, 3], // back (y1)
    [0, 4, 6, 2], // left (x0)
    [1, 3, 7, 5], // right (x1)
  ];
  return quads.flatMap(([a, b, c, d]) => [
    [p(a), p(b), p(c)],
    [p(a), p(c), p(d)],
  ]);
}

/** What a call gave, or what it threw (its words and code). */
const caught = async (f) => {
  try {
    return { result: await f() };
  } catch (e) {
    return { error: e?.message ?? String(e), code: e?.code ?? null };
  }
};

/**
 * An answer in a form to compare: typed arrays as lists with their kind, numbers that are not finite as words, and
 * the fields named in drop left out wherever they are.
 * @param {unknown} v @param {string[]} [drop]
 * @returns {unknown}
 */
export function plain(v, drop = []) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : String(v);
  if (ArrayBuffer.isView(v)) return { [v.constructor.name]: Array.from(/** @type {any} */ (v), (x) => plain(x)) };
  if (Array.isArray(v)) return v.map((x) => plain(x, drop));
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.entries(v)
        .filter(([k]) => !drop.includes(k))
        .map(([k, x]) => [k, plain(x, drop)]),
    );
  return v;
}

const PRINTER = { bed: 256, overhang: 45, layer: 0.2 };
const cube = box([0, 0, 0], [10, 10, 10]);
// a ledge: a slab held up on one side only, so the check has more to say than a pass
const ledge = [...box([0, 0, 0], [4, 10, 10]), ...box([4, 0, 8], [14, 10, 10])];

/** A cantilever 10 × 2 cells of 1 mm, held at its left edge and pushed down at its right end. */
async function cantilever(imp) {
  const { grid } = await imp('@rulecad/fea');
  const g = grid({ nx: 10, ny: 2, h: 1 }),
    fixed = new Uint8Array(g.dofs),
    load = new Float64Array(g.dofs);
  for (let j = 0; j <= 2; j++) fixed[2 * g.node(0, j)] = fixed[2 * g.node(0, j) + 1] = 1;
  load[2 * g.node(10, 1) + 1] = -10;
  const o = { density: new Float64Array(20).fill(1), material: { E: 2680, nu: 0.36 }, thickness: 5, fixed };
  return { g, o, load };
}
const FRAME = {
  nodes: { footA: [0, 0, 0], topA: [0, 0, 400], topB: [600, 0, 400], footB: [600, 0, 0] },
  sections: { bar2020: { A: 400, Iy: 13333, Iz: 13333, J: 22500, Asy: 333, Asz: 333, cy: 10, cz: 10 } },
  materials: { aluminium: { E: 69000, nu: 0.33, density: 2.7 } },
  elements: [
    { id: 'legA', a: 'footA', b: 'topA', section: 'bar2020', material: 'aluminium' },
    { id: 'beam', a: 'topA', b: 'topB', section: 'bar2020', material: 'aluminium' },
    { id: 'legB', a: 'footB', b: 'topB', section: 'bar2020', material: 'aluminium' },
  ],
  supports: { footA: 'fixed', footB: 'fixed' },
  loads: [{ node: 'topA', force: [50, 0, 0] }],
};
// The MBB half beam the docs' topopt page runs, small: 12 × 4 cells, its left edge the line of symmetry
function beam(nx = 12, ny = 4) {
  const node = (i, j) => i * (ny + 1) + j,
    dofs = 2 * (nx + 1) * (ny + 1);
  const fixed = new Uint8Array(dofs),
    force = new Float64Array(dofs);
  for (let j = 0; j <= ny; j++) fixed[2 * node(0, j)] = 1;
  fixed[2 * node(nx, 0) + 1] = 1;
  force[2 * node(0, ny) + 1] = -1;
  return {
    grid: { nx, ny, h: 1 },
    passive: new Int8Array(nx * ny),
    fixed,
    loads: [{ name: 'load', force, weight: 1, size: 1 }],
    material: { E: 1, nu: 0.3 },
    thickness: 1,
    volume: 0.5,
    filter: 1.5,
    penal: 3,
    projection: false,
    steps: 30,
  };
}
const steps = (heard) => heard.map((s) => ({ step: s.step, compliance: s.compliance, n: s.density.length }));

/** Each package's cases, by folder name. @type {Record<string, { name: string, run: (w: any, imp: (name: string) => Promise<any>) => Promise<unknown>, node: (imp: (name: string) => Promise<any>) => Promise<unknown>, drop?: string[] }[]>} */
export const workerCases = {
  printcheck: [
    {
      name: 'a cube and a ledge checked, as faces and as a typed array of triangles; a printer without a bed refused',
      run: async (w) => ({
        cube: await caught(() => w.check(cube, PRINTER)),
        ledge: await caught(() => w.check(Float32Array.from(ledge.flat(2)), PRINTER, { slice: false })),
        refused: await caught(() => w.check(cube, { overhang: 45 })),
      }),
      node: async (imp) => {
        const { check } = await imp('@rulecad/printcheck');
        return {
          cube: await caught(() => check(cube, PRINTER)),
          ledge: await caught(() => check(ledge, PRINTER, { slice: false })),
          refused: await caught(() => check(cube, { overhang: 45 })),
        };
      },
    },
  ],
  fit: [
    {
      name: 'two cubes 1 mm apart, and two that overlap',
      run: async (w) => ({
        gap: await w.closest(cube, box([11, 0, 0], [21, 10, 10])),
        at: await w.closestAt(cube, Float64Array.from(box([11, 0, 0], [21, 10, 10]).flat(2)), 5),
        far: await w.closest(cube, box([30, 0, 0], [40, 10, 10])),
        overlap: await w.overlapAt(cube, box([5, 5, 5], [15, 15, 15])),
        refused: await caught(() => w.closestAt(cube, cube, -1)),
      }),
      node: async (imp) => {
        const { closest, closestAt, overlapAt } = await imp('@rulecad/fit');
        return {
          gap: closest(cube, box([11, 0, 0], [21, 10, 10])),
          at: closestAt(cube, box([11, 0, 0], [21, 10, 10]), 5),
          far: closest(cube, box([30, 0, 0], [40, 10, 10])),
          overlap: overlapAt(cube, box([5, 5, 5], [15, 15, 15])),
          refused: await caught(() => closestAt(cube, cube, -1)),
        };
      },
    },
  ],
  fea: [
    {
      name: 'a cantilever analysed (its grid sent as its size), a frame solved, and a grid that is not one refused with its code',
      run: async (w, imp) => {
        const { g, o, load } = await cantilever(imp);
        return {
          analysed: await w.analyse({ ...o, grid: g, loads: [load] }),
          statics: await w.statics(FRAME),
          size: await caught(() => w.analyse({ ...o, grid: { nx: 10, ny: 2, h: 1 }, loads: [load] })),
          refused: await caught(() => w.analyse({ ...o, grid: 'big', loads: [load] })),
        };
      },
      node: async (imp) => {
        const { analyse } = await imp('@rulecad/fea');
        const { statics } = await imp('@rulecad/fea/frame');
        const { g, o, load } = await cantilever(imp);
        return {
          analysed: analyse({ ...o, grid: g, loads: [load] }),
          statics: statics(FRAME),
          size: await caught(() => analyse({ ...o, grid: { nx: 10, ny: 2, h: 1 }, loads: [load] })),
          refused: await caught(() => analyse({ ...o, grid: 'big', loads: [load] })),
        };
      },
    },
  ],
  topopt: [
    {
      name: 'a small MBB beam optimised, each step heard as it was made',
      drop: ['seconds'],
      run: async (w) => {
        const heard = [];
        const r = await w.optimise(beam(), { onStep: (s) => heard.push(s) });
        return { r, steps: steps(heard) };
      },
      node: async (imp) => {
        const { optimise } = await imp('@rulecad/topopt');
        const heard = [];
        const r = optimise(beam(), { onStep: (s) => heard.push({ ...s, density: Float64Array.from(s.density) }) });
        return { r, steps: steps(heard) };
      },
    },
  ],
};
