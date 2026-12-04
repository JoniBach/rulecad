// The two small servers cad takes its pictures from (lib/picture-servers.mjs: the six views of a part, for cad preview,
// and any page, such as a drawing or a report) answer only to this computer's own names and addresses, as the live
// views do (lib/live-guard.mjs). Without that, a web page open in the browser could read a part from one while its
// picture is taken, by a name of its own pointed at 127.0.0.1 (DNS rebinding). The first two tests start each server
// on a free port and send it requests as a browser would, with the Host and Origin a page would send; the last runs
// preview() and picture() whole, with a stand-in for Chrome that asks for the page by both names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const SECRET = 'a part nobody else should read';

// One request to the server on 127.0.0.1:port, with the Host (and Origin) given: { status, body, headers }
function ask(port, { method = 'GET', path: at = '/', host = `127.0.0.1:${port}`, origin } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, method, path: at, agent: false, headers: { host, ...(origin ? { origin } : {}) } },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode, body, headers: res.headers }));
      },
    );
    req.on('error', reject);
    // A server that fails on a request leaves it unanswered: fail the test, rather than wait for ever
    req.setTimeout(10000, () => req.destroy(new Error(`no answer to ${method} ${at} in 10 seconds`)));
    req.end();
  });
}

// A request that names no computer at all, as an old client sends it (HTTP/1.0 has no Host): the whole answer as text
function askWithoutHost(port, at) {
  return new Promise((resolve, reject) => {
    let answer = '';
    const socket = net.connect(port, '127.0.0.1', () => socket.write(`GET ${at} HTTP/1.0\r\n\r\n`));
    socket.setEncoding('utf8');
    socket.on('data', (c) => (answer += c));
    socket.on('end', () => resolve(answer));
    socket.on('error', reject);
    socket.setTimeout(10000, () => socket.destroy(new Error(`no answer to GET ${at} in 10 seconds`)));
  });
}

