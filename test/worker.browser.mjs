// The Web Worker entries of printcheck, fit, fea and topopt in headless Chrome, from the packed files (issue #510).
// Each package is packed as npm publishes it (its prepack builds dist/worker.mjs) and unpacked; a page with no import
// map loads each package's ./worker, runs the cases in test/worker-cases.mjs and compares the answers with the
// package's own in Node. Before the worker entries, a page could run none of these off its thread as published: fit
// and topopt import other packages by name, which a module worker cannot resolve without an import map.
// The same entries are then loaded from a second address, as from a CDN (the worker started through a module of the
// page's own), and a topopt run is stopped part way with cancel() while the page's own timers keep running.
//   node --test test/worker.browser.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { CHROME, startChrome, devtools } from './chrome.mjs';
import { ROOT } from './browser-promise.mjs';
import { WORKER_PACKAGES } from '../scripts/worker-bundle.mjs';
import { workerCases, plain } from './worker-cases.mjs';

const TYPES = {
  '.mjs': 'text/javascript',
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.json': 'application/json',
};
// What the page's cases may import by name: only modules that import nothing by name themselves (fea's), so that they
// load with no import map
const PAGE_IMPORTS = { '@rulecad/fea': '/pkg/fea/fea.mjs', '@rulecad/fea/frame': '/pkg/fea/frame.mjs' };

/** Each package packed as npm publishes it (prepack and all) and unpacked, by folder name. */
function packAll(dir) {
  const out = {};
  for (const p of WORKER_PACKAGES) {
    const [{ filename }] = JSON.parse(
      execFileSync('npm', ['pack', path.join(ROOT, 'packages', p), '--pack-destination', dir, '--json'], {
        cwd: ROOT,
        encoding: 'utf8',
        shell: process.platform === 'win32',
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    );
    const to = path.join(dir, p);
    fs.mkdirSync(to);
    execFileSync('tar', ['-xzf', path.join(dir, path.basename(filename)), '-C', to, '--strip-components=1']);
    out[p] = to;
  }
  return out;
}

function server(files, pages) {
  const s = http.createServer((req, res) => {
    const at = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (at === '/favicon.ico') {
      res.writeHead(204); // (no icon, and no error in the page's log for it)
      return res.end();
    }
    if (pages[at]) {
      res.writeHead(200, { 'content-type': TYPES[path.extname(at)] || 'text/html' });
      return res.end(pages[at]);
    }
    const m = at.match(/^\/pkg\/([\w-]+)\/(.+)$/);
    const file = m && files[m[1]] && !m[2].includes('..') ? path.join(files[m[1]], m[2]) : null;
    if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
      'access-control-allow-origin': '*',
    });
    res.end(fs.readFileSync(file));
  });
  return new Promise((r) => s.listen(0, '127.0.0.1', () => r(s)));
}

// The page's side of a run: every case of a package through its worker, as JSON
const runCases = (base, p) => `(async () => {
  const { workerCases, plain } = await import('/worker-cases.mjs');
  const names = ${JSON.stringify(PAGE_IMPORTS)};
  const imp = (n) => import(names[n] ?? n);
  const m = await import(${JSON.stringify(`${base}/pkg/${p}/worker.mjs`)});
  const w = m[${JSON.stringify(`${p}Worker`)}]();
  const out = [];
  try {
    for (const c of workerCases[${JSON.stringify(p)}]) out.push(plain(await c.run(w, imp), c.drop));
  } finally {
    w.close();
  }
  return JSON.stringify(out);
})()`;

