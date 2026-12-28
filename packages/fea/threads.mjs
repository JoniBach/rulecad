// The threads backend: the stiffness product and multigrid's smoothing sweep (what the iterative solvers spend their
// time on) shared out over worker threads and the calling thread, each taking a range of the nodes. Node only
// (worker_threads and shared memory); dot products and the rest are the plain JavaScript backend's. Each handoff to
// the workers and back costs tens of microseconds, so it pays only on big grids: backendFor(grid) picks this backend
// or the plain one by size.
//   import { backendFor } from '@rulecad/fea/threads';
//   solve(g, { ..., method: 'mg', backend: backendFor(g) });
import os from 'node:os';
import v8 from 'node:v8';
import vm from 'node:vm';
import { Worker, isMainThread, parentPort, receiveMessageOnPort, workerData } from 'node:worker_threads';
import { jsBackend, pattern, assemble, blockInverses, refuse, said as shown } from './fea.mjs';

// FEA_THREADS: a whole number of worker threads, 1 to 8; anything else is refused by name (2.5 was taken as 2.5)
const asked = process.env.FEA_THREADS;
if (asked != null && asked !== '' && !/^[1-8]$/.test(asked.trim()))
  refuse('fea.threads', `FEA_THREADS is "${asked}": give a whole number of threads from 1 to 8, or leave it unset`, {
    field: 'FEA_THREADS',
    got: asked,
  });
const THREADS = asked ? Number(asked) : Math.max(1, Math.min(8, os.cpus().length - 1));
// The shares a job is split into: one a worker, and one for the calling thread, which works instead of only waiting
const SHARES = THREADS + 1;
// What the workers keep: each operator they are handed (an optimisation step's: one or two, its grid and the coarser
// grids of multigrid with over LOCAL nodes) has large arrays (the bin's: 160 MB), so the workers let go of all but the
// four used last, and past a sixteenth of the machine's memory all but the three used last (as many as one solve hands
// them, so a solve never makes them let go of its own). Before the count, a run kept every step's and swapped itself to
// a crawl.
const KEPT = 4,
  KEPT_SOLVE = 3,
  KEPT_BYTES = os.totalmem() / 16;
// Below this many nodes an operator's products and sweeps are done on the calling thread: handing them to the workers
// costs more than the work. The answers are the same either way (the same sums in the same order).
const LOCAL = 4096;
// A worker that neither finishes nor shows signs of life (it counts each wake-up and each few thousand nodes) for this
// long has stopped: one the system stopped, out of memory say, says nothing, and the wait would be for ever.
const STALL_MS = 10_000,
  STARTING_MS = 60_000; // (one not yet started: a busy machine can take seconds to start a thread)
// The grid size, in cells, from which backendFor picks threads, 3D and 2D (README: how it was measured)
const THREADS_FROM = { 3: 8_000, 2: 50_000 };

// ctl, shared with every worker: [0] the job's generation, [1] the operator id, [2] workers done, [3] registrations
// acknowledged, [4] held by the worker taking V8's gc (one at a time), [5] the job (0 a product, 1 + c a smoothing
// sweep of colour c), [6] the first worker to stop (its index + 1), marked only once its reason is written (or could
// not be), [8 + w] worker w's signs of life
const GEN = 0,
  OP = 1,
  DONE = 2,
  ACK = 3,
  GC_LOCK = 4,
  JOB = 5,
  DEAD = 6,
  BEAT = 8;
const CAUSE_BYTES = 512; // what a stopped worker said, as text: each worker has this much of `cause` to itself

// A thread failing, by name: what happened and what to do
function threadError(w, cause) {
  const e = new Error(
    `worker thread ${w + 1} of ${THREADS} ${cause}, so the solve stopped. Run it again; if it happens again, set ` +
      `FEA_THREADS lower (fewer threads) or solve without threads (the plain JavaScript backend)`,
  );
  e.code = 'fea.thread';
  return e;
}

