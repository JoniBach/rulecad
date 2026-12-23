// The stability policy (STABILITY.md, issue #464) names every package and every subpath a package exports as stable or
// experimental, and every README links to it: a package or a subpath added without a word here fails, so nobody is
// left to guess what a version number promises for it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (f) => fs.readFileSync(`${ROOT}${f}`, 'utf8');
const policy = read('STABILITY.md');
const dirs = fs.readdirSync(`${ROOT}packages`).filter((d) => fs.existsSync(`${ROOT}packages/${d}/package.json`));
// the table's rows: package, what it offers, its status
const rows = [...policy.matchAll(/^\| `([^`]+)` \| (.+?) \| (stable|experimental) \|$/gm)].map((m) => ({
  name: m[1],
  offers: m[2],
  status: m[3],
}));

test('STABILITY.md marks every package stable or experimental, and every subpath it exports', () => {
  assert.ok(dirs.length >= 21, `found the packages (${dirs.length})`);
  for (const d of dirs) {
    const pkg = JSON.parse(read(`packages/${d}/package.json`));
    const own = rows.filter((r) => r.name === pkg.name);
    assert.ok(own.length, `STABILITY.md has no row for ${pkg.name}`);
    const offers = own.map((r) => r.offers).join(' ');
    const subpaths = Object.keys(pkg.exports ?? {}).filter((k) => k.startsWith('./'));
    for (const s of subpaths) assert.ok(offers.includes(`\`${s}\``), `STABILITY.md does not mark ${pkg.name}'s ${s}`);
  }
  for (const r of rows)
    assert.ok(
      dirs.some((d) => JSON.parse(read(`packages/${d}/package.json`)).name === r.name),
      `STABILITY.md lists ${r.name}, which is not a package here`,
    );
});

test('every README, and CONTRIBUTING.md, links to STABILITY.md', () => {
  // (a package's README is read on npm too, where a path inside the repository leads nowhere: the link is GitHub's)
  for (const d of dirs)
    assert.ok(
      read(`packages/${d}/README.md`).includes('(https://github.com/JoniBach/rulecad/blob/main/STABILITY.md)'),
      `packages/${d}/README.md does not link to STABILITY.md`,
    );
  for (const f of ['README.md', 'CONTRIBUTING.md']) assert.match(read(f), /\]\(STABILITY\.md\)/, `${f} links to it`);
});
