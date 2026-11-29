// A new workspace's cad: create-rulecad writes "@rulecad/cad": CAD into the workspace's package.json. Before 1.0 a
// caret covers one minor version only, so CAD has to follow cad's minor, or new workspaces get an old cad.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../packages/${p}`, import.meta.url), 'utf8');

test("create-rulecad's cad range covers the cad in this repository", () => {
  const m = read('create-rulecad/index.mjs').match(/const CAD = '\^(\d+)\.(\d+)\.(\d+)';/);
  assert.ok(m, "create-rulecad/index.mjs sets const CAD = '^x.y.z'");
  const [a, b, c] = JSON.parse(read('cad/package.json')).version.split('.').map(Number);
  const [ra, rb, rc] = m.slice(1).map(Number);
  const covered = ra === 0 ? a === 0 && b === rb && c >= rc : a === ra && (b > rb || (b === rb && c >= rc));
  assert.ok(
    covered,
    `CAD is ^${ra}.${rb}.${rc} but cad is ${a}.${b}.${c}: raise CAD in create-rulecad/index.mjs to ^${a}.${b}.0`,
  );
});
