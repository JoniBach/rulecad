// cad's tests of the notes for AI agents (issue #427): AGENTS.md is a short core that every workspace gets, and what
// only some designs need (frames, machines, boards, enclosures, gears, optimised parts and more) is a topic note in
// packages/cad/agents/, which `cad agents <topic>` copies into the workspace and links from CLAUDE.md. cad check names
// the command the first time a design uses a topic whose note the workspace lacks. The shared helpers are in
// ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAD, workspace, write } from './helpers.mjs';

const at = (p) => fileURLToPath(new URL(p, CAD));
const read = (p) => fs.readFileSync(at(p), 'utf8');
const CORE = read('./AGENTS.md');
const NOTES = (fs.existsSync(at('./agents/')) ? fs.readdirSync(at('./agents/')) : [])
  .filter((f) => f.endsWith('.md'))
  .map((f) => f.slice(0, -3))
  .sort();
// The topics the core lists, each as `npx cad agents <topic>`
const listed = [...CORE.matchAll(/`npx cad agents ([a-z][a-z-]*)`/g)].map((m) => m[1]);

test('the core AGENTS.md is at most 80 lines and 10 KB, and the template is a copy of it', () => {
  const lines = CORE.split('\n').length - (CORE.endsWith('\n') ? 1 : 0);
  assert.ok(lines <= 80, `AGENTS.md is ${lines} lines`);
  assert.ok(Buffer.byteLength(CORE) <= 10 * 1024, `AGENTS.md is ${Buffer.byteLength(CORE)} bytes`);
  assert.equal(read('../create-rulecad/template/AGENTS.md'), CORE);
});

test('every topic the core lists is a note, and every note is listed', () => {
  assert.ok(listed.length >= 8, `the core lists ${listed.join(', ')}`);
  assert.deepEqual([...new Set(listed)].sort(), NOTES);
  for (const n of ['frames', 'machines', 'boards', 'optimise', 'enclosures', 'gears'])
    assert.ok(NOTES.includes(n), `a note on ${n}`);
  // the package ships them
  assert.ok(JSON.parse(read('./package.json')).files.includes('agents'), "agents/ is in the package's files");
});

