// The small packages from a CDN, as a stranger would load them (issue #508). Two local servers stand in for the two
// common CDNs, each serving the packages as they are in the repository, and headless Chrome imports every package's
// entries and subpaths through each:
//   - one that behaves as esm.sh does: a package is asked for by its name alone (/@rulecad/fixings), with no import
//     map; every name a module imports is rewritten to the server's own address, an import's `with { type: 'json' }` is
//     dropped and a .json file is served as application/json, so a module that imports a rule set as JSON fails;
//   - one that behaves as jsDelivr does, serving each package's files as npm has them
//     (/npm/@rulecad/fixings@0.8.0/fixings.mjs), loaded through the import map the docs site publishes
//     (scripts/import-map.mjs, docs/importmap.json) with only the CDN's address changed; the example in the browser
//     guide (docs/guides/browser.md) runs there as written.
//   node --test test/cdn.browser.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { CHROME, startChrome, devtools } from './chrome.mjs';
import { ROOT, NODE_ONLY, smallPackages, entries, packageJson } from './browser-promise.mjs';
import { shippedModules } from '../scripts/shipped.mjs';
import { publishedImportMap } from '../scripts/import-map.mjs';

const TYPES = {
  '.mjs': 'text/javascript',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
};
const GUIDE = path.join(ROOT, 'docs/guides/browser.md');
// JSCAD for a page, as the browser guide gives it: a module made from its own browser script, which a CDN's module
// build of it stands in for (default and named exports). The test serves it as both, so the guide's is held to work.
const JSCAD = fs
  .readFileSync(GUIDE, 'utf8')
  .match(/^```js\n(import '\/node_modules\/@jscad\/modeling\/[\s\S]*?)^```$/m)?.[1];

/**
 * A module as esm.sh hands it on: each name it imports pointed at the server's own address for that name, and an
 * import's JSON attribute dropped (esm.sh's build leaves it out, and serves the .json file as application/json).
 * @param {string} src @returns {string}
 */
