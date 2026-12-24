// The messages between a page and a rulecad worker (issue #510), written once: printcheck, fit, fea and topopt each
// ship a copy as worker-protocol.mjs beside their worker.mjs, so that no package depends on another for it (as the
// kit's one Finding type is copied). The source is scripts/worker-protocol.mjs; test/worker-entries.test.mjs fails
// when a copy differs from it. It imports nothing, so it runs anywhere.
//
// The page asks: { id, call, args }. The worker answers with { id, progress } as often as the call reports progress,
// then { id, result } or { id, error }. A worker answers its calls one at a time, in the order they were asked.
// Results are copied back, never handed over: a package may keep a typed array it returned (a cache), and one handed
// over would be emptied in the worker.

/**
 * What runs a worker's module, as a page's Worker does: it takes messages and can be stopped.
 * @typedef {{ postMessage: (message: unknown, transfer?: any[]) => void, terminate: () => void,
 *   onmessage: ((event: { data: any }) => void) | null, onerror: ((event: any) => void) | null,
 *   onmessageerror?: ((event: any) => void) | null }} WorkerLike
 */

/**
 * The page's side of a worker: each call a promise, and the worker stopped when asked.
 * @typedef {object} Connection
 * @property {(call: string, args: unknown[], o?: { onProgress?: (progress: any) => void, transfer?: any[] }) => Promise<any>} call
 *   asks the worker for a call by name, its arguments copied to it (those in transfer handed over: give only arrays
 *   made for the call); onProgress hears each progress report the call makes before it ends
 * @property {() => void} cancel stops the worker at once: every call still waiting fails with code 'worker.cancelled'.
 *   The next call starts a new worker
 * @property {() => void} close the same, once the page has no more calls for it
 */

/** An error from a worker, or about one, carrying a code for programs: every error this module makes is made here. */
const failure = (/** @type {string} */ message, /** @type {unknown} */ code) =>
  Object.assign(Error(message), code === undefined ? {} : { code }); // (Error() called plainly makes the same Error)

/**
 * A worker for a module, as a page starts one. A module on another site (a CDN) is started through a module of the
 * page's own that imports it, since a browser starts a worker only from its own site.
 * @param {string | URL} url the worker's module
 * @param {string} name the worker's name, for the browser's tools and the messages
 * @returns {WorkerLike}
 */
export function startWorker(url, name) {
  const Start = /** @type {any} */ (globalThis).Worker;
  if (typeof Start !== 'function')
    throw failure(
      `${name} needs Web Workers, which a browser has (as Deno and Bun do) and Node does not: in Node, import the package itself and call it there`,
      'worker.none',
    );
  const href = String(url),
    here = /** @type {any} */ (globalThis).location?.origin;
  if (!here || here === 'null' || new URL(href, here).origin === here) return new Start(href, { type: 'module', name });
  const shim = URL.createObjectURL(new Blob([`import ${JSON.stringify(href)};`], { type: 'text/javascript' }));
  const worker = new Start(shim, { type: 'module', name }),
    stop = worker.terminate.bind(worker);
  worker.terminate = () => {
    stop();
    URL.revokeObjectURL(shim);
  };
  return worker;
}

/**
 * The page's side of a worker, started when the first call is asked.
 * @param {string | URL} url the worker's module (the package's dist/worker.mjs)
 * @param {{ name: string, start?: (url: string | URL, name: string) => WorkerLike }} o name: the worker's, for its
 *   messages ('printcheck'); start: what starts it (startWorker; a test gives its own)
 * @returns {Connection}
 */
export function connect(url, { name, start = startWorker }) {
  /** @type {WorkerLike | null} */
  let worker = null,
    next = 0;
  /** @type {Map<number, { resolve: (v: any) => void, reject: (e: any) => void, onProgress?: (p: any) => void }>} */
  const waiting = new Map();
  const stop = (/** @type {Error} */ why) => {
    worker?.terminate();
    worker = null;
    for (const w of waiting.values()) w.reject(why);
    waiting.clear();
  };
  const open = () => {
    if (worker) return worker;
    const w = start(url, name);
    w.onmessage = ({ data }) => {
      const asked = waiting.get(data?.id);
      if (!asked) return;
      if ('progress' in data) return asked.onProgress?.(data.progress);
      waiting.delete(data.id);
      if ('error' in data) asked.reject(errorFrom(data.error));
      else asked.resolve(data.result);
    };
    // (a worker whose module did not load, or that threw outside a call: nothing it was asked will be answered)
    w.onerror = (e) => {
      e?.preventDefault?.();
      stop(
        failure(
          `the ${name} worker stopped${e?.message ? `: ${e.message}` : ', or its module did not load'} (${String(url)})`,
          'worker.failed',
        ),
      );
    };
    w.onmessageerror = () =>
      stop(failure(`the ${name} worker's answer could not be read on the page`, 'worker.failed'));
    worker = w;
    return w;
  };
  return {
    call(call, args, { onProgress, transfer = [] } = {}) {
      return new Promise((resolve, reject) => {
        const id = ++next;
        waiting.set(id, { resolve, reject, onProgress });
        try {
          open().postMessage({ id, call, args }, transfer);
        } catch (e) {
          // (an argument a worker cannot be given: a function, say)
          waiting.delete(id);
          // (a DOMException's code is a number, the kit's a word: only the kit's errors are handed on as they are)
          reject(
            typeof (/** @type {any} */ (e)?.code) === 'string'
              ? e
              : failure(
                  `${call}: what was given cannot be sent to the ${name} worker (${/** @type {any} */ (e)?.message || e}): give plain values, arrays and objects, without functions`,
                  'worker.input',
                ),
          );
        }
      });
    },
    cancel: () => stop(failure(`cancelled: the ${name} worker was stopped before it answered`, 'worker.cancelled')),
    close: () => stop(failure(`closed: the ${name} worker was closed before it answered`, 'worker.cancelled')),
  };
}