// A fault made on purpose, for the package's own tests (FEA_THREADS_FAULT): the first pool's first worker exits, throws
// or goes silent at its first job, so the pool after it is sound (exit-slowly: it exits, and takes its time over it)
let faultAsked = process.env.FEA_THREADS_FAULT;
// Operator ids, never reused (a new pool after a failure must not take an old operator's id for another's)
let nextId = 1;
// The pool: made on first use, kept for the process (unref'd, so it doesn't keep the process alive). Each operator
// registers its arrays with every worker under an id; a job then signals the id and waits for every worker's done.
// A worker that stops ends the pool: the job waiting on it throws fea.thread, and the next one makes a new pool.
let pool = null;
function workers() {
  if (pool && !pool.broken) return pool;
  if (pool) pool.end();
  const ctl = new Int32Array(new SharedArrayBuffer(4 * (BEAT + THREADS))),
    cause = new Uint8Array(new SharedArrayBuffer(CAUSE_BYTES * THREADS)),
    list = [];
  const self = {
    broken: false,
    end() {
      self.broken = true;
      if (pool === self) pool = null;
      for (const w of list) w.terminate().catch(() => {});
    },
    holds: (id) => held.has(id),
    register,
    run,
  };
  for (let w = 0; w < THREADS; w++) {
    // (execArgv: none of the process's own, which in a script given with -e include the script, which the worker then
    // ran in place of this module and never answered)
    const worker = new Worker(new URL(import.meta.url), {
      execArgv: [],
      workerData: {
        ctl,
        cause,
        index: w,
        count: SHARES,
        fault: w === 0 ? faultAsked : undefined,
      },
    });
    worker.unref();
    // (only heard when the event loop runs, between solves: a worker gone then makes the next job start a new pool)
    worker.on('error', () => (self.broken = true));
    worker.on('exit', () => (self.broken = true));
    list.push(worker);
  }
  // Wait until ctl[slot] reaches target, watching for a worker that has stopped
  const beats = new Int32Array(THREADS),
    heard = new Float64Array(THREADS);
  function await_(slot, target) {
    const start = performance.now();
    for (let w = 0; w < THREADS; w++) {
      beats[w] = Atomics.load(ctl, BEAT + w);
      heard[w] = start;
    }
    let last = start;
    for (;;) {
      const dead = Atomics.load(ctl, DEAD);
      if (dead) {
        // (its own part of the text, which it wrote before it marked itself stopped)
        const own = cause.slice((dead - 1) * CAUSE_BYTES, dead * CAUSE_BYTES),
          said = new TextDecoder().decode(own).replace(/\0+$/, '');
        self.end();
        throw threadError(dead - 1, said || 'stopped');
      }
      const now = Atomics.load(ctl, slot);
      if (now >= target) return;
      Atomics.wait(ctl, slot, now, 50);
      const t = performance.now();
      // This thread stopped too (the process paused with Ctrl-Z, the machine asleep): the workers' silence then says
      // nothing, so the count starts again
      if (t - last > 1000) heard.fill(t);
      last = t;
      for (let w = 0; w < THREADS; w++) {
        const b = Atomics.load(ctl, BEAT + w);
        if (b !== beats[w]) {
          beats[w] = b;
          heard[w] = t;
        } else if (t - heard[w] > (b ? STALL_MS : STARTING_MS) && Atomics.load(ctl, slot) < target) {
          self.end();
          const said = b
            ? `stopped answering for ${STALL_MS / 1000} s (the system may have stopped it: out of memory?)`
            : `did not start within ${STARTING_MS / 1000} s`;
          throw threadError(w, said);
        }
      }
    }
  }
  // What the workers hold: each operator's id, its arrays' bytes and the arrays, the one used longest ago first. Kept
  // here, so this thread knows before a job whether they hold its operator, and says what to let go of
  const held = new Map();
  let bytes = 0;
  function letGo(id) {
    bytes -= held.get(id).bytes;
    held.delete(id);
  }
  // An operator's arrays handed to every worker under a new id (in place of an old one, which they drop), and those
  // used longest ago let go of
  function register(op, old) {
    const id = nextId++,
      size = Object.values(op).reduce((t, a) => t + (a?.buffer ? a.byteLength : 0), 0),
      drop = [];
    held.set(id, { op, bytes: size });
    bytes += size;
    if (held.has(old)) drop.push(old);
    drop.forEach(letGo);
    while (held.size > KEPT || (held.size > KEPT_SOLVE && bytes > KEPT_BYTES)) {
      const [oldest] = held.keys();
      drop.push(oldest);
      letGo(oldest);
    }
    Atomics.store(ctl, ACK, 0);
    for (const w of list) w.postMessage({ id, drop, ...op });
    // Wake the workers to take the message (a job with no operator), until every one holds the arrays
    while (Atomics.load(ctl, ACK) < THREADS) run(0, 0);
    return id;
  }
  // A job on an operator the workers hold (0: none, only a message to take). This thread does the last share itself:
  // waiting, it left one of the machine's processors idle
  function run(id, job) {
    const mine = held.get(id);
    if (mine) {
      held.delete(id); // (put back last: the one used most lately)
      held.set(id, mine);
    }
    Atomics.store(ctl, DONE, 0);
    Atomics.store(ctl, OP, id);
    Atomics.store(ctl, JOB, job);
    Atomics.add(ctl, GEN, 1);
    Atomics.notify(ctl, GEN);
    if (mine) share(mine.op, job, SHARES - 1, SHARES);
    await_(DONE, THREADS);
  }
  faultAsked = undefined;
  pool = self;
  return self;
}

