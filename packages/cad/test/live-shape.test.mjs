// The live view of a flexure being shaped (lib/live-shape.mjs): a server in a worker that serves its page, sends each
// round of the search to the page as it comes (thinned, rounded), keeps every round to look back at, lets the page stop
// the run, and says when the run is over. Each test starts a real server on a free port and asks it as the page does
// (issue #453: the module had no test of its own; live-guard.test.mjs holds who may ask it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { liveShape } from '../lib/live-shape.mjs';

const JOB = { region: { lo: [0, 0], hi: [20, 6] }, root: [0, 0], tip: [20, 0], mirror: 3, travel: 2 };

// One request to the view, as its own page sends it: { status, type, body }
function ask(view, { method = 'GET', path = '/' } = {}) {
  const { port } = new URL(view.url);
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, method, path, headers: { host: `127.0.0.1:${port}`, origin: view.url.slice(0, -1) } },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

// The view's event stream: the messages it has sent so far ({ messages }), and a promise of the first that `until`
// takes
function listen(view) {
  const { port } = new URL(view.url),
    messages = [],
    waiting = [];
  const req = http.get({ host: '127.0.0.1', port, path: '/events', headers: { host: `127.0.0.1:${port}` } }, (res) => {
    let buf = '';
    res.setEncoding('utf8');
    res.on('data', (c) => {
      buf += c;
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const m = JSON.parse(buf.slice(0, i).replace(/^data: /, ''));
        buf = buf.slice(i + 2);
        messages.push(m);
        for (const w of waiting.splice(0))
          if (!w.until(m)) waiting.push(w);
          else w.resolve(m);
      }
    });
  });
  return {
    messages,
    next: (until) =>
      new Promise((resolve, reject) => {
        const seen = messages.find(until);
        if (seen) return resolve(seen);
        const timer = setTimeout(() => reject(new Error('the view sent no such message within 10 s')), 10000);
        waiting.push({ until, resolve: (m) => (clearTimeout(timer), resolve(m)) });
      }),
    close: () => req.destroy(),
  };
}

// A round of the search as shapeCurve gives it: paths of many points, numbers of many figures
const round = (n) => ({
  phase: 'search',
  round: n,
  evaluations: 10 * n,
  limit: 0.04,
  want: 12,
  tried: [
    [
      [0, 0],
      [5.123456, 1.987654],
      [10.5, 2.25],
      [20, 0],
    ],
  ],
  best: {
    path: [
      [0, 0],
      [10.123456, 2.345678],
      [20, 0],
    ],
    at: [1.23456, 0.987654, 1.5],
    drawn: [
      [0, 0],
      [7, 1],
      [14, 1],
      [20, 0.5],
    ],
    strain: 0.02,
    energy: 6,
    width: 5,
    why: [],
  },
});

test('the shaping view serves its page, sends its setup and each round as it comes, and keeps every round', async () => {
  const view = await liveShape({ port: 0, title: 'Shaping <arm>', job: JOB });
  const events = listen(view);
  try {
    assert.match(view.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    const page = await ask(view);
    assert.equal(page.status, 200);
    assert.match(page.type, /^text\/html/);
    assert.match(page.body, /<h2>Shaping <arm><\/h2>/, 'its title');
    assert.match(page.body, /Stop the run/);
    // On joining: the room, the ends, the mirror and how far the tip moves, as the job gave them, and no round yet
    const first = await events.next((m) => m.setup);
    assert.deepEqual(first.setup, { room: JOB.region, root: [0, 0], tip: [20, 0], mirror: 3, travel: 2, moves: 'y' });
    assert.deepEqual(first.history, []);
    assert.equal(first.frame, undefined);
    // A round: its paths thinned to every other point (the last always kept), its numbers to two or three figures
    view.round(round(1));
    const sent = await events.next((m) => m.frame?.round === 1);
    assert.deepEqual(sent.frame.tried, [
      [
        [0, 0],
        [10.5, 2.25],
        [20, 0],
      ],
    ]);
    assert.deepEqual(sent.frame.best.path, [
      [0, 0],
      [10.12, 2.35],
      [20, 0],
    ]);
    assert.deepEqual(sent.frame.best.at, [1.235, 0.988, 1.5]);
    assert.deepEqual(sent.frame.best.drawn, [
      [0, 0],
      [14, 1],
      [20, 0.5],
    ]);
    assert.ok(sent.frame.elapsed >= 0, 'how long the run has gone on');
    // The chart's history: strain as a share of the limit, energy as a share of what is asked
    assert.deepEqual(sent.history, [{ strain: 0.5, energy: 0.5 }]);
    // Every round is kept, to look back at by its number; one that has not come is not found
    view.round({ ...round(2), best: null });
    await events.next((m) => m.frame?.round === 2);
    const back = await ask(view, { path: '/round/0' });
    assert.equal(back.status, 200);
    assert.equal(JSON.parse(back.body).round, 1);
    assert.equal(JSON.parse((await ask(view, { path: '/round/1' })).body).best, null);
    assert.equal((await ask(view, { path: '/round/2' })).status, 404);
    assert.equal((await ask(view, { path: '/nothing' })).status, 404);
  } finally {
    events.close();
    await view.close();
  }
});

test("the page's stop button stops the run, and closing the view tells the page the run is over", async () => {
  const view = await liveShape({ port: 0, title: 'stop', job: { ...JOB, mirror: undefined } });
  const events = listen(view);
  let closing = null;
  try {
    const first = await events.next((m) => m.setup);
    assert.equal(first.setup.mirror, null, 'no mirror when the job has none');
    assert.equal(view.stopped(), false);
    assert.equal((await ask(view, { path: '/stop' })).status, 404, 'only a POST stops it');
    assert.equal(view.stopped(), false);
    const stop = await ask(view, { method: 'POST', path: '/stop' });
    assert.equal(stop.status, 200);
    assert.equal(stop.body, 'stopping');
    assert.equal(view.stopped(), true, 'the search reads the flag between rounds');
    view.round(round(1));
    await events.next((m) => m.frame);
    closing = view.close('stopped by the page');
    const done = await events.next((m) => m.done);
    assert.equal(done.done, 'stopped by the page');
    assert.equal(done.frame.round, 1, 'the last round goes with it');
    await closing; // (the worker has ended: nothing is left running)
  } finally {
    events.close();
    await (closing ?? view.close());
  }
});

test('a port another program holds is refused, in words (and its worker ended, or this file would not finish)', async () => {
  const other = net.createServer();
  await new Promise((resolve) => other.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = /** @type {net.AddressInfo} */ (other.address());
    await assert.rejects(
      liveShape({ port, title: 'busy', job: JOB }),
      new RegExp(`^Error: the live view can't listen on 127\\.0\\.0\\.1:${port}: EADDRINUSE$`),
    );
  } finally {
    await new Promise((resolve) => other.close(resolve));
  }
});
