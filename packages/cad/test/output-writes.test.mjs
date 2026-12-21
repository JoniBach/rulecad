// What cad makes for the user goes into the workspace's exports/ and .preview/ folders, and only there: never through a
// link (issue #706). A workspace cloned from someone else may bring either folder, a project's folder in one, a kit's
// folder or one of the files as a link to a place outside. An ordinary command then wrote outside the workspace:
// `cad export home/block` overwrote a file elsewhere with the 3MF, or wrote it into a folder elsewhere; `cad kit` removed
// a folder elsewhere named like the kit, with all in it; `cad beams` and its jigs removed files elsewhere by the start
// of their names; and the pictures Chrome writes itself landed elsewhere. Each is now refused, naming the link, with
// nothing written or removed outside. The same guard keeps .cache/ (cache-writes.test.mjs) and .versions/
// (versions-writes.test.mjs). A frame's kit, sheets, jigs and pictures, slower to make, are tried in
// output-writes-kit.test.mjs. And a guard: every file of lib/ and bin/ writes and removes under exports/ and .preview/
// only through lib/own-files.mjs. On Windows a folder's link is made as a junction, which needs no extra rights; a test
// that needs a file's link is skipped where the system won't make one.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, object, cadIn, remove, CAD, runNode } from './helpers.mjs';

const WINDOWS = process.platform === 'win32';
// A link to a folder: a junction on Windows (no extra rights needed), a symbolic link elsewhere
const folderLink = (to, at) => {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.symlinkSync(to, at, WINDOWS ? 'junction' : 'dir');
};
// A link to a file, or false where the system won't make one (Windows without the rights)
const fileLink = (to, at) => {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  try {
    fs.symlinkSync(to, at, 'file');
    return true;
  } catch (e) {
    if (WINDOWS && e.code === 'EPERM') return false;
    throw e;
  }
};

// What stands in for Chrome: started as Chrome is, it writes a small file where its --screenshot= says, and notes
// that it ran in the file CAD_TEST_RAN names. preview.mjs starts Chrome as a program, without a shell, and on Windows
// a script cannot stand in for chrome.exe (the guard test below holds preview.mjs to the same rule on every system)
const STAND_IN = `import fs from 'node:fs';
const out = process.argv.find((a) => a.startsWith('--screenshot=')).slice('--screenshot='.length);
if (process.env.CAD_TEST_RAN) fs.appendFileSync(process.env.CAD_TEST_RAN, out + '\\n');
fs.writeFileSync(out, 'a picture');
`;
const NEEDS_STAND_IN = { skip: WINDOWS ? 'a script cannot stand in for chrome.exe on Windows' : false };
let standIn = null;
const chrome = () => {
  if (!standIn) {
    standIn = fs.mkdtempSync(path.join(os.tmpdir(), 'cad-output-chrome-'));
    const script = path.join(standIn, 'chrome.mjs'),
      quoted = (s) => `'${s.replaceAll("'", "'\\''")}'`;
    fs.writeFileSync(script, STAND_IN);
    fs.writeFileSync(
      path.join(standIn, 'chrome'),
      `#!/bin/sh\nexec ${quoted(process.execPath)} ${quoted(script)} "$@"\n`,
      {
        mode: 0o755,
      },
    );
  }
  return path.join(standIn, 'chrome');
};
after(() => {
  if (standIn) remove(standIn);
});

// A workspace with one object, home/block, and a folder outside it. cad runs with the stand-in for Chrome (where there
// is one), which notes each picture it is asked for in ran.txt, outside the workspace too
function setUp() {
  const w = workspace();
  const elsewhere = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-elsewhere-')));
  const notes = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-notes-')));
  object(
    w.ws,
    'home/block',
    { name: 'block', title: 'Block', version: '0.1.0', variables: { side: { value: 10, unit: 'mm', rule: 'A side' } } },
    "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.side, v.side, v.side], center: [v.side / 2, v.side / 2, v.side / 2] }) }\n",
  );
  fs.writeFileSync(
    path.join(w.ws, 'projects/home/project.json'),
    JSON.stringify({ name: 'home', material: 'PLA', objects: ['block'] }),
  );
  const ran = path.join(notes, 'ran.txt');
  const cad = cadIn(w.ws, {
    env: {
      CAD_TRUSTED: path.join(w.ws, '.trusted.json'),
      CAD_TEST_RAN: ran,
      ...(WINDOWS ? {} : { CAD_CHROME: chrome() }),
    },
  });
  const out = (...p) => path.join(elsewhere, ...p);
  return {
    ...w,
    cad,
    out,
    at: (...p) => path.join(fs.realpathSync(w.ws), ...p), // (as cad names it: the workspace's real path)
    // the pictures the stand-in for Chrome was asked for
    ran: () => (fs.existsSync(ran) ? fs.readFileSync(ran, 'utf8').split('\n').filter(Boolean) : []),
    // what is outside, every file in it with its text (or its size, for one that is not text)
    outside: () =>
      Object.fromEntries(
        fs
          .readdirSync(elsewhere, { recursive: true })
          .map(String)
          .filter((f) => fs.statSync(out(f)).isFile())
          .map((f) => [f.split(path.sep).join('/'), fs.readFileSync(out(f), 'utf8')])
          .sort(),
      ),
    done: () => {
      w.done();
      remove(elsewhere);
      remove(notes);
    },
  };
}

