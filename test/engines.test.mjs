// One Node floor for the whole kit, and CI tests that exact version. Every package (and the repository's root) states
// the same lowest Node it runs on in its package.json `engines`, except the listed exceptions, and no package states a
// floor below that of anything it installs: the floor is checked against every package in its dependency closure, as
// package-lock.json resolves it. Both test workflows run the exact floor (not the newest release of its line, which is
// what `node: 22` would mean) and the newest Node 24. The documents, and the opening comment of each module a package
// ships, name the same number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/**
 * The lowest Node the kit runs on, and that CI tests exactly. Below 22.13 the sandbox cad runs designs in stops at
 * start-up (Node's permission model refuses the package lookups of its import hooks), so no cad command works there.
 */
const FLOOR = '22.13.0';
/**
 * Packages allowed a higher floor, and why. pcb draws with circuit-to-svg, which states Node 24 only
 * (test/pcb-leftovers.test.mjs fails once it no longer does, so the reason cannot outlive its cause).
 */
const EXCEPTIONS = { '@rulecad/pcb': '24.0.0' };

/** @param {string} v a version, `22`, `22.1` or `22.1.3`, with `x` or `*` for any @returns {number[]} */
function parts(v) {
  const m = v.match(/^v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:[-+].*)?$/);
  if (!m) throw new Error(`"${v}" is not a version`);
  return [m[1], m[2], m[3]].map((p) => (p === undefined || /[xX*]/.test(p) ? 0 : Number(p)));
}

/** @param {number[]} a @param {number[]} b */
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/**
 * The lowest version an npm `engines` range lets in, as [major, minor, patch] and whether that version itself is
 * excluded (a range `>22` lets in only what is above 22.0.0). Ranges of the kinds npm packages use: `>=20.9.0`, `^18 ||
 * >=20`, `24.x`, `>=6 <7`, `>= 0.4`, `1.2 - 2`, `*`. Anything else throws, so a new kind is seen rather than misread.
 * @param {string} range
 * @returns {{ version: number[], above: boolean }}
 */
export function lowest(range) {
  let best = null;
  for (const alternative of range.split('||')) {
    const set = alternative.trim().replace(/(>=|<=|>|<|=|\^|~)\s+/g, '$1');
    let low = { version: [0, 0, 0], above: false };
    const raise = (version, above) => {
      const c = compare(version, low.version);
      if (c > 0 || (c === 0 && above)) low = { version, above };
    };
    const hyphen = set.match(/^(\S+)\s+-\s+\S+$/);
    if (hyphen) raise(parts(hyphen[1]), false);
    else
      for (const comparator of set.split(/\s+/).filter(Boolean)) {
        const m = comparator.match(/^(>=|<=|>|<|=|\^|~)?(.+)$/);
        if (m[1] === '<' || m[1] === '<=') {
          parts(m[2]); // an upper limit leaves the lowest version where it is (but must still be a version)
          continue;
        }
        if (m[2] === '*' || /^[xX]$/.test(m[2])) continue;
        raise(parts(m[2]), m[1] === '>');
      }
    if (!best || compare(low.version, best.version) < 0 || (compare(low.version, best.version) === 0 && !low.above))
      best = low;
  }
  return best;
}

/** Whether `version` is at or above the lowest version `range` lets in. @param {string} version @param {string} range */
export function reaches(version, range) {
  const { version: low, above } = lowest(range);
  const c = compare(parts(version), low);
  return above ? c > 0 : c >= 0;
}

const workspaces = fs
  .readdirSync(path.join(ROOT, 'packages'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(ROOT, 'packages', d.name, 'package.json')))
  .map((d) => `packages/${d.name}`);
const manifest = (dir) => JSON.parse(read(`${dir}/package.json`));
const floorOf = (name) => EXCEPTIONS[name] || FLOOR;
const stated = (version) => `>=${version.replace(/\.0\.0$/, '').replace(/\.0$/, '')}`;

test('the version-range reader finds the lowest version of the ranges npm packages state', () => {
  const low = (r) => lowest(r).version.join('.') + (lowest(r).above ? ' (above)' : '');
  assert.equal(low('>=20.9.0'), '20.9.0');
  assert.equal(low('>= 0.4'), '0.4.0');
  assert.equal(low('24.x'), '24.0.0');
  assert.equal(low('^18 || >=20'), '18.0.0');
  assert.equal(low('^22.18.0 || >=24.11.0'), '22.18.0');
  assert.equal(low('>=6 <7'), '6.0.0');
  assert.equal(low('*'), '0.0.0');
  assert.equal(low('>=0.8.x'), '0.8.0');
  assert.equal(low('1.2 - 2'), '1.2.0');
  assert.equal(low('>22'), '22.0.0 (above)');
  assert.ok(reaches('22.13.0', '>=20.9.0'));
  assert.ok(reaches('22.13.0', '>=22.13'));
  assert.ok(!reaches('22.13.0', '24.x'));
  assert.ok(!reaches('22.13.0', '^22.18.0 || >=24.11.0'));
  assert.ok(!reaches('22.0.0', '>22'));
  assert.throws(() => lowest('>=latest'), /"latest" is not a version/);
});

test('every package and the root state the one Node floor (pcb its listed exception)', () => {
  const wrong = [];
  for (const dir of ['.', ...workspaces]) {
    const p = manifest(dir);
    const want = stated(dir === '.' ? FLOOR : floorOf(p.name));
    if (p.engines?.node !== want)
      wrong.push(`${dir}/package.json (${p.name}): ${p.engines?.node ?? 'none'}, not ${want}`);
  }
  assert.deepEqual(wrong, [], 'every package states the agreed floor in engines.node');
  for (const name of Object.keys(EXCEPTIONS))
    assert.ok(
      workspaces.some((dir) => manifest(dir).name === name),
      `${name} is listed as an exception but is not a package here`,
    );
});