// The work itself, the same on a worker and on the calling thread. product: y = K x for nodes [from, to).
function product(op, from, to) {
  const { dim, rows, cols, values: v, xs: x, ys: y } = op;
  if (dim === 3) {
    for (let i = from; i < to; i++) {
      let y0 = 0,
        y1 = 0,
        y2 = 0;
      for (let t = rows[i], end = rows[i + 1]; t < end; t++) {
        const j = cols[t] * 3,
          o = t * 9,
          x0 = x[j],
          x1 = x[j + 1],
          x2 = x[j + 2];
        y0 += v[o] * x0 + v[o + 1] * x1 + v[o + 2] * x2;
        y1 += v[o + 3] * x0 + v[o + 4] * x1 + v[o + 5] * x2;
        y2 += v[o + 6] * x0 + v[o + 7] * x1 + v[o + 8] * x2;
      }
      y[3 * i] = y0;
      y[3 * i + 1] = y1;
      y[3 * i + 2] = y2;
    }
  } else {
    for (let i = from; i < to; i++) {
      let y0 = 0,
        y1 = 0;
      for (let t = rows[i], end = rows[i + 1]; t < end; t++) {
        const j = cols[t] * 2,
          o = t * 4,
          x0 = x[j],
          x1 = x[j + 1];
        y0 += v[o] * x0 + v[o + 1] * x1;
        y1 += v[o + 2] * x0 + v[o + 3] * x1;
      }
      y[2 * i] = y0;
      y[2 * i + 1] = y1;
    }
  }
}
// relax: one Gauss-Seidel step for the nodes order[from, to) of one colour, each node's dofs solved together through
// its diagonal block's inverse, with its neighbours' latest values. No two nodes of a colour share a cell, so each
// node's step reads only other colours' values: a colour's nodes can be taken in any order, on any thread, with the
// same result.
function relax(op, from, to) {
  const { dim, rows, cols, values: v, xs: x, rs: r, inv, order } = op;
  if (dim === 3) {
    for (let s = from; s < to; s++) {
      const i = order[s];
      let y0 = 0,
        y1 = 0,
        y2 = 0;
      for (let t = rows[i], end = rows[i + 1]; t < end; t++) {
        const j = cols[t] * 3,
          o = t * 9,
          x0 = x[j],
          x1 = x[j + 1],
          x2 = x[j + 2];
        y0 += v[o] * x0 + v[o + 1] * x1 + v[o + 2] * x2;
        y1 += v[o + 3] * x0 + v[o + 4] * x1 + v[o + 5] * x2;
        y2 += v[o + 6] * x0 + v[o + 7] * x1 + v[o + 8] * x2;
      }
      const k = 3 * i,
        b = 9 * i,
        r0 = r[k] - y0,
        r1 = r[k + 1] - y1,
        r2 = r[k + 2] - y2;
      x[k] += inv[b] * r0 + inv[b + 1] * r1 + inv[b + 2] * r2;
      x[k + 1] += inv[b + 3] * r0 + inv[b + 4] * r1 + inv[b + 5] * r2;
      x[k + 2] += inv[b + 6] * r0 + inv[b + 7] * r1 + inv[b + 8] * r2;
    }
  } else {
    for (let s = from; s < to; s++) {
      const i = order[s];
      let y0 = 0,
        y1 = 0;
      for (let t = rows[i], end = rows[i + 1]; t < end; t++) {
        const j = cols[t] * 2,
          o = t * 4,
          x0 = x[j],
          x1 = x[j + 1];
        y0 += v[o] * x0 + v[o + 1] * x1;
        y1 += v[o + 2] * x0 + v[o + 3] * x1;
      }
      const k = 2 * i,
        b = 4 * i,
        r0 = r[k] - y0,
        r1 = r[k + 1] - y1;
      x[k] += inv[b] * r0 + inv[b + 1] * r1;
      x[k + 1] += inv[b + 2] * r0 + inv[b + 3] * r1;
    }
  }
}
// A job's share of the work, [from, to) of its whole range, taken in chunks with a sign of life after each
const CHUNK = 4096;
function share(op, job, part, parts, beat) {
  const [lo, hi] = job ? [op.starts[job - 1], op.starts[job]] : [0, op.nodes],
    from = lo + Math.floor(((hi - lo) * part) / parts),
    to = lo + Math.floor(((hi - lo) * (part + 1)) / parts);
  for (let a = from; a < to; a += CHUNK) {
    if (job) relax(op, a, Math.min(a + CHUNK, to));
    else product(op, a, Math.min(a + CHUNK, to));
    beat?.();
  }
}

