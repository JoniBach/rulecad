// cad's .cache/ is written only inside the workspace, never through a link, and whole or not at all (issue #633). A
// workspace cloned from someone else may carry a .cache/ of its own with links in it, and a run stopped while it wrote a
// cache file used to leave it cut short, which every later run then failed to read. And a guard: every file of lib/ and
// bin/ writes into .cache/ only through lib/cache-file.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspace, write as put, CAD, remove } from './helpers.mjs';

// A block, and an assembly of two of them run 5 mm into each other: its check finds an overlap and keeps it
function blocks(ws) {
  const write = (f, x) => put(ws, f, x);
  write('projects/home/project.json', { name: 'home', material: 'PLA', objects: ['block'] });
  write('projects/home/objects/block.json', {
    name: 'block',
    title: 'Block',
    version: '0.1.0',
    variables: { side: { value: 10, unit: 'mm', rule: 'A side' } },
  });
  write(
    'projects/home/objects/block.js',
    "import jscad from '@jscad/modeling'\nconst { cuboid } = jscad.primitives\nexport function main (v) { return cuboid({ size: [v.side, v.side, v.side], center: [v.side / 2, v.side / 2, v.side / 2] }) }\n",
  );
  write('projects/home/assemblies/into.json', {
    title: 'into',
    items: [
      { id: 'a', object: 'block', at: [0, 0, 0] },
      { id: 'b', object: 'block', at: [5, 5, 0] },
    ],
  });
}

test('a cache file that is a link to a file outside the workspace is never written through', () => {
  const { ws, cad, done } = workspace();
  const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-elsewhere-'));
  try {
    blocks(ws);
    const precious = path.join(elsewhere, 'precious.txt'),
      notes = path.join(elsewhere, 'notes.md');
    fs.writeFileSync(precious, 'my own file\n');
    fs.writeFileSync(notes, 'my own notes\n');
    fs.mkdirSync(path.join(ws, '.cache'), { recursive: true });
    fs.symlinkSync(precious, path.join(ws, '.cache', 'overlaps.json'));
    fs.symlinkSync(notes, path.join(ws, '.cache', 'agents.md'));
    // the check finds the overlap, as it would without the link, and keeps it nowhere
    const found = JSON.parse(cad.refused('"overlap"', 'check', 'home/into', '--json')).findings.filter(
      (x) => x.code === 'overlap',
    );
    assert.deepEqual(
      found.map((x) => x.level),
      ['fail'],
    );
    assert.equal(fs.readFileSync(precious, 'utf8'), 'my own file\n', 'the file the link points at is unchanged');
    assert.ok(fs.lstatSync(path.join(ws, '.cache', 'overlaps.json')).isSymbolicLink(), 'the link is left as it is');
    // cad agents keeps its record of AGENTS.md in .cache/agents.md: not through a link either
    cad('agents');
    assert.equal(fs.readFileSync(notes, 'utf8'), 'my own notes\n');
    assert.ok(fs.existsSync(path.join(ws, 'AGENTS.md')), 'AGENTS.md itself is written');
  } finally {
    done();
    remove(elsewhere);
  }
});

test('a cache file cut short by a run that was stopped is made again by the next run', () => {
  const { ws, cad, done } = workspace();
  try {
    blocks(ws);
    cad('check', 'home/block');
    const builds = path.join(ws, '.cache', 'builds'),
      kept = fs.readdirSync(builds).filter((f) => f.endsWith('.json'));
    assert.equal(kept.length, 1, `one build kept: ${kept}`);
    const file = path.join(builds, kept[0]);
    // (what a kept file holds past the line that vouches for it, cache-file.mjs sealKept; throws for one without)
    const body = (f) => {
      const text = fs.readFileSync(f, 'utf8');
      assert.match(text, /^rulecad-kept 1 /);
      return text.slice(text.indexOf('\n') + 1);
    };
    // as a run stopped mid-write left it: nothing, then the start of it, then all but its end
    const whole = fs.readFileSync(file, 'utf8');
    for (const cut of ['', whole.slice(0, 40), whole.slice(0, -40)]) {
      fs.writeFileSync(file, cut);
      cad('check', 'home/block');
      assert.doesNotThrow(() => JSON.parse(body(file)), 'the build is kept again, whole');
    }
    // the same for overlaps.json
    cad.refused('"overlap"', 'check', 'home/into', '--json');
    const overlaps = path.join(ws, '.cache', 'overlaps.json');
    fs.writeFileSync(overlaps, '{"ab');
    cad.refused('"overlap"', 'check', 'home/into', '--json');
    assert.ok(Object.keys(JSON.parse(body(overlaps))).length >= 1, 'the overlaps are kept again');
    // and no half-written file is left beside them
    assert.deepEqual(
      fs.readdirSync(builds).filter((f) => f.endsWith('.tmp')),
      [],
    );
  } finally {
    done();
  }
});