// The refusal: names the link, says it was not written through and what to do
const refusal = (name) =>
  new RegExp(
    `${name.split('/').join('[\\\\/]').replaceAll('.', '\\.')} is a link \\(or not a plain folder or file of this workspace's own[^]*did not write or remove anything through it[^]*remove ${name.split('/').join('[\\\\/]').replaceAll('.', '\\.')}`,
  );

test('cad export writes its 3MF into exports/ as before when nothing there is a link, whole and with nothing left beside it', () => {
  const { cad, at, done } = setUp();
  try {
    assert.match(cad('export', 'home/block'), /exports[\\/]home[\\/]block@0\.1\.0\.3mf/);
    const file = at('exports', 'home', 'block@0.1.0.3mf');
    assert.equal(fs.readFileSync(file).subarray(0, 2).toString(), 'PK', 'a 3MF (a zip)');
    cad('export', 'home/block'); // and again, over the one there
    assert.deepEqual(fs.readdirSync(at('exports', 'home')), ['block@0.1.0.3mf'], 'no half-written file beside it');
  } finally {
    done();
  }
});

test("(a) an export's file that is a link to a file outside, there or not yet there: nothing is written through it", (t) => {
  const { cad, at, out, outside, done } = setUp();
  try {
    fs.writeFileSync(out('precious.txt'), 'PRECIOUS');
    if (!fileLink(out('precious.txt'), at('exports', 'home', 'block@0.1.0.3mf')))
      return t.skip('this system makes no links to files without extra rights');
    cad.refused(refusal('exports/home/block@0.1.0.3mf'), 'export', 'home/block');
    assert.deepEqual(outside(), { 'precious.txt': 'PRECIOUS' }, 'the file the link leads to is unchanged');
    assert.ok(fs.lstatSync(at('exports', 'home', 'block@0.1.0.3mf')).isSymbolicLink(), 'the link is left as it is');
    // a link to a file not there yet
    fs.unlinkSync(at('exports', 'home', 'block@0.1.0.3mf'));
    fileLink(out('new.3mf'), at('exports', 'home', 'block@0.1.0.3mf'));
    cad.refused(refusal('exports/home/block@0.1.0.3mf'), 'export', 'home/block');
    assert.deepEqual(outside(), { 'precious.txt': 'PRECIOUS' }, 'nothing made outside');
  } finally {
    done();
  }
});

test("(b) a project's folder in exports/ that is a link to a folder outside: nothing is written there", () => {
  const { cad, at, out, outside, done } = setUp();
  try {
    folderLink(out(), at('exports', 'home'));
    cad.refused(refusal('exports/home'), 'export', 'home/block');
    assert.deepEqual(outside(), {}, 'nothing written outside the workspace');
    assert.ok(fs.lstatSync(at('exports', 'home')).isSymbolicLink(), 'the link is left as it is');
  } finally {
    done();
  }
});

test('(c) exports itself a link to a folder outside: nothing is written there', () => {
  const { cad, at, out, outside, done } = setUp();
  try {
    folderLink(out(), at('exports'));
    cad.refused(refusal('exports'), 'export', 'home/block');
    assert.deepEqual(outside(), {}, 'nothing written outside the workspace');
  } finally {
    done();
  }
});

