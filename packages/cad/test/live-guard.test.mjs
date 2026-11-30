// The live views (the optimiser's, lib/live.mjs, and a flexure being shaped, lib/live-shape.mjs) answer only to this
// computer's own names and addresses, and only their own page may stop a run (lib/live-guard.mjs). Each test starts a
// real server on a free port and sends it requests as a browser would, with the Host and Origin a page would send. The
// shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { workspace } from './helpers.mjs';

const JOB = { region: { lo: [0, 0], hi: [10, 5] }, root: [0, 0], tip: [10, 0] };

// One request to the server on 127.0.0.1:port, with the Host (and Origin) given: { status, body, headers }. An event stream that
// is let in is read only as far as its status.
function ask(port, { method = 'GET', path = '/', host = `127.0.0.1:${port}`, origin } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, method, path, headers: { host, ...(origin ? { origin } : {}) } },
      (res) => {
        if (res.headers['content-type'] === 'text/event-stream') {
          resolve({ status: res.statusCode, body: '', headers: res.headers });
          res.destroy();
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode, body, headers: res.headers }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

const portOf = (view) => Number(new URL(view.url).port);

test("the shaping live view refuses another site's stop and a page by another name (DNS rebinding), and lets in this computer, its addresses (Tailscale's) and the names asked for", async () => {
  const { liveShape } = await import('../lib/live-shape.mjs');
  const view = await liveShape({ port: 0, title: 'guard', job: JOB, allowHosts: ['jcs-macbook-pro'] });
  try {
    const port = portOf(view);
    // Another site's page posting to the stop button: refused, and the run goes on
    const foreign = await ask(port, { method: 'POST', path: '/stop', origin: 'http://evil.example' });
    assert.equal(foreign.status, 403);
    assert.match(foreign.body, /Only the live view itself can stop the run/);
    assert.equal(view.stopped(), false);
    // A rebinding page: its own name pointed at 127.0.0.1, its own Host and Origin; it can neither read nor stop
    const events = await ask(port, { path: '/events', host: `evil.example:${port}` });
    assert.equal(events.status, 421);
    const rebound = await ask(port, {
      method: 'POST',
      path: '/stop',
      host: `evil.example:${port}`,
      origin: `http://evil.example:${port}`,
    });
    assert.equal(rebound.status, 421);
    assert.match(rebound.body, /--allow-host/);
    assert.equal(view.stopped(), false);
    // Names that only look local are names all the same
    for (const host of [`localhost.evil.example:${port}`, `127.0.0.1.evil.example:${port}`])
      assert.equal((await ask(port, { host })).status, 421, host);
    // This computer: by address, by name, over IPv6, through a forwarded port, and a phone on Tailscale by its address
    for (const host of [
      `127.0.0.1:${port}`,
      `localhost:${port}`,
      `LOCALHOST:${port}`,
      `[::1]:${port}`,
      'localhost:9000',
      `100.105.235.40:${port}`,
      `192.168.1.5:${port}`,
      `jcs-macbook-pro:${port}`,
    ]) {
      assert.equal((await ask(port, { host })).status, 200, host);
      assert.equal((await ask(port, { host, path: '/events' })).status, 200, host);
    }
    // A Tailscale name not asked for is refused
    assert.equal((await ask(port, { host: `other-mac:${port}` })).status, 421);
    // The view's own page stops the run, by any of its names; a request with no Origin (curl) does too
    assert.equal(
      (
        await ask(port, {
          method: 'POST',
          path: '/stop',
          host: `100.105.235.40:${port}`,
          origin: 'http://evil.example',
        })
      ).status,
      403,
    );
    const own = await ask(port, {
      method: 'POST',
      path: '/stop',
      host: `100.105.235.40:${port}`,
      origin: `http://100.105.235.40:${port}`,
    });
    assert.equal(own.status, 200);
    assert.equal(view.stopped(), true);
  } finally {
    await view.close();
  }
});

test("the optimiser's live view has the same guard: no page by another name, no other site's stop", async () => {
  const { liveView } = await import('../lib/live.mjs');
  const view = await liveView({ port: 0, title: 'guard' });
  try {
    const port = portOf(view);
    assert.equal((await ask(port, { path: '/events', host: `evil.example:${port}` })).status, 421);
    const rebound = await ask(port, {
      method: 'POST',
      path: '/stop',
      host: `evil.example:${port}`,
      origin: `http://evil.example:${port}`,
    });
    assert.equal(rebound.status, 421);
    assert.equal((await ask(port, { method: 'POST', path: '/stop', origin: 'http://evil.example' })).status, 403);
    assert.equal(view.stopped(), false);
    assert.equal((await ask(port, { host: `jcs-macbook-pro:${port}` })).status, 421);
    assert.equal((await ask(port, { host: `100.105.235.40:${port}` })).status, 200);
    assert.equal((await ask(port, { path: '/events' })).status, 200);
    assert.equal((await ask(port, { method: 'POST', path: '/stop', origin: `http://127.0.0.1:${port}` })).status, 200);
    assert.equal(view.stopped(), true);
  } finally {
    await view.close();
  }
});

test('the guard on its own: names read from a Host header with or without its port, and the names given', async () => {
  const { hostName, liveGuard } = await import('../lib/live-guard.mjs');
  assert.equal(hostName('LocalHost:8090'), 'localhost');
  assert.equal(hostName('[::1]:8090'), '::1');
  assert.equal(hostName('100.105.235.40'), '100.105.235.40');
  assert.equal(hostName('localhost.:8090'), 'localhost');
  assert.equal(hostName(undefined), '');
  const answered = [];
  const res = { setHeader: () => {}, writeHead: (s) => answered.push(s), end: () => {} };
  const guard = liveGuard({ host: 'studio.local', allowHosts: ['Jcs-MacBook-Pro.tail1234.ts.net'] });
  const req = (host, method = 'GET', origin) => ({ method, headers: { host, ...(origin ? { origin } : {}) } });
  assert.equal(guard(req('studio.local:8090'), res), true, 'the name it was told to listen on');
  assert.equal(guard(req('jcs-macbook-pro.tail1234.ts.net:8090'), res), true, 'a name given, in any case');
  assert.equal(guard(req('jcs-macbook-pro:8090'), res), false);
  assert.equal(guard(req(undefined), res), false, 'no Host at all');
  assert.equal(guard(req('localhost:8090', 'POST', 'null'), res), false, "a sandboxed page's stop");
  assert.equal(guard(req('localhost:8090', 'POST', 'http://LOCALHOST:8090'), res), true);
  assert.deepEqual(answered, [421, 421, 403]);
});

test("neither live view may be shown in another page's frame, where a hidden view's stop button takes the person's click", async () => {
  // A page on another site framed the view nearly invisibly under a button of its own: the person's click landed on the
  // view's stop button, and the stop came from the view's own page, so the Origin check let it through
  const { liveShape } = await import('../lib/live-shape.mjs');
  const { liveView } = await import('../lib/live.mjs');
  for (const start of [
    () => liveShape({ port: 0, title: 'frame', job: JOB }),
    () => liveView({ port: 0, title: 'frame' }),
  ]) {
    const view = await start();
    try {
      const port = portOf(view);
      for (const answer of [
        await ask(port),
        await ask(port, { path: '/events' }),
        await ask(port, { host: `evil.example:${port}` }),
        await ask(port, { method: 'POST', path: '/stop', origin: 'http://evil.example' }),
      ]) {
        assert.equal(answer.headers['content-security-policy'], "frame-ancestors 'none'");
        assert.equal(answer.headers['x-frame-options'], 'DENY');
      }
      assert.equal(view.stopped(), false);
    } finally {
      await view.close();
    }
  }
});

test('cad optimise --allow-host: a name or names for the live view, given only with --watch', () => {
  const { cad } = workspace();
  cad.refused(/--allow-host goes with --watch/, 'optimise', 'beam/arm', '--allow-host', 'jcs-macbook-pro');
  cad.refused(/--allow-host takes a computer's name/, 'optimise', 'beam/arm', '--watch', '--allow-host', 'http://x/');
  cad.refused(/--allow-host takes a computer's name/, 'optimise', 'beam/arm', '--watch', '--allow-host');
});