test('every EXAMPLES chapter a note points at exists, and the gears and enclosures notes point at theirs', () => {
  const chapters = new Map([...read('./EXAMPLES.md').matchAll(/^## (\d+)\. (.*)$/gm)].map((m) => [Number(m[1]), m[2]]));
  const pointed = {};
  for (const n of ['AGENTS', ...NOTES.map((x) => `agents/${x}`)]) {
    const text = read(`./${n}.md`);
    pointed[n] = [...text.matchAll(/EXAMPLES chapters? (\d+(?:(?:, | and )\d+)*)/g)].flatMap((m) =>
      m[1].split(/, | and /).map(Number),
    );
    for (const c of pointed[n])
      assert.ok(chapters.has(c), `${n}.md points at EXAMPLES chapter ${c}, which isn't there`);
  }
  assert.deepEqual(pointed['agents/gears'].filter((c) => [8, 9].includes(c)).sort(), [8, 9]);
  assert.match(chapters.get(8), /Gears/);
  assert.ok(pointed['agents/enclosures'].includes(6));
  assert.match(chapters.get(6), /a case that reads it/);
  // the enclosures note says what wallOpening's at is, the gears note how a pair is drawn and checked
  assert.match(read('./agents/enclosures.md'), /wallOpening/);
  assert.match(read('./agents/gears.md'), /centre distance/);
  assert.match(read('./agents/gears.md'), /module/);
});

test('cad agents <topic>: the note into agents/, linked from CLAUDE.md once, kept when edited unless --force; an unknown topic is refused with the list', () => {
  const { ws, cad, done } = workspace();
  try {
    fs.writeFileSync(path.join(ws, 'CLAUDE.md'), 'Our own notes.\n');
    assert.match(cad('agents', 'gears'), /wrote agents\/gears\.md/);
    assert.equal(fs.readFileSync(path.join(ws, 'agents/gears.md'), 'utf8'), read('./agents/gears.md'));
    assert.equal(fs.readFileSync(path.join(ws, 'CLAUDE.md'), 'utf8'), 'Our own notes.\n\n@agents/gears.md\n');
    cad('agents', 'gears');
    assert.equal(
      fs.readFileSync(path.join(ws, 'CLAUDE.md'), 'utf8'),
      'Our own notes.\n\n@agents/gears.md\n',
      'linked once',
    );
    // the core beside it: each linked once, in the order written
    cad('agents');
    cad('agents', 'enclosures');
    assert.equal(
      fs.readFileSync(path.join(ws, 'CLAUDE.md'), 'utf8'),
      'Our own notes.\n\n@agents/gears.md\n\n@AGENTS.md\n\n@agents/enclosures.md\n',
    );
    assert.equal(fs.readFileSync(path.join(ws, 'agents/enclosures.md'), 'utf8'), read('./agents/enclosures.md'));
    // edited here: kept, unless --force
    fs.appendFileSync(path.join(ws, 'agents/gears.md'), '\n## Our house gears\n');
    cad.refused(
      /agents\/gears\.md here has been edited .*: it is kept as it is \(cad agents gears --force replaces it\)/,
      'agents',
      'gears',
    );
    assert.match(fs.readFileSync(path.join(ws, 'agents/gears.md'), 'utf8'), /Our house gears/);
    cad('agents', 'gears', '--force');
    assert.doesNotMatch(fs.readFileSync(path.join(ws, 'agents/gears.md'), 'utf8'), /Our house gears/);
    // an unknown topic: refused, naming the topics, and nothing written
    const refused = cad.refused(/no notes on "gearz" \(did you mean "gears"\?\)/, 'agents', 'gearz');
    for (const n of NOTES) assert.match(refused, new RegExp(`\\b${n}\\b`));
    assert.equal(fs.existsSync(path.join(ws, 'agents/gearz.md')), false);
    cad.refused(/no notes on "\.\.\/x"/, 'agents', '../x');
    const asData = cad.run('agents', 'gearz', '--json');
    assert.notEqual(asData.status, 0);
    assert.equal(JSON.parse(asData.stdout).error.code, 'agents.unknown', 'refused, as data, with its code');
    // --list names each topic, with what it is about
    const list = cad('agents', '--list');
    for (const n of NOTES) assert.match(list, new RegExp(`^  ${n} `, 'm'));
    assert.match(list, /npx cad agents <topic>/);
  } finally {
    done();
  }
});

// One rail held at its ends: the smallest frame there is (test/frame-sag.test.mjs's, shorter)
const rail = (ws) => {
  write(ws, 'projects/frame/project.json', { name: 'frame', material: 'PLA', objects: [] });
  write(ws, 'projects/frame/assemblies/rail.json', {
    title: 'One rail',
    kind: 'fit',
    items: [{ id: 'x1', beam: { profile: '2020-misumi-hfs5' }, from: [0, 0, 0], to: [300, 0, 0] }],
    frame: { supports: { 'x1.a': 'pinned', 'x1.b': 'resting' } },
  });
};
const hints = (findings) => findings.filter((x) => x.code === 'agents.topic');

test("a frame project's first cad check names cad agents frames, once, and not where the note is there", () => {
  const { ws, cad, done } = workspace();
  try {
    rail(ws);
    // no AGENTS.md: a workspace with no notes for agents is told nothing
    assert.deepEqual(hints(cad.findings('check', 'frame/rail', '--json')), []);
    cad('agents');
    const first = cad('check', 'frame/rail');
    assert.match(first, /^ {2}· .*npx cad agents frames/m);
    const said = hints(cad.findings('check', 'frame/rail', '--json'));
    assert.deepEqual(said, [], 'said once: the second check says nothing');
    // a workspace with the note is never told
    fs.rmSync(path.join(ws, '.cache'), { recursive: true, force: true });
    cad('agents', 'frames');
    assert.deepEqual(
      hints(cad.findings('check', 'frame/rail', '--json')).map((x) => x.refs.topic),
      ['assemblies'],
      'the frames note is there: only the assemblies note is named',
    );
  } finally {
    done();
  }
});

test('which topics a design uses: frames, machines, gears, boards, enclosures and optimised parts', async () => {
  const { topicsOf } = await import('../lib/agents.mjs');
  assert.deepEqual(topicsOf({ assembly: { items: [{ id: 'a', object: 'a' }] } }), ['assemblies']);
  assert.deepEqual(topicsOf({ assembly: { items: [{ id: 'x1', beam: {} }] } }), ['assemblies', 'frames']);
  assert.deepEqual(topicsOf({ assembly: { frame: { kind: 'box' } } }), ['assemblies', 'frames']);
  assert.deepEqual(topicsOf({ assembly: { task: {} } }), ['assemblies', 'machines']);
  assert.deepEqual(topicsOf({ assembly: { items: [{ id: 'm', motor: {} }] } }), ['assemblies', 'machines']);
  assert.deepEqual(topicsOf({ assembly: { guides: [{ kind: 'rail' }] } }), ['assemblies', 'machines']);
  assert.deepEqual(topicsOf({ assembly: { joints: [{ id: 's', mesh: {} }] } }), ['assemblies', 'gears']);
  assert.deepEqual(topicsOf({ object: {}, source: 'export const main = (v) => v.gears.spur({})' }), ['gears']);
  assert.deepEqual(topicsOf({ object: {}, source: "import { spur } from '@rulecad/gears'" }), ['gears']);
  assert.deepEqual(topicsOf({ object: {}, source: 'v.motors.nema17()' }), ['machines']);
  assert.deepEqual(topicsOf({ object: { engine: 'pcb' }, source: '' }), ['boards']);
  assert.deepEqual(topicsOf({ object: {}, source: 'v.shapes.wallOpening({})' }), ['enclosures']);
  assert.deepEqual(topicsOf({ object: {}, source: 'v.flexures.lamina({})' }), ['flexures']);
  assert.deepEqual(topicsOf({ object: {}, source: 'v.flexures.snapPin({})' }), [], 'a snap pin alone is a fixing');
  assert.deepEqual(topicsOf({ object: { analysis: [{}] }, source: '' }), ['optimise']);
  assert.deepEqual(topicsOf({ object: { variables: { p: { type: 'problem' } } }, source: '' }), ['optimise']);
  assert.deepEqual(topicsOf({ object: {}, source: 'return cuboid({})' }), []);
  // a comment's line is not a use
  assert.deepEqual(topicsOf({ object: {}, source: '// v.gears later\nreturn cuboid({})' }), []);
});

test("a board's first cad check names cad agents boards: a board is checked on a path of its own", () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/p/project.json', { name: 'p', objects: ['b'] });
    write(ws, 'projects/p/objects/b.json', {
      name: 'b',
      title: 'Board',
      version: '0.1.0',
      engine: 'pcb',
      role: 'board',
      uses: ['jlcpcb'],
      parts: { board: { label: 'PCB' } },
      variables: {
        w: { value: 30, unit: 'mm', rule: 'Width' },
        d: { value: 20, unit: 'mm', rule: 'Depth' },
        thickness: { value: 'jlcpcb.thickness', unit: 'mm', rule: 'Standard' },
      },
    });
    fs.writeFileSync(
      path.join(ws, 'projects/p/objects/b.js'),
      'export function main (v) { return { center: { x: 0, y: 0 }, width: v.w, height: v.d, thickness: v.thickness, parts: [], traces: [], silk: [], holes: [] } }\n',
    );
    cad('agents');
    const named = hints(cad.findings('check', 'p/b', '--json')).filter((x) => x.level === 'info');
    assert.deepEqual(
      named.map((x) => x.refs.command),
      ['npx cad agents boards'],
    );
    assert.deepEqual(hints(cad.findings('check', 'p/b', '--json')), [], 'said once');
  } finally {
    done();
  }
});
