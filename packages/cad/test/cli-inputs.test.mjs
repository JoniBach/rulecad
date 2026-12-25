// Small slips at cad's command line, each of which ended in a usage line with no reason, an error of Node's or a wrong
// result without a word (issue #541): an option whose value may be left out took the design's name as its value;
// --name=value was refused as an unknown option; a pose's joint with no value, a project with no "objects" list and a
// reader that left before the answer was printed each ended in an error of Node's; a third part of a design's name
// was dropped; a variant's name could name another folder for the files cad writes; and --depth 0 printed the whole
// tree. So were a Windows full path (read as a design "C") and a filament slot outside 1 to 16 (refused only at
// cad link or cad export, with no word of where it was). Each now ends in the right result or in one plain line. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { workspace, object, write, BOX, CAD } from './helpers.mjs';
import { parse } from '../lib/commands.mjs';
import { openWorkspace, withWorkspace } from '../lib/workspace.mjs';
import { readProblem } from '../lib/optimise.mjs';

// A box whose height is read from its width, so that cad why has a level to go down
const box = {
  variables: {
    w: { value: 20, unit: 'mm', rule: 'Width', tweak: { min: 10, max: 40 } },
    d: { value: 20, unit: 'mm', rule: 'Depth' },
    h: { value: 'w / 2', unit: 'mm', rule: 'Half the width' },
  },
};
// The width cad values gives for a design
const width = (cad, ref) => cad.json('values', ref, 'w', '--json').values.find((v) => v.name === 'w').value;
// The refusal a run printed with --json: its code and its words
const refusal = (cad, ...args) => {
  const r = cad.run(...args, '--json');
  assert.equal(r.status, 1, r.out);
  assert.ok(r.json?.error, `no refusal printed:\n${r.out}`);
  return r.json.error;
};

test('an option whose value may be left out does not take the name after it as its value', () => {
  // as the command line is read: --sweep, --watch, --nut and --assembly each leave a name with a / in it alone
  const sweep = parse(['check', '--sweep', 'home/lid']);
  assert.deepEqual([sweep.o.sweep, sweep.pos], [true, ['check', 'home/lid']]);
  const watch = parse(['optimise', '--watch', 'home/arm']);
  assert.deepEqual([watch.o.watch, watch.pos], [true, ['optimise', 'home/arm']]);
  const nut = parse(['add', 'fasten', '--nut', 'home/lid', '--screw', 'M3 cap']);
  assert.deepEqual([nut.o.nut, nut.pos], [true, ['add', 'fasten', 'home/lid']]);
  const made = parse(['new', '--assembly', 'frame/box']);
  assert.deepEqual([made.o.assembly, made.pos], [true, ['new', 'frame/box']]);
  // (a path as Windows writes it is what the command is about too)
  const windows = parse(['check', '--sweep', 'projects\\home\\objects\\lid.json']);
  assert.deepEqual([windows.o.sweep, windows.pos], [true, ['check', 'projects\\home\\objects\\lid.json']]);
  // a value that is no name is still its value
  assert.equal(parse(['check', '--sweep', 'hinge', 'home/lid']).o.sweep, 'hinge');
  assert.equal(parse(['optimise', 'home/arm', '--watch', '8091']).o.watch, '8091');
  // and the command itself: the check runs, where it printed its usage line
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'home/box', box, BOX);
    const findings = cad.findings('check', '--sweep', 'home/box', '--json');
    assert.ok(findings.length > 0 && !findings.some((x) => x.level === 'fail'), JSON.stringify(findings));
  } finally {
    done();
  }
});

