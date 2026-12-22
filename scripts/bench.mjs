#!/usr/bin/env node
// Time budgets, kept out of the tests. A test that fails when the machine is busy fails for the wrong reason:
// printcheck's 80 mm cube took 29 s of a 20 s budget under the coverage run, and a ratio of two timings on a shared
// runner is no better (issue #453). So the tests count the work done instead (layers measured, edges and cells and corners looked at, a
// refusal's message), and the times live here, to run by hand on a quiet machine before and after a change that could
// make one of these slow:
//   node scripts/bench.mjs                each benchmark, its time and its budget; exits 1 when one is over
//   node scripts/bench.mjs --only cube    the benchmarks whose names hold "cube"
// Each runs three times and its quickest time is the one judged. The budgets are those the tests used to hold, a few
// times what each takes on a laptop of 2026, so a time near one is worth a look even when it passes.
import { performance } from 'node:perf_hooks';
import { pathToFileURL, fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { check, islands, seams } from '@rulecad/printcheck';
import { block } from '../test/block.mjs';
import { deflateRawSync } from 'node:zlib';
import { fromSTL, fromTriangles, mesh, decode } from '@rulecad/model-link';

// A cube as six squares, side s mm, on the bed
const cube = (s) => {
  const v = [
    [0, 0, 0],
    [s, 0, 0],
    [s, s, 0],
    [0, s, 0],
    [0, 0, s],
    [s, 0, s],
    [s, s, s],
    [0, s, s],
  ];
  return [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
  ].map((face) => face.map((i) => v[i]));
};

// A closed sphere of about n triangles (as packages/model-link/test/large-models.test.mjs makes it)
const sphere = (n) => {
  const seg = Math.round(Math.sqrt(n / 2)),
    R = 40,
    tris = [];
  const P = (i, j) => {
    const th = (Math.PI * i) / seg,
      ph = (2 * Math.PI * j) / seg;
    return [R * Math.sin(th) * Math.cos(ph), R * Math.sin(th) * Math.sin(ph), R + R * Math.cos(th)];
  };
  for (let i = 0; i < seg; i++)
    for (let j = 0; j < seg; j++) {
      const a = P(i, j),
        b = P(i + 1, j),
        c = P(i + 1, j + 1),
        d = P(i, j + 1);
      if (i > 0) tris.push([d, b, a]);
      if (i < seg - 1) tris.push([d, c, b]);
    }
  return tris;
};

// A binary STL of n separate triangles in rows, side `size` mm, `gap` mm apart (a soup)
const binarySTL = (n, size, gap) => {
  const buf = new ArrayBuffer(84 + 50 * n),
    dv = new DataView(buf);
  dv.setUint32(80, n, true);
  for (let i = 0, o = 84; i < n; i++, o += 50) {
    const x = (i % 1000) * gap,
      y = Math.floor(i / 1000) * gap;
    [x, y, 0, x + size, y, 0, x, y + size, 0].forEach((c, k) => dv.setFloat32(o + 12 + 4 * k, c, true));
  }
  return new Uint8Array(buf);
};

// The quickest of three runs, in milliseconds
async function quickest(f) {
  let low = Infinity;
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    await f();
    low = Math.min(low, performance.now() - t0);
  }
  return low;
}

// A link token packed without encode()'s checks (as packages/model-link/test/token.mjs packs one): a link too big to
// make
const token = (model) => `1.${deflateRawSync(Buffer.from(JSON.stringify(model))).toString('base64url')}`;

/**
 * Each benchmark: its name, what it times, and its budget, in milliseconds or as a ratio to another time.
 * @type {{ name: string, run: () => Promise<{ ms: number, budget: number, said: string }> }[]}
 */
