#!/usr/bin/env node
// The examples sweep: `cad check --json` on every object and assembly in every example workspace (examples/*), each
// finding at warn or fail compared with the list of those expected, examples/expected-findings.json, so that a change
// to the kit which makes one of its own examples fail, or gives one a warning it did not have, shows. Without it the
// examples drifted out of truth unnoticed: launcher/magazine failed its check for a month, and three READMEs promised
// clean results their checks no longer gave.
//
//   node scripts/examples-sweep.mjs                 every object and assembly but those the list skips (its "skip")
//     --only <text>     only those whose name (workspace/project/object, or workspace/project/assemblies/name) holds
//                       the text (given more than once, any of them)
//     --skip <text>     leave out those whose name holds the text (given more than once, each)
//     --quick           leave out those the list marks "slow" (a cold optimisation or staged physics: minutes each)
//     --timeout <min>   a check that runs longer is stopped and counts as a difference (30 minutes)
//     --jobs <n>        checks at once (1: a cold optimisation can hold 3 GB on its own)
//     --write           write the list afresh from this run, keeping each reason that still applies (a new entry
//                       gets an empty reason, which test/examples-sweep.test.mjs refuses until one is written)
//     --json            the result as JSON, at the end, each design's findings with the words of the first of each
//                       (the summary then goes to stderr, so that the output is the JSON alone)
//   Exit 1 when any check differs from the list: a finding at warn or fail the list does not have for that design, a
//   finding the list has that the check no longer gives (take it off the list), a check that stopped with an error the
//   list does not name, one that failed with no failure in its result to say why, or one that ran out of time.
//   Else 0.
//
// What a design is compared on: each finding's code and level (warn or fail), not its words or figures, which move
// with every small change. A design that still gives a warning the list has passes even if the warning's figure
// moved; a pass or a note (info) is never compared.
//
// Where it runs: each workspace is copied, without its own .cache, exports and the like, into .cache/examples-sweep/
// in this checkout (which git ignores), so a check writes nothing into examples/ (cad check copies the kit's rule sets
// into a workspace's rules/ when it lacks them) and the copy still finds this checkout's node_modules. Each copy's own
// .cache/ is kept between runs: an optimisation or a lamina's staged physics already worked out for the same inputs is
// read back, not worked out again (cad keys those by everything that decides them). cad reads a kept result only
// where its cache key vouches for it, so the sweep keeps that key beside the copies, in .cache/examples-sweep/cache-key
// (unless CAD_CACHE_KEY names another), and the nightly workflow keeps the folder from one night to the next.
//
// When a change moves an example's verdict (a new check, or a check made stricter or looser), update the list in the
// same pull request: run the sweep with --only on the designs concerned and --write, then write a reason for each new
// entry (CONTRIBUTING.md says so too).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
export const EXPECTED = path.join(ROOT, 'examples', 'expected-findings.json');
const CAD = path.join(ROOT, 'packages', 'cad', 'bin', 'cad.mjs');
// What a workspace's copy leaves out: what cad itself makes in a workspace, and what git ignores there
const MADE = new Set(['.cache', 'exports', '.preview', '.versions', 'node_modules']);
// The levels compared: a pass or a note never is
const COMPARED = new Set(['warn', 'fail']);

/**
 * Every object (with its .js) and assembly in every example workspace (a folder of examples/ with projects/), by
 * name: `<workspace>/<project>/<object>` and `<workspace>/<project>/assemblies/<assembly>`, in order.
 * @param {string} [root] the repository
 * @returns {{ name: string, ws: string, target: string, kind: 'object' | 'assembly' }[]}
 */
