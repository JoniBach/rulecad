// Helpers shared by cad's tests (packages/cad/test/*.test.mjs). This file is not a test itself: the test command takes
// only *.test.mjs, and packages/cad/package.json's "files" leaves the test folder out of the package. A test file
// imports what it needs from here rather than defining its own workspace(), so every test starts the command one way.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validate, schema } from '../lib/schema.mjs';

// cad's cache key (lib/cache-file.mjs), for every run of the command a test starts and every test that loads cad's own
// modules: the tests' own, in the system's temporary folder, never the user's in ~/.config/rulecad
process.env.CAD_CACHE_KEY ||= path.join(os.tmpdir(), 'rulecad-test-key', 'cache-key');

// How long Chrome may take over one picture in cad's tests, in seconds (lib/preview.mjs): four minutes, where a user's
// is given one. CI's Windows runners are slow at times, and a cad optimise test failed there once for Chrome taking more
// than the minute, with nothing wrong (issue #878). Under PROCESS_LIMIT below, so a Chrome that hangs is still told of as
// that, by cad itself.
process.env.RULECAD_TEST_CHROME_SECONDS ||= '240';

/** The URL of packages/cad/, the folder test.mjs stood in: `new URL('./lib/x.mjs', CAD)`, `new URL('../rules/m3.json', CAD)`. */
export const CAD = new URL('../', import.meta.url).href;
/** The path of the cad command, bin/cad.mjs. */
export const BIN = fileURLToPath(new URL('./bin/cad.mjs', CAD));
/** The repository's node_modules, linked into each workspace: it stands in for npm install @jscad/modeling. */
export const ROOT_MODULES = fileURLToPath(new URL('../../../node_modules', import.meta.url));

/**
 * The option that keeps one of the slowest end-to-end tests out of the pull request run: `test(name, SLOW, fn)`. Those
 * tests run nightly and on release pull requests (.github/workflows/slow-tests.yml), with RULECAD_SLOW_TESTS=1, which
 * also runs them on your own machine (CONTRIBUTING.md, "Tests that run nightly"). scripts/test.mjs --slow finds the
 * files that hold such tests by this name.
 */
export const SLOW = {
  skip: process.env.RULECAD_SLOW_TESTS
    ? false
    : 'one of the slowest tests: it runs nightly and on release pull requests (RULECAD_SLOW_TESTS=1 runs it here)',
};

/**
 * The longest one process a test starts may run, in milliseconds, unless the test gives a limit of its own: past it the
 * process is stopped outright and the test fails, saying which step it was and what the process had printed (runCad,
 * runNode). Before, a process that never ended held its test file until CI cancelled the whole job (issue #798). The
 * slowest tests run ten or more commands in five to nine minutes on CI (December 2026), so eight minutes is several
 * times the longest one command takes; scripts/test.mjs stops a whole file at ten minutes or more. In the nightly run
 * of the slowest tests (RULECAD_SLOW_TESTS) one command checks the bench quadruped whole, which took 4.8 to 80.7
 * minutes on macOS in December 2026 (13.8 and 78.8 on one commit), so there it is 150, which leaves 69 minutes past the
 * slowest seen (scripts/test.mjs, SLOW_LIMIT, says more). RULECAD_TEST_PROCESS_MINUTES sets it.
 */
export const PROCESS_LIMIT =
  (Number(process.env.RULECAD_TEST_PROCESS_MINUTES) || (process.env.RULECAD_SLOW_TESTS ? 150 : 8)) * 60_000;

// The last part of what a process printed, for a failure (its end says the most: where it stopped)
const tail = (text, most = 20_000) =>
  !text
    ? '(nothing)'
    : text.length > most
      ? `(${text.length - most} characters before this left out)\n${text.slice(-most)}`
      : text;

/**
 * A Node script a test runs in a process of its own (node with `args`), which must succeed: what it printed on stdout
 * (what it printed on stderr is passed on). A run past `timeout` ms (PROCESS_LIMIT unless said) is stopped outright;
 * that, or any exit but 0, fails the test naming `step`, with the exit and everything the process printed.
 * @param {string} step what the run is for, as the failure says it
 * @param {string[]} args node's arguments
 * @param {{ cwd?: string, env?: NodeJS.ProcessEnv, timeout?: number, input?: string }} [options] env is the whole
 *   environment, as execFileSync takes it
 * @returns {string}
 */