// The server listening as preview.mjs starts it (this computer only, a free port) for as long as `fn` takes
async function listening(server, fn) {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    await fn(server.address().port);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

// A request under a name that is not this computer's: refused, with nothing of what the server holds, in words that
// fit a picture's server (it has no --allow-host to offer), and never to be shown in another page's frame
function refused(answer, what) {
  assert.equal(answer.status, 421, what);
  assert.ok(!answer.body.includes(SECRET), `${what}: the refusal gives nothing away`);
  assert.match(answer.body, /to make a picture[^]*does not answer to "/, what);
  assert.doesNotMatch(answer.body, /live view|--allow-host/, what);
  assert.equal(answer.headers['content-security-policy'], "frame-ancestors 'none'", what);
  assert.equal(answer.headers['x-frame-options'], 'DENY', what);
}

test("the server a part's six views are drawn from refuses a page by another name (DNS rebinding): no page, no part, none of three's files", async () => {
  const { partsServer } = await import('../lib/picture-servers.mjs');
  const data = JSON.stringify({ title: SECRET, parts: [] });
  await listening(partsServer(data), async (port) => {
    // A rebinding page: its own name pointed at 127.0.0.1, so its requests carry its own name as the Host
    for (const at of ['/', '/data.json', '/three/three.module.js', '/nothing-here'])
      refused(await ask(port, { path: at, host: `evil.example:${port}` }), at);
    // Names that only look local are names all the same
    for (const host of [`localhost.evil.example:${port}`, `127.0.0.1.evil.example:${port}`, 'evil.example'])
      refused(await ask(port, { path: '/data.json', host }), host);
    // A request that names no computer at all is refused the same way
    const unnamed = await askWithoutHost(port, '/data.json');
    assert.match(unnamed, /^HTTP\/1\.1 421 /);
    assert.ok(!unnamed.includes(SECRET));
    // This computer, as Chrome is sent to it (http://127.0.0.1:<port>/), and by its other names
    for (const host of [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`]) {
      const page = await ask(port, { host });
      assert.equal(page.status, 200, host);
      assert.match(page.headers['content-type'], /^text\/html/, host);
      assert.match(page.body, /<script type="importmap">/, 'the page that draws the views');
      const part = await ask(port, { path: '/data.json', host });
      assert.equal(part.status, 200, host);
      assert.equal(part.body, data, 'the part, as it was given');
      const three = await ask(port, { path: '/three/three.module.js', host });
      assert.equal(three.status, 200, host);
      assert.match(three.headers['content-type'], /^text\/javascript/, host);
      // No other page may show it in a frame either
      for (const answer of [page, part, three]) {
        assert.equal(answer.headers['content-security-policy'], "frame-ancestors 'none'");
        assert.equal(answer.headers['x-frame-options'], 'DENY');
      }
    }
    // Another site's page that posts to it under this computer's address says where it came from, and is refused
    const posted = await ask(port, { method: 'POST', path: '/data.json', origin: 'http://evil.example' });
    assert.equal(posted.status, 403);
    assert.ok(!posted.body.includes(SECRET));
    assert.doesNotMatch(posted.body, /live view|stop the run/);
    // Nothing else is served, and an address that can't be read (//) is not found: it used to end the cad command
    // with Node's own "Invalid URL" stack trace, and any page could send it
    for (const at of ['/nothing-here', '/three/', '/three/no-such-file.js', '//', '//three/three.module.js'])
      assert.equal((await ask(port, { path: at })).status, 404, at);
    assert.equal((await ask(port, { path: '/data.json' })).status, 200, 'still serving after those');
  });
});

test("the server any page's picture is taken from (a drawing, a report) refuses a page by another name too", async () => {
  const { pageServer } = await import('../lib/picture-servers.mjs');
  const html = `<!doctype html><title>${SECRET}</title><p>a drawing</p>`;
  await listening(pageServer(html), async (port) => {
    for (const at of ['/', '/data.json', '/anything?at=all'])
      refused(await ask(port, { path: at, host: `evil.example:${port}` }), at);
    for (const host of [`localhost.evil.example:${port}`, `127.0.0.1.evil.example:${port}`, 'evil.example'])
      refused(await ask(port, { host }), host);
    const unnamed = await askWithoutHost(port, '/');
    assert.match(unnamed, /^HTTP\/1\.1 421 /);
    assert.ok(!unnamed.includes(SECRET));
    for (const host of [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`]) {
      const page = await ask(port, { host });
      assert.equal(page.status, 200, host);
      assert.match(page.headers['content-type'], /^text\/html/, host);
      assert.equal(page.body, html, 'the page, as it was given');
      assert.equal(page.headers['content-security-policy'], "frame-ancestors 'none'");
      assert.equal(page.headers['x-frame-options'], 'DENY');
    }
    const posted = await ask(port, { method: 'POST', origin: 'http://evil.example' });
    assert.equal(posted.status, 403);
    assert.ok(!posted.body.includes(SECRET));
  });
});

// What stands in for Chrome below: a script that is started as Chrome is (the page's address last, --screenshot=<file>
// among the options), asks for the page by the address it was given and by another site's name, and leaves what it was
// answered where the screenshot would go
const STAND_IN = `import fs from 'node:fs';
import http from 'node:http';
const url = new URL(process.argv.at(-1));
const out = process.argv.find((a) => a.startsWith('--screenshot=')).slice('--screenshot='.length);
const ask = (path, host) =>
  new Promise((resolve, reject) => {
    const req = http.request({ host: url.hostname, port: url.port, path, agent: false, headers: { host } }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', reject);
    req.end();
  });
const answers = {};
for (const path of ['/', '/data.json'])
  answers[path] = { own: await ask(path, url.host), other: await ask(path, 'evil.example:' + url.port) };
fs.writeFileSync(out, JSON.stringify(answers));
`;

test(
  'preview() and picture() serve their page to the Chrome they start and to no page by another name, while the picture is taken',
  {
    // preview.mjs starts Chrome as a program, without a shell, and on Windows a script cannot stand in for chrome.exe;
    // the two tests above hold the same servers on every system
    skip: process.platform === 'win32' ? 'a script cannot stand in for chrome.exe on Windows' : false,
  },
  async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cad-picture-guard-'));
    try {
      const script = path.join(dir, 'chrome.mjs'),
        chrome = path.join(dir, 'chrome'),
        quoted = (s) => `'${s.replaceAll("'", "'\\''")}'`;
      fs.writeFileSync(script, STAND_IN);
      fs.writeFileSync(chrome, `#!/bin/sh\nexec ${quoted(process.execPath)} ${quoted(script)} "$@"\n`, { mode: 0o755 });
      process.env.CAD_CHROME = chrome; // read once, when preview.mjs is first loaded: this file's process loads it here
      const { preview, picture } = await import('../lib/preview.mjs');
      const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

      const part = read(
        await preview(
          [
            {
              name: 'body',
              triangles: [
                [
                  [0, 0, 0],
                  [10, 0, 0],
                  [0, 10, 0],
                ],
              ],
            },
          ],
          { title: SECRET, out: path.join(dir, 'part.png') },
        ),
      );
      assert.equal(part['/'].own.status, 200);
      assert.match(part['/'].own.body, /<script type="importmap">/);
      assert.equal(part['/data.json'].own.status, 200);
      assert.equal(JSON.parse(part['/data.json'].own.body).title, SECRET, 'Chrome is given the part');
      for (const at of ['/', '/data.json']) {
        assert.equal(part[at].other.status, 421, `${at} by another name`);
        assert.ok(!part[at].other.body.includes(SECRET), `${at} by another name gives nothing away`);
      }

      const page = read(await picture(`<!doctype html><p>${SECRET}</p>`, path.join(dir, 'page.png')));
      assert.equal(page['/'].own.status, 200);
      assert.ok(page['/'].own.body.includes(SECRET), 'Chrome is given the page');
      for (const at of ['/', '/data.json']) {
        assert.equal(page[at].other.status, 421, `${at} by another name`);
        assert.ok(!page[at].other.body.includes(SECRET), `${at} by another name gives nothing away`);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
);