// The nodes by colour: by the parity of each coordinate, 8 colours in 3D, 4 in 2D, so no two nodes of a colour share
// a cell. order lists them colour by colour (each colour's in node order), starts[c] where colour c begins.
const colourings = new WeakMap();
function colours(g) {
  if (colourings.has(g)) return colourings.get(g);
  const { dim, nodes } = g,
    C = dim === 3 ? 8 : 4,
    colour = new Uint8Array(nodes);
  for (let k = 0; k <= (dim === 3 ? g.nz : 0); k++)
    for (let j = 0; j <= g.ny; j++)
      for (let i = 0; i <= g.nx; i++)
        colour[dim === 3 ? g.node(i, j, k) : g.node(i, j)] = (i & 1) | ((j & 1) << 1) | ((k & 1) << 2);
  const starts = new Int32Array(new SharedArrayBuffer(4 * (C + 1))),
    order = new Int32Array(new SharedArrayBuffer(4 * nodes));
  for (let i = 0; i < nodes; i++) starts[colour[i] + 1]++;
  for (let c = 0; c < C; c++) starts[c + 1] += starts[c];
  const at = Int32Array.from(starts);
  for (let i = 0; i < nodes; i++) order[at[colour[i]]++] = i;
  // A symmetric sweep: the colours one way, then back (the last once: its nodes are solved exactly, so a second step
  // right after changes nothing). Taken from the all-odd colour down: of the orders tried, the one whose multigrid
  // iterations came nearest the plain backend's lexicographic sweep (within one, on cantilevers 20 × 10 × 10 to
  // 64 × 32 × 32, even and uneven stiffness; colour 0 first took up to two more)
  const down = Array.from({ length: C }, (_, c) => C - 1 - c),
    sweep = [...down, ...down.slice(0, -1).reverse()];
  const out = { order, starts, sweep };
  colourings.set(g, out);
  return out;
}

// On Node 20 and older the products came out wrong now and then (a few solves in sixty, more with more threads):
// letting go of an operator's shared memory there corrupts work still running on it, and Node 20 is past its end of
// life. There, this backend is plain JavaScript under another name: right, only slower. (Node 22 and later: threads)
const NODE = Number(process.versions.node.split('.')[0]),
  SHARED_OK = NODE >= 22;

