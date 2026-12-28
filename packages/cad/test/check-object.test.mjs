// An object's findings come from one library function, @rulecad/cad/check's checkObject, for cad check on an object
// and on a board and for cad release (issue #498). The command put them together itself, three times over, and the
// copies had drifted: a board's check gave no warning for a variable with no rule, which an object's gives, and a
// release was refused only on raw numbers and print checks, not on the rest of what cad check fails. The shared
// helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { workspace, runNode, CAD } from './helpers.mjs';

const LIB = (f) => pathToFileURL(fileURLToPath(new URL(`./lib/${f}`, CAD))).href;

// A board design (engine pcb) with one variable that gives no rule for its value
const BOARD = `export function main (v) { return { center: { x: 0, y: 0 }, width: v.w, height: v.d, thickness: v.thickness, parts: [], traces: [], silk: [], holes: [] } }
`;
const BOARD_JSON = {
  name: 'b',
  title: 'Board',
  version: '0.1.0',
  engine: 'pcb',
  role: 'board',
  uses: ['jlcpcb'],
  parts: { board: { label: 'PCB' } },
  variables: {
    w: { value: 30, unit: 'mm' },
    d: { value: 20, unit: 'mm', rule: 'Depth' },
    thickness: { value: 'jlcpcb.thickness', unit: 'mm', rule: 'Standard' },
  },
};

function boardWorkspace() {
  const w = workspace();
  fs.mkdirSync(path.join(w.ws, 'projects/p/objects'), { recursive: true });
  fs.writeFileSync(path.join(w.ws, 'projects/p/project.json'), JSON.stringify({ name: 'p', objects: ['b'] }));
  fs.writeFileSync(path.join(w.ws, 'projects/p/objects/b.json'), JSON.stringify(BOARD_JSON, null, 2));
  fs.writeFileSync(path.join(w.ws, 'projects/p/objects/b.js'), BOARD);
  return w;
}

// checkObject called as a program other than the command would call it: the object located and built, then checked,
// in a process of its own in the workspace. Gives { about, findings }.
const checkInLibrary = (ws, ref) =>
  JSON.parse(
    runNode(
      `checkObject on ${ref}`,
      [
        '--input-type=module',
        '-e',
        `
  const { locate, build } = await import(${JSON.stringify(LIB('design.mjs'))});
  const { checkObject } = await import(${JSON.stringify(LIB('check.mjs'))});
  const { endSandbox } = await import(${JSON.stringify(LIB('sandbox.mjs'))});
  const d = locate(${JSON.stringify(ref)});
  const r = await checkObject(d, await build(d, {}));
  await endSandbox();
  console.log(JSON.stringify(r));
`,
      ],
      {
        cwd: ws,
        env: { ...process.env, CAD_WORKSPACE: ws, CAD_TRUSTED: path.join(ws, '.trusted.json'), CAD_NO_CACHE: '1' },
      },
    ),
  );

// (paths in findings read with forward slashes, so that a fixture written on one system matches on Windows)
const slashes = (x) => JSON.parse(JSON.stringify(x).replaceAll('\\\\', '/'));

test("a board's check gives the raw-number finding's code and the warning for a variable with no rule, as an object's does", () => {
  const { ws, cad, done } = boardWorkspace();
  try {
    const run = cad.with({ env: { CAD_NO_CACHE: '1' } }),
      j = JSON.parse(run.run('check', 'p/b', '--json').stdout);
    const lint = j.findings.filter((f) => f.code === 'lint.numbers');
    assert.equal(lint.length, 1, `one raw-number finding, with its code (got ${JSON.stringify(j.findings)})`);
    assert.equal(lint[0].level, 'pass');
    const none = j.findings.find((f) => f.code === 'var.no-rule');
    assert.ok(none, `a warning for the variable with no rule (got ${JSON.stringify(j.findings.map((f) => f.code))})`);
    assert.equal(none.level, 'warn');
    assert.deepEqual(none.refs.variables, ['w']);
    // and @rulecad/cad/check gives a program the same findings, about the same board (the command adds the answer's
    // own keys, issue #504: its format, the command, and the board as its subject and kind; and the tally of its
    // findings, issue #526)
    const lib = checkInLibrary(ws, 'p/b');
    const { findings, format, command, subject, kind, tally, ...about } = j;
    assert.deepEqual([format, command, subject, kind], ['rulecad.check/1', 'check', 'p/b', 'board']);
    assert.deepEqual(
      tally,
      Object.fromEntries(
        ['pass', 'info', 'warn', 'fail'].map((l) => [l, findings.filter((f) => f.level === l).length]),
      ),
    );
    assert.deepEqual(lib.about, about);
    assert.deepEqual(lib.findings, findings);
  } finally {
    done();
  }
});

test("checkObject gives the template box's findings as cad check --json gave them before they moved into the library", () => {
  const { ws, done } = workspace();
  try {
    fs.cpSync(new URL('../create-rulecad/template/', CAD), ws, { recursive: true });
    // (check-object-box.json: `cad check home/box --json` on the starter template, before issue #498, with no cache)
    const before = JSON.parse(fs.readFileSync(new URL('./check-object-box.json', import.meta.url), 'utf8'));
    const { findings, ...about } = before;
    const now = slashes(checkInLibrary(ws, 'home/box'));
    assert.deepEqual(now.about, about);
    // (the one finding added since: how many of its variables are bare numbers, issue #544)
    const isShare = (f) => f.code === 'vars.literal';
    assert.deepEqual(
      now.findings.filter(isShare).map((f) => [f.level, f.values]),
      [['info', { literal: 2, total: 6 }]],
    );
    assert.deepEqual(
      now.findings.filter((f) => !isShare(f)),
      findings,
    );
  } finally {
    done();
  }
});

test('a release is refused on any finding cad check fails, not on raw numbers and print checks alone', () => {
  const { ws, cad, done } = workspace();
  try {
    cad('new', 'demo/block');
    // a key the object's schema does not have: cad check fails it, and the build reads past it
    const file = path.join(ws, 'projects/demo/objects/block.json'),
      json = JSON.parse(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, JSON.stringify({ ...json, colour: 'red' }, null, 2));
    cad.refused('schema', 'check', 'demo/block');
    const out = cad.refused('fix the check first', 'release', 'demo/block', '-m', 'First', '--dry-run');
    assert.match(out, /colour/, `the refusal names what failed (it said ${out})`);
  } finally {
    done();
  }
});
