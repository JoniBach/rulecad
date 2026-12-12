// The examples sweep (scripts/examples-sweep.mjs): every example design's cad check compared with the list of what it
// is expected to say, examples/expected-findings.json (issue #435). The list's own tests are quick and run on every
// pull request: every design is on it, or left to a test of its own, and every warning or failure on it says why. The
// sweep itself checks some 160 designs, some of them minutes each, so it runs nightly (marked SLOW).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  targetsOf,
  findingsOf,
  differences,
  readRun,
  rewrite,
  readExpected,
  sweep,
  ROOT,
} from '../scripts/examples-sweep.mjs';

// The option that keeps the sweep out of the pull request run, as in packages/cad/test/helpers.mjs
const SLOW = {
  skip: process.env.RULECAD_SLOW_TESTS
    ? false
    : 'one of the slowest tests: it runs nightly and on release pull requests (RULECAD_SLOW_TESTS=1 runs it here)',
};

test("every example design is on the list or left to a test of its own, and the list names only what's there", () => {
  const list = readExpected(),
    names = targetsOf().map((t) => t.name);
  assert.ok(names.length > 150, `every design is found (${names.length})`);
  for (const n of ['bench/launcher/magazine', 'bench/launcher/assemblies/launcher', 'thin-picro/thin-picro/socket'])
    assert.ok(names.includes(n), `${n} is found`);
  const missing = names.filter((n) => !list.designs[n] && !list.skip[n]);
  assert.deepEqual(
    missing,
    [],
    'a new example design goes on the list: node scripts/examples-sweep.mjs --only <design> --write, then a reason ' +
      'for each finding',
  );
  const gone = [...Object.keys(list.designs), ...Object.keys(list.skip)].filter((n) => !names.includes(n));
  assert.deepEqual(gone, [], 'a design taken out of examples/ comes off the list');
  for (const n of Object.keys(list.skip)) assert.ok(!list.designs[n], `${n} is either skipped or listed, not both`);
});

test('every warning and failure on the list says why it is expected', () => {
  const list = readExpected();
  for (const [name, reason] of Object.entries(list.skip))
    assert.ok(typeof reason === 'string' && reason.length > 20, `${name}: say what checks it instead`);
  for (const [name, d] of Object.entries(list.designs)) {
    assert.ok(Array.isArray(d.findings), `${name} has its findings (an empty list when it passes clean)`);
    for (const f of d.findings) {
      assert.ok(['warn', 'fail', 'error'].includes(f.level), `${name}: ${f.code} is at warn, fail or error`);
      assert.ok(
        typeof f.reason === 'string' && f.reason.length > 20,
        `${name}: ${f.level} ${f.code} needs a reason: why the design gives it, and why that is accepted for now`,
      );
    }
  }
});

test('a check is compared on its codes and levels at warn and fail, wherever in its result they are', () => {
  const result = {
    findings: [
      { level: 'pass', code: 'schema' },
      { level: 'warn', code: 'print.overhang', text: '24.4 mm² needs supports' },
      { level: 'warn', code: 'print.overhang', text: 'and another' },
      { level: 'info', code: 'mesh.ratio' },
    ],
    parts: [{ name: 'arm', findings: [{ level: 'fail', code: 'lamina.held' }] }],
    poses: { open: { findings: [{ level: 'warn', code: 'joint.clear' }] } },
  };
  assert.deepEqual(findingsOf(result), [
    { code: 'lamina.held', level: 'fail' },
    { code: 'joint.clear', level: 'warn' },
    { code: 'print.overhang', level: 'warn' },
  ]);
  assert.deepEqual(findingsOf({ error: { code: 'design.run', message: 'no such package' } }), [
    { code: 'design.run', level: 'error' },
  ]);
  const got = findingsOf(result);
  assert.deepEqual(differences(got, got), { added: [], gone: [] }, 'the same codes and levels: no difference');
  const d = differences(got, [
    { code: 'print.overhang', level: 'warn' },
    { code: 'print.thin', level: 'warn' },
  ]);
  assert.deepEqual(d.added, [
    { code: 'lamina.held', level: 'fail' },
    { code: 'joint.clear', level: 'warn' },
  ]);
  assert.deepEqual(d.gone, [{ code: 'print.thin', level: 'warn' }], 'a finding no longer given is a difference too');
  assert.equal(
    differences([{ code: 'print.overhang', level: 'fail' }], [{ code: 'print.overhang', level: 'warn' }]).added.length,
    1,
    'a warning become a failure is a difference',
  );
});

