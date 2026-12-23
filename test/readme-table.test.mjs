// The package table on the repository's front page (README.md) is written by scripts/readme-table.mjs from each
// package's package.json, so it cannot fall behind the packages again (#441: it had 16 rows for 21 packages, called fea
// and topopt flat-only and frames' joins a plan to come). One row per folder in packages/, each row's text that
// package's description, and a "Depends on" column worked out from its dependencies and peers. The checks below read
// the README and the package files for themselves, not through the script.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { README, tableIn, written } from '../scripts/readme-table.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirs = fs
  .readdirSync(path.join(ROOT, 'packages'))
  .filter((d) => fs.existsSync(path.join(ROOT, 'packages', d, 'package.json')))
  .sort();
const pkg = (d) => JSON.parse(fs.readFileSync(path.join(ROOT, 'packages', d, 'package.json'), 'utf8'));
const byName = new Map(dirs.map((d) => [pkg(d).name, d]));
const text = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8').replace(/\r\n/g, '\n');

// The table's rows, as cells: [package, what it gives you, depends on]
const rows = () => {
  const table = tableIn(text);
  assert.ok(table, 'README.md has the package table between its markers');
  return table
    .split('\n')
    .slice(2)
    .map((line) =>
      line
        .replace(/^\||\|$/g, '')
        .split(/(?<!\\)\|/)
        .map((c) => c.trim().replace(/\\\|/g, '|')),
    );
};
const dirOf = (cell) => cell.match(/\]\(packages\/([^)/#]+)/)?.[1];

// What installing a package brings besides rulecad's own: its third-party dependencies, its own and theirs; and the
// peers it asks for (an optional peer only when it is the package's own: npm installs a dependency's optional peer for
// no one)
function needs(d, seen = new Set()) {
  const p = pkg(d),
    third = new Set(),
    peers = new Set(),
    optional = new Set();
  for (const n of Object.keys(p.dependencies || {})) {
    if (!byName.has(n)) third.add(n);
    else if (!seen.has(n)) {
      seen.add(n);
      const sub = needs(byName.get(n), seen);
      for (const t of sub.third) third.add(t);
      for (const t of sub.peers) peers.add(t);
    }
  }
  for (const n of Object.keys(p.peerDependencies || {}))
    if (!byName.has(n)) (p.peerDependenciesMeta?.[n]?.optional ? optional : peers).add(n);
  return { third, peers, optional };
}

test('the table is as the packages give it: run node scripts/readme-table.mjs when this fails', () => {
  assert.equal(tableIn(text), written(), `${README}'s package table is stale`);
});

test('the table has one row for each folder in packages/, and no other', () => {
  const listed = rows().map((r) => dirOf(r[0]));
  assert.deepEqual([...listed].sort(), dirs);
  assert.equal(new Set(listed).size, listed.length, 'no package is listed twice');
});

test("each row's text is its package's description, of 300 characters at most", () => {
  for (const d of dirs) {
    const { description } = pkg(d);
    assert.ok(description, `${d} has a description`);
    assert.ok(
      description.length <= 300,
      `${d}'s description is ${description.length} characters: shorten it to 300 or fewer`,
    );
  }
  for (const r of rows()) assert.equal(r[1], pkg(dirOf(r[0])).description, `the row for ${dirOf(r[0])}`);
});

test("each row's Depends on says what its package needs: none, JSCAD as a peer, Manifold as well, or third-party", () => {
  for (const r of rows()) {
    const d = dirOf(r[0]),
      { third, peers, optional } = needs(d),
      cell = r[2];
    if (third.size) assert.match(cell, /^Third-party/, `${d} depends on ${[...third].join(', ')}`);
    else if (peers.size || optional.size) {
      assert.match(cell, /^JSCAD \(peer\)/, `${d} takes ${[...peers, ...optional].join(', ')} as peers`);
      assert.equal(cell.includes('Manifold'), optional.has('manifold-3d') || peers.has('manifold-3d'), d);
    } else assert.equal(cell, 'None', `${d} needs nothing but rulecad's own packages`);
  }
});

test('the row for pcb gives the size of its install as its README measures it', () => {
  const pcb = rows().find((r) => dirOf(r[0]) === 'pcb')[2],
    said = fs
      .readFileSync(path.join(ROOT, 'packages/pcb/README.md'), 'utf8')
      .match(/brings (\d+) packages and takes about (\d+) MB/);
  assert.ok(said, "pcb's README says what its install brings");
  assert.ok(pcb.includes(`${said[1]} packages`) && pcb.includes(`${said[2]} MB`), pcb);
});

test('the front page no longer says the kit has no dependencies', () => {
  assert.doesNotMatch(text, /\*\*no dependencies\*\*/);
  assert.doesNotMatch(text, /Joins, fittings and guides follow/);
});

test("each package's homepage is its page on the documentation site", () => {
  for (const d of dirs)
    assert.equal(pkg(d).homepage, `https://jonibach.github.io/rulecad/docs/${d}/`, `${d}'s package.json homepage`);
});
