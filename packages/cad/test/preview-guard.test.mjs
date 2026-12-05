// The two small servers cad takes its pictures from (lib/picture-servers.mjs: the six views of a part, for cad preview,
// and any page, such as a drawing or a report) answer only to this computer's own names and addresses, as the live
// views do (lib/live-guard.mjs). Without that, a web page open in the browser could read a part from one while its
// picture is taken, by a name of its own pointed at 127.0.0.1 (DNS rebinding). The first two tests start each server
// on a free port and send it requests as a browser would, with the Host and Origin a page would send; the last two run
// preview() and picture() whole, with a stand-in for Chrome: one asks for the page by both names, the other leaves
// connections open on the server and finds them closed once the picture is made (left open, they kept cad running).
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { remove } from './helpers.mjs';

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
// answered where the screenshot would go. For the test that leaves connections open, the picture has to last until
// they are made: given a folder in CAD_TEST_HOLD, the stand-in first says there which port the page is on (a file
// named port) and waits for the test's word (a file named held), 20 seconds at most
const STAND_IN = `import fs from 'node:fs';
import http from 'node:http';
const url = new URL(process.argv.at(-1));
const out = process.argv.find((a) => a.startsWith('--screenshot=')).slice('--screenshot='.length);
const hold = process.env.CAD_TEST_HOLD;
if (hold) {
  fs.writeFileSync(hold + '/port', url.port);
  for (let i = 0; i < 400 && !fs.existsSync(hold + '/held'); i++) await new Promise((r) => setTimeout(r, 50));
}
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

// preview.mjs starts Chrome as a program, without a shell, and on Windows a script cannot stand in for chrome.exe;
// the two tests above hold the same servers on every system
const NEEDS_STAND_IN = {
  skip: process.platform === 'win32' ? 'a script cannot stand in for chrome.exe on Windows' : false,
};

// preview.mjs reads CAD_CHROME once, when it is first loaded, so the tests below share one stand-in: the first of them
// to run makes it and loads preview.mjs, and it is cleared away after the last. { dir, lib }: the folder the stand-in
// and the tests' pictures are in, and preview.mjs's exports (a promise)
let standIn;
function standingIn() {
  if (!standIn) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cad-picture-guard-'));
    const script = path.join(dir, 'chrome.mjs'),
      chrome = path.join(dir, 'chrome'),
      quoted = (s) => `'${s.replaceAll("'", "'\\''")}'`;
    fs.writeFileSync(script, STAND_IN);
    fs.writeFileSync(chrome, `#!/bin/sh\nexec ${quoted(process.execPath)} ${quoted(script)} "$@"\n`, { mode: 0o755 });
    process.env.CAD_CHROME = chrome;
    standIn = { dir, lib: import('../lib/preview.mjs') };
  }
  return standIn;
}
after(() => {
  if (standIn) remove(standIn.dir);
});

// The smallest part there is: one triangle
const PART = [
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
];

test(
  'preview() and picture() serve their page to the Chrome they start and to no page by another name, while the picture is taken',
  NEEDS_STAND_IN,
  async () => {
    const { dir, lib } = standingIn();
    const { preview, picture } = await lib;
    const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

    const part = read(await preview(PART, { title: SECRET, out: path.join(dir, 'part.png') }));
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
  },
);

// A connection that is open when the picture is made, and has asked nothing or only half a question, was never closed
// by the server: Node ends such a connection only while the server is open. The cad command then printed its picture
// and did not end, for as long as whoever made the connection kept it. A web page can make one without asking for
// anything, under any name (a hint to "connect early" sends no Host for the server to refuse), and so can any program
// on this computer. Both servers are closed by the same lines of preview.mjs, so each is tried
test(
  'once the picture is made no connection to its server is left open: one that asked nothing, or stopped half-way through asking, does not keep the cad command from ending',
  NEEDS_STAND_IN,
  async () => {
    const { dir, lib } = standingIn();
    const { preview, picture } = await lib;
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    const pictures = {
      "a part's six views": (out) => preview(PART, { title: SECRET, out }),
      'a page': (out) => picture(`<!doctype html><p>${SECRET}</p>`, out),
    };
    for (const [which, make] of Object.entries(pictures)) {
      const hold = fs.mkdtempSync(path.join(dir, 'hold-'));
      const sockets = [];
      process.env.CAD_TEST_HOLD = hold; // the stand-in is started with this process's environment
      try {
        const making = make(path.join(hold, 'picture.png'));
        making.catch(() => {}); // (awaited below: until then a failure is not one nobody handles)
        // The port, once the stand-in is running; it then keeps the picture waiting
        let port = 0;
        for (let i = 0; i < 600 && !port; i++) {
          await pause(50);
          if (fs.existsSync(path.join(hold, 'port'))) port = Number(fs.readFileSync(path.join(hold, 'port'), 'utf8'));
        }
        assert.ok(port, `${which}: the stand-in for Chrome said which port the page is on`);
        const left = {
          'a connection that asked nothing': '',
          'a request stopped half-way': 'GET / HTTP/1.1\r\nHost: evil.exa',
        };
        const closed = [];
        for (const sent of Object.values(left)) {
          const socket = net.connect(port, '127.0.0.1');
          sockets.push(socket);
          socket.on('error', () => {}); // (cut off or ended: closed either way)
          socket.resume();
          closed.push(new Promise((resolve) => socket.on('close', () => resolve(true))));
          await once(socket, 'connect');
          if (sent) socket.write(sent);
        }
        await pause(200); // the server has taken both in, and read the half request, before the picture is made
        fs.writeFileSync(path.join(hold, 'held'), '');
        await making;
        for (const [i, what] of Object.keys(left).entries())
          assert.ok(
            await Promise.race([closed[i], pause(5000).then(() => false)]),
            `${which}: ${what} was still open 5 seconds after the picture was made, so the cad command would not have ended`,
          );
      } finally {
        delete process.env.CAD_TEST_HOLD;
        for (const socket of sockets) socket.destroy();
      }
    }
  },
);
