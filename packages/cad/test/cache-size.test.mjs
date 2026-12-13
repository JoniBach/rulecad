// The build cache keeps each part's meshes once, packed, and the whole of .cache/ is held to a size (issue #513). A kept
// build wrote every part three times over as JSON text (its polygons, its triangles and its solid): one large part
// took 149 MB, and the owner's workspace cache 4.9 GB, pruned only by the number of builds. Now each corner is kept
// once, exactly (packed.mjs), and before a run writes to the cache the files least lately used go until it is within
// its size (cache-file.mjs pruneCache).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { workspace, object, CAD, remove, PROCESS_LIMIT } from './helpers.mjs';
import { packMeshes, unpackMeshes } from '../lib/packed.mjs';
import { pruneCache, cacheBudget, CACHE_SIZE, openKept, sealKept } from '../lib/cache-file.mjs';

const lib = (f) => JSON.stringify(pathToFileURL(fileURLToPath(new URL(`./lib/${f}`, CAD))).href);
const MB = 1024 * 1024;

// A part of two solids (a block and a ball beside it, so its faces are of more than one size), and a second part
function design(ws) {
  object(
    ws,
    'demo/ball',
    { variables: { r: { value: 12, unit: 'mm', rule: 'Radius' } }, parts: { body: {}, pin: {} } },
    `import jscad from '@jscad/modeling'
const { cuboid, sphere, cylinder } = jscad.primitives
export function main (v) {
  return {
    body: [cuboid({ size: [v.r * 2, v.r * 2, v.r], center: [0, 0, v.r / 2] }), sphere({ radius: v.r, segments: 48, center: [v.r * 3, 0, v.r] })],
    pin: cylinder({ radius: v.r / 4, height: v.r, segments: 32, center: [-v.r * 3, 0, v.r / 2] }),
  }
}
`,
  );
}