export const threadsBackend = !SHARED_OK
  ? { ...jsBackend, name: `js (threads need Node 22; this is Node ${NODE})` }
  : {
      name: `threads (${THREADS})`,
      precision: 64,
      operator(g, ke, cellMatrices) {
        const pat = pattern(g),
          { dim } = g,
          bb = dim * dim,
          n = g.nodes,
          local = n < LOCAL;
        const sharedF64 = (length) => new Float64Array(new SharedArrayBuffer(length * 8));
        const xs = sharedF64(g.dofs),
          ys = sharedF64(g.dofs);
        let values = cellMatrices ? assemble(g, pat, cellMatrices, null, null) : sharedF64(pat.cols.length * bb);
        let assembledFor = cellMatrices ? undefined : {},
          id = null,
          stale = false;
        // For the sweeps, made on the first: r, the blocks' inverses (for these values and fixed dofs), the colours
        let sw = null,
          invFor = null,
          invScale = null;
        const op = () => ({ dim, nodes: n, rows: pat.rows, cols: pat.cols, values, xs, ys, ...sw });
        const ready = (scale) => {
          if (!cellMatrices && assembledFor !== scale) {
            assemble(g, pat, null, ke, scale, values);
            assembledFor = scale;
          }
        };
        // A job: here, for a small grid; else on the workers (registered on first use, and again when they had let go
        // of it: a solve's again() kept past several others)
        const job = (j) => {
          if (local) return share(op(), j, 0, 1);
          const p = workers();
          if (stale || !p.holds(id)) {
            id = p.register(op(), id);
            stale = false;
          }
          p.run(id, j);
        };
        return {
          multiply(scale, x, y) {
            ready(scale);
            xs.set(x);
            job(0);
            y.set(ys);
          },
          diagonal(scale, d) {
            ready(scale);
            const { rows, self } = pat;
            for (let i = 0; i < n; i++) {
              const o = (rows[i] + self[i]) * bb;
              for (let q = 0; q < dim; q++) d[dim * i + q] = values[o + q * dim + q];
            }
          },
          // One symmetric Gauss-Seidel sweep on K x = r, in place, fixed dofs left as they are: the multicolour form
          // of jsBackend's (colour by colour forward, then back), so each colour is shared over the workers.
          // Symmetric, so a multigrid cycle smoothed with it can precondition conjugate gradients.
          smooth(scale, fixed, r, x) {
            ready(scale);
            if (!sw) {
              const { order, starts, sweep } = colours(g);
              sw = { rs: sharedF64(g.dofs), inv: sharedF64(n * bb), order, starts, sweep };
              stale = true; // (handed over again, with these)
            }
            if (invFor !== fixed || invScale !== assembledFor) {
              blockInverses(g, pat, values, fixed, sw.inv); // (in place: the workers see the same memory)
              invFor = fixed;
              invScale = assembledFor;
            }
            sw.rs.set(r);
            xs.set(x);
            for (const c of sw.sweep) job(1 + c);
            x.set(xs);
          },
        };
      },
      dot: jsBackend.dot,
      axpy: jsBackend.axpy,
    };

/**
 * The backend for a grid of this size: the threads backend from 8,000 cells in 3D and 50,000 in 2D, where sharing the
 * work pays for the handoffs and the workers' memory, else plain JavaScript. By size alone, not by the machine's
 * threads, so a grid gets the same answer on every machine (to the last digits: the two smooth in different orders).
 * @param {{ nx: number, ny: number, nz?: number }} size a grid, or its cells along each side (no nz: 2D)
 * @returns {typeof jsBackend}
 */
export function backendFor(size) {
  if (!size || typeof size !== 'object')
    refuse('fea.grid', `backendFor takes a grid, or its cells along each side, { nx, ny, nz } (got ${shown(size)})`, {
      field: 'size',
      got: size,
    });
  const { nx, ny, nz } = size;
  return nx * ny * (nz || 1) >= THREADS_FROM[nz ? 3 : 2] ? threadsBackend : jsBackend;
}