test("an option's value may be joined to it by an =, and a flag given a value that way is refused by name", () => {
  const { o } = parse(['release', 'home/box', '--bump=minor', '-m', 'x', '--trailer=A: b=c']);
  assert.deepEqual([o.bump, o.m, o.trailer], ['minor', 'x', 'A: b=c']);
  assert.equal(parse(['check', 'home/lid', '--sweep=hinge']).o.sweep, 'hinge');
  assert.equal(parse(['check', 'home/lid', '--sweep=']).o.sweep, true, 'an optional value left empty is left out');
  assert.deepEqual(parse(['optimise', 'home/arm', '--watch', '--allow-host=a', '--allow-host', 'b']).o['allow-host'], [
    'a',
    'b',
  ]);
  for (const [args, code, words] of [
    [['release', 'home/box', '--bump='], 'option.value', /--bump needs a value/],
    [['values', 'home/box', '--json=yes'], 'option.value', /--json takes no value/],
    [['release', 'home/box', '--bumpp=minor'], 'option.unknown', /no option --bumpp \(did you mean --bump\?\)/],
    [['status', 'home', '--bump=minor'], 'option.not-taken', /cad status takes no --bump/],
  ])
    assert.throws(
      () => parse(args),
      (e) => e.code === code && words.test(e.message),
      args.join(' '),
    );
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'home/box', box, BOX);
    // (it was refused: no option --bump=minor)
    const said = cad.json('release', 'home/box', '--bump=minor', '-m', 'x', '--dry-run', '--json');
    assert.equal(said.releases[0].tag, 'home/box@0.1.0');
    assert.equal(refusal(cad, 'values', 'home/box', '--json=yes').code, 'option.value');
  } finally {
    done();
  }
});

test('cad why --depth 0 gives the value alone, and a depth that is no whole number is refused', () => {
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'home/box', box, BOX);
    const names = (tree) => (tree.reads ?? []).map((n) => n.name);
    assert.deepEqual(names(JSON.parse(cad('why', 'home/box.h', '--json'))), ['w'], 'with no --depth: what it reads');
    assert.deepEqual(names(JSON.parse(cad('why', 'home/box.h', '--depth', '0', '--json'))), []);
    assert.deepEqual(names(JSON.parse(cad('why', 'home/box.h', '--depth=1', '--json'))), ['w']);
    assert.doesNotMatch(cad('why', 'home/box.h', '--depth', '0'), /^\s+w = /m, 'in words too');
    for (const depth of ['abc', '-1', '1.5']) {
      const e = refusal(cad, 'why', 'home/box.h', '--depth', depth);
      assert.equal(e.code, 'option.value');
      assert.match(e.message, /--depth takes a whole number of levels/);
    }
  } finally {
    done();
  }
});

test("a pose's joint with no value is refused by name", () => {
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'home/box', box, BOX);
    cad('new', 'home/lid', '--assembly');
    cad('add', 'item', 'home/lid', '--id', 'base', '--object', 'box');
    cad('add', 'item', 'home/lid', '--id', 'lid', '--object', 'box', '--at', '0,0,20');
    cad('add', 'joint', 'home/lid', '--id', 'hinge', '--type', 'revolute', '--parent', 'base', '--child', 'lid');
    // (it ended in Node's "Cannot read properties of undefined")
    for (const odd of ['hinge', 'hinge=', '=90']) {
      const e = refusal(cad, 'add', 'pose', 'home/lid', '--name', 'open', odd);
      assert.equal(e.code, 'command.usage', odd);
      assert.ok(e.message.includes(`"${odd}" isn't joint=value`), e.message);
    }
    assert.match(cad('add', 'pose', 'home/lid', '--name', 'open', 'hinge=90'), /added a pose/);
  } finally {
    done();
  }
});

test('a project.json with no "objects" list is a project with no objects', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'projects/bare/project.json', { name: 'bare', material: 'PLA' });
    // (cad release ended in Node's "p.objects is not iterable")
    const said = cad.json('release', 'bare', '-m', 'Nothing yet', '--dry-run', '--json');
    assert.deepEqual(said.releases[0].objects, {});
    cad('release', 'bare', '--all', '-m', 'Nothing yet', '--dry-run');
    assert.match(cad('status', 'bare'), /^bare\n$/);
  } finally {
    done();
  }
});

test("a design's name with a third part is refused, where the part was dropped without a word", () => {
  const { ws, cad, done } = workspace();
  const there = (f) => fs.existsSync(path.join(ws, f));
  try {
    object(ws, 'home/box', box, BOX);
    // (cad new home/a/b made the object home/a)
    let e = refusal(cad, 'new', 'home/a/b');
    assert.equal(e.code, 'command.usage');
    assert.match(e.message, /"home\/a\/b" has too many parts/);
    assert.ok(!there('projects/home/objects/a.json') && !there('projects/home/objects/a.js'), 'nothing is made');
    // (and every other command went on with home/box)
    for (const args of [
      ['values', 'home/box/extra'],
      ['why', 'home/box/extra.w'],
      ['set', 'home/box/extra', 'w=30'],
      ['add', 'item', 'home/lid/extra', '--id', 'a', '--object', 'box'],
      ['release', 'home/box/extra', '-m', 'x', '--dry-run'],
    ]) {
      e = refusal(cad, ...args);
      assert.equal(e.code, 'command.usage', args.join(' '));
      assert.match(e.message, /has too many parts: a design is named <project>\/<name>/, args.join(' '));
    }
    assert.equal(
      JSON.parse(fs.readFileSync(path.join(ws, 'projects/home/objects/box.json'), 'utf8')).variables.w.value,
      20,
    );
    // a design named by the path of its file has more parts, and is read as it was
    assert.equal(width(cad, 'projects/home/objects/box.json'), 20);
  } finally {
    done();
  }
});

