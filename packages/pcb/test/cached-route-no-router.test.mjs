// A board whose route is already kept builds where the autorouter isn't installed (issue #885). The router used to be
// loaded before the route cache was read, and the cache was keyed by the version of the router found installed, so a
// machine without the router could not use a route another machine (or an earlier install) had kept: it stopped with
// "the autorouter isn't installed". Now the cache is read first, under the version pcb names as its peer, and the
// router is loaded only for a route that isn't kept. A kept route that still needs a repair needs the router too: that
// is said, not passed over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { part, render } from '@rulecad/pcb';
import { ROUTER } from '../circuit.mjs';
import { canHide, withoutRouter } from './hidden-router.mjs';

const skip = !canHide && 'hiding the router needs Node 22.15 or later';
// two resistors, one above the other, and a net down each side: two straight tracks on the front, 1.65 mm apart
const BOARD = `({ center: { x: 0, y: 0 }, width: 20, height: 20, thickness: 1.6, track: 0.3, autoroute: true, traces: [],
  parts: [part('R1', '0603', 0, -4), part('R2', '0603', 0, 4)], nets: { A: ['R1.1', 'R2.1'], B: ['R1.2', 'R2.2'] } })`;
const board = () => new Function('part', `return ${BOARD}`)(part);
const routes = (json) => json.filter((e) => e.type === 'pcb_trace' && e.rulecad_routed).map((e) => e.route);
// what a build without the router prints: its routed tracks, or the reason it stopped
const BUILD = `import { part, render } from '@rulecad/pcb';
try {
  const json = await render(${BOARD});
  console.log(JSON.stringify(json.filter((e) => e.type === 'pcb_trace' && e.rulecad_routed).map((e) => e.route)));
} catch (e) { console.log('stopped: ' + e.message); }`;

// Runs f with the route cache in a folder of its own (RULECAD_ROUTE_CACHE), and removes the folder after
const withCache = async (f) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-kept-routes-')),
    was = process.env.RULECAD_ROUTE_CACHE;
  process.env.RULECAD_ROUTE_CACHE = dir;
  try {
    return await f(dir);
  } finally {
    if (was === undefined) delete process.env.RULECAD_ROUTE_CACHE;
    else process.env.RULECAD_ROUTE_CACHE = was;
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

test('a board whose route is kept builds without the router, with the tracks that were kept', { skip }, async () => {
  await withCache(async (dir) => {
    const routed = routes(await render(board()));
    assert.equal(routed.length, 2, 'routed here, with the router, and kept');
    assert.equal(fs.readdirSync(dir).length, 1, 'one route kept');
    const out = withoutRouter(BUILD, { RULECAD_ROUTE_CACHE: dir });
    assert.doesNotMatch(out, /^stopped/, `it builds: ${out}`);
    assert.deepEqual(JSON.parse(out), routed, 'the same tracks, read back');
    assert.equal(fs.readdirSync(dir).length, 1, 'and nothing routed again');
  });
});

test('with no route kept, the build still says to install the router, with the line', { skip }, async () => {
  await withCache(async (dir) => {
    const out = withoutRouter(BUILD, { RULECAD_ROUTE_CACHE: dir });
    assert.match(out, /^stopped: .*the autorouter isn't installed/);
    assert.ok(out.includes(`npm install ${ROUTER}@`), `the message gives the install line: ${out}`);
  });
});

test(
  'a kept route that needs a repair says the router is missing, and does not leave the board as it is',
  { skip },
  async () => {
    await withCache(async (dir) => {
      await render(board());
      // the kept route spoilt: its first track swung across the other, so the board's own checks find the two crossing
      // and the repair has to route them again
      const file = path.join(dir, fs.readdirSync(dir)[0]),
        kept = JSON.parse(fs.readFileSync(file, 'utf8')),
        [from, to] = kept[0].route;
      kept[0].route = [from, { ...from, x: -from.x * 2.5, y: 0 }, to];
      fs.writeFileSync(file, JSON.stringify(kept));
      const out = withoutRouter(BUILD, { RULECAD_ROUTE_CACHE: dir });
      assert.match(out, /^stopped: .*the autorouter isn't installed/, `said, not passed over: ${out.slice(0, 300)}`);
      // (and that was the repair asking: with the router here, the same kept route is read back and then repaired)
      const json = await render(board());
      assert.ok(json.find((e) => e.type === 'pcb_board').rulecad_repair?.attempts >= 1, 'the spoilt route is repaired');
    });
  },
);