export function runNode(step, args, { cwd, env, timeout = PROCESS_LIMIT, input } = {}) {
  const r = spawnSync(process.execPath, args, {
    cwd,
    env,
    input,
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    timeout,
    killSignal: 'SIGKILL',
  });
  if (r.status === 0) {
    if (r.stderr) process.stderr.write(r.stderr);
    return r.stdout;
  }
  const how =
    r.error?.code === 'ETIMEDOUT'
      ? `ran for more than ${timeout / 1000} s, so it was stopped: it may hang`
      : r.error
        ? `could not run: ${r.error.message}`
        : r.status == null
          ? `was stopped (${r.signal})`
          : `exited ${r.status}`;
  const command = args.map((a) => (a.length > 200 ? `${a.slice(0, 200)}...` : a)).join(' ');
  return assert.fail(
    `${step}: node ${command}\n(in ${cwd ?? process.cwd()})\n${how}.\n--- what it printed on stdout ---\n${tail(r.stdout)}\n--- on stderr ---\n${tail(r.stderr)}`,
  );
}

// The note cad prints once a run where the network is open to designs (before Node 25), a line of its own on stderr
const NETWORK_NOTE = /^Note: designs are kept off the network on Node \d+ by rulecad alone[^\n]*\n/gm;

/**
 * A run of the cad command in a folder, its exit status kept: the one way cad's tests start the command.
 * `{ status, signal, out, stdout, stderr, notes, json, code }`: out is stdout then stderr; notes is cad's network
 * note, taken out of stderr (a list: once a run before Node 25, else empty); json is stdout read as JSON
 * (undefined when it is not JSON); code is status under its older name. A run that outlasts `timeout` ms is stopped
 * and its status is null (by `killSignal`, SIGTERM unless said); with no `timeout` given, PROCESS_LIMIT holds, and the
 * run is stopped outright (SIGKILL). `env` adds to (or, with a value of undefined, removes
 * from) the environment; `node` is flags for node itself, before the command (`['--import', hooks]`).
 * @param {string} ws the folder to run in
 * @param {string[]} args the command's arguments
 * @param {{ env?: Record<string, string | undefined>, timeout?: number, killSignal?: NodeJS.Signals, input?: string, node?: string[] }} [options]
 */
export function runCad(ws, args, { env = {}, timeout, killSignal, input, node = [] } = {}) {
  const r = spawnSync(process.execPath, [...node, BIN, ...args], {
    cwd: ws,
    encoding: 'utf8',
    env: { ...process.env, ...env },
    timeout: timeout ?? PROCESS_LIMIT,
    killSignal: killSignal ?? (timeout == null ? 'SIGKILL' : 'SIGTERM'),
    input,
    maxBuffer: 1 << 28,
  });
  const stdout = r.stdout ?? '',
    said = r.stderr ?? '';
  // cad's one note a run before Node 25 (sandbox.mjs networkWarning) is kept apart, so that what a test reads of
  // stderr is the same on every Node; test/sandbox-docs.test.mjs reads it there
  const notes = said.match(NETWORK_NOTE) ?? [],
    stderr = said.replace(NETWORK_NOTE, '');
  const result = {
    status: r.status,
    signal: r.signal,
    out: `${stdout}${stderr}`,
    stdout,
    stderr,
    notes,
    code: r.status,
    args,
    ws,
    timeout: timeout ?? PROCESS_LIMIT,
    timedOut: r.error?.code === 'ETIMEDOUT',
  };
  let json;
  Object.defineProperty(result, 'json', {
    enumerable: false,
    get: () => {
      if (json === undefined) {
        try {
          json = JSON.parse(stdout);
        } catch {
          json = null;
        }
      }
      return json ?? undefined;
    },
  });
  audit(result);
  return result;
}

/**
 * The cad command started in a folder and left running, for a test that stops it from outside (a kill, as a closed
 * terminal or a stopped CI job would): its ChildProcess, what it prints not kept. The test ends it.
 * @param {string} ws the folder to run in
 * @param {string[]} args the command's arguments
 * @param {{ env?: Record<string, string | undefined>, node?: string[] }} [options]
 */
export function startCad(ws, args, { env = {}, node = [] } = {}) {
  return spawn(process.execPath, [...node, BIN, ...args], {
    cwd: ws,
    env: { ...process.env, ...env },
    stdio: 'ignore',
  });
}