// Builds of demo/ball in one process: for each, whether it was kept, and its parts' meshes as plain numbers
function builds(ws, n, env = {}) {
  const r = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
      import crypto from 'node:crypto';
      const { build, locate } = await import(${lib('design.mjs')});
      const { faces } = await import(${lib('parts.mjs')});
      const out = [];
      for (let i = 0; i < ${n}; i++) {
        const b = await build(locate('demo/ball'));
        // (a minus zero written as such, which JSON would make a zero; as a hash, the meshes being large)
        const exact = (x) => crypto.createHash('sha256')
          .update(JSON.stringify(x, (k, v) => (Object.is(v, -0) ? '-0' : v))).digest('hex');
        out.push({
          cached: !!b.cached,
          parts: b.parts.map((p) => ({ name: p.name, role: p.role, label: p.label, polygons: exact(p.polygons),
            triangles: exact(p.triangles), solid: exact(faces(p.geometry)) })),
          old: JSON.stringify(b.parts.map(({ geometry, ...p }) => ({ ...p, solid: faces(geometry) }))).length,
        });
      }
      console.log(JSON.stringify(out));
    `,
    ],
    {
      cwd: ws,
      encoding: 'utf8',
      env: { ...process.env, CAD_WORKSPACE: ws, CAD_TRUSTED: path.join(ws, '.trusted.json'), CAD_TRUST: '1', ...env },
      timeout: PROCESS_LIMIT,
      killSignal: 'SIGKILL',
    },
  );
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim().split('\n').pop());
}
const kept = (ws) => {
  const dir = path.join(ws, '.cache', 'builds');
  return fs.existsSync(dir) ? fs.readdirSync(dir).map((f) => path.join(dir, f)) : [];
};
// Every plain file under a folder, with its size
function sizes(dir) {
  const out = {};
  for (const f of fs.readdirSync(dir, { recursive: true })) {
    const p = path.join(dir, f);
    if (fs.lstatSync(p).isFile()) out[f.split(path.sep).join('/')] = fs.statSync(p).size;
  }
  return out;
}

test('a kept build is under a third of the size the three copies took, and gives back the very same meshes', () => {
  const { ws, done } = workspace();
  try {
    design(ws);
    const [fresh, warm] = builds(ws, 2);
    assert.deepEqual([fresh.cached, warm.cached], [false, true]);
    const files = kept(ws);
    assert.equal(files.length, 1, `one build kept: ${files}`);
    const bytes = fs.statSync(files[0]).size;
    assert.ok(bytes < fresh.old / 3, `the kept build is ${bytes} bytes; the three copies were ${fresh.old}`);
    // the same numbers, every one: polygons, triangles and the solid booleans read, part by part
    assert.deepEqual(warm.parts, fresh.parts);
    assert.deepEqual(
      fresh.parts.map((p) => p.name),
      ['body', 'pin'],
    );
  } finally {
    done();
  }
});

test('a kept build that does not unpack is a miss, made again; an older version of the cache is removed', () => {
  const { ws, done } = workspace();
  try {
    design(ws);
    builds(ws, 1);
    const [file] = kept(ws);
    // (vouched for as the user's own again, cache-file.mjs: so it is the unpacking that fails, not the check of whose)
    const name = `.cache/builds/${path.basename(file)}`;
    const j = JSON.parse(openKept(name, fs.readFileSync(file, 'utf8')));
    j.parts[0].mesh.faces.triangles.at = j.parts[0].mesh.faces.triangles.at.slice(0, 8); // (cut short, still JSON)
    fs.writeFileSync(file, sealKept(name, JSON.stringify(j)));
    // as the tool before this kept its builds: <key>.json, the faces three times over
    const old = path.join(ws, '.cache', 'builds', `${'a'.repeat(64)}.json`);
    fs.writeFileSync(old, JSON.stringify({ used: [], imports: {}, parts: [] }));
    const [again, warm] = builds(ws, 2);
    assert.deepEqual([again.cached, warm.cached], [false, true]);
    assert.deepEqual(warm.parts, again.parts);
    assert.ok(!fs.existsSync(old), 'the older version of the cache is removed');
  } finally {
    done();
  }
});

test('packed meshes come back exactly: minus zero, faces of any size, an empty list', () => {
  const lists = {
    polygons: [
      [
        [0, 0, 0],
        [1.1, -0, 2],
        [0.1 + 0.2, 5, -7e-300],
        [3, 3, 3],
      ],
      [
        [0, 0, 0],
        [1.1, -0, 2],
        [9, 9, 9],
      ],
    ],
    triangles: [
      [
        [1.1, -0, 2],
        [0, 0, 0],
        [3, 3, 3],
      ],
    ],
    solid: [],
  };
  const back = unpackMeshes(JSON.parse(JSON.stringify(packMeshes(lists))));
  assert.deepStrictEqual(back, lists);
  assert.ok(Object.is(back.polygons[0][1][1], -0), 'a minus zero stays one');
  // a packed form that doesn't hold together is refused, never read as something else
  const p = packMeshes(lists);
  for (const spoil of [
    (q) => (q.corners = q.corners.slice(0, 12)),
    (q) => (q.faces.triangles.at = Buffer.from(new Uint32Array([0, 1, 99]).buffer).toString('base64')),
    (q) => (q.faces.triangles.sizes = 2),
    (q) => (q.faces.polygons.sizes = Buffer.from(new Uint32Array([4, 9]).buffer).toString('base64')),
    (q) => (q.faces = null),
  ]) {
    const q = structuredClone(p);
    spoil(q);
    assert.throws(() => unpackMeshes(q));
  }
});

test('the cache is held to its size, the files least lately used first and the optimised results last', () => {
  const top = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-prune-')));
  try {
    const put = (f, bytes, age) => {
      const p = path.join(top, f);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, Buffer.alloc(bytes));
      const t = new Date(Date.now() - age * 60_000);
      fs.utimesSync(p, t, t);
    };
    put('overlaps.json', 100, 100); // (directly in .cache: kept)
    put('builds/old.v7.json', 1000, 90);
    put('builds/new.v7.json', 1000, 1);
    put('stages/aaaa/physics-1', 1000, 80); // (a design's folder, left empty: goes too)
    put('stages/bbbb/physics-2', 1000, 2);
    put('densities/d.json', 1000, 200); // (the oldest, but slow to make again: last)
    put('gears/g.json', 1000, 70);
    put('builds/.x.v7.json.1-ab.tmp', 1000, 1); // (a run's file still being written: left)
    const r = pruneCache(top, 4200);
    assert.ok(r.bytes <= 4200, `${r.bytes} bytes left`);
    assert.deepEqual(Object.keys(sizes(top)).sort(), [
      'builds/.x.v7.json.1-ab.tmp',
      'builds/new.v7.json',
      'densities/d.json',
      'overlaps.json',
      'stages/bbbb/physics-2',
    ]);
    assert.ok(!fs.existsSync(path.join(top, 'stages', 'aaaa')), "an emptied design's folder goes");
    // past every other file, the optimised results go too
    pruneCache(top, 1500);
    assert.deepEqual(Object.keys(sizes(top)).sort(), ['builds/.x.v7.json.1-ab.tmp', 'overlaps.json']);
    // never through a link
    const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-prune-out-')));
    try {
      fs.writeFileSync(path.join(outside, 'mine.txt'), Buffer.alloc(5000));
      try {
        fs.symlinkSync(outside, path.join(top, 'routes'), 'junction');
      } catch {
        return; // (a system that makes no links)
      }
      pruneCache(top, 0);
      assert.ok(fs.existsSync(path.join(outside, 'mine.txt')), 'a file through a link is left');
    } finally {
      remove(outside);
    }
  } finally {
    remove(top);
  }
});

test("a build holds the workspace's cache to the size its cad.config.json gives", () => {
  const { ws, done } = workspace({ printer: 'x1c', cacheSize: 1 });
  try {
    design(ws);
    // two megabytes of stages and routes an older run left (least lately used)
    const stale = path.join(ws, '.cache', 'stages', 'cccc', 'physics-1'),
      route = path.join(ws, '.cache', 'routes', 'dddd', 'route-1');
    for (const f of [stale, route]) {
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, Buffer.alloc(MB));
      const t = new Date(Date.now() - 3600_000);
      fs.utimesSync(f, t, t);
    }
    const [b] = builds(ws, 1);
    assert.equal(b.cached, false);
    const all = Object.values(sizes(path.join(ws, '.cache'))).reduce((a, n) => a + n, 0);
    assert.ok(all <= MB, `the cache holds ${all} bytes`);
    assert.equal(kept(ws).length, 1, 'the build is kept');
    assert.ok(!fs.existsSync(stale) && !fs.existsSync(route), 'the stale files went');
  } finally {
    done();
  }
});

test("the cache's size is read in megabytes, and a value that is no size gives the default", () => {
  assert.equal(cacheBudget({}, {}), CACHE_SIZE * MB);
  assert.equal(cacheBudget({}, { cacheSize: 500 }), 500 * MB);
  assert.equal(cacheBudget({ CAD_CACHE_SIZE: '64' }, { cacheSize: 500 }), 64 * MB);
  for (const bad of ['lots', 0, -5, true]) assert.equal(cacheBudget({}, { cacheSize: bad }), CACHE_SIZE * MB);
});

test('a cache file read lately is kept before one written later but not read since', () => {
  const { ws, done } = workspace();
  try {
    // an FE result made two hours ago and read now, and an order made an hour ago and not read since (each kept as cad
    // keeps them, with the line that vouches for it: cache-file.mjs)
    const read = path.join(ws, '.cache', 'fitting/a.json'),
      unread = path.join(ws, '.cache', 'order/b.json');
    const r = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import fs from 'node:fs';
        const { readCacheJson, writeCacheFile, pruneCache } = await import(${lib('cache-file.mjs')});
        for (const [p, age] of [[${JSON.stringify(read)}, 120], [${JSON.stringify(unread)}, 60]]) {
          if (!writeCacheFile(p, JSON.stringify({ pad: 'x'.repeat(1000) }))) throw new Error('not kept');
          const t = new Date(Date.now() - age * 60_000);
          fs.utimesSync(p, t, t);
        }
        if (!readCacheJson(${JSON.stringify(read)})) throw new Error('not read');
        pruneCache(${JSON.stringify(path.join(ws, '.cache'))}, 1500);`,
      ],
      {
        cwd: ws,
        encoding: 'utf8',
        env: { ...process.env, CAD_WORKSPACE: ws },
        timeout: PROCESS_LIMIT,
        killSignal: 'SIGKILL',
      },
    );
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.existsSync(read), 'the file read lately is kept');
    assert.ok(!fs.existsSync(unread), 'the file not read since goes');
  } finally {
    done();
  }
});