export const BENCHMARKS = [
  {
    name: 'printcheck: an 80 mm cube checked at 0.2 mm layers',
    // (it took a minute when every layer was measured; packages/printcheck/test.mjs counts the layers measured)
    run: async () => {
      const ms = await quickest(() => check(cube(80), { bed: 256, overhang: 45, layer: 0.2 }));
      return { ms, budget: 20000, said: `${ms.toFixed(0)} ms (budget 20,000 ms)` };
    },
  },
  {
    name: 'printcheck: a 200 mm cube sliced against a 199 mm one',
    // (six to nine times as long when its pixel rows fell on its layers;
    // packages/printcheck/test/repeated-layers.test.mjs counts the layers measured)
    run: async () => {
      const a = await quickest(() => islands(cube(199), { layer: 0.2, overhang: 45 })),
        b = await quickest(() => islands(cube(200), { layer: 0.2, overhang: 45 }));
      return { ms: b, budget: 3 * a + 1000, said: `${b.toFixed(0)} ms against ${a.toFixed(0)} ms (budget 3 × + 1 s)` };
    },
  },
  {
    name: 'printcheck: seams() on a 40,000-triangle block with 1,224 open edges',
    // (three minutes when each open edge was measured against every edge and triangle;
    // packages/printcheck/test/seams-speed.test.mjs counts what each is measured against)
    run: async () => {
      const tris = block(100).filter((_, i) => i % 100);
      const ms = await quickest(() => seams(tris));
      return { ms, budget: 2000, said: `${ms.toFixed(0)} ms (budget 2,000 ms)` };
    },
  },
  {
    name: 'printcheck: seams() on a 40,000-triangle block full of T-junctions',
    run: async () => {
      const mid = (a, b) => [0, 1, 2].map((k) => (a[k] + b[k]) / 2),
        tris = block(100).flatMap((t, i) =>
          i % 20
            ? [t]
            : [
                [t[0], mid(t[0], t[1]), t[2]],
                [mid(t[0], t[1]), t[1], t[2]],
              ],
        );
      const ms = await quickest(() => seams(tris));
      return { ms, budget: 2000, said: `${ms.toFixed(0)} ms (budget 2,000 ms)` };
    },
  },
  {
    name: 'model-link: a link of 400 copies of a 2,000-triangle shape refused',
    // (packages/model-link/test.mjs tells the count's refusal by its message)
    run: async () => {
      const p = [],
        t = [];
      for (let i = 0; i < 2000; i++) {
        p.push(i, 0, 0, i, 1, 0, i, 0, 1);
        t.push(3 * i, 3 * i + 1, 3 * i + 2);
      }
      const many = token({
        title: 'many',
        shapes: [{ q: 1, p, t, label: 'big', role: 'part' }],
        place: Array.from({ length: 400 }, (_, n) => [0, 1, 0, 0, n, 0, 1, 0, 0, 0, 0, 1, 0]),
      });
      const ms = await quickest(async () => {
        try {
          await decode(many);
        } catch (e) {
          if (!/its copies hold more than/.test(e.message)) throw e;
          return;
        }
        throw new Error('the link was not refused');
      });
      return { ms, budget: 2000, said: `${ms.toFixed(0)} ms (budget 2,000 ms)` };
    },
  },
  {
    name: 'model-link: a closed 80,000-triangle part mended against its corners merged',
    // (mesh() took ten times as long when its merge looked cells up as text;
    // packages/model-link/test/large-models.test.mjs counts the work)
    run: async () => {
      const tris = sphere(80000);
      const merge = await quickest(() => fromTriangles(tris)),
        mended = await quickest(() => mesh(tris));
      return {
        ms: mended,
        budget: 8 * merge,
        said: `${mended.toFixed(0)} ms against ${merge.toFixed(0)} ms for the merge (budget 8 ×)`,
      };
    },
  },
  {
    name: 'cad: the showcase twist checked in a fresh copy of the examples, from its shipped results',
    // (it optimised for over half an hour before the results shipped, issue #520;
    // packages/cad/test/showcase-cached.test.mjs stops it if it optimises)
    run: async () => {
      const root = fileURLToPath(new URL('..', import.meta.url)),
        bench = path.join(root, 'examples', 'bench');
      const ms = await quickest(() => {
        const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-bench-'));
        try {
          fs.writeFileSync(path.join(ws, 'package.json'), JSON.stringify({ type: 'module' }));
          fs.symlinkSync(path.join(root, 'node_modules'), path.join(ws, 'node_modules'), 'junction');
          fs.copyFileSync(path.join(bench, 'cad.config.json'), path.join(ws, 'cad.config.json'));
          fs.cpSync(path.join(bench, 'projects', 'showcase'), path.join(ws, 'projects', 'showcase'), {
            recursive: true,
          });
          const r = spawnSync(
            process.execPath,
            [path.join(root, 'packages/cad/bin/cad.mjs'), 'check', 'showcase/twist'],
            {
              cwd: ws,
              encoding: 'utf8',
              env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') },
              timeout: 600_000,
              killSignal: 'SIGKILL',
            },
          );
          if (r.status !== 0 || /optimising/.test(r.stderr))
            throw new Error(`the check did not build from the shipped results:\n${r.stdout}${r.stderr}`);
        } finally {
          fs.unlinkSync(path.join(ws, 'node_modules')); // (the link first, by itself: the kit's own packages stay)
          fs.rmSync(ws, { recursive: true, force: true });
        }
      });
      return { ms, budget: 30000, said: `${ms.toFixed(0)} ms (budget 30,000 ms)` };
    },
  },
  {
    name: 'model-link: a soup of 30,000 separate triangles mended',
    // (2.4 s here and 6 s elsewhere before the merge looked corners up by number)
    run: async () => {
      const tris = fromSTL(binarySTL(30000, 1, 2));
      const ms = await quickest(() => mesh(tris));
      return { ms, budget: 3000, said: `${ms.toFixed(0)} ms (budget 3,000 ms)` };
    },
  },
];

async function main(argv) {
  const i = argv.indexOf('--only'),
    only = i >= 0 ? argv[i + 1] : null;
  if (i >= 0 && !only) throw new Error('--only needs a word from a benchmark name: node scripts/bench.mjs --only cube');
  const chosen = BENCHMARKS.filter((b) => !only || b.name.includes(only));
  if (!chosen.length) throw new Error(`no benchmark's name holds "${only}"`);
  let over = 0;
  for (const b of chosen) {
    const r = await b.run(),
      ok = r.ms <= r.budget;
    if (!ok) over++;
    console.log(`${ok ? 'within' : 'OVER  '}  ${b.name}: ${r.said}`);
  }
  if (over) {
    console.log(`${over} over budget: run again on a quiet machine; if it is still over, a change has made it slower`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exitCode = 2;
  });