export function asEsmSh(src) {
  return src
    .replace(
      /((?<=[\s}])from\s*|(?<![\w.$])import\s*\(\s*|^import\s+)(['"])(?![./])([^'"\s]+)\2/gm,
      (_, a, q, spec) => `${a}${q}/${spec}${q}`,
    )
    .replace(/\s*with\s*\{\s*type:\s*['"]json['"]\s*\}/g, '')
    .replace(/,\s*\{\s*with:\s*\{\s*type:\s*['"]json['"]\s*\}\s*\}/g, '');
}

test('a module is handed on as esm.sh hands it on: names to addresses, the JSON attribute dropped', () => {
  assert.equal(
    asEsmSh("import m3 from '@rulecad/rules/m3.json' with { type: 'json' };\nimport { a } from './a.mjs';"),
    "import m3 from '/@rulecad/rules/m3.json';\nimport { a } from './a.mjs';",
  );
  assert.equal(asEsmSh("const j = await import('x', { with: { type: 'json' } });"), "const j = await import('/x');");
});

test("the browser guide's module for JSCAD hands on every part of JSCAD by name", async () => {
  assert.ok(JSCAD, 'the guide gives a module for JSCAD');
  const named = JSCAD.match(/export const \{([^}]*)\}/)[1]
    .split(',')
    .map((n) => n.trim())
    .sort();
  assert.deepEqual(named, Object.keys((await import('@jscad/modeling')).default).sort());
});

/** The first JavaScript block of the browser guide: its example. @returns {string} */
function guideExample() {
  const m = fs.readFileSync(GUIDE, 'utf8').match(/^```js\n([\s\S]*?)^```$/m);
  assert.ok(m, 'the browser guide has a JavaScript example');
  return m[1];
}

// The small packages' folders by their names, and every name a page may import from them
const byName = Object.fromEntries(smallPackages().map((dir) => [packageJson(dir).name, dir]));
const names = smallPackages().flatMap((dir) =>
  entries(dir)
    .filter(({ file }) => !NODE_ONLY.includes(`${dir}/${file}`))
    .map(({ name, file }) => ({ name, dir, file })),
);
const kernel = (at) => /^(@jscad\/modeling|manifold-3d)\//.test(at) && !at.includes('..');
const rulesFile = (rel) => /^(outlines\/)?[\w.-]+\.(json|mjs)$/.test(rel) && rel !== 'test.mjs';

function serve(res, file, transform) {
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    return res.end();
  }
  const ext = path.extname(file);
  res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream', 'access-control-allow-origin': '*' });
  res.end(
    transform && TYPES[ext] === 'text/javascript' ? transform(fs.readFileSync(file, 'utf8')) : fs.readFileSync(file),
  );
}

// esm.sh: /<name>[/<subpath>] leads (by a redirect, so a module's own relative imports resolve beside it) to
// /esm-file/<folder>/<module>, handed on as asEsmSh says
function esmSh(at, res) {
  const spec = at.slice('/'.length);
  const found = names.find((n) => n.name === spec);
  const to = found
    ? `/esm-file/${found.dir}/${found.file}`
    : spec.startsWith('@rulecad/rules/')
      ? `/esm-file/rules/${spec.slice('@rulecad/rules/'.length)}`
      : spec === '@jscad/modeling'
        ? '/jscad.mjs'
        : spec === 'manifold-3d'
          ? '/node_modules/manifold-3d/manifold.js'
          : null;
  if (!to) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(302, { location: to });
  res.end();
}

// jsDelivr: /npm/<name>@<version>/<file>, the file as the package ships it at the version the repository has
function jsDelivr(at, res) {
  const m = at.match(/^\/npm\/((?:@[\w-]+\/)?[\w.-]+)@([\w.-]+)\/(.*)$/);
  const fail = () => {
    res.writeHead(404);
    res.end();
  };
  if (!m || m[3].includes('..')) return fail();
  const [, name, version, rel] = m;
  if (name === '@jscad/modeling' && rel === '+esm') {
    res.writeHead(200, { 'content-type': 'text/javascript' });
    return res.end(JSCAD);
  }
  if (name === 'manifold-3d') return serve(res, path.join(ROOT, 'node_modules/manifold-3d', rel));
  const dir = name === '@rulecad/rules' ? 'rules' : byName[name];
  if (!dir || packageJson(dir).version !== version) return fail();
  const ships =
    dir === 'rules'
      ? rulesFile(rel)
      : rel.endsWith('.mjs')
        ? shippedModules(path.join(ROOT, 'packages', dir)).includes(rel)
        : true;
  if (!ships) return fail();
  serve(res, path.join(ROOT, 'packages', dir, rel));
}

test(
  'every small package loads from an esm.sh-like server, and through the published import map from a jsDelivr-like one, where the browser guide runs as written',
  { skip: !CHROME && 'no Chrome here', timeout: 300_000 },
  async (t) => {
    let port = 0;
    const pages = {};
    const server = http.createServer((req, res) => {
      const at = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (pages[at]) {
        res.writeHead(200, { 'content-type': pages[at][0] });
        return res.end(pages[at][1]);
      }
      if (at === '/jscad.mjs') {
        res.writeHead(200, { 'content-type': 'text/javascript' });
        return res.end(JSCAD);
      }
      if (at.startsWith('/node_modules/') && kernel(at.slice('/node_modules/'.length)))
        return serve(res, path.join(ROOT, at));
      const file = at.match(/^\/esm-file\/([\w-]+)\/(.+)$/);
      if (file && !file[2].includes('..') && (file[1] !== 'rules' || rulesFile(file[2])))
        return serve(res, path.join(ROOT, 'packages', file[1], file[2]), asEsmSh);
      if (at.startsWith('/npm/')) return jsDelivr(at, res);
      if (/^\/(@[\w-]+\/)?[\w-]/.test(at)) return esmSh(at, res);
      res.writeHead(404);
      res.end();
    });
    await new Promise((r) => server.listen(0, r));
    port = server.address().port;
    const map = publishedImportMap(`http://localhost:${port}/npm/`);
    pages['/esm.html'] = ['text/html', '<!doctype html><meta charset="utf-8"><p>esm</p>'];
    pages['/mapped.html'] = [
      'text/html',
      `<!doctype html><meta charset="utf-8"><script type="importmap">${JSON.stringify(map)}</script><p>mapped</p>`,
    ];
    pages['/guide.mjs'] = ['text/javascript', guideExample()];
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-cdn-chrome-'));
    let chrome;
    try {
      chrome = await startChrome({ profile: `${dir}/profile` });
      const problems = [];
      const open = async (page) => {
        const tab = await devtools(chrome.wsUrl, { domains: ['Runtime', 'Page'], timeout: 120000 });
        await tab.send('Page.navigate', { url: `http://localhost:${port}${page}` }, tab.sessionId);
        for (
          let i = 0;
          i < 40 && !(await tab.run("document.readyState === 'complete' && !!document.querySelector('p')"));
          i++
        )
          await new Promise((r) => setTimeout(r, 250));
        return tab;
      };
      const tryImport = (tab, url) =>
        tab.value(
          `import(${JSON.stringify(url)}).then((m) => ({ ok: Object.keys(m).length }), (e) => ({ error: String(e?.stack || e).split('\\n').slice(0, 2).join(' / ') }))`,
        );
      // esm.sh: each name by the server's address for it, no import map
      const esm = await open('/esm.html');
      for (const { name } of names) {
        const r = await tryImport(esm, `/${name}`);
        if (r.error) problems.push(`${name} does not load from an esm.sh-like server: ${r.error}`);
        else if (!r.ok) problems.push(`${name} loads from an esm.sh-like server but offers nothing`);
      }
      esm.close();
      // jsDelivr, through the published map: every name in it, then the guide's example
      const mapped = await open('/mapped.html');
      for (const name of Object.keys(map.imports).filter((n) => !n.endsWith('/'))) {
        const r = await tryImport(mapped, name);
        if (r.error) problems.push(`${name} does not load through the published import map: ${r.error}`);
      }
      const r = await tryImport(mapped, '/guide.mjs');
      if (r.error) problems.push(`the browser guide's example does not run as written: ${r.error}`);
      else {
        const shown = await mapped.value('document.body.innerText');
        if (!/M3/.test(shown)) problems.push(`the browser guide's example shows nothing of an M3 screw: ${shown}`);
        t.diagnostic(`the guide's example shows: ${shown.replace(/\s+/g, ' ')}`);
      }
      mapped.close();
      t.diagnostic(`${names.length} names from esm.sh, ${Object.keys(map.imports).length} map entries from jsDelivr`);
      assert.deepEqual(problems, []);
    } finally {
      await chrome?.stop();
      server.close();
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  },
);