test('a check that failed with nothing in its result to say why, gave no result, or ran out of time differs', () => {
  const run = (status, result, stderr = '') => readRun({ status, stdout: JSON.stringify(result), stderr, seconds: 3 });
  const warned = { findings: [{ level: 'warn', code: 'print.overhang' }] };
  assert.equal(run(0, warned).problem, undefined, 'passed, with a warning');
  assert.equal(
    run(1, { findings: [{ level: 'fail', code: 'lamina.held' }] }).problem,
    undefined,
    'failed, and says why',
  );
  assert.equal(run(1, { error: { code: 'design.run', message: 'x' } }).problem, undefined, 'stopped with an error');
  assert.match(
    run(1, warned, 'out of memory').problem,
    /failed \(exit 1\) with no failure in its result: out of memory/,
  );
  assert.match(run(null, warned).problem, /failed \(exit null\)/, 'stopped by a signal');
  assert.match(readRun({ status: 1, stdout: 'Error: x', stderr: '', seconds: 1 }).problem, /gave no result to read/);
  assert.match(readRun({ status: null, stdout: '', stderr: '', seconds: 1800, timedOut: true }).problem, /ran out/);
});

test('the list written afresh keeps the reasons that still apply, and leaves the designs not checked alone', () => {
  const before = {
    about: 'x',
    skip: {},
    designs: {
      a: { findings: [{ code: 'print.overhang', level: 'warn', reason: 'its arch' }] },
      b: { slow: true, findings: [] },
      c: { findings: [{ code: 'lamina.held', level: 'fail', reason: 'gone now' }] },
    },
  };
  const after = rewrite(before, [
    {
      name: 'a',
      seconds: 5,
      findings: [
        { code: 'print.overhang', level: 'warn' },
        { code: 'print.thin', level: 'warn' },
      ],
    },
    { name: 'c', seconds: 90, findings: [] },
    { name: 'd', seconds: 2, findings: [], problem: 'ran out of time' },
  ]);
  assert.deepEqual(after.designs, {
    a: {
      findings: [
        { code: 'print.overhang', level: 'warn', reason: 'its arch' },
        { code: 'print.thin', level: 'warn', reason: '' },
      ],
    },
    b: { slow: true, findings: [] },
    c: { slow: true, findings: [] },
  });
});

test('the sweep checks a design in a copy of its workspace, so nothing is written into examples/', async () => {
  const before = fs.readdirSync(path.join(ROOT, 'examples', 'bench', 'rules')).sort();
  const into = path.join(ROOT, '.cache', 'examples-sweep-test');
  const t = await sweep({ only: ['bench/launcher/magazine'], into });
  fs.rmSync(into, { recursive: true, force: true, maxRetries: 10 });
  assert.equal(t.results.length, 1);
  const [r] = t.results;
  assert.equal(r.problem, undefined, 'the check gave a result');
  assert.ok(!r.findings.some((f) => f.level === 'fail'), JSON.stringify(r.findings));
  assert.equal(r.differs, false, `launcher/magazine checks as the list says: ${JSON.stringify(r)}`);
  assert.deepEqual(fs.readdirSync(path.join(ROOT, 'examples', 'bench', 'rules')).sort(), before);
});

// Every design but those the list leaves to a test of their own. A failure names each design that differs and how;
// the log of the run lists every design with its time.
test(
  'every example design checks as examples/expected-findings.json says',
  { ...SLOW, timeout: 170 * 60000 },
  async () => {
    const t = await sweep({ say: (s) => console.log(s) });
    assert.deepEqual(
      t.differ.map((r) => ({ name: r.name, problem: r.problem, added: r.added, gone: r.gone })),
      [],
      'a design differs from the list: fix what broke it, or when its new verdict is right, run ' +
        'node scripts/examples-sweep.mjs --only <design> --write and write a reason for each new entry',
    );
  },
);
