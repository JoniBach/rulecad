// What the model page says when something of its own fails, in a real browser: the page served as a web host serves
// it, with a fault the test puts in (a frame that throws, a promise nobody takes, a file the host lacks).
// Needs Chrome or Chromium ($CAD_CHROME); skipped without one.
//   node --test test/viewer-faults.browser.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import jscad from '@jscad/modeling';
import { fromTriangles, encode } from '@rulecad/model-link';
import { tri } from './jscad.mjs';
import { CHROME, startChrome, devtools } from './chrome.mjs';

const SITE = fileURLToPath(new URL('../packages/viewer/site/', import.meta.url));
const BUILD = fileURLToPath(new URL('../packages/viewer/scripts/build.mjs', import.meta.url));
const GL = { softwareGL: process.platform === 'linux' }; // (no GPU on Linux, as on CI: software GL, asked for)
const TYPES = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css' };

// site/ served as a web host would, but for the files named in `gone` (as /project.mjs), which it answers as missing:
// a stale or half-copied site
function serve(gone) {
  const server = http
    .createServer((q, r) => {
      const name = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/$/, '/index.html'),
        f = path.join(SITE, name);
      if (gone.has(name) || !f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        r.writeHead(404);
        return r.end();
      }
      r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(r);
    })
    .listen(0);
  return { server, port: server.address().port };
}

// The page in a tab of a fresh Chrome, with `before` run ahead of the page's own scripts on every page the tab opens
async function tab(dir, before) {
  const chrome = await startChrome({ profile: `${dir}/profile`, size: '1200,800', ...GL });
  try {
    const { send, sessionId, run, close } = await devtools(chrome.wsUrl, { domains: ['Runtime', 'Page'] });
    if (before) await send('Page.addScriptToEvaluateOnNewDocument', { source: before }, sessionId);
    // Looks until expr is true, for up to ms (a cold CI machine can be slow to load the page)
    const until = async (expr, ms = 45000) => {
      for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 150)))
        if (await run(expr, 10000).catch(() => false)) return true;
      return false;
    };
    return { chrome, send, sessionId, run, until, close };
  } catch (e) {
    await chrome.stop();
    throw e;
  }
}

const STATUS = `(document.getElementById('status')?.textContent ?? '')`,
  READY = `document.documentElement.hasAttribute('data-ready')`;

// A fault the test asks for in the page's address (?fault=frame), put in before the page's own scripts run:
// - frame: the first frame after the title is set throws, as a draw loop that fails does, and the loop stops there;
// - promise: as soon as the title is set a promise fails with nobody to take it, while the frames come late (so the
//   page is not yet up when the failure is reported).
const FAULTS = `(() => {
  const fault = new URLSearchParams(location.search).get('fault');
  const titled = () => !!document.getElementById('title')?.textContent;
  const frame = window.requestAnimationFrame.bind(window);
  let done = false;
  if (fault === 'frame')
    window.requestAnimationFrame = (draw) =>
      frame((now) => {
        if (!done && titled()) {
          done = true;
          throw new Error('the test broke the first frame');
        }
        draw(now);
      });
  if (fault === 'promise') {
    window.requestAnimationFrame = (draw) => setTimeout(() => frame(draw), 500);
    new MutationObserver(() => {
      if (done || !titled()) return;
      done = true;
      Promise.reject(new Error('the test broke a promise'));
    }).observe(document, { subtree: true, childList: true });
  }
})()`;

// Issue #657: the page's fallback message for a script that fails (site/boot.js) was shown only while the page's title
// was empty, so a script that failed after setting the title left a half-drawn page and no word of what went wrong.
// It is now shown for any error the script reports until the page says it has finished starting (data-ready).
test(
  'a script that fails after the title is set says the page did not load; a page that is up says nothing',
  { skip: !CHROME && 'no Chrome', timeout: 300000 },
  async () => {
    execFileSync(process.execPath, [BUILD], { stdio: 'ignore' }); // the page's link format, current
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-faults-'));
    const gone = new Set(),
      { server, port } = serve(gone);
    const token = await encode({
      title: 'cube',
      ...fromTriangles(tri(jscad.primitives.cuboid({ size: [10, 10, 10], center: [0, 0, 5] }))),
    });
    let page;
    try {
      page = await tab(dir, FAULTS);
      const { send, sessionId, run, until } = page;
      const open = (query) =>
        send('Page.navigate', { url: `http://localhost:${port}/?${query}#m=${token}` }, sessionId);
      const title = () => run(`document.getElementById('title')?.textContent`);

      // A page with no fault: drawn, marked as up, and nothing said of a failure
      await open('fault=none');
      assert.ok(await until(READY), 'the page says it has finished starting');
      assert.equal(await title(), 'cube');
      assert.ok(await run(`!!document.querySelector('#stage canvas')`), 'the model is drawn');
      assert.doesNotMatch(await run(STATUS), /didn't load/);
      // (and once it is up, a later fault of the script is not the page failing to load)
      await run(`void setTimeout(() => { throw new Error('a later fault'); }, 0)`);
      await new Promise((r) => setTimeout(r, 500));
      assert.doesNotMatch(await run(STATUS), /didn't load/, 'a fault after the page is up is not a failure to load');

      // The first frame throws, after the title is set: said on the status line
      await open('fault=frame');
      assert.ok(
        await until(`/The page didn't load \\(.*the test broke the first frame\\)/.test(${STATUS})`),
        `a frame that throws before the page is up is said: the status line reads "${await run(STATUS)}"`,
      );
      assert.equal(await title(), 'cube', 'the title was set before the script failed');
      assert.match(await run(STATUS), /Reload the page; if it still fails, the link may be damaged\.$/);

      // A promise fails with nobody to take it, after the title is set and before the page is up: said too
      await open('fault=promise');
      assert.ok(
        await until(`/The page didn't load \\(the test broke a promise\\)/.test(${STATUS})`),
        `a promise that fails before the page is up is said: the status line reads "${await run(STATUS)}"`,
      );
      assert.equal(await title(), 'cube', 'the title was set before the promise failed');

      // A file of the page the host lacks: nothing runs, and the page says so (as it did before)
      gone.add('/project.mjs');
      await open('fault=none&stale');
      assert.ok(
        await until(`/The page didn't load \\(a file failed to load\\)/.test(${STATUS})`),
        `a missing file is said: the status line reads "${await run(STATUS)}"`,
      );
      assert.equal(await title(), '', 'nothing was drawn');
      page.close();
    } finally {
      server.close();
      await page?.chrome.stop();
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  },
);
