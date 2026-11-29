// The live view in a real browser: a 3D step's surface is drawn in view (not from inside it) and turns when dragged.
// Needs Chrome or Chromium ($CAD_CHROME); skipped without one.
//   node --test test/live.browser.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { liveView, recorder } from '../packages/cad/lib/live.mjs';
import { CHROME, startChrome } from './chrome.mjs';

test(
  'the live view draws a 3D part in view, and dragging turns it',
  { skip: !CHROME && 'no Chrome', timeout: 300000 },
  async () => {
    // A block in the middle of a 12-cell cube, as an optimiser's step
    const n = 12,
      density = new Float64Array(n ** 3);
    for (let k = 3; k < 9; k++)
      for (let j = 4; j < 8; j++) for (let i = 2; i < 10; i++) density[(k * n + j) * n + i] = 1;
    const t0 = Date.now(),
      note = (m) => process.stderr.write(`  live view test: ${((Date.now() - t0) / 1000).toFixed(1)} s: ${m}\n`); // where it gets to, for a run that stalls
    const view = await liveView({ port: 0, title: 'a block' });
    view.step({
      step: 1,
      steps: 10,
      compliance: 1,
      change: 0.1,
      beta: 1,
      grid: { nx: n, ny: n, nz: n, h: 2 },
      density,
    });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-live-chrome-'));
    let chrome;
    try {
      chrome = await startChrome({ profile: `${dir}/profile`, size: '500,900' });
      note('Chrome started');
      const ws = new WebSocket(chrome.wsUrl);
      await new Promise((r) => ws.addEventListener('open', r, { once: true }));
      let id = 0;
      const waiting = new Map(),
        errors = [];
      ws.addEventListener('message', (e) => {
        const m = JSON.parse(e.data);
        if (m.id && waiting.has(m.id)) {
          waiting.get(m.id)(m);
          waiting.delete(m.id);
        }
        if (m.method === 'Runtime.exceptionThrown')
          errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      });
      const send = (method, params = {}, sessionId) =>
        new Promise((r, no) => {
          const i = ++id;
          waiting.set(i, r);
          ws.send(JSON.stringify({ id: i, method, params, sessionId }));
          setTimeout(() => no(new Error(`${method} timed out`)), 20000).unref();
        });
      const {
        result: { targetId },
      } = await send('Target.createTarget', { url: 'about:blank' });
      const {
        result: { sessionId },
      } = await send('Target.attachToTarget', { targetId, flatten: true });
      await send('Runtime.enable', {}, sessionId);
      const run = async (expression) =>
        (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId)).result
          .result?.value;
      await send('Page.navigate', { url: view.url }, sessionId);
      note('page opened');
      // The share of the 3D panel's pixels the part covers (lit grey, not the black behind it), and the picture itself
      const look = `(async () => { const c = document.querySelector('#model canvas'); if (!c) return null;
      const img = new Image(); img.src = c.toDataURL(); await img.decode();
      const t = document.createElement('canvas'); t.width = 64; t.height = 64; const g = t.getContext('2d'); g.drawImage(img, 0, 0, 64, 64);
      const d = g.getImageData(0, 0, 64, 64).data; let lit = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 40) lit++;
      return { lit: lit / 4096, picture: Array.from(d.filter((_, i) => i % 4 === 0)).join(',') }; })()`;
      let seen = null;
      // The first frame can take a while without a GPU (shaders compiled in software): up to a minute
      for (let t = 0; t < 240 && !(seen?.lit > 0); t++) {
        await new Promise((r) => setTimeout(r, 250));
        seen = await run(look);
        if (t % 20 === 19)
          note(`waiting for the part: ${seen ? `${Math.round(seen.lit * 100)}% lit` : 'no canvas yet'}`);
      }
      note(`drawn: ${seen ? `${Math.round(seen.lit * 100)}% lit` : 'nothing'}`);
      // In view: the block covers some of the panel, not all of it (a camera inside the part sees it everywhere)
      assert.ok(
        seen && seen.lit > 0.02 && seen.lit < 0.8,
        `the part covers ${seen ? Math.round(seen.lit * 100) : 0}% of the 3D panel`,
      );
      // Turning: a press stops it spinning on its own; then a drag across, and the picture changes
      const box = await run(
        "(() => { const r = document.querySelector('#model canvas').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()",
      );
      const mouse = (type, x, buttons) =>
        send('Input.dispatchMouseEvent', { type, x, y: box[1], button: 'left', buttons, clickCount: 1 }, sessionId);
      await mouse('mousePressed', box[0], 1);
      await mouse('mouseReleased', box[0], 0);
      await new Promise((r) => setTimeout(r, 300));
      const before = (await run(look)).picture;
      await mouse('mousePressed', box[0], 1);
      for (let k = 1; k <= 8; k++) await mouse('mouseMoved', box[0] + k * 12, 1);
      await mouse('mouseReleased', box[0] + 96, 0);
      await new Promise((r) => setTimeout(r, 300));
      assert.notEqual((await run(look)).picture, before, 'dragging across the 3D panel turned nothing');
      note('turned');
      assert.deepEqual(errors, []);
    } finally {
      await chrome?.stop();
      await view.close();
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  },
);

