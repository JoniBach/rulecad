// --json on every command (issue #505): a command whose row in the table (lib/commands.mjs) names --json answers with
// data, JSON a program can read, and any other refuses --json by a code, the refusal itself as data, so that a program
// that asks for data never reads words with exit 0. Each row of the table is run once here, in one workspace, with
// --json. Before, every command took --json and status, diff, release, link, printed, trust, agents, measure, compare,
// match, import-kle, rules draw and animate printed words with it; and an object's cad set answered with an absolute
// path and none of the changes the other edits give. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { workspace, fastened, object, BOX } from './helpers.mjs';
import { COMMANDS } from '../lib/commands.mjs';
import { validate, schema } from '../lib/schema.mjs';
import { FORMAT } from '../lib/answer.mjs';

// One command line for each row of the table, with --json added when it is run. A function is given the workspace,
// for a line that names a file made by a line before it. Every row has one (the first test holds that), so a new
// command comes with its line here.
const LINES = {
  new: ['new', 'demo/extra', '--dry-run'],
  coupons: ['coupons'],
  'import-kle': ['import-kle', 'layout.json', 'demo/keys'],
  clone: ['clone', 'board.kicad_pcb', 'board'],
  agents: ['agents'],
  trust: ['trust'],
  rules: ['rules', 'demo/base'],
  'rules check': ['rules', 'check', 'x1c'],
  'rules update': ['rules', 'update', 'x1c', '--dry-run'],
  'rules list': ['rules', 'list', 'nema'],
  'rules find': ['rules', 'find', 'nema'],
  'rules draw': ['rules', 'draw', 'x1c'],
  'rules draft': ['rules', 'draft', 'profile', 'my_profile'],
  values: ['values', 'demo/base'],
  set: ['set', 'demo/base', 'hole_depth=8', '--dry-run'],
  add: ['add', 'fit', 'demo/joint', '--a', 'bracket', '--b', 'base', '--min', '0', '--dry-run'],
  move: ['move', 'demo/joint', 'bracket', '--at', '0,0,4', '--dry-run'],
  remove: ['remove', 'demo/joint', 'fits.0', '--dry-run'],
  why: ['why', 'demo/base.tall'],
  check: ['check', 'demo/base'],
  preview: ['preview', 'demo/base'],
  animate: ['animate', 'demo/base'],
  optimise: ['optimise', 'demo/arm'],
  export: ['export', 'demo/base', '--stl'],
  show: ['show', 'demo/base'],
  link: ['link', 'demo/base'],
  status: ['status', 'demo'],
  release: ['release', 'demo/base', '-m', 'The first', '--dry-run'],
  history: ['history', 'demo/base'],
  diff: ['diff', 'demo/box', '0.1.0'],
  printed: ['printed', 'demo/base', '--result', 'ok'],
  machine: ['machine', 'demo/joint'],
  plot: ['plot', 'demo/joint'],
  order: ['order', 'demo/joint'],
  plates: ['plates', 'demo/joint'],
  kit: ['kit', 'demo/joint'],
  list: ['list', 'demo/joint'],
  frame: ['frame', 'demo/joint'],
  beams: ['beams', 'demo/joint'],
  wires: ['wires', 'demo/joint'],
  measured: ['measured', 'demo/joint', '--table'],
  measure: (ws) => ['measure', stl(ws), '--no-pictures'],
  match: (ws) => ['match', 'demo/base', stl(ws), '--no-pictures'],
  variants: ['variants', 'demo/box'],
  compare: ['compare', 'demo/box', 'plain', 'wide'],
  help: ['help', 'status'],
};
// The commands that answer only of a machine (a task or a gait) or a generated frame, which their own tests build
// (machine.test.mjs, frame-*.test.mjs): here, where the assembly has neither, each refuses, as data and by a code of
// its own. Every other command that takes --json answers here.
const REFUSE_HERE = ['machine', 'plot', 'frame'];
// The commands that answer in the published shape with a format (schemas/check-output.schema.json): those this
// issue gave --json, and those that gave it before with findings. The others' data is their own (cad values, cad
// rules list, ...), said in the README, and printed as it was
const SHAPED = [
  'new',
  'coupons',
  'agents',
  'trust',
  'rules draft',
  'set',
  'add',
  'move',
  'remove',
  'check',
  'preview',
  'export',
  'show',
  'link',
  'status',
  'release',
  'diff',
  'printed',
  'plates',
  'measured',
  'measure',
  'match',
  'compare',
];
// The STL cad export wrote of demo/base (export runs before measure and match)
const stl = (ws) => {
  const dir = path.join(ws, 'exports', 'demo');
  return path.join(
    'exports',
    'demo',
    fs.readdirSync(dir).find((f) => f.endsWith('.stl')),
  );
};

