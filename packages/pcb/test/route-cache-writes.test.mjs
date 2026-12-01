// The route cache (RULECAD_ROUTE_CACHE, a workspace's .cache/routes when cad builds a board in its own process) is
// written whole and never through a link (issue #633): a route file that is a link to a file elsewhere, as a workspace
// cloned from someone else may carry, is replaced, and the file it pointed at is left as it was; one cut short by a run
// that was stopped is routed and written again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { part, render } from '@rulecad/pcb';

const node22 = Number(process.versions.node.split('.')[0]) >= 22;
const board = () => ({
  center: { x: 0, y: 0 },
  width: 30,
  height: 20,
  thickness: 1.6,
  track: 0.3,
  autoroute: true,
  parts: [part('R1', '0603', -6, 0), part('R2', '0603', 6, 0)],
  traces: [],
  nets: { A: ['R1.1', 'R2.1'], B: ['R1.2', 'R2.2'] },
});

test(
  'a route file that is a link is replaced, not written through; one cut short is written again whole',
  { skip: !node22 && 'the autorouter needs Node 22' },
  async () => {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-routes-')),
      was = process.env.RULECAD_ROUTE_CACHE;
    try {
      const dir = path.join(scratch, 'routes');
      process.env.RULECAD_ROUTE_CACHE = dir;
      await render(board());
      const kept = fs.readdirSync(dir);
      assert.equal(kept.length, 1, `one route kept: ${kept}`);
      const file = path.join(dir, kept[0]);
      // cut short, as a run stopped while writing it used to leave it
      fs.writeFileSync(file, '[{"ty');
      await render(board());
      assert.ok(Array.isArray(JSON.parse(fs.readFileSync(file, 'utf8'))), 'routed again and kept whole');
      // a link to a file elsewhere (not JSON, so it is a miss and the board is routed again)
      const precious = path.join(scratch, 'precious.txt');
      fs.writeFileSync(precious, 'my own file\n');
      fs.rmSync(file);
      fs.symlinkSync(precious, file);
      await render(board());
      assert.equal(fs.readFileSync(precious, 'utf8'), 'my own file\n', 'the file the link pointed at is unchanged');
      assert.ok(fs.lstatSync(file).isFile(), 'the link is replaced by the route');
      assert.deepEqual(fs.readdirSync(dir), kept, 'and no half-written file is left beside it');
    } finally {
      if (was === undefined) delete process.env.RULECAD_ROUTE_CACHE;
      else process.env.RULECAD_ROUTE_CACHE = was;
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  },
);