test(
  'a run kept to watch again opens from its file with no server: the last step drawn, and any earlier step on the scrubber',
  { skip: !CHROME && 'no Chrome', timeout: 120000 },
  async () => {
    // Three steps of a 2D run, a bar growing from the left: 4, 8, then 12 cells of 16 solid
    const rec = recorder(),
      grid = { nx: 16, ny: 4, h: 1 };
    for (const [step, n] of [
      [1, 4],
      [2, 8],
      [3, 12],
    ])
      rec.step({
        step,
        steps: 10,
        compliance: 100 / step,
        change: 0.5 / step,
        beta: 1,
        grid,
        density: Float64Array.from({ length: 64 }, (_, e) => (e % 16 < n ? 1 : 0)),
      });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-run-chrome-')),
      file = path.join(dir, 'run.html');
    fs.writeFileSync(file, rec.page('a bar', 'finished: 3 steps'));
    let chrome;
    try {
      chrome = await startChrome({ profile: `${dir}/profile`, size: '700,900' });
      const ws = new WebSocket(chrome.wsUrl);
      await new Promise((r) => ws.addEventListener('open', r, { once: true }));
      let id = 0;
      const waiting = new Map(),
        errors = [];
      ws.addEventListener('message', (e) => {
        const m = JSON.parse(e.data);
        if (m.id && waiting.has(m.id)) {
          waiting.get(m.id)(m);
          waiting.delete(m.id);
        }
        if (m.method === 'Runtime.exceptionThrown')
          errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      });
      const send = (method, params = {}, sessionId) =>
        new Promise((r, no) => {
          const i = ++id;
          waiting.set(i, r);
          ws.send(JSON.stringify({ id: i, method, params, sessionId }));
          setTimeout(() => no(new Error(`${method} timed out`)), 20000).unref();
        });
      const {
        result: { targetId },
      } = await send('Target.createTarget', { url: 'about:blank' });
      const {
        result: { sessionId },
      } = await send('Target.attachToTarget', { targetId, flatten: true });
      await send('Runtime.enable', {}, sessionId);
      const run = async (expression) =>
        (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId)).result
          .result?.value;
      await send(
        'Page.navigate',
        {
          url: `file://${file
            .split(path.sep)
            .join('/')
            .replace(/^([A-Za-z]:)/, '/$1')}`,
        },
        sessionId,
      );
      // The solid cells of the drawn view (dark on light: the live view draws solid as black)
      const solid =
        "(() => { const c = document.querySelector('#views canvas'); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128) n++; return n; })()";
      let seen = null;
      for (let t = 0; t < 40 && seen !== 48; t++) {
        await new Promise((r) => setTimeout(r, 100));
        seen = await run(solid);
      }
      assert.equal(seen, 48, 'the last step: 12 of 16 cells across, 4 rows');
      assert.match(await run("document.getElementById('state').textContent"), /finished: 3 steps/);
      await run("(() => { const a = document.getElementById('at'); a.value = 0; a.oninput(); })()");
      for (let t = 0; t < 40 && seen !== 16; t++) {
        await new Promise((r) => setTimeout(r, 100));
        seen = await run(solid);
      }
      assert.equal(seen, 16, 'the first step, on the scrubber: 4 cells across');
      assert.match(await run("document.getElementById('facts').textContent"), /Step1 of at most 10/);
      assert.deepEqual(errors, []);
    } finally {
      await chrome?.stop();
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  },
);