export function targetsOf(root = ROOT) {
  const out = [];
  const dirs = (at) =>
    fs.existsSync(at)
      ? fs
          .readdirSync(at, { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => d.name)
          .sort()
      : [];
  const jsons = (at) =>
    fs.existsSync(at)
      ? fs
          .readdirSync(at)
          .filter((f) => f.endsWith('.json'))
          .map((f) => f.slice(0, -'.json'.length))
          .sort()
      : [];
  for (const ws of dirs(path.join(root, 'examples')))
    for (const project of dirs(path.join(root, 'examples', ws, 'projects'))) {
      const home = path.join(root, 'examples', ws, 'projects', project);
      for (const name of jsons(path.join(home, 'objects')))
        if (fs.existsSync(path.join(home, 'objects', `${name}.js`)))
          out.push({ name: `${ws}/${project}/${name}`, ws, target: `${project}/${name}`, kind: 'object' });
      for (const name of jsons(path.join(home, 'assemblies')))
        out.push({ name: `${ws}/${project}/assemblies/${name}`, ws, target: `${project}/${name}`, kind: 'assembly' });
    }
  return out;
}

/**
 * The code a finding is compared by: its own, or for one that has none (a board's design-rule findings), its words up
 * to the first colon with every figure made #, so that "34 plated holes with a 0.2 mm ring: …" is
 * "(no code) # plated holes with a # mm ring" whatever the count.
 * @param {{ code?: string, text?: string }} f
 */
export const codeOf = (f) =>
  f.code ||
  `(no code) ${String(f.text || '')
    .split(':')[0]
    .replace(/-?\d+(\.\d+)?/g, '#')
    .trim()}`;

/**
 * What a check's --json says, as the findings compared: `{ code, level }` for each finding at warn or fail, wherever
 * in the result it is (an assembly's parts and poses hold findings of their own), each code and level once, sorted;
 * a check that stopped with an error is `{ code: <its code>, level: 'error' }`.
 * @param {any} result the parsed output of `cad check --json`
 * @returns {{ code: string, level: string }[]}
 */
export function findingsOf(result) {
  const seen = new Map();
  const add = (code, level) => seen.set(`${level} ${code}`, { code, level });
  if (result?.error) add(result.error.code || 'error', 'error');
  const walk = (x) => {
    if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object')
      for (const [k, v] of Object.entries(x)) {
        if (k === 'findings' && Array.isArray(v))
          for (const f of v) if (f && COMPARED.has(f.level)) add(codeOf(f), f.level);
        walk(v);
      }
  };
  walk(result);
  return [...seen.values()].sort((a, b) => a.level.localeCompare(b.level) || a.code.localeCompare(b.code));
}

/**
 * The words of each finding findingsOf reads, by `<level> <code>` (the first one's, when a code comes more than once):
 * for the log, and for writing a reason, never compared.
 * @param {any} result @returns {Record<string, string>}
 */
export function wordsOf(result) {
  const out = {};
  if (result?.error) out[`error ${result.error.code || 'error'}`] = String(result.error.message || '');
  const walk = (x) => {
    if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object')
      for (const [k, v] of Object.entries(x)) {
        if (k === 'findings' && Array.isArray(v))
          for (const f of v) {
            if (!f || !COMPARED.has(f.level)) continue;
            const key = `${f.level} ${codeOf(f)}`;
            if (!(key in out)) out[key] = String(f.text || '');
          }
        walk(v);
      }
  };
  walk(result);
  return out;
}

/**
 * One design's check compared with the list: what it gives that the list lacks (`added`), and what the list has that
 * it no longer gives (`gone`).
 * @param {{ code: string, level: string }[]} got findingsOf the check
 * @param {{ code: string, level: string }[]} want the list's entries for the design
 */
export function differences(got, want) {
  const key = (f) => `${f.level} ${f.code}`,
    has = (list) => new Set(list.map(key));
  const g = has(got),
    w = has(want);
  return { added: got.filter((f) => !w.has(key(f))), gone: want.filter((f) => !g.has(key(f))) };
}

/** The list, examples/expected-findings.json, read. @param {string} [file] */
export const readExpected = (file = EXPECTED) => JSON.parse(fs.readFileSync(file, 'utf8'));

// A workspace copied fresh into .cache/examples-sweep/<workspace>, its own .cache kept from the run before
function copyWorkspace(ws, root, into) {
  const from = path.join(root, 'examples', ws),
    to = path.join(into, ws);
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(to)) if (e !== '.cache') fs.rmSync(path.join(to, e), { recursive: true, force: true });
  for (const e of fs.readdirSync(from))
    if (!MADE.has(e)) fs.cpSync(path.join(from, e), path.join(to, e), { recursive: true });
  return to;
}

