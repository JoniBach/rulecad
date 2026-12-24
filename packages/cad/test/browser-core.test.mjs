// cad's core in a browser (issue #501). The core set, the modules a page needs to open a workspace held in memory, read
// and edit its designs and build them (host, workspace, design, schema, edit, explain, links), is bundled here for a
// browser, as a page's bundler would, and every module it reaches is read for Node's own modules: a `node:` import, or
// one of Node's modules by its bare name, from any of the kit's own files fails the test, naming the file. What only
// Node can do (the sandbox, the board engine, the threads a solve runs on, the preview's servers) is reached only
// through the host (lib/host-node.mjs), so it is not in the bundle at all. test/cad-core.browser.mjs then loads the
// same bundle in headless Chrome and builds a design there (the bundle is made by ./browser-bundle.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GUARDED, bundleCore } from './browser-bundle.mjs';

test("cad's core set bundles for a browser with none of Node's modules", { timeout: 120_000 }, async () => {
  const { node, errors } = await bundleCore();
  assert.deepEqual(errors, []);
  const own = node.filter((n) => !GUARDED.some((g) => g.test(n.file)));
  const named = [...new Set(own.map((n) => `${n.file} imports ${n.module}`))].sort();
  assert.deepEqual(named, []);
});