test('writeCacheFile writes whole files in the workspace only, and readCacheJson counts a spoiled one a miss', async () => {
  const ws = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-cachefile-')));
  const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-outside-')));
  const was = process.cwd();
  try {
    process.chdir(ws); // (the workspace is the folder cad runs in)
    const { writeCacheFile, readCacheJson } = await import(new URL('./lib/cache-file.mjs', CAD).href);
    const cache = (...p) => path.join(ws, '.cache', ...p);
    assert.equal(writeCacheFile(cache('a', 'one.json'), '{"x":1}'), true);
    assert.deepEqual(readCacheJson(cache('a', 'one.json')), { x: 1 });
    assert.deepEqual(fs.readdirSync(cache('a')), ['one.json'], 'no temporary file left behind');
    // a file outside the workspace, a link to one, a folder that is a link, a hard-linked file: none is written
    const theirs = path.join(outside, 'theirs.json');
    fs.writeFileSync(theirs, 'theirs');
    assert.equal(writeCacheFile(theirs, '{}'), false);
    fs.symlinkSync(theirs, cache('a', 'link.json'));
    assert.equal(writeCacheFile(cache('a', 'link.json'), '{}'), false);
    fs.symlinkSync(outside, cache('b'));
    assert.equal(writeCacheFile(cache('b', 'new.json'), '{}'), false);
    assert.equal(fs.existsSync(path.join(outside, 'new.json')), false);
    fs.linkSync(theirs, cache('a', 'hard.json'));
    assert.equal(writeCacheFile(cache('a', 'hard.json'), '{}'), false);
    assert.equal(fs.readFileSync(theirs, 'utf8'), 'theirs');
    // a spoiled file is a miss, and is removed; a link out is a miss, and is left
    fs.writeFileSync(cache('a', 'cut.json'), '{"x":');
    assert.equal(readCacheJson(cache('a', 'cut.json')), undefined);
    assert.equal(fs.existsSync(cache('a', 'cut.json')), false);
    assert.equal(readCacheJson(cache('a', 'link.json')), undefined);
    assert.ok(fs.lstatSync(cache('a', 'link.json')).isSymbolicLink());
  } finally {
    process.chdir(was);
    remove(ws);
    remove(outside);
  }
});

