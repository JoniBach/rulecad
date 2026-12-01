// What the sandbox's runner (sandbox-run.mjs) shuts before the design loads, on top of the import hook
// (sandbox-hooks.mjs): the ways to Node's own modules, to the network and to files that don't go through an import.
// The hook keeps every import and require() to the design's own files and the allowed packages, and refuses a
// CommonJS file of the project outright; what is here holds whatever way the design finds round it.
// - The CommonJS loader (Module._load, which require(), module.require, createRequire and the loader's own functions
//   all go through) refuses Node's own modules to the design's code: to any call that comes from a file of its
//   project, or from no file at all, by the call's own stack (no parent module it names is believed). No hook can be
//   added past the sandbox's (module.register, module.registerHooks).
// - process loses its own ways to Node's modules and internals (getBuiltinModule, binding, dlopen), to other
//   processes (kill, execve), and to files (loadEnvFile); and process.exit, the runner's, ends the process.
// - A pipe's stream (process.stdout, stderr, stdin) is a socket, and a socket's class connects anywhere (before Node
//   25, whose permission model shuts the network: no --allow-net). So the runner reads and writes its file
//   descriptors itself, and process.stdout, stderr and stdin and the console are plain streams that pass on what is
//   written. (Node 22.13 to 22.14 makes process.stdout itself for its hooks' worker, before the runner starts: the
//   design is given the plain one all the same.)
// test/sandbox-loader.test.mjs tries each of these, and the other ways round, on the Node it runs on.
import Module, { isBuiltin } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Writable } from 'node:stream';
import { Console } from 'node:console';

const deny = (what, why) => Object.assign(new Error(`designs can't ${what}: ${why}`), { code: 'design.sandbox' });

const shut = (o, k, value) => Object.defineProperty(o, k, { value, writable: false, configurable: false });

// The code that asks the CommonJS loader for a module: the first frame of the call's stack that is none of Node's own
// (node:…), by its file: URL, or null where it has none (code made by eval or new Function, or a call from no code
// at all: a callback queued straight onto the loader). Read with this module's own way of reading a stack, which
// Error.prepareStackTrace and Error itself are fixed to (lockStacks), so the code asking can't dress it up.
let reading = false;
const asker = () => {
  const limit = Error.stackTraceLimit;
  reading = true;
  try {
    Error.stackTraceLimit = 64;
    const frames = /** @type {any} */ (new Error().stack);
    if (!Array.isArray(frames)) return null;
    for (const f of frames.slice(2)) {
      // (past asker itself and the loader's lock that called it)
      const file = f.getFileName?.();
      if (typeof file === 'string' && file.startsWith('node:')) continue;
      if (f.isEval?.() || typeof file !== 'string') return null;
      if (file.startsWith('file:')) return file;
      return path.isAbsolute(file) ? pathToFileURL(file).href : null;
    }
    return null;
  } catch {
    return null;
  } finally {
    reading = false;
    try {
      Error.stackTraceLimit = limit;
    } catch {
      /* as it was */
    }
  }
};
// Error.prepareStackTrace as anyone may set it, but while asker reads a stack, when it is asker's; and Error itself,
// which Node reads prepareStackTrace from, kept as it is
function lockStacks() {
  let theirs = Error.prepareStackTrace;
  const ours = (e, frames) => frames;
  Object.defineProperty(Error, 'prepareStackTrace', {
    get: () => (reading ? ours : theirs),
    set: (f) => {
      theirs = f;
    },
    configurable: false,
  });
  shut(globalThis, 'Error', Error);
}

/**
 * Shut the CommonJS loader to Node's own modules for the design's code, and take away the ways to add an import hook.
 * The tool's packages still load what they need as they run (Manifold's loader asks for fs and path each time a
 * lamina makes one): a module of Node's is given only where the code asking is a file outside the design's project,
 * and never to code with no file (eval, new Function, a callback queued onto the loader itself).
 * @param {string} project the design's project, a file: URL ending in a slash
 */
export function shutLoader(project) {
  lockStacks();
  const load = Module._load;
  shut(Module, '_load', function _load(request, ...rest) {
    if (typeof request !== 'string') throw deny('load that', 'a module is named by its name');
    if (isBuiltin(request)) {
      const from = asker();
      if (!from || !project || from.startsWith(project))
        throw deny(
          `load "${request}"`,
          "a design only makes shapes, and Node's own modules (files, network, programs) are not for it",
        );
    }
    return load.call(this, request, ...rest);
  });
  for (const k of ['register', 'registerHooks', 'runMain', '_preloadModules', 'enableCompileCache'])
    if (k in Module) shut(Module, k, undefined);
}

/** Take away what process itself offers past the import hook: Node's modules and internals, programs, files. */
export function shutProcess() {
  for (const k of [
    'getBuiltinModule',
    'binding',
    '_linkedBinding',
    'dlopen',
    'kill',
    '_kill',
    'execve',
    'loadEnvFile',
    'openStdin',
    '_getActiveHandles',
    '_getActiveRequests',
    '_debugProcess',
    '_startProfilerIdleNotifier',
  ]) {
    if (k in process) shut(process, k, undefined);
  }
  // and process.exit ends the process however the design changes process: it calls reallyExit, kept as it is
  shut(process, 'reallyExit', process.reallyExit);
}

// A wait of a millisecond, where a write would block for long (a pipe Node has made non-blocking: older Node makes
// process.stdout and stderr sockets for its hooks' worker before the runner starts)
const pause = new Int32Array(new SharedArrayBuffer(4));
/**
 * Write all of data to a file descriptor (1, stdout; 2, stderr) directly, through no stream: what the runner sends.
 * @param {number} fd @param {string | Uint8Array} data
 */
export function writeAll(fd, data) {
  const b = typeof data === 'string' ? Buffer.from(data) : data;
  for (let n = 0, tries = 0; n < b.length;) {
    try {
      n += fs.writeSync(fd, b, n);
      tries = 0;
    } catch (e) {
      if (e.code !== 'EAGAIN') throw e;
      if (++tries > 1000) Atomics.wait(pause, 0, 0, 1); // (the pipe is full: try again at once, then wait a little)
    }
  }
}

/**
 * Put plain streams in the place of process.stdout, stderr and stdin and the console, before anything has asked for
 * the real ones: a pipe's stream is a socket, whose class connects anywhere, so the runner never makes them, and
 * writes to its file descriptors itself (writeAll). What a design writes to stdout or stderr goes on to the same.
 */
export function shutStreams() {
  const passOn = (fd) =>
    new Writable({
      write(chunk, encoding, done) {
        try {
          writeAll(fd, typeof chunk === 'string' ? Buffer.from(chunk, encoding) : chunk);
          done();
        } catch (e) {
          done(e);
        }
      },
    });
  const out = passOn(1),
    err = passOn(2),
    none = new Writable({ write: (c, e, done) => done() }); // (stdin: read already, nothing more comes)
  for (const [k, s] of [
    ['stdout', out],
    ['stderr', err],
    ['stdin', none],
  ])
    Object.defineProperty(process, k, { get: () => s, enumerable: true, configurable: false });
  // what a design prints goes to stderr: stdout carries the reply
  Object.defineProperty(globalThis, 'console', {
    value: new Console({ stdout: err, stderr: err }),
    writable: true,
    configurable: true,
  });
}
