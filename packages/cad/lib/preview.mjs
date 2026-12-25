// preview(parts, { title, meta, out, explode }) -> out: a 1800 × 1200 PNG of six views (front, side, 3/4, top, bottom, 3/4 below),
// parts: [{ name, role, label, item, triangles }]; supports and references are drawn faint (lines only), but references
// solid with built (an assembly with show: built); explode drops
// supports below and, in an assembly, lifts each kind of object above the one before (plate, switches, keycaps); a part
// with `lift` (a screw, a nut: lib/fasten.mjs) goes with the part it sits in (`with`) and then out along its own axis.
// rendered by headless Chrome from lib/preview/page.html, served on this computer only for the few seconds it takes,
// by a server that answers only to this computer's own names (picture-servers.mjs).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pageServer, partsServer } from './picture-servers.mjs';
import { madeElsewhere, removeOutput } from './own-files.mjs';

// Any Chrome or Chromium: $CAD_CHROME, else the usual places on macOS, Linux and Windows
const CHROME =
  process.env.CAD_CHROME ||
  [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/opt/pw-browsers/chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].find((f) => fs.existsSync(f));

// How long Chrome may take over one picture, in milliseconds: a minute, or the seconds in RULECAD_TEST_CHROME_SECONDS.
// That is for cad's own tests (test/helpers.mjs sets it), not for a user to set: a busy Windows runner in CI once took
// Chrome past the minute, and a change with nothing wrong in it failed (issue #878)
const CHROME_WAIT = 60_000;
const chromeWait = () => Number(process.env.RULECAD_TEST_CHROME_SECONDS) * 1000 || CHROME_WAIT;

export async function preview(parts, { title = '', meta = '', out, explode = false, marks = null, built = false }) {
  const flat = (tris) => {
    const positions = [];
    for (const t of tris) for (let i = 1; i < t.length - 1; i++) positions.push(...t[0], ...t[i], ...t[i + 1]);
    return positions;
  };
  const data = JSON.stringify({
    title,
    meta,
    explode,
    marks,
    parts: parts.map((p) => ({
      name: p.name,
      role: built && p.role === 'reference' ? 'part' : p.role,
      label: p.label,
      item: p.object || p.item,
      ...(p.lift ? { lift: p.lift, with: p.with } : {}),
      positions: flat(p.triangles),
    })),
  });
  return shoot(partsServer(data), out);
}

// Any page as an image: html served on this computer for the few seconds Chrome takes (an SVG drawing, a report)
export async function picture(html, out, { width = 1800, height = 1200 } = {}) {
  return shoot(pageServer(html), out, { width, height });
}

// Chrome is sent to the server by this computer's address, the one name the server is sure to answer to
// (picture-servers.mjs refuses a request that names any other computer). Chrome writes the picture itself, so it is
// made in a temporary folder outside the workspace and only then put in place, never through a link in .preview/ or
// exports/ (own-files.mjs madeElsewhere, issue #706); where `out` can't be written that is said before Chrome starts.
async function shoot(server, out, options) {
  try {
    removeOutput(out); // an earlier picture mustn't pass for this one if Chrome fails
    await madeElsewhere(out, (shot) => chrome(server, shot, options));
  } finally {
    // The picture is made, or Chrome has failed: nobody has anything left to ask, so every connection goes with the
    // server. close() alone waits for each one still open, and nothing ever ends one that has asked nothing or
    // stopped half-way through asking: a web page's early connection to the port kept the cad command from ending
    if (server.listening) server.close();
    server.closeAllConnections();
  }
  return out;
}

// Chrome, started on the page `server` serves, writing its screenshot to `shot` (in a temporary folder of cad's own)
async function chrome(server, shot, { width = 1800, height = 1200 } = {}) {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cad-preview-'));
  try {
    await new Promise((resolve, reject) => {
      if (!CHROME) return reject(new Error('no Chrome or Chromium found for previews: set CAD_CHROME to one'));
      const p = spawn(
        CHROME,
        [
          '--headless=new',
          `--user-data-dir=${profile}`,
          '--no-first-run',
          '--hide-scrollbars',
          '--force-device-scale-factor=1',
          `--window-size=${width},${height}`,
          '--virtual-time-budget=8000',
          `--screenshot=${shot}`,
          `http://127.0.0.1:${server.address().port}/`,
        ],
        { stdio: 'ignore' },
      );
      const t = setTimeout(() => {
        p.kill();
        reject(new Error('Chrome took too long to render the preview'));
      }, chromeWait());
      p.on('error', (e) => {
        clearTimeout(t);
        reject(
          new Error(
            `couldn't start Chrome for the preview (${CHROME}): ${e.message}. Set CAD_CHROME to a Chrome or Chromium`,
          ),
        );
      });
      p.on('exit', () => {
        clearTimeout(t);
        fs.existsSync(shot)
          ? resolve()
          : reject(
              new Error(
                `Chrome made no screenshot (${CHROME}): set CAD_CHROME to a Chrome or Chromium that runs headless`,
              ),
            );
      });
    });
  } finally {
    // Chrome's helpers can still be writing to its profile as it exits (macOS: "Directory not empty"): try a few
    // times, and leave it in the temporary folder rather than fail a picture that was made
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      /* the OS clears it */
    }
  }
}
