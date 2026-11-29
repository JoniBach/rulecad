// The documentation site in a real browser: build it, serve it, open every library page, and check that each runs
// without a script error and that its demonstration draws something. Screenshots go to $DOCS_SHOTS when it's set.
//   node --test test/docs.browser.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CHROME, startChrome, devtools } from './chrome.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = {
  '.html': 'text/html',
  '.mjs': 'text/javascript',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
// What each page's demonstration must have drawn, as a script that returns true
const drawn = {
  shapes: "!!document.querySelector('.stage canvas')",
  printcheck: "document.querySelectorAll('.findings li').length > 2",
  fit: "/closest gap/.test(document.getElementById('gap').textContent)",
  'model-link': "/KB/.test(document.getElementById('info').textContent)",
  variables: "document.querySelectorAll('#values tr').length > 4",
  'keyboard-layout': "document.querySelectorAll('#keys rect').length > 10",
  versions: "/major/.test(document.getElementById('verdict').textContent)",
  rules: "document.querySelectorAll('#rules tbody tr').length > 20",
  pcb: "!!document.querySelector('.figure svg')",
  cad: '!!document.querySelector(\'img[src="soap-tray.png"]\')',
  robots: "document.querySelector('#link1') && /shoulder/.test(document.getElementById('readout').textContent)",
  fixings:
    "!!document.querySelector('.stage canvas') && document.querySelectorAll('.findings li').length >= 4 && /triangles/.test(document.getElementById('count').textContent) && document.querySelectorAll('#holes tbody tr').length === 7 && /x1c\\.pilot_m3/.test(document.getElementById('holes').textContent)",
  frames:
    "!!document.querySelector('.stage canvas') && document.querySelectorAll('.findings li').length >= 4 && /mm² of metal/.test(document.getElementById('count').textContent) && document.querySelectorAll('#figures tbody tr').length === 5 && !!document.querySelector('#section path') && !!document.querySelector('#join-part .stage canvas') && document.querySelectorAll('#join-parts li').length >= 4 && /an estimate, until the joint rig measures it/.test(document.getElementById('join-parts').textContent)",
  // the MBB beam run to its end in a worker, as the 88-line code does it: 127 steps to a compliance of 218.80
  topopt:
    "/Settled after 127 steps in [\\d.]+ s: compliance 218\\.80, 50% of the beam filled/.test(document.getElementById('readout').textContent) && document.querySelectorAll('#chart polyline').length === 1",
  index: "document.querySelectorAll('.card').length === 20",
};

test(
  'every library page runs without a script error, and its demonstration draws',
  { skip: !CHROME && 'no Chrome here' },
  async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-docs-site-'));
    execFileSync(process.execPath, [path.join(ROOT, 'packages/viewer/scripts/build.mjs')], { stdio: 'ignore' });
    execFileSync(process.execPath, [path.join(ROOT, 'docs/build.mjs'), '--out', out], { stdio: 'ignore' });
    const server = http.createServer((req, res) => {
      let file = path.join(out, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file)) {
        res.writeHead(404);
        return res.end();
      }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    await new Promise((r) => server.listen(0, r));
    const port = server.address().port,
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-docs-chrome-'));
    let chrome;
    try {
      chrome = await startChrome({ profile: `${dir}/profile`, size: '1200,900' });
      const { send, sessionId, run, errors } = await devtools(chrome.wsUrl, {
        domains: ['Runtime', 'Log', 'Page'],
        timeout: 60000,
      });
      const pages = [
        'index',
        ...fs
          .readdirSync(path.join(out, 'docs'))
          .filter((d) => d !== 'assets' && fs.statSync(path.join(out, 'docs', d)).isDirectory()),
      ];
      const problems = [];
      for (const p of pages) {
        errors.length = 0;
        await send(
          'Page.navigate',
          { url: `http://localhost:${port}/docs/${p === 'index' ? '' : `${p}/`}` },
          sessionId,
        );
        let ok = !drawn[p];
        for (let t = 0; t < 40 && !ok; t++) {
          await new Promise((r) => setTimeout(r, 250));
          ok = await run(drawn[p]);
        }
        await new Promise((r) => setTimeout(r, 400));
        if (process.env.DOCS_SHOTS)
          fs.writeFileSync(
            path.join(process.env.DOCS_SHOTS, `${p}.png`),
            Buffer.from((await send('Page.captureScreenshot', { format: 'png' }, sessionId)).result.data, 'base64'),
          );
        if (!ok) problems.push(`${p}: its demonstration drew nothing`);
        for (const e of errors) problems.push(`${p}: ${e}`);
      }
      assert.deepEqual(problems, []);
    } finally {
      await chrome?.stop();
      server.close();
      fs.rmSync(out, { recursive: true, force: true });
    }
  },
);