test("no package's floor is below that of anything in its dependency closure in package-lock.json", () => {
  const lock = JSON.parse(read('package-lock.json')).packages;
  // npm's lookup: a package's dependency is in its own node_modules, or its parent's, up to the root's
  const resolve = (from, name) => {
    for (let at = from; ;) {
      const key = at ? `${at}/node_modules/${name}` : `node_modules/${name}`;
      if (lock[key]) return lock[key].link ? lock[key].resolved : key;
      if (!at) return null;
      const up = at.lastIndexOf('/node_modules/');
      at = up < 0 ? '' : at.slice(0, up);
    }
  };
  // A package of this repository is read from its package.json, which package-lock.json follows only at the next
  // npm install; anything else from the lock
  const engines = (key) => (workspaces.includes(key) ? manifest(key) : lock[key]).engines?.node;
  const below = [];
  for (const dir of workspaces) {
    const own = lock[dir];
    assert.ok(own, `${dir} is in package-lock.json (run npm install)`);
    const states = engines(dir);
    const floor = states ? lowest(states).version.join('.') : '0.0.0';
    // What installing the package installs: its dependencies and the peers it needs, not optional ones (npm leaves
    // optional peers out, and an optional dependency that does not suit the Node in use is skipped)
    const seen = new Map([[dir, [own.name]]]);
    const queue = [dir];
    while (queue.length) {
      const at = queue.shift();
      const entry = lock[at];
      const optional = entry.peerDependenciesMeta || {};
      const names = [
        ...Object.keys(entry.dependencies || {}),
        ...Object.keys(entry.peerDependencies || {}).filter((n) => !optional[n]?.optional),
      ];
      for (const name of names) {
        const key = resolve(at, name);
        assert.ok(key, `${name}, which ${seen.get(at).join(' → ')} needs, is in package-lock.json`);
        if (seen.has(key)) continue;
        seen.set(key, [...seen.get(at), name]);
        queue.push(key);
      }
    }
    for (const [key, chain] of seen) {
      const range = engines(key);
      if (range && !reaches(floor, range))
        below.push(`${own.name} states Node ${states ?? 'any'}, but ${chain.join(' → ')} needs Node ${range}`);
    }
  }
  assert.deepEqual(below, [], 'raise the floor, or list the package as an exception with its reason');
});

test('both test workflows run the exact floor and Node 24, and nothing older', () => {
  for (const file of ['.github/workflows/test.yml', '.github/workflows/slow-tests.yml']) {
    const nodes = [...read(file).matchAll(/\{\s*os:\s*[\w-]+,\s*node:\s*([\w.]+)\s*\}/g)].map((m) => m[1]);
    assert.ok(nodes.includes(FLOOR), `${file}'s matrix runs Node ${FLOOR} exactly (it has ${nodes.join(', ')})`);
    assert.ok(nodes.includes('24'), `${file}'s matrix runs the newest Node 24 (it has ${nodes.join(', ')})`);
    for (const n of nodes) assert.ok(reaches(n, `>=${FLOOR}`), `${file} runs Node ${n}, below the floor ${FLOOR}`);
  }
});

test('the documents name the floor, not another number', () => {
  // Every Markdown file of the repository but the records of what was (CHANGELOGs, change notes, docs/internal, and
  // the wiki's pages in wiki/: dated reports, which say what Node did at the time and are published as written)
  const docs = [];
  const walk = (dir) => {
    for (const d of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const p = dir ? `${dir}/${d.name}` : d.name;
      if (d.isDirectory()) {
        if (!/^(node_modules|\.git|\.cache|changes)$/.test(d.name)) walk(p);
      } else if (
        d.name.endsWith('.md') &&
        d.name !== 'CHANGELOG.md' &&
        !p.startsWith('docs/internal/') &&
        !p.startsWith('wiki/')
      )
        docs.push(p);
    }
  };
  walk('');
  // and the opening comment of each module a package ships, which says where it runs (model-link's said Node 18)
  const headers = workspaces.flatMap((dir) =>
    fs
      .readdirSync(path.join(ROOT, dir))
      .filter((f) => f.endsWith('.mjs') && !f.endsWith('.test.mjs') && f !== 'test.mjs')
      .map((f) => `${dir}/${f}`),
  );
  const opening = (file) => read(file).match(/^(?:#!.*\n)?(?:\s*\/\/.*\n)*/)[0];
  const wrong = [];
  for (const doc of [...docs, ...headers]) {
    const pkg = doc.match(/^packages\/[^/]+/)?.[0];
    const want = stated(pkg ? floorOf(manifest(pkg).name) : FLOOR).slice(2);
    const text = doc.endsWith('.mjs') ? opening(doc) : read(doc);
    for (const m of text.matchAll(/Node(?:\.js)?\s+\(?v?(\d+(?:\.\d+)?)(\+|\s+(?:or later|or newer|and later))/g))
      if (m[1] !== want) wrong.push(`${doc}: "${m[0].replace(/\s+/g, ' ')}" (the floor is ${want})`);
  }
  assert.ok(docs.includes('README.md') && docs.includes('packages/pcb/README.md'), 'the documents were found');
  // (model-link.mjs gathers the package's modules: each of theirs is read too)
  assert.ok(
    ['model-link.mjs', 'codec.mjs', 'bambu3mf.mjs'].every((f) => headers.includes(`packages/model-link/${f}`)),
    "the modules' opening comments were found",
  );
  assert.deepEqual(wrong, []);
});
