// Other people's work keeps its own terms. Two checks:
// - code that says it is a port of, ported from or translated from someone else's has an entry in its package's
//   THIRD-PARTY.md naming the file (and that note ships with the package), so a translation never sits unmarked
//   under the repository's MIT licence (CONTRIBUTING.md, "Code written from someone else's");
// - every package installed with cad or pcb is under a licence on the allow-list below, or is named, with the reason,
//   in EXCEPTIONS, so a new dependency under copyleft or unknown terms is seen when it arrives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const self = 'test/notices.test.mjs';

// The words that mark translated code. A word boundary is needed: "exported from" contains "ported from".
const PORT = new RegExp(['port of', 'ported from', 'translated from'].map((w) => `\\b${w}\\b`).join('|'), 'i');
// Code of any kind, firmware (.ino) and pages with scripts in them included; prose (.md) is not checked.
const CODE =
  /\.(mjs|cjs|js|jsx|ts|mts|cts|tsx|py|m|c|h|cc|cpp|hpp|ino|rs|go|java|kt|swift|lua|rb|cs|jl|sh|ps1|scad|html|css|wgsl|glsl)$/;

/** The files under `base` (paths relative to it) that mention a port but have no entry in their package's THIRD-PARTY.md. */
function unnoticed(base, files) {
  const out = [];
  for (const file of files) {
    if (!CODE.test(file) || file === self) continue;
    const text = fs.readFileSync(path.join(base, file), 'utf8');
    const line = text.split('\n').findIndex((l) => PORT.test(l));
    if (line < 0) continue;
    const parts = file.split('/'),
      pkg = parts[0] === 'packages' && parts.length > 2 ? parts.slice(0, 2).join('/') : '';
    const rel = pkg ? parts.slice(2).join('/') : file,
      note = path.join(base, pkg, 'THIRD-PARTY.md');
    // The entry may give the file's path from the package (solver.mjs) or from the repository (packages/demo/solver.mjs).
    const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const named =
      fs.existsSync(note) &&
      new RegExp(`(^|[^\\w./-])(${pkg ? esc(pkg + '/') : ''})?${esc(rel)}($|[^\\w/-])`, 'm').test(
        fs.readFileSync(note, 'utf8'),
      );
    if (!named)
      out.push(`${file}:${line + 1} mentions a port, but ${pkg ? pkg + '/' : ''}THIRD-PARTY.md does not name ${rel}`);
  }
  return out;
}

test("code translated from someone else's has an entry in its package's THIRD-PARTY.md", () => {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .filter((f) => f && fs.existsSync(path.join(root, f)));
  assert.deepEqual(
    unnoticed(root, files),
    [],
    'Write from papers and standards; where code is translated, give its source, copyright and licence in THIRD-PARTY.md',
  );
});