/** An error as a worker sends it: its words, its name and what it carries for programs (a value that can be sent). */
function errorOf(/** @type {any} */ e) {
  const out = { name: e?.name ?? 'Error', message: e?.message ?? String(e) };
  if (e && typeof e === 'object')
    for (const [k, v] of Object.entries(e)) {
      try {
        out[k] = structuredClone(v);
      } catch {
        // (a value that cannot be sent, a function, say, is left out)
      }
    }
  return out;
}

/** The error a worker sent, made again on the page, its code and what else it carried kept. */
function errorFrom(/** @type {any} */ sent) {
  return Object.assign(failure(sent?.message ?? String(sent), sent?.code), sent);
}

/**
 * The worker's side: answers each call it is asked by name, one at a time.
 * @param {Record<string, (args: any[], progress: (p: unknown) => void) => unknown>} calls each call by name: given
 *   its arguments and a function to report progress with, it gives the result
 * @param {{ postMessage: (message: unknown) => void, onmessage: ((event: { data: any }) => void) | null }} [scope]
 *   where messages come and go: the worker's own global scope
 * @returns {void}
 */
export function serve(calls, scope = /** @type {any} */ (globalThis)) {
  let queue = Promise.resolve();
  scope.onmessage = ({ data }) => {
    queue = queue.then(() => answer(data));
  };
  const answer = async (/** @type {any} */ data) => {
    const { id, call, args } = data ?? {};
    const send = (/** @type {object} */ m) => scope.postMessage({ id, ...m });
    try {
      if (typeof call !== 'string' || !Object.hasOwn(calls, call))
        throw failure(
          `this worker has no call named ${JSON.stringify(call)}: it answers ${Object.keys(calls).join(', ')}`,
          'worker.call',
        );
      const result = await calls[call](Array.isArray(args) ? args : [], (progress) => send({ progress }));
      try {
        send({ result });
      } catch (e) {
        throw failure(
          `${call}'s result could not be sent back from the worker (${/** @type {any} */ (e)?.message || e})`,
          'worker.result',
        );
      }
    } catch (e) {
      send({ error: errorOf(e) });
    }
  };
}

/** Whether a value is a list of faces, each three or more corners of three numbers. */
const plainFaces = (/** @type {unknown} */ faces) =>
  Array.isArray(faces) &&
  faces.every(
    (f) =>
      Array.isArray(f) &&
      f.length >= 3 &&
      f.every((p) => Array.isArray(p) && p.length === 3 && p.every((c) => typeof c === 'number')),
  );

/**
 * A model's faces as packFaces sends them: packed, one typed array of each face's number of corners and then x, y, z
 * of each; triangles, a copy of a typed array of triangles (nine numbers each); or faces, what was given, as it was.
 * @typedef {{ packed: Float64Array } | { triangles: Float32Array | Float64Array } | { faces: unknown }} Packed
 */

/**
 * A model's faces packed into one typed array, to hand to a worker rather than copy corner by corner: each face its
 * number of corners, then x, y, z of each. Triangles given as a typed array (x, y, z of each corner, nine numbers a
 * triangle, as an STL reader gives them) go as a copy of that array, at its own precision. Anything else (faces with a
 * corner that is not three numbers) comes back as it was given, to be copied, so that the worker refuses it as the
 * package does.
 * @param {unknown} faces Face[], or a Float32Array or Float64Array of triangles
 * @returns {Packed}
 */
export function packFaces(faces) {
  // (triangles as a typed array go as they are, in a copy of their own: an STL's Float32Array stays at half the size)
  if (faces instanceof Float32Array || faces instanceof Float64Array)
    return faces.length % 9 ? { faces: Array.from(faces) } : { triangles: faces.slice() };
  if (!plainFaces(faces)) return { faces };
  const list = /** @type {number[][][]} */ (faces);
  let size = 0;
  for (const f of list) size += 1 + 3 * f.length;
  const packed = new Float64Array(size);
  let at = 0;
  for (const f of list) {
    packed[at++] = f.length;
    for (const p of f) {
      packed[at++] = p[0];
      packed[at++] = p[1];
      packed[at++] = p[2];
    }
  }
  return { packed };
}

/**
 * The faces packFaces packed, as lists of corners again.
 * @param {Packed} sent
 * @returns {number[][][] | unknown} the faces, each a list of [x, y, z] corners (or what was given, when it was not
 *   faces)
 */
export function unpackFaces(sent) {
  if ('triangles' in sent) {
    const t = sent.triangles,
      out = [];
    for (let i = 0; i < t.length; i += 9)
      out.push([
        [t[i], t[i + 1], t[i + 2]],
        [t[i + 3], t[i + 4], t[i + 5]],
        [t[i + 6], t[i + 7], t[i + 8]],
      ]);
    return out;
  }
  if (!('packed' in sent)) return sent.faces;
  const p = sent.packed,
    out = [];
  for (let at = 0; at < p.length;) {
    const n = p[at++],
      face = [];
    for (let k = 0; k < n; k++, at += 3) face.push([p[at], p[at + 1], p[at + 2]]);
    out.push(face);
  }
  return out;
}

/**
 * The arrays packFaces made, to hand over to the worker.
 * @param {...Packed} sent
 * @returns {ArrayBuffer[]}
 */
export const handOver = (...sent) =>
  sent.flatMap((s) =>
    'packed' in s
      ? [/** @type {ArrayBuffer} */ (s.packed.buffer)]
      : 'triangles' in s
        ? [/** @type {ArrayBuffer} */ (s.triangles.buffer)]
        : [],
  );