// CAD_TEST_AUDIT=<file>: every run that does not exit 0 is noted in the file (a line of JSON: the test line that
// started it, the command, its status, its failing findings or refusal), and a run that should succeed gives its output
// rather than failing its test, so that one pass of the suite lists every run that fails
const AUDIT = process.env.CAD_TEST_AUDIT;
function audit(r) {
  if (!AUDIT || r.status === 0) return;
  const at = (new Error().stack ?? '')
    .split('\n')
    .map((l) => l.match(/[\\/]test[\\/]([\w.-]+\.test\.mjs):(\d+)/))
    .find(Boolean);
  const fails = [
    ...(r.json?.findings ?? []).filter((x) => x.level === 'fail').map((x) => `${x.code}: ${x.text}`),
    ...(r.json?.error ? [JSON.stringify(r.json.error)] : []),
    ...r.out.split('\n').filter((l) => /^\s*✗|error/.test(l)),
  ].slice(0, 8);
  fs.appendFileSync(
    AUDIT,
    `${JSON.stringify({ at: at ? `${at[1]}:${at[2]}` : '?', args: r.args, status: r.status, signal: r.signal, out: r.out.slice(0, 600), fails })}\n`,
  );
}

/** What a run printed, with the command and its exit status, for a failed assertion. */
const told = (r) =>
  `cad ${r.args.join(' ')}\n(in ${r.ws})\nexited ${r.status ?? `on ${r.signal}${r.timedOut ? `: it ran past ${r.timeout / 1000} s, so it may hang` : ''}`}\n${r.out}`;

/**
 * What is wrong with a `--json` answer that carries findings or a refusal, against the published shape of them,
 * schemas/check-output.schema.json (each finding against schemas/finding.schema.json): ["path: problem", ...], empty
 * when it fits, and empty for an answer of another shape (cad values, cad rules list), which that schema does not cover.
 * Every check a test reads through findingsOf, cad.findings or cad.json is held to it (issue #504).
 * @param {any} json what the run printed, read as JSON
 */
export function answerProblems(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json) || !('findings' in json || 'error' in json)) return [];
  return validate(json, schema('check-output')).map((x) => `${x.path}: ${x.message}`);
}
const heldToShape = (r) => {
  const bad = answerProblems(r.json);
  if (bad.length)
    assert.fail(
      `the --json answer is not in the published shape (schemas/check-output.schema.json):\n${bad.slice(0, 8).join('\n')}\n${told(r)}`,
    );
};

/**
 * The findings a `--json` run printed, after checking its exit status agrees with them: 1 when a finding fails, 0 when
 * none does, and that the answer is in its published shape (answerProblems). A run that printed no findings, stopped,
 * or exited otherwise fails the test.
 * @param {ReturnType<typeof runCad>} r the run
 */
export function findingsOf(r) {
  const findings = r.json?.findings;
  if (!Array.isArray(findings)) assert.fail(`the run printed no findings:\n${told(r)}`);
  const want = findings.some((x) => x.level === 'fail') ? 1 : 0;
  if (r.status !== want && !AUDIT)
    assert.fail(
      `a run ${want ? 'with a failing finding should exit 1' : 'with no failing finding should exit 0'}, and this one did not:\n${told(r)}`,
    );
  heldToShape(r);
  return findings;
}

/**
 * The command run in a folder, as tests call it: `cad(...args)` gives what a run that must succeed printed on stdout
 * (its notes on stderr are left out, so --json output reads as JSON), and fails the test, with the command, its exit
 * status and output, on any other exit. The others:
 * - `cad.ok(...args)`, the same, by name;
 * - `cad.refused(want, ...args)`: a run that must fail (a non-zero exit), and print `want` (a finding or refusal code,
 *   any text, or a pattern); gives the output;
 * - `cad.run(...args)`: the run whatever its exit, as runCad gives it, for a test that reads the status itself;
 * - `cad.json(...args)`: a run that must succeed, its stdout read as JSON;
 * - `cad.findings(...args)`: a `--json` check whose findings are read whether it passes or fails: it must print its
 *   findings, and exit 1 when one of them fails and 0 when none does; gives the findings;
 * - `cad.start(...args)`: the command started and left running, for a test that stops it from outside; gives its
 *   ChildProcess (what it prints is not kept), as startCad does;
 * - `cad.with(options)`: the same functions with runCad's options (`env`, `timeout`, `killSignal`, `node`) added to these.
 * @param {string} ws the folder to run in
 * @param {{ env?: Record<string, string | undefined>, timeout?: number, killSignal?: NodeJS.Signals, node?: string[] }} [options]
 */
