// Issue #490: @rulecad/pcb's mount is now mountHole (motors' mount cuts a motor's mount into a part, another thing).
// A board design's v.pcb.mountHole reads the workspace's own thread sets, as v.pcb.mount did, and the old name, kept
// for one release, is bound the same: a board drawn with either gets the workspace's M2 hole, not the kit's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { workspace, CAD, remove, runNode } from './helpers.mjs';

const LIB = (f) => pathToFileURL(fileURLToPath(new URL(`../lib/${f}`, import.meta.url))).href;
const BOARD = {
  title: 'Board',
  version: '0.1.0',
  engine: 'pcb',
  role: 'board',
  uses: ['jlcpcb'],
  parts: { board: { label: 'PCB' } },
  variables: {
    w: { value: 30, unit: 'mm', rule: 'Width' },
    d: { value: 20, unit: 'mm', rule: 'Depth' },
    thickness: { value: 'jlcpcb.thickness', unit: 'mm', rule: 'Standard' },
  },
};
const drawn = (call) =>
  `export function main (v) { return { center: { x: 0, y: 0 }, width: v.w, height: v.d, thickness: v.thickness, parts: [], traces: [], silk: [], holes: [v.pcb.${call}('M2', 0, 0)] } }\n`;

test("v.pcb.mountHole, and mount its old name, read the workspace's own M2 set", () => {
  const { ws } = workspace({});
  try {
    fs.mkdirSync(path.join(ws, 'projects/p/objects'), { recursive: true });
    fs.writeFileSync(path.join(ws, 'projects/p/project.json'), JSON.stringify({ name: 'p', objects: ['a', 'b'] }));
    for (const [name, call] of [
      ['a', 'mountHole'],
      ['b', 'mount'],
    ]) {
      fs.writeFileSync(path.join(ws, `projects/p/objects/${name}.json`), JSON.stringify({ ...BOARD, name }));
      fs.writeFileSync(path.join(ws, `projects/p/objects/${name}.js`), drawn(call));
    }
    const m2 = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../rules/m2.json', CAD)), 'utf8'));
    fs.mkdirSync(path.join(ws, 'rules'), { recursive: true });
    fs.writeFileSync(
      path.join(ws, 'rules/m2.json'),
      JSON.stringify({ ...m2, rules: { ...m2.rules, clearance: { ...m2.rules.clearance, value: 2.7 } } }),
    );
    const holes = JSON.parse(
      runNode(
        'the boards built with the workspace’s own M2 set',
        [
          '--input-type=module',
          '-e',
          `
      const { build, locate } = await import(${JSON.stringify(LIB('design.mjs'))});
      const hole = (b) => b.circuit.find((e) => e.type === 'pcb_hole').hole_diameter;
      console.log(JSON.stringify([hole(await build(locate('p/a'))), hole(await build(locate('p/b')))]));
    `,
        ],
        {
          cwd: ws,
          encoding: 'utf8',
          maxBuffer: 1 << 28,
          env: { ...process.env, CAD_WORKSPACE: ws, CAD_TRUSTED: path.join(ws, '.trusted.json'), CAD_TRUST: '' },
        },
      ),
    );
    assert.deepEqual(holes, [2.7, 2.7], 'mountHole and mount both drill the workspace’s 2.7 mm, not the kit’s 2.4');
  } finally {
    remove(ws);
  }
});
