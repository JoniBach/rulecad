// The small packages promise to run in a browser with nothing else installed. This test holds that promise in a real
// one: it serves the packages as they are in the repository, gives headless Chrome an import map built from every
// small package's exports (its main entry and each subpath, less the Node-only extras named in
// test/browser-promise.mjs), imports every one of them, and runs the first JavaScript block of each package's README
// as a module, as a reader would paste it into a page. test/zero-deps.test.mjs reads the same modules for Node.
//   node --test test/exports.browser.mjs
//
// A README block that cannot run in a browser as written (it needs Node, or something only the reader has, such as a
// board's own Circuit JSON) says so on the line before it, and the test lists it rather than running it:
//   <!-- not run in a browser: needs a routed board's Circuit JSON -->
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { CHROME, startChrome, devtools } from './chrome.mjs';
import { ROOT, NODE_ONLY, smallPackages, entries } from './browser-promise.mjs';

const TYPES = {
  '.mjs': 'text/javascript',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
};
const SKIP = /^<!--\s*not run in a browser:\s*(.+?)\s*-->$/;

/**
 * The first JavaScript block of a README, or why it isn't run.
 * @param {string} text the README @returns {{ code?: string, skip?: string } | null} null: it has none
 */
export function firstBlock(text) {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^```(js|javascript|mjs)\s*$/);
    if (!m) continue;
    let prev = i - 1;
    while (prev >= 0 && !lines[prev].trim()) prev--;
    const skip = prev >= 0 ? lines[prev].trim().match(SKIP) : null;
    if (skip) return { skip: skip[1] };
    const end = lines.findIndex((l, j) => j > i && /^```\s*$/.test(l));
    return { code: lines.slice(i + 1, end).join('\n') };
  }
  return null;
}

test('a README block is read from its fence, and the line before it can say why it is not run', () => {
  assert.deepEqual(firstBlock('# x\n\n```sh\nnpm i\n```\n\n```js\nconst a = 1;\n```\n'), { code: 'const a = 1;' });
  assert.deepEqual(firstBlock('<!-- not run in a browser: it writes a file -->\n```js\nfs.writeFileSync()\n```\n'), {
    skip: 'it writes a file',
  });
  assert.equal(firstBlock('```json\n{}\n```\n'), null);
});

test(
  "every small package's entries and subpaths load in a browser, and each README's first block runs there",
  { skip: !CHROME && 'no Chrome here' },
  async (t) => {
    const packages = smallPackages();
    const imports = {
      '@jscad/modeling': '/jscad.mjs',
      'manifold-3d': '/node_modules/manifold-3d/manifold.js',
      '@rulecad/rules/': '/packages/rules/',
    };
    const loads = [];
    for (const p of packages)
      for (const { name, file } of entries(p)) {
        if (NODE_ONLY.includes(`${p}/${file}`)) continue;
        imports[name] = `/packages/${p}/${file}`;
        loads.push(name);
      }
    const readmes = {},
      notRun = [];
    for (const p of packages) {
      const file = path.join(ROOT, 'packages', p, 'README.md');
      const block = fs.existsSync(file) ? firstBlock(fs.readFileSync(file, 'utf8')) : null;
      if (block?.skip) notRun.push(`@rulecad/${p}: ${block.skip}`);
      else if (block) readmes[p] = block.code;
    }
    const page = `<!doctype html><meta charset="utf-8"><script type="importmap">${JSON.stringify({ imports })}</script><p>rulecad`;
    // JSCAD ships for browsers as a script that sets a global (its own UMD build), handed on as the module the packages import
    const shim =
      "import '/node_modules/@jscad/modeling/dist/jscad-modeling.min.js';\nexport default globalThis.jscadModeling;\n";
    const server = http.createServer((req, res) => {
      const at = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const send = (type, body) => {
        res.writeHead(200, { 'content-type': type });
        res.end(body);
      };
      if (at === '/') return send('text/html', page);
      if (at === '/jscad.mjs') return send('text/javascript', shim);
      const readme = at.match(/^\/readme\/([\w-]+)\.mjs$/);
      if (readme && readmes[readme[1]] !== undefined) return send('text/javascript', readmes[readme[1]]);
      // the packages and the two kernels they may load, nothing else of the repository
      const file = path.join(ROOT, at);
      const allowed =
        /^\/(packages\/[\w-]+\/|node_modules\/(@jscad\/modeling|manifold-3d)\/)/.test(at) && !at.includes('..');
      if (!allowed || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    await new Promise((r) => server.listen(0, r));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-exports-chrome-'));
    let chrome;
    try {
      chrome = await startChrome({ profile: `${dir}/profile` });
      const { send, sessionId, value } = await devtools(chrome.wsUrl, {
        domains: ['Runtime', 'Page'],
        timeout: 120000,
      });
      await send('Page.navigate', { url: `http://localhost:${server.address().port}/` }, sessionId);
      for (
        let i = 0;
        i < 40 && !(await value("document.readyState === 'complete' && !!document.querySelector('p')"));
        i++
      )
        await new Promise((r) => setTimeout(r, 250));
      // each one on its own, so one that fails names itself and the rest still run
      const tryImport = (url) =>
        value(
          `import(${JSON.stringify(url)}).then((m) => ({ ok: Object.keys(m).length }), (e) => ({ error: String(e?.stack || e).split('\\n').slice(0, 3).join(' / ') }))`,
        );
      const problems = [];
      for (const name of loads) {
        const r = await tryImport(name);
        if (r.error) problems.push(`${name} does not load in a browser: ${r.error}`);
        else if (!r.ok) problems.push(`${name} loads in a browser but offers nothing`);
      }
      for (const p of Object.keys(readmes)) {
        const r = await tryImport(`/readme/${p}.mjs`);
        if (r.error) problems.push(`@rulecad/${p}'s README: its first block does not run in a browser: ${r.error}`);
      }
      t.diagnostic(`${loads.length} entries loaded, ${Object.keys(readmes).length} README blocks run`);
      for (const n of notRun) t.diagnostic(`README block not run in a browser: ${n}`);
      assert.deepEqual(problems, []);
    } finally {
      await chrome?.stop();
      server.close();
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  },
);