test('the check finds a port with no note, and passes it once the note names the file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notices-'));
  try {
    fs.mkdirSync(path.join(dir, 'packages/demo'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'packages/demo/solver.mjs'),
      "// Ported from someone's solver (MIT licence)\nexport const x = 1;\n",
    );
    fs.writeFileSync(path.join(dir, 'packages/demo/other.mjs'), '// The parts are exported from the layout\n');
    fs.writeFileSync(path.join(dir, 'packages/demo/README.md'), 'A port of nothing: not code, not checked.\n');
    const files = ['packages/demo/solver.mjs', 'packages/demo/other.mjs', 'packages/demo/README.md'];
    assert.deepEqual(unnoticed(dir, files), [
      'packages/demo/solver.mjs:1 mentions a port, but packages/demo/THIRD-PARTY.md does not name solver.mjs',
    ]);
    fs.writeFileSync(path.join(dir, 'packages/demo/THIRD-PARTY.md'), '# Notes\n\nThis is about `subsolver.mjs`.\n');
    assert.equal(unnoticed(dir, files).length, 1, 'a different file with a longer name is not an entry');
    fs.writeFileSync(
      path.join(dir, 'packages/demo/THIRD-PARTY.md'),
      '# Notes\n\n## `solver.mjs`\n\nCopyright and licence here.\n',
    );
    assert.deepEqual(unnoticed(dir, files), []);
    fs.writeFileSync(path.join(dir, 'packages/demo/THIRD-PARTY.md'), '# Notes\n\n## packages/demo/solver.mjs\n');
    assert.deepEqual(unnoticed(dir, files), [], 'the path from the top of the repository names the file too');
    fs.mkdirSync(path.join(dir, 'packages/demo/firmware'));
    fs.writeFileSync(
      path.join(dir, 'packages/demo/firmware/arm.ino'),
      '// Translated from a stepper library\nvoid setup() {}\n',
    );
    assert.deepEqual(
      unnoticed(dir, [...files, 'packages/demo/firmware/arm.ino']),
      [
        'packages/demo/firmware/arm.ino:1 mentions a port, but packages/demo/THIRD-PARTY.md does not name firmware/arm.ino',
      ],
      'firmware is code too',
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('every package with a THIRD-PARTY.md ships it', () => {
  for (const p of fs.readdirSync(path.join(root, 'packages'))) {
    if (!fs.existsSync(path.join(root, 'packages', p, 'THIRD-PARTY.md'))) continue;
    const pj = JSON.parse(fs.readFileSync(path.join(root, 'packages', p, 'package.json'), 'utf8'));
    assert.ok(
      (pj.files ?? []).includes('THIRD-PARTY.md'),
      `packages/${p}/package.json does not list THIRD-PARTY.md in its files`,
    );
  }
});

// Licences that let anyone use, change and pass on the code, asking only for credit (MPL-2.0: changes to its own
// files stay open, which rulecad never makes).
const ALLOWED = new Set(['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'CC0-1.0', '0BSD', 'MPL-2.0']);

// Packages outside the allow-list, by name, with the licence they are known to have and why they are accepted. A
// package whose licence changes from the one given here fails again, to be looked at afresh.
const EXCEPTIONS = [
  {
    name: '@tscircuit/copper-pour-solver',
    licence: '(none)',
    why: "one of pcb's own dependencies: published with no licence, though its repository (github.com/tscircuit/copper-pour-solver) is MIT; the owner is asking upstream to add it",
  },
  ...[
    'stack-svgs',
    'graphics-debug',
    '@tscircuit/mm',
    '@tscircuit/schematic-match-adapt',
    '@tscircuit/internal-dynamic-import',
    '@tscircuit/ngspice-spice-engine',
    '@tscircuit/simple-3d-svg',
    'circuit-json-to-simple-3d',
  ].map((name) => ({
    name,
    licence: '(none)',
    why: 'a tscircuit package published with no licence; its repository on GitHub is MIT (checked 2026-11-29)',
  })),
  {
    name: '@tscircuit/infgrid-ijump-astar',
    licence: '(none)',
    why: "brought in by tscircuit's core, published with no licence and no repository named; pcb's code does not import it",
  },
  {
    name: 'occt-import-js',
    licence: 'LGPL-2.1',
    why: "tscircuit's 3D export reads STEP files with it; pcb's code does not import tscircuit's 3D export, and rulecad changes nothing in it",
  },
  {
    name: 'rollup-plugin-dts',
    licence: 'LGPL-3.0-only',
    why: 'a build tool the tscircuit package lists among its dependencies; nothing in pcb loads it',
  },
  {
    name: /^@img\/sharp-(libvips-|win32-|wasm32)/,
    licence: /LGPL-3\.0-or-later/,
    why: "sharp's own copy of the libvips image library, loaded as a separate library and not changed (LGPL allows that); installed for image comparison and texture reading",
  },
  { name: 'robust-predicates', licence: 'Unlicense', why: 'given to the public domain, as CC0 is' },
];

const licenceOf = (dir, pj) => {
  let l = pj.license ?? pj.licenses ?? null;
  if (l && typeof l === 'object') l = Array.isArray(l) ? l.map((x) => x.type ?? x).join(' OR ') : l.type;
  if (l) return l;
  // No licence field: many tscircuit packages carry the MIT text in a file instead.
  const file = fs.readdirSync(dir).find((n) => /^(licen[cs]e|copying)/i.test(n));
  if (file && /Permission is hereby granted, free of charge/.test(fs.readFileSync(path.join(dir, file), 'utf8')))
    return 'MIT';
  return '(none)';
};
// An SPDX expression is allowed when one of its OR choices has every AND part on the list.
const allowed = (l) =>
  l
    .replace(/[()]/g, '')
    .split(/\s+OR\s+/)
    .some((choice) => choice.split(/\s+AND\s+/).every((id) => ALLOWED.has(id.trim())));
const matches = (want, got) => (want instanceof RegExp ? want.test(got) : want === got);

/** Every package installed with the given workspace packages: name@version → { name, licence }. */
function installed(starts) {
  const seen = new Map();
  const find = (from, name) => {
    for (let d = from; ; d = path.dirname(d)) {
      const p = path.join(d, 'node_modules', name);
      if (fs.existsSync(path.join(p, 'package.json'))) return p;
      if (path.relative(root, d) === '' || d === path.dirname(d)) return null;
    }
  };
  const visit = (dir) => {
    const pj = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')),
      key = `${pj.name}@${pj.version}`;
    if (seen.has(key)) return;
    seen.set(key, { name: pj.name, licence: licenceOf(dir, pj) });
    // Optional and peer dependencies count when they are installed (a platform's own build of sharp or resvg)
    for (const n of new Set([
      ...Object.keys(pj.dependencies ?? {}),
      ...Object.keys(pj.optionalDependencies ?? {}),
      ...Object.keys(pj.peerDependencies ?? {}),
    ])) {
      const p = find(dir, n);
      if (p) visit(p);
    }
  };
  for (const s of starts) {
    const dir = path.join(root, 'packages', s),
      pj = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    // With nothing installed the check would pass with nothing looked at: a missing dependency fails it instead.
    const missing = Object.keys(pj.dependencies ?? {}).filter((n) => !find(dir, n));
    assert.deepEqual(
      missing,
      [],
      `packages/${s}'s dependencies are not installed: run npm install at the top of the repository`,
    );
    visit(dir);
  }
  return seen;
}

test('every package installed with cad or pcb is under an allowed licence, or named with its reason', () => {
  const bad = [];
  for (const [key, { name, licence }] of installed(['cad', 'pcb'])) {
    if (allowed(licence)) continue;
    const ex = EXCEPTIONS.find((e) => matches(e.name, name));
    if (!ex) bad.push(`${key}: ${licence}, not on the allow-list and not named in EXCEPTIONS`);
    else if (!matches(ex.licence, licence))
      bad.push(`${key}: now ${licence}, not ${ex.licence} as EXCEPTIONS says: look at it again`);
  }
  assert.deepEqual(
    bad,
    [],
    'A new dependency under another licence: check its terms, then add it to EXCEPTIONS in test/notices.test.mjs with the reason',
  );
});

test('the licence reading follows SPDX choices', () => {
  assert.ok(allowed('MIT') && allowed('(MIT OR GPL-3.0)') && allowed('Apache-2.0 AND MIT'));
  assert.ok(!allowed('GPL-3.0') && !allowed('Apache-2.0 AND LGPL-3.0-or-later') && !allowed('(none)'));
});
