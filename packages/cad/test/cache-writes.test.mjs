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
import { workspace, write as put, CAD } from './helpers.mjs';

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
    fs.rmSync(elsewhere, { recursive: true, force: true });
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
    // as a run stopped mid-write left it: nothing, and then half of it
    for (const cut of ['', fs.readFileSync(file, 'utf8').slice(0, 40)]) {
      fs.writeFileSync(file, cut);
      cad('check', 'home/block');
      assert.doesNotThrow(() => JSON.parse(fs.readFileSync(file, 'utf8')), 'the build is kept again, whole');
    }
    // the same for overlaps.json
    cad.refused('"overlap"', 'check', 'home/into', '--json');
    const overlaps = path.join(ws, '.cache', 'overlaps.json');
    fs.writeFileSync(overlaps, '{"ab');
    cad.refused('"overlap"', 'check', 'home/into', '--json');
    assert.ok(Object.keys(JSON.parse(fs.readFileSync(overlaps, 'utf8'))).length >= 1, 'the overlaps are kept again');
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
    fs.rmSync(ws, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

// The guard. A file of lib/ or bin/ names a cache path with paths.cache(...) (or a function that returns one); it may
// read it, but writes into .cache/ go through writeCacheFile, which checks for links and writes whole. So: host's
// writeText is called only by lib/cache-file.mjs and by rules.mjs (which copies a rule set into rules/, not .cache/),
// and no name bound to a cache path is handed to one of Node's writes.
test("every write into .cache/ goes through lib/cache-file.mjs's writeCacheFile", () => {
  const cadDir = fileURLToPath(CAD);
  const files = ['lib', 'bin'].flatMap((d) =>
    fs
      .readdirSync(path.join(cadDir, d))
      .filter((f) => f.endsWith('.mjs'))
      .map((f) => `${d}/${f}`),
  );
  const faults = [];
  const WRITES =
    /\b(?:writeFileSync|appendFileSync|createWriteStream|renameSync|copyFileSync|cpSync|writeText)\(\s*([\w.]+)/g;
  for (const f of files) {
    if (f === 'lib/cache-file.mjs' || f === 'lib/host.mjs') continue;
    const text = fs.readFileSync(path.join(cadDir, f), 'utf8');
    if (f !== 'lib/rules.mjs' && /\bhost\.writeText\(/.test(text)) faults.push(`${f} calls host.writeText`);
    // each name bound to a cache path (`x = paths.cache(`, or a function that returns one), from there to the end of
    // the block it is bound in: no write to it there
    const bound = [
      ...[...text.matchAll(/\b(\w+)\s*=\s*(?:\([^)]*\)\s*=>\s*)?paths\.cache\(/g)].map((m) => [m[1], m.index]),
      ...[...text.matchAll(/function\s+(\w+)\s*\([^)]*\)\s*\{[^}]*?return\s+paths\.cache\(/g)].map((m) => [
        m[1],
        m.index,
      ]),
    ];
    for (const [name, at] of bound) {
      let end = at;
      for (let depth = 0; end < text.length && depth >= 0; end++)
        depth += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0;
      for (const m of text.slice(at, end).matchAll(WRITES))
        if (m[1] === name) faults.push(`${f} writes ${name} (a cache path) without writeCacheFile`);
    }
    for (const m of text.matchAll(/\b(?:writeFileSync|appendFileSync|writeText)\(\s*paths\.cache\(/g))
      faults.push(`${f}: ${m[0]} without writeCacheFile`);
  }
  assert.deepEqual(faults, []);
});