export function cadIn(ws, options = {}) {
  const go = (args) => runCad(ws, args, options);
  const ok = (...args) => {
    const r = go(args);
    if (r.status !== 0 && !AUDIT) assert.fail(`a run that should succeed did not:\n${told(r)}`);
    return r.status === 0 ? r.stdout : r.out;
  };
  const cad = Object.assign(ok, {
    ok,
    run: (...args) => go(args),
    json: (...args) => {
      const r = go(args);
      if (r.status !== 0 && !AUDIT) assert.fail(`a run that should succeed did not:\n${told(r)}`);
      if (r.json === undefined) assert.fail(`the run printed no JSON:\n${told(r)}`);
      heldToShape(r);
      return r.json;
    },
    refused: (want, ...args) => {
      const r = go(args);
      if (r.status === 0) assert.fail(`a run that should fail succeeded:\n${told(r)}`);
      if (r.status === null) assert.fail(`a run that should fail was stopped:\n${told(r)}`);
      if (want instanceof RegExp ? !want.test(r.out) : !r.out.includes(want))
        assert.fail(`a run failed, but without ${want instanceof RegExp ? want : JSON.stringify(want)}:\n${told(r)}`);
      return r.out;
    },
    findings: (...args) => findingsOf(go(args)),
    start: (...args) => startCad(ws, args, options),
    with: (more) => cadIn(ws, { ...options, ...more, env: { ...options.env, ...more.env } }),
  });
  return cad;
}

/**
 * A fresh workspace, as the README's quick start makes one: `{ ws, cad, done }`, cad as cadIn gives it; done() removes
 * it (remove, below).
 */
export function workspace(config) {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-'));
  fs.writeFileSync(path.join(ws, 'package.json'), JSON.stringify({ type: 'module' }));
  if (config) fs.writeFileSync(path.join(ws, 'cad.config.json'), JSON.stringify(config));
  fs.symlinkSync(ROOT_MODULES, path.join(ws, 'node_modules'), 'junction');
  const cad = cadIn(ws, { env: { CAD_TRUSTED: path.join(ws, '.trusted.json') } }); // (the user's own trust list, kept out of their home)
  return { ws, cad, done: () => remove(ws) };
}

// What Windows answers when a folder can't be removed yet because something still has it, or a file in it, open
const HELD = ['EPERM', 'EBUSY', 'ENOTEMPTY', 'EACCES'];

/**
 * Remove a folder a test made, with all in it: the one way cad's tests remove a workspace or any other scratch folder
 * (test/runner.test.mjs fails a test file that removes one itself). A folder that is not there is no error. Windows
 * refuses to remove a folder while any process has it, or a file in it, open: a virus scanner or the search index
 * looking at a file just written, or a process that has not quite ended. So a refusal of that kind is tried again,
 * every tenth of a second for up to `wait` milliseconds, before it fails the test. The wait is kept here rather than
 * left to fs.rmSync's own `maxRetries`, which before Node 24.21 does not try again after that refusal on Windows and
 * waits a thousandth of what it is asked. The cad command leaves no process of its own behind
 * (test/sandbox-ended.test.mjs holds that, with `wait: 0`), so the wait is for what is not cad's.
 * @param {string} dir the folder
 * @param {{ wait?: number }} [options] `wait`: how long to keep trying, in milliseconds (2000 unless said; 0 tries once)
 */
export function remove(dir, { wait = 2000 } = {}) {
  const until = Date.now() + wait;
  for (;;) {
    try {
      return fs.rmSync(dir, { recursive: true, force: true });
    } catch (e) {
      if (!HELD.includes(e.code) || Date.now() >= until) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100); // (a pause of 100 ms)
    }
  }
}

