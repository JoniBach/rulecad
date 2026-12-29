// The example workspaces run on their own, out of this repository (issue #442). Each example with a package.json
// (examples/bench, examples/thin-picro) names what its designs and scripts need, so that a copy of its folder runs its
// README's commands after `npm install`. Before, neither named anything: `npx cad` worked only inside the repository,
// through the root's node_modules, and a copy elsewhere gave "could not determine executable to run" (or, without
// --no-install, npx offered an unrelated package that happens to be called cad).
//
// The quick tests read the files: every package the example's files import is in its package.json, its ranges on the
// kit allow the versions in this repository (scripts/release.mjs raises them at each release), and its README says to
// run npm install before its first cad command. The slow test (nightly, RULECAD_SLOW_TESTS=1) does what a maker does:
// copies each example out of the repository, installs the kit from its packed tarballs (as test/fresh-install.sh
// does, so the versions here, not npm's), and runs `npx --no-install cad help` there, and in the bench a check and the
// tensioner's report script too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { peerRaises, satisfies } from '../scripts/release.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SLOW = {
  skip: process.env.RULECAD_SLOW_TESTS
    ? false
    : 'one of the slowest tests: it runs nightly and on release pull requests (RULECAD_SLOW_TESTS=1 runs it here)',
};
// What a copy of an example leaves out: what cad makes in a workspace, and an install
const MADE = new Set(['.cache', 'exports', '.preview', '.versions', 'node_modules']);

// The kit's packages, by name: their folder and package.json
const kit = new Map(
  fs
    .readdirSync(path.join(ROOT, 'packages'))
    .filter((d) => fs.existsSync(path.join(ROOT, 'packages', d, 'package.json')))
    .map((d) => {
      const json = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages', d, 'package.json'), 'utf8'));
      return [json.name, { dir: path.join(ROOT, 'packages', d), json }];
    }),
);
// The example workspaces: each folder of examples/ with a package.json
const examples = fs
  .readdirSync(path.join(ROOT, 'examples'))
  .filter((d) => fs.existsSync(path.join(ROOT, 'examples', d, 'package.json')))
  .sort();
const pkgOf = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', name, 'package.json'), 'utf8'));
const declared = (j) => ({ ...j.dependencies, ...j.devDependencies });

// Every .js and .mjs file of an example (its designs and its scripts), from its folder
function sources(dir, at = dir, out = []) {
  for (const e of fs.readdirSync(at, { withFileTypes: true })) {
    if (MADE.has(e.name) || e.name.startsWith('.')) continue;
    const f = path.join(at, e.name);
    if (e.isDirectory()) sources(dir, f, out);
    else if (/\.m?js$/.test(e.name)) out.push(f);
  }
  return out;
}
// The packages a file imports by name (not node's own, not a relative path): '@rulecad/cad/design' is @rulecad/cad
const imported = (text) =>
  [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)['"]([^'"]+)['"]/g)]
    .map((m) => m[1])
    .filter((s) => !s.startsWith('.') && !s.startsWith('node:') && !s.startsWith('/'))
    .map((s) =>
      s
        .split('/')
        .slice(0, s.startsWith('@') ? 2 : 1)
        .join('/'),
    );

test('the examples that are workspaces each have a package.json', () => {
  assert.deepEqual(examples, ['bench', 'thin-picro']);
});

test("each example's package.json names the cad command and JSCAD, and every package its files import", () => {
  for (const name of examples) {
    const deps = declared(pkgOf(name));
    for (const n of ['@rulecad/cad', '@jscad/modeling'])
      assert.ok(deps[n], `examples/${name}/package.json names ${n}, so npm install puts it there`);
    const dir = path.join(ROOT, 'examples', name);
    for (const f of sources(dir))
      for (const n of imported(fs.readFileSync(f, 'utf8')))
        assert.ok(
          deps[n],
          `${path.relative(ROOT, f)} imports ${n}, which examples/${name}/package.json does not name: a copy of the example would not have it`,
        );
  }
});

// Files that reach out of their example by a relative path, each with why it may: none but a developer's option
const REACHES_OUT = {
  // --watch shows the shaping live, with the kit's own viewer, which @rulecad/cad does not export: it runs from a
  // checkout of rulecad only, and the scripts run without it anywhere
  'examples/bench/projects/launcher/shape-hinge.mjs': 'packages/cad/lib/live-shape.mjs',
  'examples/bench/projects/launcher/shape-inline.mjs': 'packages/cad/lib/live-shape.mjs',
  'examples/bench/projects/launcher/shape-slide.mjs': 'packages/cad/lib/live-shape.mjs',
};

