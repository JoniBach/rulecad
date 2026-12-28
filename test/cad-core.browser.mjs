// cad's core in a real page (issue #501). cad's core set (host, workspace, design, schema, edit, explain, links) is
// bundled for a browser as a page's bundler would (packages/cad/test/browser-bundle.mjs), JSCAD and Manifold left to
// the page's import map, and served to headless Chrome with the files a page would hold in memory: the template
// workspace that npm create rulecad makes (packages/create-rulecad/template) and the kit's files the core reads
// through its host (the published rule sets, cad's schemas and templates, and cad's build digest, as cad's prepack
// script writes it). The page opens the workspace on a memory host, checks a design's file against its schema,
// changes a variable with cad's own edit, explains a value, and builds the box, trusted, in the page itself: a page
// has no sandbox, so a design that is not trusted is refused there.
//   node --test test/cad-core.browser.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { CHROME, startChrome, devtools } from './chrome.mjs';
import { ROOT } from './browser-promise.mjs';
import { bundleCore } from '../packages/cad/test/browser-bundle.mjs';

const require = createRequire(import.meta.url);

// Every file under `dir` whose name passes `keep`, as { [path from dir, with /]: its text }
function filesUnder(dir, keep = () => true, out = {}, at = '') {
  for (const n of fs.readdirSync(path.join(dir, at))) {
    const rel = at ? `${at}/${n}` : n;
    if (fs.statSync(path.join(dir, rel)).isDirectory()) filesUnder(dir, keep, out, rel);
    else if (keep(rel)) out[rel] = fs.readFileSync(path.join(dir, rel), 'utf8');
  }
  return out;
}

// The kit's files, as a page holds them in memory under /node_modules (host.mjs kitFile)
async function kitFiles() {
  const kit = {};
  const put = (pkg, files) => {
    for (const [rel, text] of Object.entries(files)) kit[`${pkg}/${rel}`] = text;
  };
  put(
    '@rulecad/rules',
    filesUnder(path.join(ROOT, 'packages/rules'), (f) => f.endsWith('.json')),
  );
  put(
    '@rulecad/cad',
    filesUnder(path.join(ROOT, 'packages/cad'), (f) =>
      /^(schemas\/[^/]+\.json|templates\/object\.(js|json)|package\.json)$/.test(f),
    ),
  );
  // (cad's digest, as its prepack script writes it into the package: the page has no sources to work the salts from)
  const design = await import('../packages/cad/lib/design.mjs');
  kit['@rulecad/cad/build-digest.json'] = JSON.stringify(design.makeDigest());
  return kit;
}

// What the page runs: the workspace in memory, opened, read, edited, explained and built
const PAGE_SCRIPT = `
import * as cad from '/cad-core.mjs';
const { host, workspace, design, schema, edit, explain } = cad;
const files = await (await fetch('/files.json')).json();
const outside = host.memoryHost(files.kit, { root: '/node_modules' });
const memory = host.memoryHost(files.template, { root: '/ws', outside });
const w = workspace.openWorkspace('/ws', memory);
const out = { runDesign: typeof memory.runDesign };
try {
  const d = design.locate('home/box', { workspace: w });
  out.problems = w.run(() => schema.validate(JSON.parse(memory.readText(d.json)), schema.schema('object'))).length;
  await w.run(() => edit.setVariables('home/box', { width: { value: 70 } }));
  out.width = JSON.parse(memory.readText(d.json)).variables.width.value;
  out.untrusted = await w.run(() => design.build(d)).then(() => 'built', (e) => e.code);
  const b = await w.run(() => design.build(d, {}, { trusted: true }));
  out.parts = b.parts.map((p) => p.name);
  out.triangles = b.triangles.length;
  out.cached = (await w.run(() => design.build(d, {}, { trusted: true }))).cached;
  out.why = (await w.run(() => explain.why('home/box', 'width'))).value;
  out.notes = w.notes;
} catch (e) {
  out.error = String(e?.stack || e).split('\\n').slice(0, 6).join(' / ');
}
window.result = out;
`;

test(
  "cad's core set runs in a page: a workspace in memory is opened, edited and built",
  { skip: !CHROME && 'no Chrome here', timeout: 300_000 },
  async (t) => {
    const jscadKeys = Object.keys(require('@jscad/modeling'));
    const { text, errors } = await bundleCore(undefined, {
      external: ['@jscad/modeling', 'manifold-3d'],
    });
    assert.deepEqual(errors, []);
    const template = filesUnder(
      path.join(ROOT, 'packages/create-rulecad/template'),
      (f) => f.startsWith('projects/') || f === 'cad.config.json',
    );
    const files = JSON.stringify({ template, kit: await kitFiles() });
    const imports = {
      '@jscad/modeling': '/jscad.mjs',
      'manifold-3d': '/node_modules/manifold-3d/manifold.js',
    };
    const page = `<!doctype html><meta charset="utf-8"><script type="importmap">${JSON.stringify({ imports })}</script><p>rulecad</p><script type="module">import("/page.mjs").catch((e) => { window.result = { error: String(e?.stack || e) }; });</script>`;
    // JSCAD ships for browsers as a script that sets a global (its own UMD build), handed on as the module cad imports
    const shim = `import '/node_modules/@jscad/modeling/dist/jscad-modeling.min.js';\nconst j = globalThis.jscadModeling;\nexport default j;\nexport const { ${jscadKeys.join(', ')} } = j;\n`;
    const served = {
      '/': ['text/html', page],
      '/page.mjs': ['text/javascript', PAGE_SCRIPT],
      '/cad-core.mjs': ['text/javascript', text],
      '/jscad.mjs': ['text/javascript', shim],
      '/files.json': ['application/json', files],
    };
    const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm' };
    const server = http.createServer((req, res) => {
      const at = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (served[at]) {
        res.writeHead(200, { 'content-type': served[at][0] });
        return res.end(served[at][1]);
      }
      // the two kernels, nothing else of the repository
      const file = path.join(ROOT, at);
      if (!/^\/node_modules\/(@jscad\/modeling|manifold-3d)\//.test(at) || at.includes('..') || !fs.existsSync(file)) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    await new Promise((r) => server.listen(0, r));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-core-chrome-'));
    let chrome;
    try {
      chrome = await startChrome({ profile: `${dir}/profile` });
      const { send, sessionId, value } = await devtools(chrome.wsUrl, {
        domains: ['Runtime', 'Page'],
        timeout: 240000,
      });
      await send('Page.navigate', { url: `http://localhost:${server.address().port}/` }, sessionId);
      let r = null;
      for (let i = 0; i < 480 && !r; i++) {
        await new Promise((ok) => setTimeout(ok, 250));
        r = await value('window.result ?? null');
      }
      assert.ok(r, 'the page finished');
      t.diagnostic(`built ${r.parts?.join(', ')}: ${r.triangles} triangles; notes: ${JSON.stringify(r.notes)}`);
      assert.equal(r.error, undefined);
      assert.equal(r.runDesign, 'undefined', 'a page has no sandbox, so its host runs no design');
      assert.equal(r.problems, 0, "the box's file holds to its schema");
      assert.equal(r.width, 70, "cad's own edit changed the width in memory");
      assert.equal(r.untrusted, 'workspace.untrusted', 'a design not trusted is refused in a page');
      assert.ok(r.parts.length >= 1, 'the box built');
      assert.ok(r.triangles > 100, `the box has its faces (${r.triangles} triangles)`);
      assert.equal(r.cached, true, 'built again, from the cache it kept in memory');
      assert.equal(r.why, 70, 'explain reads the width as edited');
    } finally {
      await chrome?.stop();
      server.close();
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  },
);
