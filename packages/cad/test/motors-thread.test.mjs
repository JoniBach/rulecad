// A motor mount's FE check (motors.mjs mountFE) on a grid big enough for @rulecad/fea's threads backend, with a worker
// thread made to stop (issue #519). The solve stops with fea.thread; the check passed that on as the mount being
// unsolved ("couldn't bend the part under the motor: worker thread 1 of 3 stopped ... Fasten it to what holds it"),
// a fault of the design's where there was none. It now stops the command with the thread's own error. Run in a process
// of its own (the fault is asked for there), in a workspace of its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { remove } from './helpers.mjs';

const threaded = Number(process.versions.node.split('.')[0]) >= 22; // (before 22, the threads backend is plain JavaScript)

// A plate 40 × 40 × 5 mm on the bed, held on its lowest face, the motor screwed on at two holes: plate 2 mm gives
// 1 mm cells, 8,000 of them, so backendFor picks threads
const script = `
const { mountFE } = await import(${JSON.stringify(new URL('../lib/motors.mjs', import.meta.url).href)});
const v = (x, y, z) => [x * 40, y * 40, z * 5], q = (a, b, c, d) => [[a, b, c], [a, c, d]];
const tris = [
  ...q(v(0, 0, 0), v(0, 1, 0), v(1, 1, 0), v(1, 0, 0)), ...q(v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)),
  ...q(v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)), ...q(v(0, 1, 0), v(0, 1, 1), v(1, 1, 1), v(1, 1, 0)),
  ...q(v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), v(0, 1, 0)), ...q(v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)),
];
const mount = () => mountFE({ tris, holes: [[10, 10], [30, 30]], hole: 3, plate: 2, side: 1, held: null,
  down: [0, 0, -1], weight: 1, centre: [20, 20, 30], torque: 10, tip: [20, 20, 40], E: 2000, nu: 0.36 });
const out = {};
try { out.first = mount(); } catch (e) { out.first = { code: e.code, message: e.message }; }
try { out.second = mount(); } catch (e) { out.second = { code: e.code, message: e.message }; }
console.log(JSON.stringify(out));
process.exit(0);
`;

test(
  "a motor mount's FE check whose worker thread stops says so, and isn't taken for a mount to fasten",
  { skip: !threaded && 'threads need Node 22' },
  () => {
    const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'cad-motors-thread-'));
    try {
      const out = JSON.parse(
        execFileSync(process.execPath, ['--input-type=module', '-e', script], {
          cwd: ws,
          env: { ...process.env, CAD_NO_CACHE: '1', FEA_THREADS: '3', FEA_THREADS_FAULT: 'exit' },
          encoding: 'utf8',
          timeout: 120_000,
        }),
      );
      assert.equal(out.first.code, 'fea.thread', JSON.stringify(out.first));
      assert.match(out.first.message, /worker thread 1 of 3 stopped/);
      // the next solve, on new workers, checks the mount
      assert.equal(out.second.cells, 8000, JSON.stringify(out.second));
      assert.ok(out.second.deflection > 0, JSON.stringify(out.second));
    } finally {
      remove(ws);
    }
  },
);