test('no file of an example reaches out of its folder by a relative path, which a copy of it would not have', () => {
  for (const name of examples) {
    const dir = path.join(ROOT, 'examples', name);
    for (const f of sources(dir)) {
      const at = path.relative(ROOT, f).replace(/\\/g, '/');
      for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)['"](\.[^'"]*)['"]/g)) {
        const to = path.resolve(path.dirname(f), m[1]);
        if (!path.relative(dir, to).startsWith('..')) continue;
        assert.equal(
          path.relative(ROOT, to).replace(/\\/g, '/'),
          REACHES_OUT[at],
          `${at} imports ${m[1]}, outside examples/${name}: import the kit by its package name (@rulecad/cad/design, say)`,
        );
      }
    }
  }
});

test("each example's ranges on the kit allow the versions in this repository", () => {
  for (const name of examples)
    for (const [n, range] of Object.entries(declared(pkgOf(name)))) {
      if (!kit.has(n)) continue;
      const v = kit.get(n).json.version;
      assert.ok(
        satisfies(v, range),
        `examples/${name}/package.json gives ${n} ${range}, which does not allow ${v}: scripts/release.mjs raises it at each release; raise it to ^${v}`,
      );
    }
});

test('an example with boards installs the autorouter at the version @rulecad/pcb asks for', () => {
  const pcb = kit.get('@rulecad/pcb').json.peerDependencies;
  for (const name of examples) {
    const deps = declared(pkgOf(name));
    if (!deps['@rulecad/pcb']) continue;
    for (const [n, v] of Object.entries(pcb))
      assert.equal(deps[n], v, `examples/${name}/package.json gives ${n} as @rulecad/pcb's peer pin does (${v})`);
  }
});

test("each example's README says to run npm install before its first cad command", () => {
  for (const name of examples) {
    const readme = fs.readFileSync(path.join(ROOT, 'examples', name, 'README.md'), 'utf8');
    const install = readme.indexOf('npm install'),
      cad = readme.search(/npx cad /);
    assert.ok(install >= 0, `examples/${name}/README.md says to run npm install`);
    assert.ok(cad < 0 || install < cad, `examples/${name}/README.md says npm install before its first npx cad`);
  }
});

// The kit's packages an example needs, with every package of the kit they depend on (not an optional peer)
function closure(names) {
  const seen = new Set();
  const go = (n) => {
    if (seen.has(n) || !kit.has(n)) return;
    seen.add(n);
    const j = kit.get(n).json,
      optional = j.peerDependenciesMeta ?? {};
    for (const d of Object.keys({ ...j.dependencies, ...j.peerDependencies })) if (!optional[d]?.optional) go(d);
  };
  names.forEach(go);
  return [...seen].sort();
}

const WINDOWS = process.platform === 'win32';
function run(step, cmd, args, cwd, timeout = 15 * 60_000) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', shell: WINDOWS, timeout, maxBuffer: 1 << 26 });
  if (r.status !== 0)
    assert.fail(
      `${step}: ${cmd} ${args.join(' ')}\n(in ${cwd})\nexited ${r.status ?? r.signal}\n${r.stdout}\n${r.stderr}`,
    );
  return r.stdout;
}

test(
  'each example, copied out of the repository and installed from the packed kit, runs npx --no-install cad help',
  { ...SLOW, timeout: 60 * 60_000 },
  () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-examples-standalone-'));
    try {
      for (const name of examples) {
        const dir = path.join(work, name);
        fs.cpSync(path.join(ROOT, 'examples', name), dir, {
          recursive: true,
          filter: (src) => !MADE.has(path.basename(src)),
        });
        // the kit as this repository has it, packed: the example's own ranges on it are replaced by the tarballs
        const packs = path.join(work, `${name}-packs`);
        fs.mkdirSync(packs);
        const packages = closure(Object.keys(declared(pkgOf(name))));
        // and its range on what they need beside them, as their release raises it (manifold-3d 4 came so, issue #1049)
        const json = pkgOf(name);
        for (const n of packages)
          for (const x of peerRaises(json, kit.get(n).json)) if (!kit.has(x.name)) json[x.section][x.name] = x.to;
        fs.writeFileSync(path.join(dir, 'package.json'), `${JSON.stringify(json, null, 2)}\n`);
        const tarballs = packages.map((n) =>
          path.join(
            packs,
            run(`pack ${n}`, 'npm', ['pack', '-s', kit.get(n).dir, '--pack-destination', packs], ROOT)
              .trim()
              .split('\n')
              .at(-1),
          ),
        );
        run(`install ${name}`, 'npm', ['install', '--no-audit', '--no-fund', ...tarballs], dir);
        assert.match(
          run(`cad help in ${name}`, 'npx', ['--no-install', 'cad', 'help'], dir),
          /cad check/,
          `npx cad help in a copy of examples/${name}`,
        );
        if (name === 'bench') {
          // a design checked, and a script that reads the kit as a package (not by its path in this repository)
          run('a check in the bench', 'npx', ['--no-install', 'cad', 'check', 'gears/tensioner-pawl'], dir);
          assert.match(
            run("the tensioner's report", 'node', ['projects/gears/report.mjs'], dir),
            /\| Material \| \d+ g of PLA/,
          );
        }
      }
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  },
);