test(
  "(e) .preview/, or a project's folder or a picture in it, a link: Chrome is not started and nothing is written outside",
  NEEDS_STAND_IN,
  () => {
    const { cad, at, out, outside, ran, done } = setUp();
    try {
      // as before, with nothing linked: the stand-in writes the picture outside the workspace, and cad puts it in place
      const made = cad('preview', 'home/block').trim().split('\n').at(-1);
      assert.equal(path.resolve(at(), made), at('.preview', 'home', 'block.png'));
      assert.equal(fs.readFileSync(at('.preview', 'home', 'block.png'), 'utf8'), 'a picture');
      assert.equal(ran().length, 1);
      assert.ok(!ran()[0].startsWith(at()), `Chrome writes its picture outside the workspace, not ${ran()[0]}`);
      remove(at('.preview'));
      // .preview/home a link to a folder outside
      folderLink(out(), at('.preview', 'home'));
      cad.refused(refusal('.preview/home'), 'preview', 'home/block');
      assert.deepEqual(outside(), {}, 'nothing written outside the workspace');
      fs.unlinkSync(at('.preview', 'home'));
      // .preview itself
      remove(at('.preview'));
      folderLink(out(), at('.preview'));
      cad.refused(refusal('.preview'), 'preview', 'home/block');
      assert.deepEqual(outside(), {}, 'nothing written outside the workspace');
      fs.unlinkSync(at('.preview'));
      // the picture's own file a link to a file outside
      fs.writeFileSync(out('precious.txt'), 'PRECIOUS');
      fileLink(out('precious.txt'), at('.preview', 'home', 'block.png'));
      cad.refused(refusal('.preview/home/block.png'), 'preview', 'home/block');
      assert.deepEqual(outside(), { 'precious.txt': 'PRECIOUS' }, 'the file the link leads to is unchanged');
      assert.equal(ran().length, 1, 'Chrome was not started for a picture that could not be put in place');
    } finally {
      done();
    }
  },
);

test('own-files.mjs: a file outside the workspace is the one place written as named; a refused link names itself', async () => {
  const ws = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-ownfiles-')));
  const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-outside-')));
  const was = process.cwd();
  try {
    process.chdir(ws); // (the workspace is the folder cad runs in)
    const own = await import(new URL('./lib/own-files.mjs', CAD).href);
    const at = (...p) => path.join(ws, 'exports', ...p);
    own.writeOutput(at('p', 'a.svg'), '<svg/>');
    own.writeOutput(at('p', 'b.3mf'), new Uint8Array([80, 75]));
    assert.equal(fs.readFileSync(at('p', 'b.3mf'), 'utf8'), 'PK', 'bytes are written as they are');
    own.copyOutput(at('p', 'a.svg'), at('p', 'kit', 'a.svg'));
    assert.equal(fs.readFileSync(at('p', 'kit', 'a.svg'), 'utf8'), '<svg/>');
    own.removeOutputsNamed(at('p'), 'a.', '.svg');
    assert.deepEqual(fs.readdirSync(at('p')).sort(), ['b.3mf', 'kit']);
    own.removeOutputFolder(at('p', 'kit'));
    own.removeOutput(at('p', 'b.3mf'));
    assert.deepEqual(fs.readdirSync(at('p')), []);
    // a path outside the workspace (one the user named) is written as it is
    own.writeOutput(path.join(outside, 'wiring.md'), 'wires');
    assert.equal(fs.readFileSync(path.join(outside, 'wiring.md'), 'utf8'), 'wires');
    // a link on the way: refused, code output.link, naming it; nothing written, removed or made
    folderLink(outside, at('q'));
    for (const go of [
      () => own.writeOutput(at('q', 'x.svg'), 'x'),
      () => own.copyOutput(path.join(outside, 'wiring.md'), at('q', 'y.svg')),
      () => own.removeOutput(at('q', 'wiring.md')),
      () => own.removeOutputFolder(at('q')),
      () => own.removeOutputsNamed(at('q'), 'wiring', '.md'),
    ])
      assert.throws(go, (e) => e.code === 'output.link' && e.file === at('q') && /exports.q is a link/.test(e.message));
    await assert.rejects(
      own.madeElsewhere(at('q', 'pcb.png'), () => assert.fail('the program is not started')),
      (e) => e.code === 'output.link',
    );
    assert.deepEqual(fs.readdirSync(outside), ['wiring.md']);
    // a picture another program writes is made outside the workspace, then put in place
    let where = null;
    assert.equal(
      await own.madeElsewhere(at('p', 'pcb.png'), (f) => {
        where = f;
        fs.writeFileSync(f, 'png');
      }),
      at('p', 'pcb.png'),
    );
    assert.ok(!where.startsWith(ws + path.sep), where);
    assert.equal(fs.existsSync(where), false, 'its temporary folder is cleared away');
    assert.equal(fs.readFileSync(at('p', 'pcb.png'), 'utf8'), 'png');
  } finally {
    process.chdir(was);
    remove(ws);
    remove(outside);
  }
});