// One check run, stopped after `minutes`: { status, stdout, stderr, seconds, timedOut }
function checkOne(cwd, target, minutes, key) {
  return new Promise((resolve) => {
    const began = Date.now();
    const env = { ...process.env, CAD_CACHE_KEY: process.env.CAD_CACHE_KEY || key };
    const p = spawn(process.execPath, [CAD, 'check', target, '--json'], { cwd, env });
    let stdout = '',
      stderr = '',
      timedOut = false;
    p.stdout.on('data', (d) => (stdout += d));
    p.stderr.on('data', (d) => (stderr += d));
    const timer = setTimeout(() => {
      timedOut = true;
      p.kill('SIGKILL');
    }, minutes * 60000);
    p.on('close', (status) => {
      clearTimeout(timer);
      resolve({ status, stdout, stderr, seconds: (Date.now() - began) / 1000, timedOut });
    });
  });
}

/**
 * What a check's run comes to: its findings, or the reason it gave none. A check that failed (exit other than 0)
 * without a finding at fail or an error in its result is a problem too: whatever stopped it is not on the list.
 * @param {{ status: number | null, stdout: string, stderr: string, seconds: number, timedOut?: boolean }} r
 * @returns {{ findings: { code: string, level: string }[], words: Record<string, string>, problem?: string }}
 */
export function readRun(r) {
  if (r.timedOut) return { findings: [], words: {}, problem: `ran out of time (${Math.round(r.seconds)} s)` };
  const last = () => (r.stderr || r.stdout || '').trim().split('\n').slice(-3).join(' | ');
  let result;
  try {
    result = JSON.parse(r.stdout);
  } catch {
    return { findings: [], words: {}, problem: `gave no result to read (exit ${r.status}): ${last()}` };
  }
  const findings = findingsOf(result),
    words = wordsOf(result);
  if (r.status !== 0 && !findings.some((f) => f.level === 'fail' || f.level === 'error'))
    return { findings, words, problem: `failed (exit ${r.status}) with no failure in its result: ${last()}` };
  return { findings, words };
}

/**
 * Runs the sweep: each design checked, compared with the list. `say` is told of each design as it is done.
 * `into` is the folder the workspaces are copied into (.cache/examples-sweep/ by default): it must be inside the
 * repository, so that the copies find its node_modules.
 * @param {{ only?: string[], skip?: string[], quick?: boolean, timeout?: number, jobs?: number, root?: string, expected?: any,
 *   into?: string, say?: (line: string) => void, each?: (result: any) => void }} [o]
 * @returns {Promise<{ results: any[], differ: any[], skipped: { name: string, reason: string }[], unlisted: string[] }>}
 */
export async function sweep(o = {}) {
  const root = o.root || ROOT,
    expected = o.expected || readExpected(path.join(root, 'examples', 'expected-findings.json')),
    say = o.say || (() => {});
  const all = targetsOf(root),
    listed = expected.designs || {},
    skip = expected.skip || {};
  const skipped = [],
    todo = [];
  for (const t of all) {
    if (o.only?.length && !o.only.some((x) => t.name.includes(x))) continue;
    if (o.skip?.some((x) => t.name.includes(x))) continue;
    if (skip[t.name]) skipped.push({ name: t.name, reason: skip[t.name] });
    else if (o.quick && listed[t.name]?.slow) skipped.push({ name: t.name, reason: 'slow (left out by --quick)' });
    else todo.push(t);
  }
  const into = o.into || path.join(root, '.cache', 'examples-sweep'),
    homes = new Map();
  for (const ws of new Set(todo.map((t) => t.ws))) homes.set(ws, copyWorkspace(ws, root, into));
  const results = [],
    jobs = Math.max(1, o.jobs || 1),
    left = [...todo];
  const worker = async () => {
    for (let t = left.shift(); t; t = left.shift()) {
      const r = await checkOne(homes.get(t.ws), t.target, o.timeout || 30, path.join(into, 'cache-key'));
      const { findings, words, problem } = readRun(r),
        want = (listed[t.name]?.findings || []).map(({ code, level }) => ({ code, level })),
        d = problem ? { added: [], gone: [] } : differences(findings, want);
      const res = { ...t, seconds: Math.round(r.seconds), status: r.status, findings, words, problem, ...d };
      res.differs = !!problem || d.added.length > 0 || d.gone.length > 0 || !listed[t.name];
      results.push(res);
      say(lineOf(res));
      o.each?.(res);
    }
  };
  await Promise.all(Array.from({ length: jobs }, worker));
  results.sort((a, b) => a.name.localeCompare(b.name));
  return {
    results,
    differ: results.filter((r) => r.differs),
    skipped,
    unlisted: Object.keys(listed).filter((n) => !all.some((t) => t.name === n)),
  };
}

