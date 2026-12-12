// A new workspace's cad: create-rulecad writes "@rulecad/cad": CAD into the workspace's package.json. Before 1.0 a
// caret covers one minor version only, so CAD has to follow cad's minor, or new workspaces get an old cad. The release
// script raises it (PINS in scripts/release.mjs) when it releases a cad that CAD no longer allows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { satisfies } from '../scripts/release.mjs';

const read = (p) => fs.readFileSync(new URL(`../packages/${p}`, import.meta.url), 'utf8');

test("create-rulecad's cad range covers the cad in this repository", () => {
  const m = read('create-rulecad/index.mjs').match(/^const CAD = '(\^\d+\.\d+\.\d+)';$/m);
  assert.ok(m, "create-rulecad/index.mjs sets const CAD = '^x.y.z' on a line of its own, where the release finds it");
  const cad = JSON.parse(read('cad/package.json')).version;
  assert.ok(
    satisfies(cad, m[1]),
    `CAD is ${m[1]} but cad is ${cad}: the release raises it; run node scripts/release.mjs, or raise it by hand in create-rulecad/index.mjs`,
  );
});