if (!isMainThread && workerData?.ctl) {
  const { ctl, cause, index, count, fault } = workerData,
    ops = new Map();
  const beat = () => Atomics.add(ctl, BEAT + index, 1);
  // Stopping, for whatever reason it can still say: said first, whole, in this worker's own part of the shared text
  // (so two that stop at once never write the same bytes), and only then is the worker marked stopped and the main
  // thread woken to read it. Before, the mark came first, and a main thread that looked between the two read no
  // reason: "worker thread 1 of 3 stopped", its exit code lost. The mark itself never waits on the reason: a worker
  // that cannot write one (no memory left for it, say) is still marked, and reported at once with no reason, as it was
  // when the mark came first.
  let why = '';
  const stopped = (said) => {
    try {
      const text = new Uint8Array(CAUSE_BYTES);
      new TextEncoder().encodeInto(said, text); // (whole characters only: a reason too long is never cut inside one)
      cause.set(text, index * CAUSE_BYTES);
      // (exit-slowly, the fault for a test: a pause between the two, six of the main thread's looks long)
      if (fault === 'exit-slowly') Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
    } finally {
      Atomics.compareExchange(ctl, DEAD, 0, index + 1);
      Atomics.notify(ctl, DONE);
      Atomics.notify(ctl, ACK);
    }
  };
  process.on('exit', (code) => stopped(why || `stopped (exit code ${code})`));
  // A worker hardly makes garbage, so it hardly ever collects it, and the shared memory of the operators it let go of
  // stayed taken (370 MB of a topology optimisation's 600): it collects when it lets one go, with V8's gc. The flag
  // that gives it is the whole process's (a worker can't be started with it), so it is on only while a worker makes the
  // one context it takes gc from: the first time it lets an operator go, a few milliseconds, one worker at a time. (On
  // while the pool started, as it was, any other thread that started meanwhile had gc too)
  const takeGc = () => {
    if (typeof globalThis.gc === 'function') return globalThis.gc; // (the process was given it)
    while (Atomics.compareExchange(ctl, GC_LOCK, 0, 1) !== 0) Atomics.wait(ctl, GC_LOCK, 1);
    try {
      v8.setFlagsFromString('--expose-gc');
      return vm.runInNewContext('gc');
    } finally {
      v8.setFlagsFromString('--no-expose-gc');
      Atomics.store(ctl, GC_LOCK, 0);
      Atomics.notify(ctl, GC_LOCK);
    }
  };
  let gc = null;
  // The operators' arrays come as messages, taken here (synchronously: the worker never returns to its event loop,
  // which before took up to a second to get round to them)
  const take = () => {
    let collect = false;
    for (let m; (m = receiveMessageOnPort(parentPort));) {
      const o = m.message;
      ops.set(o.id, o);
      for (const id of o.drop) ops.delete(id);
      if (o.drop.length) collect = true;
      Atomics.add(ctl, ACK, 1);
    }
    if (collect) {
      gc ??= takeGc();
      gc();
    }
  };
  // Jobs: wait for the generation to change, do this worker's share, say so
  let seen = 0;
  try {
    for (;;) {
      const r = Atomics.wait(ctl, GEN, seen, 1000); // (timed, for a sign of life each second)
      beat();
      if (r === 'timed-out') continue;
      seen = Atomics.load(ctl, GEN);
      const id = Atomics.load(ctl, OP);
      if (!id)
        take(); // woken to take a message
      else {
        if (fault === 'exit' || fault === 'exit-slowly') process.exit(3);
        // eslint-disable-next-line no-restricted-syntax -- a worker's own fault, made for a test: no input is refused
        if (fault === 'throw') throw new Error('a fault made for a test');
        if (fault === 'silent') Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0); // (for ever)
        share(ops.get(id), Atomics.load(ctl, JOB), index, count, beat);
      }
      Atomics.add(ctl, DONE, 1);
      Atomics.notify(ctl, DONE);
    }
  } catch (e) {
    why = `failed: ${e.message}`;
    throw e;
  }
}