test(
  "each package's ./worker loads from its packed files with no import map and answers as the package does in Node",
  { skip: !CHROME && 'no Chrome here', timeout: 600_000 },
  async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-worker-chrome-'));
    let chrome, page, cdn;
    try {
      const files = packAll(dir);
      for (const p of WORKER_PACKAGES)
        assert.ok(fs.existsSync(path.join(files[p], 'dist/worker.mjs')), `${p}'s tarball holds dist/worker.mjs`);
      const pages = {
        '/page.html': '<!doctype html><meta charset="utf-8"><p>workers</p>',
        '/worker-cases.mjs': fs.readFileSync(path.join(ROOT, 'test/worker-cases.mjs')),
      };
      page = await server(files, pages);
      cdn = await server(files, {}); // (another address: another origin, as a CDN is)
      const here = `http://127.0.0.1:${page.address().port}`,
        there = `http://localhost:${cdn.address().port}`;
      chrome = await startChrome({ profile: `${dir}/profile` });
      const errors = [];
      const tab = await devtools(chrome.wsUrl, {
        domains: ['Runtime', 'Page', 'Log'],
        timeout: 300_000,
        errors,
      });
      await tab.send('Page.navigate', { url: `${here}/page.html` }, tab.sessionId);
      for (
        let i = 0;
        i < 40 && !(await tab.run("document.readyState === 'complete' && !!document.querySelector('p')"));
        i++
      )
        await new Promise((r) => setTimeout(r, 250));
      assert.equal(
        await tab.value('!!document.querySelector("script[type=importmap]")'),
        false,
        'the page has no import map',
      );

      const imp = (n) => import(n);
      for (const p of WORKER_PACKAGES) {
        const want = [];
        for (const c of workerCases[p]) want.push(plain(await c.node(imp), c.drop));
        const wanted = JSON.parse(JSON.stringify(want));
        for (const [where, base] of [
          ["from the page's own address", ''],
          ['from another address, as from a CDN', there],
        ]) {
          const got = JSON.parse(await tab.value(runCases(base, p)));
          assert.deepEqual(got, wanted, `${p}'s worker, ${where}, answers as ${p} does in Node`);
          t.diagnostic(`${p}: ${workerCases[p].map((c) => c.name).join('; ')} (${where})`);
        }
      }

      // A long run stopped part way: the page's timers keep ticking while it runs (it is off the page's thread), its
      // promise fails with worker.cancelled, and the next run starts a fresh worker
      const stopped = JSON.parse(
        await tab.value(`(async () => {
          const { topoptWorker } = await import('/pkg/topopt/worker.mjs');
          const opt = topoptWorker();
          const spec = (nx, ny, steps) => {
            const node = (i, j) => i * (ny + 1) + j, dofs = 2 * (nx + 1) * (ny + 1);
            const fixed = new Uint8Array(dofs), force = new Float64Array(dofs);
            for (let j = 0; j <= ny; j++) fixed[2 * node(0, j)] = 1;
            fixed[2 * node(nx, 0) + 1] = 1;
            force[2 * node(0, ny) + 1] = -1;
            return { grid: { nx, ny, h: 1 }, passive: new Int8Array(nx * ny), fixed, loads: [{ name: 'load', force, weight: 1, size: 1 }],
              material: { E: 1, nu: 0.3 }, thickness: 1, volume: 0.5, filter: 1.5, penal: 3, projection: false, steps };
          };
          let ticks = 0, heard = 0;
          const timer = setInterval(() => ticks++, 10);
          const run = opt.optimise(spec(90, 30, 400), { onStep: () => { if (++heard === 3) opt.cancel(); } });
          const why = await run.then(() => null, (e) => e.code);
          clearInterval(timer);
          const again = await opt.optimise(spec(12, 4, 5));
          opt.close();
          return JSON.stringify({ why, heard, ticks, again: again.steps });
        })()`),
      );
      assert.equal(stopped.why, 'worker.cancelled', 'a cancelled run fails with worker.cancelled');
      assert.ok(stopped.heard >= 3, 'steps were heard as the run went');
      assert.ok(stopped.ticks > 0, "the page's own timers ran while the worker worked");
      assert.equal(stopped.again, 5, 'the next run started a new worker and finished');
      t.diagnostic(`stopped after ${stopped.heard} steps; the page's timer ticked ${stopped.ticks} times meanwhile`);
      assert.deepEqual(errors, [], 'the page logged no errors');
      tab.close();
    } finally {
      await chrome?.stop();
      page?.close();
      cdn?.close();
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  },
);