test('own-files.mjs: a path the user gives that names the workspace another way (through a link above it) is still held to the guard', () => {
  // The workspace named as $CAD_WORKSPACE through a link above it (as /var is /private/var on macOS), and a path the
  // user gives (cad wires --out exports/...) read from the folder cad runs in, which the system names by its real path.
  // The two spellings differ, and the path was taken for one outside the workspace and written as named, straight
  // through a linked exports/ (an attack on the fix for issue #706). It is the workspace all the same: refused.
  const ws = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-ownfiles-')));
  const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-outside-')));
  const aliases = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-alias-')));
  try {
    const alias = path.join(aliases, 'ws');
    folderLink(ws, alias);
    const run = (code) =>
      runNode('the outputs written through the linked workspace', ['--input-type=module', '-e', code], {
        cwd: ws,
        env: { ...process.env, CAD_WORKSPACE: alias },
        encoding: 'utf8',
      }).trim();
    const own = JSON.stringify(new URL('./lib/own-files.mjs', CAD).href);
    const tryEach = `import path from 'node:path';
      const own = await import(${own});
      const said = [];
      const go = async (f) => { try { await f(); said.push('written'); } catch (e) { said.push(e.code); } };
      await go(() => own.writeOutput(path.resolve('exports', 'home', 'wiring.md'), 'wires'));
      await go(() => own.copyOutput(path.resolve('package.json'), path.resolve('exports', 'home', 'copy.json')));
      await go(() => own.removeOutput(path.resolve('exports', 'home', 'keep.txt')));
      await go(() => own.madeElsewhere(path.resolve('exports', 'home', 'pcb.png'), () => { throw new Error('started'); }));
      console.log(said.join(' '));`;
    fs.writeFileSync(path.join(ws, 'package.json'), '{}');
    // a plain exports/: written in the workspace, as named
    fs.mkdirSync(path.join(ws, 'exports'));
    assert.equal(run(tryEach.replace(/await go\(\(\) => own\.(remove|made)[^\n]*\n/g, '')), 'written written');
    assert.equal(fs.readFileSync(path.join(ws, 'exports', 'home', 'wiring.md'), 'utf8'), 'wires');
    // exports/ a link to a folder outside: each refused, nothing written, removed or made there
    remove(path.join(ws, 'exports'));
    fs.writeFileSync(path.join(outside, 'keep.txt'), 'KEEP');
    folderLink(outside, path.join(ws, 'exports'));
    assert.equal(run(tryEach), 'output.link output.link output.link output.link');
    assert.deepEqual(fs.readdirSync(outside), ['keep.txt'], 'nothing written or removed outside the workspace');
    // a path really outside the workspace is still written as named
    const elsewhere = path.join(outside, 'mine.md');
    assert.equal(
      run(`const own = await import(${own}); own.writeOutput(${JSON.stringify(elsewhere)}, 'x'); console.log('ok');`),
      'ok',
    );
    assert.equal(fs.readFileSync(elsewhere, 'utf8'), 'x');
  } finally {
    remove(aliases);
    remove(ws);
    remove(outside);
  }
});

// The guard. A file of lib/ or bin/ names a path in exports/ or .preview/ with paths.exports(...) or paths.preview(...),
// or a function that returns one (kit.mjs kitDir, beams.mjs sheetFile, jigs.mjs jigFile: known across files by name),
// or builds one from another (path.join(dir, ...)). What it writes, copies, moves or removes there goes through
// lib/own-files.mjs; and a program that writes a picture itself (@rulecad/pcb's png and schematicPng, Chrome's
// --screenshot) is never handed such a path.
// Node's writes and removals, and which of their arguments is the file written: the first, or the second for a copy,
// a move or a link (where the first is the file it comes from)
const WRITES =
  /\b(?:(writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream|writeText|openSync|rmSync|rm|unlinkSync|unlink|rmdirSync|mkdirSync|mkdir|remove|png|schematicPng)|(renameSync|rename|copyFileSync|copyFile|cpSync|cp|linkSync|symlinkSync))\(/g;
const OUTPUT = /\bpaths\.(?:exports|preview)\(/;
// the end of the block a name bound at `at` is seen in (the file's end for one bound at the top level)
function blockEnd(text, at) {
  let end = at;
  for (let depth = 0; end < text.length && depth >= 0; end++)
    depth += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0;
  return end;
}
// the arguments of a call whose ( is just before `at`, split at their own commas
function argsAt(text, at) {
  const args = [];
  let depth = 0,
    from = at;
  for (let i = at; i < text.length; i++) {
    const c = text[i];
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) {
      if (depth === 0) return [...args, text.slice(from, i)];
      depth--;
    } else if (c === ',' && depth === 0) {
      args.push(text.slice(from, i));
      from = i + 1;
    }
  }
  return [...args, text.slice(from)];
}
/**
 * The functions, by name, that return a path in exports/ or .preview/ in one source file's text: `const f = (..) =>
 * paths.exports(..)`, or a function whose body returns one. (Not one that only reads such a path, task.mjs relative.)
 * @param {string} text @returns {string[]}
 */
function outputFunctionsIn(text) {
  const names = [];
  for (const m of text.matchAll(/\b(\w+)\s*=\s*\([^)]*\)\s*=>\s*paths\.(?:exports|preview)\(/g)) names.push(m[1]);
  for (const m of text.matchAll(/\bfunction\s+(\w+)\s*\([^)]*\)\s*\{/g)) {
    const open = m.index + m[0].length;
    if (/\breturn\s+paths\.(?:exports|preview)\(/.test(text.slice(open, blockEnd(text, open)))) names.push(m[1]);
  }
  return names;
}
/**
 * The functions of one source file's text, with their parameters (plain names only), where their bodies start and
 * where they end: a body in braces at its closing brace, an arrow's expression where it ends.
 * @param {string} text @returns {{ name: string, params: (string | null)[], at: number, end: number }[]}
 */
function functionsIn(text) {
  const defs = [];
  for (const m of text.matchAll(
    /\bfunction\s+(\w+)\s*\(([^)]*)\)\s*\{|\b(\w+)\s*=\s*(?:async\s*)?\(([^)]*)\)\s*=>\s*(\{)?/g,
  )) {
    const at = m.index + m[0].length;
    defs.push({
      name: m[1] ?? m[3],
      params: (m[2] ?? m[4]).split(',').map((x) => /^\s*(\w+)\s*(?:=|$)/.exec(x)?.[1] ?? null),
      at,
      end:
        m[1] || m[5]
          ? blockEnd(text, at)
          : at + argsAt(text, at)[0].split(/;|\n(?=\s*(?:const|let|var|[\w.]+\s*=)\b)/)[0].length,
    });
  }
  return defs;
}
/**
 * The writes and removals under exports/ or .preview/ that bypass own-files.mjs in one source file's text.
 * @param {string} text @param {string[]} [known] functions of other files that return such a path
 * @returns {string[]} the names written, each as `name on line n`
 */
function outputWritesIn(text, known = []) {
  const BUILDS = (name) =>
    new RegExp(
      `(?:path\\.(?:join|resolve|dirname))\\(\\s*${name}\\b|\\b${name}\\s*\\(|\\b${name}\\.replace\\(|\\$\\{\\s*${name}\\s*\\}|^\\s*${name}\\s*(?:[,;)]|$)`,
    );
  const bound = new Map(); // name@at -> [name, at, end]
  const bind = (name, at, end = blockEnd(text, at)) => {
    if (!bound.has(`${name}@${at}`)) bound.set(`${name}@${at}`, [name, at, end]);
  };
  const callsKnown = (x) => known.some((f) => new RegExp(`\\b${f}\\s*\\(`).test(x));
  for (const m of text.matchAll(/\b(\w+)\s*=(?![=>])\s*(?:\([^)]*\)\s*=>\s*)?([^;\n]*)/g))
    if (OUTPUT.test(m[2]) || callsKnown(m[2])) bind(m[1], m.index);
  for (const f of [...outputFunctionsIn(text), ...known]) bind(f, 0);
  const defs = functionsIn(text);
  // whether the text `x`, at `i`, names a path in exports/ or .preview/
  const names = (x, i) =>
    OUTPUT.test(x) ||
    callsKnown(x) ||
    [...bound.values()].some(([name, at, end]) => i >= at && i < end && new RegExp(`\\b${name}\\b`).test(x));
  // and every name bound, where one of these is seen, to a path built from it (or got by calling it); and each
  // parameter of a function of this file that is called with one (kit.mjs put(f, text), plate3mf(ref, file))
  for (let more = true; more;) {
    more = false;
    for (const [name, at, end] of [...bound.values()])
      for (const m of text.slice(at, end).matchAll(/\b(\w+)\s*=(?![=>])\s*([^;\n]*)/g))
        if (m[1] !== name && BUILDS(name).test(m[2]) && !bound.has(`${m[1]}@${at + m.index}`)) {
          bind(m[1], at + m.index);
          more = true;
        }
    for (const d of defs)
      for (const m of text.matchAll(new RegExp(`\\b${d.name}\\(`, 'g'))) {
        if (/\bfunction\s*$/.test(text.slice(Math.max(0, m.index - 12), m.index))) continue; // (its own definition)
        argsAt(text, m.index + m[0].length).forEach((x, i) => {
          const p = d.params[i];
          if (p && !bound.has(`${p}@${d.at}`) && names(x, m.index)) {
            bind(p, d.at, d.end);
            more = true;
          }
        });
      }
  }
  return faultsIn(text, bound, callsKnown);
}

/**
 * The writes in one source file's text to a path in exports/ or .preview/: one named outright, got from a function
 * that returns one, or a name bound to one (`bound`, each where it is seen).
 * @param {string} text @param {Map<string, [string, number, number]>} bound @param {(x: string) => boolean} callsKnown
 * @returns {string[]}
 */
function faultsIn(text, bound, callsKnown) {
  const faults = [],
    line = (i) => text.slice(0, i).split('\n').length;
  for (const m of text.matchAll(WRITES)) {
    const args = argsAt(text, m.index + m[0].length),
      // (@rulecad/pcb's pictures take the circuit first, then the file)
      to = (m[1] ? (/png$/i.test(m[1]) ? args[1] : args[0]) : args[1]) ?? '';
    if (OUTPUT.test(to)) faults.push(`paths.exports/preview(...) on line ${line(m.index)}`);
    if (callsKnown(to)) faults.push(`${to.trim()} on line ${line(m.index)}`);
    for (const [name, at, end] of bound.values())
      if (m.index >= at && m.index < end && new RegExp(`\\b${name}\\b`).test(to))
        faults.push(`${name} on line ${line(m.index)}`);
  }
  // Chrome's --screenshot is never one of them either
  for (const m of text.matchAll(/--screenshot=\$\{\s*([^}]+)\}/g)) {
    if (OUTPUT.test(m[1]) || callsKnown(m[1])) faults.push(`--screenshot on line ${line(m.index)}`);
    for (const [name, at, end] of bound.values())
      if (m.index >= at && m.index < end && new RegExp(`\\b${name}\\b`).test(m[1]))
        faults.push(`--screenshot=${name} on line ${line(m.index)}`);
  }
  return [...new Set(faults)];
}

test("every write and removal under exports/ and .preview/ goes through lib/own-files.mjs, and Chrome's screenshot is made elsewhere", () => {
  const cadDir = fileURLToPath(CAD);
  const files = ['lib', 'bin'].flatMap((d) =>
    fs
      .readdirSync(path.join(cadDir, d), { recursive: true })
      .filter((f) => f.endsWith('.mjs'))
      .map((f) => `${d}/${f.split(path.sep).join('/')}`),
  );
  // the command's own file is named in parts, so runner.test.mjs does not take this for a test starting the command
  assert.ok(
    files.includes('lib/kit.mjs') &&
      files.includes('lib/cad-command.mjs') &&
      files.includes(['bin', 'cad.mjs'].join('/')),
  );
  const texts = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(cadDir, f), 'utf8')]));
  // the functions that return such a path, known across files by name
  const known = Object.values(texts).flatMap(outputFunctionsIn);
  for (const f of ['kitDir', 'sheetFile', 'jigFile']) assert.ok(known.includes(f), `${f} is known: ${known}`);
  const faults = [];
  for (const [f, text] of Object.entries(texts)) {
    if (f === 'lib/own-files.mjs' || f === 'lib/cache-file.mjs') continue;
    for (const w of outputWritesIn(text, known))
      faults.push(`${f} writes ${w} (in exports/ or .preview/) without own-files.mjs`);
  }
  assert.deepEqual(faults, []);
  // preview.mjs hands Chrome a file in a temporary folder of its own (own-files.mjs madeElsewhere), never `out`
  assert.match(texts['lib/preview.mjs'], /madeElsewhere\(out,/);
  assert.match(texts['lib/preview.mjs'], /--screenshot=\$\{shot\}/);
});