/** A bracket on a base, each drawn with v.fixings: the base's ends and the bracket's seats are choices, so one pair of objects tries every joint. */
export function fastened(ws) {
  fs.mkdirSync(path.join(ws, 'projects/demo/assemblies'), { recursive: true });
  const size = {
    width: { value: 40, unit: 'mm', rule: 'Room for two screws' },
    depth: { value: 20, unit: 'mm', rule: 'A screw and its walls' },
    pitch: { value: 24, unit: 'mm', rule: 'Between the screws' },
  };
  object(
    ws,
    'demo/base',
    {
      uses: ['x1c'],
      variables: {
        ...size,
        tall: { value: 'x1c.layer * 60', unit: 'mm', rule: 'Whole layers' },
        hole_depth: {
          value: 9,
          unit: 'mm',
          rule: 'The thread engaged and room at the tip',
          tweak: { min: 3, max: 11 },
        },
        end: { value: 'pilot', choice: ['pilot', 'insert', 'through', 'pocket', 'trap'], rule: 'What holds the screw' },
      },
    },
    `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  const f = v.fixings, block = cuboid({ size: [v.width, v.depth, v.tall], center: [0, 0, v.tall / 2] })
  const cut = (x) => (v.end === 'pilot' ? [f.hole('M3', { kind: 'pilot', depth: v.hole_depth, at: [x, 0, v.tall] })] : v.end === 'insert' ? [f.hole('M3', { kind: 'insert', at: [x, 0, v.tall] })]
    : [f.hole('M3', { depth: v.tall, at: [x, 0, v.tall] }), ...(v.end === 'pocket' ? [f.nutPocket('M3', { at: [x, 0, 0], into: '+z' })] : v.end === 'trap' ? [f.nutTrap('M3', { depth: v.depth / 2, into: '+y', at: [x, 0 - v.depth / 2, v.tall / 2] })] : [])])
  return v.ops.subtract(block, ...[-1, 1].flatMap((s) => cut(s * v.pitch / 2)))
}
`,
  );
  object(
    ws,
    'demo/bracket',
    {
      uses: ['x1c'],
      anchors: {
        h1: { at: ['-pitch / 2 + shift', 0, 'thick'], axis: [0, 0, 1] },
        h2: { at: ['pitch / 2 + shift', 0, 'thick'], axis: [0, 0, 1] },
        pivot: { at: [0, 0, 0], axis: [0, 0, 1] },
      },
      variables: {
        ...size,
        thick: { value: 'x1c.layer * 25', unit: 'mm', rule: 'Whole layers', tweak: { min: 2, max: 12 } },
        shift: { value: 0, unit: 'mm', rule: 'The holes moved along, to try a misfit', tweak: { min: -3, max: 3 } },
        bore: {
          value: 0,
          unit: 'mm',
          rule: "A hole typed by hand, to try a wrong size (0: the thread's own)",
          tweak: { min: 0, max: 6 },
        },
        seat: { value: 'hole', choice: ['hole', 'counterbore', 'countersink'], rule: 'How the head sits' },
      },
    },
    `import jscad from '@jscad/modeling'
const { cuboid, cylinder } = jscad.primitives
export function main (v) {
  const plate = cuboid({ size: [v.width, v.depth, v.thick], center: [0, 0, v.thick / 2] })
  const cut = (x) => (v.bore ? cylinder({ radius: v.bore / 2, height: v.thick * 2, center: [x, 0, v.thick / 2] })
    : v.seat === 'hole' ? v.fixings.hole('M3', { depth: v.thick, at: [x, 0, v.thick] }) : v.fixings[v.seat]('M3', { length: v.thick, thickness: v.thick, at: [x, 0, v.thick] }))
  return v.ops.subtract(plate, ...[-1, 1].map((s) => cut(s * v.pitch / 2 + v.shift)))
}
`,
  );
  fs.writeFileSync(
    path.join(ws, 'projects/demo/project.json'),
    JSON.stringify({ name: 'demo', material: 'PLA', objects: ['base', 'bracket'] }),
  );
  const file = path.join(ws, 'projects/demo/assemblies/joint.json');
  // write(change): the assembly with its items' sets and its fasten changed; check(): its findings and exit code
  const write = ({ base = {}, bracket = {}, fasten = {}, more = {} } = {}) =>
    fs.writeFileSync(
      file,
      JSON.stringify({
        title: 'Bracket on its base',
        kind: 'fit',
        items: [
          { id: 'base', object: 'base', set: base },
          { id: 'bracket', object: 'bracket', at: [0, 0, 'base.tall'], set: bracket },
        ],
        fits: [{ a: 'bracket', b: 'base', min: 0, max: 0.05, note: 'The bracket sits on the base' }],
        fasten: [{ screw: 'M3 cap', through: ['bracket'], into: 'base', at: ['bracket.h1', 'bracket.h2'], ...fasten }],
        ...more,
      }),
    );
  const check = () => {
    const r = runCad(ws, ['check', 'demo/joint', '--json'], { env: { CAD_TRUSTED: path.join(ws, '.trusted.json') } }),
      findings = findingsOf(r);
    return {
      status: r.status,
      findings,
      of: (code) => findings.filter((x) => x.code === code),
      fails: findings.filter((x) => x.level === 'fail').map((x) => x.code),
    };
  };
  return { file, write, check };
}