test('every command in the table has a line in this test', () => {
  assert.deepEqual(
    COMMANDS.map((r) => r.name).filter((n) => !LINES[n]),
    [],
    'a command with no line here: add one to LINES',
  );
  assert.deepEqual(
    Object.keys(LINES).filter((n) => !COMMANDS.some((r) => r.name === n)),
    [],
    'a line for no command',
  );
});

test('every command that takes --json answers with JSON, and every other refuses --json by a code', () => {
  // (a show target of the workspace's own, that shows nothing: cad trust, run before cad show, trusts it)
  const { ws, cad, done } = workspace({ targets: { show: 'mine/show.mjs' } });
  try {
    fs.mkdirSync(path.join(ws, 'mine'));
    fs.writeFileSync(path.join(ws, 'mine', 'show.mjs'), 'export async function show() {}\n');
    fastened(ws).write();
    object(
      ws,
      'demo/box',
      {
        variables: {
          w: { value: 20, unit: 'mm', rule: 'Wide', tweak: { min: 10, max: 40 } },
          d: { value: 20, unit: 'mm', rule: 'Deep' },
          h: { value: 10, unit: 'mm', rule: 'Tall' },
        },
        variants: { plain: {}, wide: { w: 30 } },
      },
      BOX,
    );
    // a small problem to optimise, as optimise.test.mjs's short arm
    fs.mkdirSync(path.join(ws, 'projects', 'demo', 'problems'));
    fs.writeFileSync(
      path.join(ws, 'projects', 'demo', 'problems', 'arm.json'),
      JSON.stringify({
        title: 'A short arm',
        material: 'pla',
        thickness: 4,
        cell: 1,
        volume: 0.5,
        steps: 30,
        space: { at: [12, 0], size: [30, 12] },
        keep: [
          { at: [0, 0], r: 4 },
          { at: [24, 0], r: 3 },
        ],
        avoid: [{ at: [0, 0], r: 1.6 }],
        supports: [{ at: [0, 0], r: 1.6 }],
        loads: [{ at: [24, 0], r: 1.2, force: [0, -10], case: 'down' }],
      }),
    );
    fs.writeFileSync(path.join(ws, 'layout.json'), '[["Q", "W"]]');
    // a release of demo/box to diff against, in a repository of the workspace's own
    const git = (...a) => execFileSync('git', a, { cwd: ws, encoding: 'utf8', stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'test@example.com');
    git('config', 'user.name', 'Test');
    git('config', 'commit.gpgsign', 'false');
    git('config', 'tag.gpgsign', 'false');
    fs.writeFileSync(
      path.join(ws, '.gitignore'),
      'node_modules\n.cache\nexports\n.preview\n.versions\n.trusted.json\n',
    );
    git('add', '-A');
    git('commit', '-q', '-m', 'The workspace');
    cad('release', 'demo/box', '-m', 'The first box');
    cad('set', 'demo/box', 'w=25');
    const wrong = [];
    for (const row of COMMANDS) {
      const line = LINES[row.name],
        args = [...(typeof line === 'function' ? line(ws) : line), '--json'],
        r = cad.run(...args),
        said = `cad ${args.join(' ')} (exit ${r.status}):\n${r.out.slice(0, 300)}`;
      const json = r.json;
      if (!row.options.includes('json')) {
        // refused, by its code, as data, naming the command it was for
        if (r.status !== 1 || json?.error?.code !== 'option.not-taken' || json.command !== row.name)
          wrong.push(`should refuse --json as option.not-taken: ${said}`);
        continue;
      }
      if (json === undefined || json === null || typeof json !== 'object') {
        wrong.push(`printed no JSON: ${said}`);
        continue;
      }
      if (json.error?.code === 'option.not-taken') wrong.push(`refused the --json its row names: ${said}`);
      else if (json.error && !REFUSE_HERE.includes(row.name)) wrong.push(`refused, where it should answer: ${said}`);
      else if (!json.error && REFUSE_HERE.includes(row.name))
        wrong.push(`answered: take it out of REFUSE_HERE: ${said}`);
      if (SHAPED.includes(row.name) && !json.error && (json.format !== FORMAT || json.command !== row.name))
        wrong.push(`should answer with its format and its command (${row.name}): ${said}`);
      // an answer with a format is in the published shape (schemas/check-output.schema.json)
      if (!Array.isArray(json) && json.format !== undefined) {
        const bad = validate(json, schema('check-output'));
        if (bad.length) wrong.push(`not in the published shape (${bad[0].path}: ${bad[0].message}): ${said}`);
      }
    }
    assert.deepEqual(wrong, []);
  } finally {
    done();
  }
});

test("an object's cad set --json answers as every edit does: the file in the workspace, each change, the checks", () => {
  const { ws, cad, done } = workspace();
  try {
    object(
      ws,
      'demo/box',
      {
        variables: {
          w: { value: 20, unit: 'mm', rule: 'Wide', tweak: { min: 10, max: 40 } },
          d: { value: 20, unit: 'mm', rule: 'Deep' },
          h: { value: 10, unit: 'mm', rule: 'Tall' },
        },
      },
      BOX,
    );
    // the keys README.md promises an edit's answer: command, file, written, dryRun, changes, findings
    let a = cad.json('set', 'demo/box', 'w=30', '--dry-run', '--json');
    assert.deepEqual(
      [a.format, a.command, a.subject, a.kind, a.file, a.written, a.dryRun],
      [FORMAT, 'set', 'demo/box', 'object', 'projects/demo/objects/box.json', false, true],
    );
    assert.deepEqual(a.changes, [{ op: 'set', path: 'variables.w.value', before: 20, after: 30 }]);
    assert.ok(
      a.findings.some((f) => f.code === 'schema' && f.level === 'pass'),
      'the checks it was held to',
    );
    assert.deepEqual(a.changed, ['w'], 'the names it changed, kept a release beside the changes');
    // written, and a new variable added whole
    a = cad.json('set', 'demo/box', 'w=30', '--json');
    assert.equal(a.written, true);
    assert.equal(a.dryRun, undefined);
    a = cad.json('set', 'demo/box', 'lip=2', '--new', '--unit', 'mm', '--rule', 'A lip', '--json');
    assert.deepEqual(a.changes, [{ op: 'add', path: 'variables.lip', after: { value: 2, unit: 'mm', rule: 'A lip' } }]);
    // each field given is a change of its own
    a = cad.json('set', 'demo/box', 'lip=3', '--rule', 'A deeper lip', '--json');
    assert.deepEqual(
      a.changes.map((c) => [c.path, c.before, c.after]),
      [
        ['variables.lip.value', 2, 3],
        ['variables.lip.rule', 'A lip', 'A deeper lip'],
      ],
    );
    // the same keys as a project's edit gives
    const p = cad.json('set', 'demo', 'title=Demo', '--dry-run', '--json');
    assert.deepEqual(
      Object.keys(p).filter((k) => !['assemblyKind'].includes(k)),
      Object.keys(cad.json('set', 'demo/box', 'w=31', '--dry-run', '--json')).filter((k) => k !== 'changed'),
    );
  } finally {
    done();
  }
});

test("cad measured --table --json names the printer's own rule set, whichever the project prints on", () => {
  const { ws, cad, done } = workspace();
  try {
    fastened(ws).write();
    cad('set', 'demo', 'printer=mk4');
    const a = cad.json('measured', 'demo/joint', '--table', '--json');
    assert.deepEqual(
      [a.format, a.command, a.subject, a.kind, a.printer],
      [FORMAT, 'measured', 'demo/joint', 'assembly', 'mk4'],
    );
    assert.ok(Array.isArray(a.rows) && a.rows.length, 'its rows beside the printer');
    assert.ok(
      a.rows.some((x) => x.name.startsWith('mk4.')),
      "the rows name the printer's rules by the same name",
    );
  } finally {
    done();
  }
});