test('the guard sees a write under exports/ or .preview/ however it is made', () => {
  const caught = (src, known = []) => outputWritesIn(src, known).length > 0;
  // a file of exports/, written, appended to, copied onto, moved onto, removed
  assert.ok(caught("const out = paths.exports(p, 'a.3mf');\nfs.writeFileSync(out, x);\n"));
  assert.ok(caught("const out = paths.exports(p, 'a.md');\nfs.appendFileSync(out, x);\n"));
  assert.ok(caught("const out = paths.exports(p, 'a.3mf');\nfs.copyFileSync(from, out);\n"));
  assert.ok(caught("const out = paths.preview(p, 'a.png');\nfs.renameSync(temp, out);\n"));
  assert.ok(caught("const dir = paths.preview(p);\nfs.cpSync(from, path.join(dir, 'x'), { recursive: true });\n"));
  assert.ok(caught("fs.rmSync(paths.exports(p, 'a.svg'), { force: true });\n"));
  assert.ok(caught("const out = paths.preview(p, 'a.svg');\nfs.mkdirSync(path.dirname(out), { recursive: true });\n"));
  // a folder of exports/ and the files in it, removed by the start of their names
  assert.ok(
    caught(
      'function f(s) {\n  const dir = paths.exports(s.project);\n  for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f));\n}\n',
    ),
  );
  // a function of another file that returns one (kit.mjs kitDir), and a file joined onto what it returns
  assert.ok(caught('const dir = kitDir(s);\nfs.rmSync(dir, { force: true });\n', ['kitDir']));
  assert.ok(
    caught("const dir = kitDir(s),\n  file = path.join(dir, 'print', 'a.3mf');\nfs.copyFileSync(p.file, file);\n", [
      'kitDir',
    ]),
  );
  assert.ok(caught('fs.writeFileSync(sheetFile(s, m), svg);\n', ['sheetFile']));
  // a report beside a picture, by the picture's name
  assert.ok(
    caught("const report = paths.preview(p, 'a.md');\nfs.writeFileSync(report.replace(/\\.md$/, '.json'), x);\n"),
  );
  // a function of the file handed one, writing through its parameter (kit.mjs put, plate3mf)
  assert.ok(
    caught(
      "const dir = kitDir(s),\n  put = (f, text) => {\n    fs.writeFileSync(f, text);\n  };\nput(path.join(dir, 'buy.csv'), x);\n",
      ['kitDir'],
    ),
  );
  assert.ok(
    caught(
      "async function plate3mf(ref, file) {\n  fs.writeFileSync(file, x);\n}\nconst file = paths.exports(p, 'a.3mf');\nawait plate3mf(ref, file);\n",
    ),
  );
  assert.ok(
    !caught(
      "async function plate3mf(ref, file) {\n  fs.writeFileSync(file, x);\n}\nawait plate3mf(ref, '/elsewhere');\n",
    ),
  );
  // a picture @rulecad/pcb or Chrome would write itself
  assert.ok(caught("await pcb.png(b.circuit, paths.preview(p, 'a-pcb.png'));\n"));
  assert.ok(caught("const out = paths.preview(p, 'a.png');\nawait pcb.schematicPng(b.circuit, out);\n"));
  assert.ok(caught("const out = paths.preview(p, 'a.png');\nspawn(CHROME, [`--screenshot=${out}`]);\n"));
  // through own-files.mjs, a read, a copy out of exports/ to elsewhere, and a write elsewhere: not faults
  assert.ok(!caught("const out = paths.exports(p, 'a.3mf');\nwriteOutput(out, x);\nfs.readFileSync(out);\n"));
  assert.ok(!caught("const out = paths.exports(p, 'a.3mf');\nfs.copyFileSync(out, '/elsewhere/a.3mf');\n"));
  assert.ok(!caught("function b(file) {\n  fs.writeFileSync(file, 'x');\n}\n"));
  assert.ok(
    !caught("const out = paths.preview(p, 'a.png');\nawait madeElsewhere(out, (f) => pcb.png(b.circuit, f));\n"),
  );
});