// The guard. A file of lib/ or bin/ (and the folders in them) names a cache path with paths.cache(...), or a function
// that returns one, or builds one from another (path.join(CACHE, ...), designFolder(STAGES, d), stageFile(dir, k)); it
// may read it, but writes into .cache/ go through writeCacheFile, which checks for links and writes whole. So: host's
// writeText is called only by lib/cache-file.mjs and by rules.mjs (which copies a rule set into rules/, not .cache/),
// and no name bound to a cache path, nor a path built from one, is handed to one of Node's writes.
// Node's writes, and which of their arguments is the file written: the first, or the second for a copy, a move or a
// link (where the first is the file it comes from)
const WRITES =
  /\b(?:(writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream|writeText|openSync)|(renameSync|rename|copyFileSync|copyFile|cpSync|cp|linkSync|symlinkSync))\(/g;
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
 * The writes into .cache/ that bypass writeCacheFile in one source file's text.
 * @param {string} text @returns {string[]} the names written, each as `name on line n`
 */
function cacheWritesIn(text) {
  const BUILDS = (name) =>
    new RegExp(
      `(?:path\\.(?:join|resolve)|designFolder|stageFile)\\(\\s*${name}\\b|\\b${name}\\s*\\(|\\$\\{\\s*${name}\\s*\\}|^\\s*${name}\\s*(?:[,;)]|$)`,
    );
  const bound = new Map(); // name@at -> [name, at, end]
  const bind = (name, at) => {
    if (!bound.has(`${name}@${at}`)) bound.set(`${name}@${at}`, [name, at, blockEnd(text, at)]);
  };
  for (const m of text.matchAll(/\b(\w+)\s*=(?![=>])\s*(?:\([^)]*\)\s*=>\s*)?([^;\n]*)/g))
    if (/\bpaths\.cache\(/.test(m[2])) bind(m[1], m.index);
  // a function that returns a cache path, whatever its body holds: known by its name in the whole file
  for (const m of text.matchAll(/\bfunction\s+(\w+)\s*\([^)]*\)\s*\{/g)) {
    const open = m.index + m[0].length;
    if (/\breturn\s+paths\.cache\(/.test(text.slice(open, blockEnd(text, open)))) bind(m[1], 0);
  }
  // and every name bound, where one of these is seen, to a path built from it (or got by calling it)
  for (let more = true; more;) {
    more = false;
    for (const [name, at, end] of [...bound.values()])
      for (const m of text.slice(at, end).matchAll(/\b(\w+)\s*=(?![=>])\s*([^;\n]*)/g))
        if (m[1] !== name && BUILDS(name).test(m[2]) && !bound.has(`${m[1]}@${at + m.index}`)) {
          bind(m[1], at + m.index);
          more = true;
        }
  }
  const faults = [],
    line = (i) => text.slice(0, i).split('\n').length;
  for (const m of text.matchAll(WRITES)) {
    const args = argsAt(text, m.index + m[0].length),
      to = (m[1] ? args[0] : args[1]) ?? '';
    if (/\bpaths\.cache\(/.test(to)) faults.push(`paths.cache(...) on line ${line(m.index)}`);
    for (const [name, at, end] of bound.values())
      if (m.index >= at && m.index < end && new RegExp(`\\b${name}\\b`).test(to))
        faults.push(`${name} on line ${line(m.index)}`);
  }
  return [...new Set(faults)];
}

test("every write into .cache/ goes through lib/cache-file.mjs's writeCacheFile", () => {
  const cadDir = fileURLToPath(CAD);
  const files = ['lib', 'bin'].flatMap((d) =>
    fs
      .readdirSync(path.join(cadDir, d), { recursive: true })
      .filter((f) => f.endsWith('.mjs'))
      .map((f) => `${d}/${f.split(path.sep).join('/')}`),
  );
  // the command's own file is named in parts, so runner.test.mjs does not take this for a test starting the command
  assert.ok(
    files.includes('lib/design.mjs') &&
      files.includes('lib/cad-command.mjs') &&
      files.includes(['bin', 'cad.mjs'].join('/')),
  );
  const faults = [];
  for (const f of files) {
    if (f === 'lib/cache-file.mjs' || f === 'lib/host.mjs') continue;
    const text = fs.readFileSync(path.join(cadDir, f), 'utf8');
    // (own-files.mjs writeDesign writes a design file, held to checkDesign, through a host other than Node's: the one
    // writer of the workspace's own files that goes to host.writeText, issue #499)
    if (f !== 'lib/own-files.mjs' && /\bhost\.writeText\(/.test(text)) faults.push(`${f} calls host.writeText`);
    for (const w of cacheWritesIn(text)) faults.push(`${f} writes ${w} (a cache path) without writeCacheFile`);
  }
  assert.deepEqual(faults, []);
});

test('the guard sees a cache path however it is built', () => {
  const caught = (src) => cacheWritesIn(src).length > 0;
  // the build cache: a file joined onto a folder of .cache
  assert.ok(
    caught(
      "const CACHE = paths.cache('builds');\nfunction f(key) {\n  const hit = path.join(CACHE, `${key}.json`);\n  fs.writeFileSync(hit, 'x');\n}\n",
    ),
  );
  // a design's own folder, and a file in it
  assert.ok(
    caught(
      "const STAGES = paths.cache('stages');\nfunction g(d, k) {\n  const dir = designFolder(STAGES, d);\n  const f = stageFile(dir, k);\n  fs.writeFileSync(f, 'x');\n}\n",
    ),
  );
  assert.ok(
    caught(
      "function h() {\n  const file = paths.cache('links.json');\n  fs.writeFileSync(path.join(file), '{}');\n}\n",
    ),
  );
  assert.ok(caught("fs.writeFileSync(paths.cache('overlaps.json'), '{}');\n"));
  // a function that returns a cache path from a body with braces in it (order.mjs orderFile), its result written
  // straight or through a name; a copy, a move or a link onto a cache path; a path written as a template
  const orderFile =
    "function orderFile(s) {\n  const key = h(s.fits.map(({ num, ...x }) => x));\n  return paths.cache('order', `${key}.json`);\n}\n";
  assert.ok(
    caught(`${orderFile}function orderOf(s) {\n  const file = orderFile(s);\n  fs.writeFileSync(file, 'x');\n}\n`),
  );
  assert.ok(caught(`function orderOf(s) {\n  fs.writeFileSync(orderFile(s), 'x');\n}\n${orderFile}`));
  assert.ok(caught("const CACHE = paths.cache('builds');\nfs.copyFileSync(src, path.join(CACHE, 'a.json'));\n"));
  assert.ok(caught("const file = paths.cache('a.json');\nfs.renameSync(temp, file);\n"));
  assert.ok(caught("const dir = paths.cache('links');\nfs.writeFileSync(`${dir}/a.txt`, 'x');\n"));
  assert.ok(caught("fs.createWriteStream(paths.cache('runs', 'a.html'));\n"));
  // a write elsewhere, and a read of a cache path, are not faults
  assert.ok(
    !caught(
      "function a() {\n  const file = paths.cache('x.json');\n  fs.readFileSync(file);\n}\nfunction b(file) {\n  fs.writeFileSync(file, 'x');\n}\n",
    ),
  );
  assert.ok(
    !caught(
      "const CACHE = paths.cache('builds');\nfunction f(key) {\n  const hit = path.join(CACHE, key);\n  writeCacheFile(hit, 'x');\n}\n",
    ),
  );
  // nor a copy out of the cache, to a file elsewhere
  assert.ok(!caught("const file = paths.cache('a.json');\nfs.copyFileSync(file, 'exports/a.json');\n"));
});