/** Write an object (its .json and .js) into a workspace, adding it to its project. */
export const object = (ws, ref, json, js) => {
  const [project, name] = ref.split('/'),
    dir = path.join(ws, 'projects', project, 'objects');
  fs.mkdirSync(dir, { recursive: true });
  const pj = path.join(ws, 'projects', project, 'project.json');
  const p = fs.existsSync(pj) ? JSON.parse(fs.readFileSync(pj, 'utf8')) : { name: project, objects: [] };
  if (!p.objects.includes(name)) p.objects.push(name);
  fs.writeFileSync(pj, JSON.stringify(p));
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({ name, title: name, version: '0.1.0', ...json }));
  fs.writeFileSync(path.join(dir, `${name}.js`), js);
};

/** Write a file into a workspace, making its folders: text as it is, anything else as JSON. */
export const write = (ws, file, x) => {
  fs.mkdirSync(path.dirname(path.join(ws, file)), { recursive: true });
  fs.writeFileSync(path.join(ws, file), typeof x === 'string' ? x : JSON.stringify(x));
};

/**
 * A test design from ./fixtures, as the text of its file: a real JSCAD design (`<name>.js`, written in the designs'
 * own style), to give object() or write(). A design a test makes from its own figures stays in the test.
 * @param {string} name the fixture's name, its file's without `.js`
 */