test("a variant's name that could name another folder is refused before a file is written under it", () => {
  const { ws, cad, done } = workspace();
  try {
    object(
      ws,
      'home/box',
      { ...box, variants: { '../../../up': { w: 30 }, 'deep/er': { w: 30 }, wide: { w: 30 } } },
      BOX,
    );
    // (cad export home/box:../../../up wrote exports/up.3mf)
    for (const variant of ['../../../up', 'deep/er', '..']) {
      const out = cad.refused('holds a slash, a backslash or two dots together', 'export', `home/box:${variant}`);
      assert.ok(out.includes(`the variant name "${variant}"`), out);
    }
    // (cad compare is given its variants alone, after the design, and wrote its picture where they led)
    for (const pair of [
      ['../../../up', 'wide'],
      ['wide', 'deep/er'],
    ])
      cad.refused('holds a slash, a backslash or two dots together', 'compare', 'home/box', ...pair);
    // (a command that takes an assembly builds no variant: of an object named with such a one it says that it is an
    // object, as of any other, not that there is nothing of that name)
    for (const command of ['kit', 'plates', 'list']) cad.refused('home/box is an object', command, 'home/box:deep/er');
    assert.ok(!fs.existsSync(path.join(ws, 'exports')), 'nothing is written');
    assert.ok(!fs.existsSync(path.join(ws, '.preview')), 'no picture either');
    assert.equal(width(cad, 'home/box:wide'), 30, 'a plain name is a variant as before');
  } finally {
    done();
  }
});

test("a problem's variant that could name another folder is refused when the problem is read", async () => {
  const { ws, done } = workspace();
  try {
    // (a part's analysis names a problem with its variant, and its picture's name is made from both)
    write(ws, 'projects/home/project.json', { name: 'home', material: 'PLA', objects: [] });
    write(ws, 'projects/home/problems/arm.json', {
      title: 'Arm',
      material: 'pla',
      cell: 1,
      volume: 0.5,
      thickness: 4,
      space: { at: [12, 0], size: [30, 12] },
      supports: [{ at: [0, 0], r: 1.6 }],
      loads: [{ at: [24, 0], r: 1.2, force: [0, -10] }],
      variants: { '../../../up': {}, wide: {} },
    });
    const read = (ref) => withWorkspace(openWorkspace(ws), () => readProblem('home', ref));
    await assert.rejects(read('arm:../../../up'), /the variant name "\.\.\/\.\.\/\.\.\/up" holds a slash/);
    assert.ok((await read('arm:wide')).problem, 'a plain name is a variant as before');
  } finally {
    done();
  }
});

// What stands in for a reader that has left (cad measured --export | head -2): every write to stdout fails as the
// system fails a write to a closed pipe
const CLOSED_PIPE = `const gone = () => Object.assign(new Error('write EPIPE'), { code: 'EPIPE', errno: -32, syscall: 'write' });
process.stdout._write = (chunk, encoding, done) => done(gone());
process.stdout._writev = (chunks, done) => done(gone());
`;

test('a reader that leaves before cad has printed its answer ends no command in a stack trace', () => {
  const { ws, cad, done } = workspace();
  try {
    // a figure measured here that the kit lacks, so that cad measured --export has a diff to print
    const kit = JSON.parse(fs.readFileSync(new URL('../rules/x1c.json', CAD), 'utf8'));
    kit.rules.hole_comp = { ...kit.rules.hole_comp, value: 0.15, kind: 'measured', checked: '2026-12-01' };
    write(ws, 'rules/x1c.json', `${JSON.stringify(kit, null, 2)}\n`);
    write(ws, 'projects/bare/project.json', { name: 'bare', material: 'PLA', objects: [] });
    assert.match(cad('measured', '--export'), /^--- a\/packages\/rules\/x1c\.json/, 'with a reader, the diff');
    write(ws, 'closed-pipe.mjs', CLOSED_PIPE);
    const left = cad.with({ node: ['--import', pathToFileURL(path.join(ws, 'closed-pipe.mjs')).href] });
    // (the diff is written to stdout directly: it ended in Node's "Unhandled 'error' event", exit 1)
    for (const args of [['measured', '--export'], ['status'], ['help']]) {
      const r = left.run(...args);
      assert.equal(r.status, 0, `cad ${args.join(' ')}\n${r.out}`);
      assert.equal(r.stdout, '');
      assert.doesNotMatch(r.stderr, /EPIPE|node:events|^\s+at /m, `cad ${args.join(' ')}`);
    }
  } finally {
    done();
  }
});

