// The two small web servers cad takes its pictures from. preview.mjs starts one, and a headless Chrome to open it, for
// the few seconds a picture takes: partsServer(data) serves the page that draws a part's six views
// (lib/preview/page.html), the part itself (/data.json) and three's build files; pageServer(html) serves one page (an
// SVG drawing, a report) whatever is asked for.
// Both answer only to this computer's own names and addresses, as the live views do (live-guard.mjs, which says why):
// any web page open in the browser can send requests to a server on this computer, and one whose own name is pointed
// at 127.0.0.1 (DNS rebinding) could otherwise read the part or the page while its picture is taken. preview.mjs sends
// Chrome to http://127.0.0.1:<port>/, so Chrome's own requests always name this computer.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { TOOL } from './workspace.mjs';
import { liveGuard } from './live-guard.mjs';

const THREE = path.dirname(createRequire(import.meta.url).resolve('three')); // wherever npm put it

// The check both servers run on each request. What a refused request is told is their own: there is no name to ask
// for with --allow-host here, and no run to stop
const allowed = liveGuard({
  host: '127.0.0.1',
  says: {
    host: (given) =>
      'cad serves this page for a few seconds, to make a picture of it, and only to this computer: ' +
      `it does not answer to "${given}".\n`,
    post: 'cad serves this page only to make a picture of it: it takes nothing sent from another page.\n',
  },
});

/**
 * The server a part's six views are drawn from: the page, the part and three's build files, and nothing else. It
 * answers only to this computer's own names and addresses.
 * @param {string} data the part as the page reads it (JSON: title, meta, parts with their triangles)
 * @returns {import('node:http').Server} not yet listening
 */
export function partsServer(data) {
  return http.createServer((req, res) => {
    if (!allowed(req, res)) return;
    // An address that can't be read (//) is not found: read with new URL() it threw, and ended the command
    const u = URL.parse(req.url ?? '', 'http://x')?.pathname ?? '';
    const send = (type, body) => {
      res.writeHead(200, { 'Content-Type': type });
      res.end(body);
    };
    if (u === '/') return send('text/html', fs.readFileSync(path.join(TOOL, 'lib/preview/page.html')));
    if (u === '/data.json') return send('application/json', data);
    const f = path.join(THREE, path.basename(u)); // only three's build files
    if (u.startsWith('/three/') && fs.existsSync(f)) return send('text/javascript', fs.readFileSync(f));
    res.writeHead(404);
    res.end();
  });
}

/**
 * The server any page's picture is taken from: it answers every request with the page, and only to this computer's
 * own names and addresses.
 * @param {string} html the page
 * @returns {import('node:http').Server} not yet listening
 */
export function pageServer(html) {
  return http.createServer((req, res) => {
    if (!allowed(req, res)) return;
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(html);
  });
}