export const testDesign = (name) =>
  fs.readFileSync(new URL(`./fixtures/${name}.js`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

/** A box design of v.w × v.d × v.h standing on the bed, for object(). */
export const BOX = `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives, { translate } = jscad.transforms
export function main (v) { return translate([0, 0, v.h / 2], cuboid({ size: [v.w, v.d, v.h] })) }
`;

/** A rail-like test part, as triangles: a plate with a key standing on part of it, and a notch in the key's top. */
export async function railPart() {
  const {
    primitives: { cuboid },
    booleans: { union, subtract },
    transforms: { translate },
  } = (await import('@jscad/modeling')).default;
  const box = (lo, size) =>
    translate(
      lo.map((a, i) => a + size[i] / 2),
      cuboid({ size }),
    );
  const g = subtract(union(box([0, -5, 0], [40, 10, 2]), box([10, -2, 2], [20, 4, 3])), box([18, -3, 3.5], [4, 6, 2]));
  const { polygons } = await import('../lib/design.mjs');
  return polygons(g, { triangulate: true }).flatMap((p) => p.slice(1, -1).map((_, i) => [p[0], p[i + 1], p[i + 2]]));
}

/** A run of the command in a workspace with its exit status kept, whatever it is: runCad with only `env`. */
export const run = (ws, a, env = {}) => runCad(ws, a, { env });
/** A run of the command in a workspace that must succeed (cadIn's cad() with only `env`): its output. */
export const ok = (ws, a, env = {}) => cadIn(ws, { env })(...a);

/** A document replayed in a workspace npm create rulecad makes: each file it names written, each `npx cad` command run to pass. */
// Its fenced blocks in turn: a block named for a file is written there; a sh block's cad commands are run (previews
// need Chrome, so they're passed over), each to pass with no failing or warning finding; a bare block after them (```
// with nothing after it) is output shown: each of its lines must be among those the last command printed, and each
// check line that printed (✓, ✗ or !) must be among those shown. A file the document writes must not be one the
// workspace came with: a reader following it would lose that design (issue #428). `after(chapter)` is called at the
// end of each chapter (a "## " heading) that wrote a file or ran a command, with the heading's words, to check the
// workspace there. Returns { text, files, commands }; the workspace is the caller's, to check further and remove after
export function replay(doc, ws, { after } = {}) {
  const text = fs.readFileSync(doc, 'utf8').replace(/\r\n/g, '\n'); // (a Windows checkout has its own line endings)
  runNode('the workspace made by npm create rulecad', [
    fileURLToPath(new URL('../create-rulecad/index.mjs', CAD)),
    ws,
    '--no-install',
  ]);
  const shipped = new Set(filesIn(ws));
  fs.symlinkSync(ROOT_MODULES, path.join(ws, 'node_modules'), 'junction'); // stands in for npm install
  const headings = [...text.matchAll(/^## (.*)$/gm)].map((m) => ({ at: m.index, title: m[1] }));
  const chapterAt = (i) => headings.findLast((h) => h.at < i)?.title ?? null;
  let files = 0,
    commands = 0,
    last = null, // what the last command printed: { line, out }
    chapter = null,
    busy = false;
  for (const m of text.matchAll(/^```(\S*(?: \S+)?)\n([\s\S]*?)^```$/gm)) {
    const [, info, body] = m;
    if (chapterAt(m.index) !== chapter) {
      if (busy && after) after(chapter);
      chapter = chapterAt(m.index);
      busy = false;
    }
    const [lang, file] = info.split(' ');
    if (file) {
      assert.ok(
        !shipped.has(path.normalize(file)),
        `${path.basename(doc)} writes ${file}, which the workspace came with: following it would replace that design`,
      );
      fs.mkdirSync(path.dirname(path.join(ws, file)), { recursive: true });
      fs.writeFileSync(path.join(ws, file), body);
      files++;
      busy = true;
      continue;
    }
    if (!info && last) {
      // output shown: every line of it as printed, and every check line printed shown (a page that showed 6 of the
      // 11 a check prints read as if the rest were missing: issue #428)
      const lines = (t) => t.split('\n').map((l) => l.trimEnd()),
        printed = new Set(lines(last.out)),
        shown = new Set(lines(body));
      for (const l of body.split('\n').filter((x) => x.trim()))
        assert.ok(
          printed.has(l.trimEnd()),
          `${path.basename(doc)} shows "${l}" after ${last.line}, which printed:\n${last.out}`,
        );
      for (const l of lines(last.out).filter((x) => /^\s+[✓✗!] /.test(x)))
        assert.ok(
          shown.has(l),
          `${path.basename(doc)} leaves out "${l.trim()}", which ${last.line} printed:\n${last.out}`,
        );
      continue;
    }
    if (lang !== 'sh') continue;
    // a command the text says warns ("# warns: why") may warn, never fail
    for (const { line, warns } of body
      .split('\n')
      .map((l) => ({ line: l.replace(/\s+#.*$/, '').trim(), warns: /#\s*warns\b/.test(l) }))
      .filter(({ line: l }) => l.startsWith('npx cad ') && !l.startsWith('npx cad preview'))) {
      const a = [...line.slice('npx cad '.length).matchAll(/"([^"]*)"|(\S+)/g)].map((x) => x[1] ?? x[2]);
      const r = run(ws, a);
      assert.equal(r.code, 0, `${line}\n${r.out}`);
      assert.doesNotMatch(r.out, warns ? /^\s+✗ /m : /^\s+[✗!] /m, `${line}\n${r.out}`);
      last = { line, out: r.out };
      commands++;
      busy = true;
    }
  }
  if (busy && after) after(chapter);
  return { text, files, commands };
}

// Every file in a folder, as paths from it (node_modules and dot folders left out)
function filesIn(dir, at = '') {
  return fs
    .readdirSync(path.join(dir, at), { withFileTypes: true })
    .filter((e) => e.name !== 'node_modules' && !e.name.startsWith('.'))
    .flatMap((e) => (e.isDirectory() ? filesIn(dir, path.join(at, e.name)) : [path.join(at, e.name)]));
}

/**
 * The designs a workspace npm create rulecad makes comes with, each checked with no failing or warning finding: the
 * soap tray and the lidded box. A document followed in the workspace must leave them as they were (issue #428).
 * @param {string} ws the workspace
 * @param {string} [after] what was done before, for the failure
 */
export function templateDesignsClean(ws, after = '') {
  for (const ref of ['home/soap-tray', 'home/lidded-box']) {
    const r = run(ws, ['check', ref]);
    assert.equal(r.code, 0, `${after ? `after ${after}: ` : ''}cad check ${ref}\n${r.out}`);
    assert.doesNotMatch(r.out, /^\s+[✗!] /m, `${after ? `after ${after}: ` : ''}cad check ${ref}\n${r.out}`);
  }
}