test('cad remove keeps the key after the one it takes out, however the file spells it, and cad set refuses a key written twice', () => {
  const { ws, cad, done } = workspace();
  const file = path.join(ws, 'projects/home/objects/box.json');
  const variable = (name, value) => `"${name}": { "value": ${value}, "unit": "mm", "rule": "A side" }`;
  try {
    object(ws, 'home/box', box, BOX);
    // "\\u0064" is "d", as a program that escapes its keys writes it
    const text = (variables) =>
      `{ "name": "box", "title": "box", "version": "0.1.0", "variables": { ${variables} } }\n`;
    fs.writeFileSync(
      file,
      text([variable('spare', 3), variable('\\u0064', 20), variable('w', 20), variable('h', 10)].join(', ')),
    );
    cad('remove', 'home/box', 'spare');
    // (the key after it went too, where its text was not what cad would have written for it)
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(file, 'utf8')).variables), ['d', 'w', 'h']);
    fs.writeFileSync(
      file,
      text([variable('w', 20), variable('d', 20), variable('h', 10), variable('w', 30)].join(', ')),
    );
    const e = refusal(cad, 'set', 'home/box', 'w=40');
    assert.equal(e.code, 'edit.twice');
    assert.match(e.message, /variables\.w is written twice in the file/);
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /40/, 'nothing is written');
  } finally {
    done();
  }
});

test("a design named by its file's full path is read, a variant after it too, and a Windows drive is no design's name", () => {
  const { ws, cad, done } = workspace();
  try {
    object(ws, 'home/box', { ...box, variants: { wide: { w: 30 } } }, BOX);
    // (on Windows the full path opens with a drive, C:\\, and was read as a design "C" with a variant)
    const file = fs.realpathSync.native(path.join(ws, 'projects/home/objects/box.json'));
    assert.equal(width(cad, file), 20);
    assert.equal(width(cad, `${file}:wide`), 30);
    // a full path to nothing is refused by all of it, on every system
    for (const gone of ['C:\\work\\p\\objects\\a.json', 'C:/work/p/objects/a.json']) {
      const e = refusal(cad, 'values', gone);
      assert.doesNotMatch(e.message, /\(got "C"\)|the variant name/, e.message);
      assert.match(e.message, /name a design as <project>\/<object>|"C:" is not a plain name/, e.message);
    }
  } finally {
    done();
  }
});

test('a filament slot that is no AMS slot is refused when it is set, and by name when it is read', () => {
  const { ws, cad, done } = workspace();
  const file = path.join(ws, 'projects/home/project.json');
  try {
    object(ws, 'home/box', box, BOX);
    const before = fs.readFileSync(file, 'utf8');
    // (each was written, and stopped cad link or cad export later on)
    for (const slot of ['0', '17', '1.5']) {
      const e = refusal(cad, 'set', 'home', `filaments.base.slot=${slot}`);
      assert.equal(e.code, 'schema', slot);
      assert.match(e.message, /filaments\.base\.slot/);
      assert.equal(fs.readFileSync(file, 'utf8'), before, 'nothing is written');
    }
    cad('set', 'home', 'filaments.base.slot=16');
    // one written by hand is said by its place in the file, before anything is made
    const own = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const slot of [0, 17]) {
      write(ws, 'projects/home/project.json', { ...own, filaments: { base: { slot } } });
      for (const cmd of ['export', 'link']) {
        const e = refusal(cad, cmd, 'home/box');
        assert.equal(e.code, 'schema', cmd);
        assert.ok(e.message.includes(`project.json: filaments.base.slot is ${slot}, and an AMS slot is`), e.message);
      }
    }
    assert.ok(!fs.existsSync(path.join(ws, 'exports')), 'no print file is written');
  } finally {
    done();
  }
});
