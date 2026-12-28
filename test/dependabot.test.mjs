// Dependabot's configuration (issue #455): it watches the npm packages and the GitHub Actions the workflows use, so
// that a fix for an advisory in what rulecad installs arrives as a pull request instead of waiting for someone to
// notice. No YAML library is installed, so the file is read by a small strict reader below that understands only the
// plain block layout the file uses and stops at anything else (tabs, repeated keys, a second document, anchors):
// GitHub drops a configuration it cannot read, and a check that read it more loosely than GitHub would pass a file
// that opens no pull requests at all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, '.github', 'dependabot.yml');

/** One plain scalar or quoted string, as YAML reads it; anything fancier is refused. */
function scalar(raw, where) {
  const s = raw.trim();
  if (s === '{}') return {};
  if (s === '[]') return [];
  let m = s.match(/^'((?:[^']|'')*)'$/);
  if (m) return m[1].replace(/''/g, "'");
  m = s.match(/^"([^"\\]*)"$/);
  if (m) return m[1];
  if (/^[&*!|>{[%@`'"]/.test(s)) throw new Error(`${where}: "${s}" is more YAML than this file should need`);
  if (/^-?\d+$/.test(s)) return Number(s);
  if (s === 'true' || s === 'false') return s === 'true';
  if (s === '' || s === '~' || s === 'null') return null;
  return s;
}

/** The file's text as plain data: block mappings, block lists, and scalars, nothing else. */
function parse(text) {
  const lines = [];
  text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .forEach((l, i) => {
      // A comment starts at a # at the line's start or after a space, outside quotes
      let out = '';
      let q = null;
      for (let k = 0; k < l.length; k++) {
        const c = l[k];
        if (q) {
          if (c === q) q = null;
        } else if (c === "'" || c === '"') q = c;
        else if (c === '#' && (k === 0 || /\s/.test(l[k - 1]))) break;
        out += c;
      }
      if (!out.trim()) return;
      if (/^\s*\t/.test(out) || /^ *\t/.test(l)) throw new Error(`line ${i + 1}: a tab in the indentation`);
      if (/^(---|\.\.\.)(\s|$)/.test(out)) throw new Error(`line ${i + 1}: a second document`);
      lines.push({ n: i + 1, indent: out.length - out.trimStart().length, text: out.trimEnd() });
    });
  let at = 0;
  function block(indent) {
    const first = lines[at];
    if (first.text.trimStart().startsWith('-')) {
      const list = [];
      while (at < lines.length && lines[at].indent === indent && /^-(\s|$)/.test(lines[at].text.trimStart())) {
        const line = lines[at];
        const rest = line.text.trimStart().replace(/^-\s*/, '');
        if (/^[\w-]+:(\s|$)/.test(rest)) {
          // "- key: value" opens a mapping indented past the dash
          const inner = line.text.length - rest.length;
          lines[at] = { ...line, indent: inner, text: ' '.repeat(inner) + rest };
          list.push(block(inner));
        } else {
          at++;
          list.push(scalar(rest, `line ${line.n}`));
        }
      }
      return list;
    }
    const map = {};
    while (at < lines.length && lines[at].indent === indent) {
      const line = lines[at];
      const m = line.text.trimStart().match(/^([\w-]+):(?:\s+(.*))?$/);
      if (!m) throw new Error(`line ${line.n}: "${line.text.trim()}" is not "key: value"`);
      if (Object.hasOwn(map, m[1])) throw new Error(`line ${line.n}: "${m[1]}" is given twice`);
      at++;
      if (m[2] !== undefined && m[2].trim() !== '') map[m[1]] = scalar(m[2], `line ${line.n}`);
      else if (at < lines.length && lines[at].indent > indent) map[m[1]] = block(lines[at].indent);
      else if (at < lines.length && lines[at].indent === indent && lines[at].text.trimStart().startsWith('- '))
        map[m[1]] = block(indent); // a list may sit at its key's own indent
      else map[m[1]] = null;
    }
    return map;
  }
  if (!lines.length) throw new Error('the file is empty');
  if (lines[0].indent !== 0) throw new Error(`line ${lines[0].n}: the file starts indented`);
  const doc = block(0);
  if (at < lines.length) throw new Error(`line ${lines[at].n}: "${lines[at].text.trim()}" is out of place`);
  return doc;
}

/** The parsed configuration; fails the test if it is missing or not plain YAML. */
function config() {
  assert.ok(fs.existsSync(FILE), '.github/dependabot.yml is there');
  return parse(fs.readFileSync(FILE, 'utf8'));
}

/** Each update entry, keyed by its ecosystem; an ecosystem given twice fails. */
function entries(c = config()) {
  assert.ok(Array.isArray(c.updates), '"updates:" is a list of entries');
  const out = {};
  for (const u of c.updates) {
    const name = u?.['package-ecosystem'];
    assert.ok(name, 'every entry names its package-ecosystem');
    assert.ok(!out[name], `${name} has one entry (GitHub refuses the whole file when two share a folder)`);
    out[name] = u;
  }
  return out;
}

test('the configuration is version 2 and watches npm and GitHub Actions', () => {
  const c = config();
  assert.equal(c.version, 2);
  const e = entries(c);
  assert.ok(e.npm, 'an entry for npm');
  assert.ok(e['github-actions'], 'an entry for GitHub Actions');
});

test('both look at the repository root, weekly', () => {
  for (const [name, u] of Object.entries(entries())) {
    // The root: npm's workspaces are all installed from the root's package.json and package-lock.json, and
    // Dependabot reads .github/workflows itself for Actions when given "/"
    assert.equal(u.directory, '/', `${name}: directory "/"`);
    assert.ok(!('directories' in u), `${name}: one directory, the root`);
    assert.equal(u.schedule?.interval, 'weekly', `${name}: weekly`);
  }
});

test('updates come grouped, so a week of them is a pull request or two, not dozens', () => {
  for (const [name, u] of Object.entries(entries())) {
    const groups = Object.values(u.groups ?? {});
    assert.ok(groups.length, `${name}: groups`);
    assert.ok(
      groups.some((g) => Array.isArray(g?.patterns) && g.patterns.includes('*')),
      `${name}: a group takes every package ("*")`,
    );
  }
});

/** The group Dependabot puts a package's minor and patch updates in: the first, in the file's order, that matches it. */
function groupOf(name, groups) {
  const matches = (pattern) =>
    new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\/]/g, '\\$&').replace(/\*/g, '.*')}$`).test(name);
  return Object.keys(groups).find((g) => groups[g].patterns.some(matches));
}

test('the board libraries are proposed apart from everything else, so the other updates can merge without them (#1010)', () => {
  const { groups } = entries().npm;
  const names = Object.keys(groups);
  assert.equal(names.length, 2, `two npm groups: ${names.join(', ')}`);
  const [board, rest] = names;
  for (const g of names) {
    assert.deepEqual(groups[g]['update-types'], ['minor', 'patch'], `${g}: a major version comes on its own`);
    // By any of these a package could fall out of both groups, or a group could cover security updates alone
    assert.deepEqual(Object.keys(groups[g]).sort(), ['patterns', 'update-types'], `${g}: patterns and types alone`);
  }
  // Every package the kit names in a package.json, with whether it is one of tscircuit's: by its scope, or by the
  // repository the installed package gives (graphics-debug is theirs too, and gives none)
  const manifests = [
    'package.json',
    ...fs.readdirSync(path.join(ROOT, 'packages')).map((d) => `packages/${d}/package.json`),
  ];
  const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  const named = (file) => {
    const p = read(file);
    return Object.keys({ ...p.dependencies, ...p.devDependencies, ...p.peerDependencies, ...p.optionalDependencies });
  };
  const theirs = (name) => {
    if (name.startsWith('@tscircuit/') || name === 'graphics-debug') return true;
    const file = `node_modules/${name}/package.json`;
    if (!fs.existsSync(path.join(ROOT, file))) return false;
    return /github\.com\/tscircuit\//.test(JSON.stringify(read(file).repository ?? ''));
  };
  const all = [...new Set(manifests.filter((f) => fs.existsSync(path.join(ROOT, f))).flatMap(named))].filter(
    (n) => !n.startsWith('@rulecad/'),
  );
  for (const n of all) assert.equal(groupOf(n, groups), theirs(n) ? board : rest, `${n}'s group`);
  // (that the sorting above found them, and found both kinds)
  const boards = named('packages/pcb/package.json').filter(theirs);
  assert.ok(boards.length >= 16, boards.join(', '));
  for (const n of ['circuit-json-to-kicad', 'circuit-to-svg', 'kicadts', 'schematic-symbols'])
    assert.ok(boards.includes(n), n);
  for (const n of ['three', 'earcut']) assert.ok(all.includes(n) && !theirs(n), n);
  // An ignore rule stops a library's security updates as well as its weekly ones, so none stands in for the split
  assert.equal(entries().npm.ignore, undefined, 'no ignore rule');
});

test('nothing in the configuration stops the pull requests or sends them elsewhere', () => {
  const c = config();
  // Packages come from npm's own registry, as package-lock.json records them; another registry would let the
  // updates fetch from somewhere else
  assert.ok(!('registries' in c), 'no other registry');
  for (const [name, u] of Object.entries(entries(c))) {
    const limit = u['open-pull-requests-limit'];
    // A limit of 0 turns the weekly updates off altogether
    assert.ok(limit === undefined || (Number.isInteger(limit) && limit > 0), `${name}: a pull request may open`);
    assert.ok(!('registries' in u), `${name}: no other registry`);
    assert.ok(
      u['target-branch'] === undefined || u['target-branch'] === 'main',
      `${name}: pull requests go to main, where CI tests them`,
    );
    assert.ok(u['insecure-external-code-execution'] !== 'allow', `${name}: no code run while updating`);
    for (const rule of u.ignore ?? []) {
      // Ignoring every package is only allowed for major versions, which come one by one in their own pull requests
      const all = typeof rule?.['dependency-name'] === 'string' && /^\*+$/.test(rule['dependency-name']);
      const types = rule?.['update-types'];
      assert.ok(
        !all || (Array.isArray(types) && types.every((t) => t === 'version-update:semver-major')),
        `${name}: no rule ignores every package`,
      );
    }
  }
});

test('the strict reader refuses what GitHub would refuse or read differently', () => {
  const good = fs.readFileSync(FILE, 'utf8');
  assert.doesNotThrow(() => parse(good));
  assert.throws(() => parse(`${good}\n---\nversion: 2\n`), /second document/);
  assert.throws(() => parse('version: 2\nversion: 2\n'), /given twice/);
  assert.throws(() => parse('version: 2\nupdates:\n\t- a: b\n'), /tab/);
  assert.throws(() => parse('version: 2\nupdates: *list\n'), /more YAML/);
  assert.deepEqual(parse("a:\n  - b: 'x # y'\n    c: [] # z\n"), { a: [{ b: 'x # y', c: [] }] });
});

test('an override of a direct dependency takes its range from there, so an update moves one line (#1089)', () => {
  // npm refuses an override that differs from the direct dependency's own range (EOVERRIDE). Dependabot moves the
  // dependency's line only, so with the range written twice every update of sharp failed. "$sharp" means "the range
  // the direct dependency has".
  const {
    dependencies = {},
    devDependencies = {},
    overrides = {},
  } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const direct = { ...dependencies, ...devDependencies };
  assert.ok(direct.sharp && overrides.sharp, 'sharp is installed here, and overridden for what depends on it');
  for (const [name, range] of Object.entries(overrides))
    if (name in direct) assert.equal(range, `$${name}`, `package.json gives ${name}'s range twice`);
});

test('the actions stay pinned to commits: every pin carries the version comment Dependabot rewrites with it', () => {
  // Dependabot moves a pinned action to the new release's commit and rewrites the version in the comment after it,
  // when that comment names the tag the commit is at (`@<40 hex> # v5.1.0`). A pin without one would be moved with
  // nothing saying to which version; test/publish-workflow.test.mjs holds the exact form.
  const dir = path.join(ROOT, '.github', 'workflows');
  for (const name of fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
    for (const line of fs
      .readFileSync(path.join(dir, name), 'utf8')
      .split('\n')
      // A "uses" key anywhere on a line that is not a comment: a step's own line, a key in quotes, or a step
      // written on one line in braces ({ uses: ... }), which reads the same to GitHub
      .filter((l) => !/^\s*#/.test(l) && /(^|[\s{,])["']?uses["']?\s*:/.test(l))
      .filter((l) => !/uses["']?\s*:\s*["']?\.\//.test(l))) {
      assert.match(line, /uses["']?\s*:\s*[^\s,}]+@[0-9a-f]{40}\s+#\s*v\d/, `${name}: ${line.trim()}`);
    }
  }
});