const shown = (f) => `${f.level} ${f.code}`;
// A design's line in the log: its name, time and verdict, then what differs
function lineOf(r) {
  const head = `${r.differs ? 'DIFFERS' : 'as listed'}  ${r.name}  (${r.seconds} s)`;
  const said = [
    r.problem && `  ${r.problem}`,
    ...r.added.map((f) => `  not on the list: ${shown(f)}: ${r.words?.[shown(f)] ?? ''}`),
    ...r.gone.map((f) => `  on the list, no longer given (take it off the list): ${shown(f)}`),
  ].filter(Boolean);
  return [head, ...said].join('\n');
}

/**
 * The list written afresh from a sweep's results: each design's findings with the reason the list gave before (an
 * empty one for a new entry), its "slow" mark set when its check took over a minute or the list had it, and the
 * designs this run didn't check kept as they were.
 * @param {any} expected the list as it was @param {any[]} results sweep().results
 */
export function rewrite(expected, results) {
  const designs = { ...(expected.designs || {}) };
  for (const r of results) {
    if (r.problem) continue; // (a check that gave no result says nothing about what is expected of it)
    const before = designs[r.name] || {},
      reasons = new Map((before.findings || []).map((f) => [shown(f), f.reason]));
    designs[r.name] = {
      ...(before.slow || r.seconds > 60 ? { slow: true } : {}),
      findings: r.findings.map((f) => ({ ...f, reason: reasons.get(shown(f)) || '' })),
    };
  }
  const sorted = Object.fromEntries(
    Object.keys(designs)
      .sort()
      .map((k) => [k, designs[k]]),
  );
  return { ...expected, designs: sorted };
}

async function main() {
  const argv = process.argv.slice(2),
    flag = (f) => argv.includes(f),
    opts = (f) => argv.flatMap((a, i) => (a === f && argv[i + 1] ? [argv[i + 1]] : [])),
    num = (f) => (opts(f).length ? Number(opts(f).at(-1)) : undefined);
  const expected = readExpected(),
    done = [];
  // (with --write, the list is written after each design, so a run stopped part-way keeps what it checked)
  const write = () => fs.writeFileSync(EXPECTED, JSON.stringify(rewrite(expected, done), null, 2) + '\n');
  const t = await sweep({
    only: opts('--only'),
    skip: opts('--skip'),
    quick: flag('--quick'),
    timeout: num('--timeout'),
    jobs: num('--jobs'),
    expected,
    say: (s) => console.error(s),
    each: (r) => flag('--write') && (done.push(r), write()),
  });
  if (flag('--write')) {
    console.error(`wrote ${path.relative(ROOT, EXPECTED)}: write a reason for each entry whose reason is empty`);
  }
  // (with --json, the result alone goes to the output, so that it can be read as it is; the summary goes to stderr)
  const say = flag('--json') ? console.error : console.log;
  if (flag('--json')) console.log(JSON.stringify(t, null, 2));
  const checked = t.results.length;
  say(
    `${checked} designs checked, ${t.differ.length} differ from examples/expected-findings.json` +
      (t.skipped.length ? `; ${t.skipped.length} left out (${t.skipped.map((s) => s.name).join(', ')})` : ''),
  );
  for (const r of t.differ) say(lineOf(r));
  for (const n of t.unlisted) say(`on the list but not in examples/ (take it off the list): ${n}`);
  if (t.differ.length && !flag('--write'))
    say(
      'A design differs from the list: fix what the change broke, or, when the new verdict is right, run this again ' +
        'with --only <design> --write and write the reason for each new entry in examples/expected-findings.json.',
    );
  if ((t.differ.length || t.unlisted.length) && !flag('--write')) process.exitCode = 1;
}

const named = process.argv[1];
if (named && import.meta.url === pathToFileURL(path.resolve(named)).href) await main();
