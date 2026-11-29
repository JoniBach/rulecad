// cad's tests of the time and memory limits a design runs under in the sandbox (lib/sandbox.mjs designLimits): a
// design that loops for ever or fills memory without end stops with design.time or design.memory, naming the design,
// rather than hanging the command or the machine. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object, runCad, BOX } from './helpers.mjs';
import { canSandbox, designLimits, DESIGN_TIMEOUT, DESIGN_MEMORY } from '../lib/sandbox.mjs';

const skip = canSandbox() ? false : "this Node has no permission model, so designs don't run sandboxed";

// The sandboxed child of a run that was stopped from outside would be left running: the command is given far longer
// than the limit, so a run that ends inside it was ended by the limit
const checked = (ws, ref, env) => {
  const t0 = Date.now(),
    r = runCad(ws, ['check', ref, '--json'], { env, timeout: 60_000 });
  return Object.assign(r, { ms: Date.now() - t0 }); // (r.json is a getter: a spread would lose it)
};

test('sandbox limits: a design that loops for ever is stopped at the time limit, with design.time', { skip }, () => {
  const { ws, done } = workspace();
  try {
    object(ws, 'p/loop', { variables: {} }, 'export function main () { for (;;) {} }\n');
    const r = checked(ws, 'p/loop', { CAD_DESIGN_TIMEOUT: '2' });
    assert.notEqual(r.status, null, `the check hung (${r.ms} ms)`);
    assert.ok(r.ms < 10_000, `the check took ${r.ms} ms`);
    assert.equal(r.status, 1, r.out);
    assert.equal(r.json?.error?.code, 'design.time', r.out);
    assert.equal(r.json.error.file.replaceAll('\\', '/'), 'projects/p/objects/loop.js'); // (Windows writes it with backslashes)
    assert.match(r.json.error.message, /longer than 2 s/);
    assert.match(r.json.error.message, /designTimeout/);
    // the same limit read from the workspace's cad.config.json
    fs.writeFileSync(path.join(ws, 'cad.config.json'), JSON.stringify({ designTimeout: 1.5 }));
    const c = checked(ws, 'p/loop', { CAD_DESIGN_TIMEOUT: undefined });
    assert.equal(c.json?.error?.code, 'design.time', c.out);
    assert.match(c.json.error.message, /longer than 1\.5 s/);
    assert.ok(c.ms < 10_000, `the check took ${c.ms} ms`);
  } finally {
    done();
  }
});

test('sandbox limits: a design that fills memory without end is stopped with design.memory', { skip }, () => {
  const { ws, done } = workspace();
  try {
    object(
      ws,
      'p/bomb',
      { variables: {} },
      'export function main () { const a = []; for (;;) a.push(new Array(1e5).fill(1.5)) }\n',
    );
    const r = checked(ws, 'p/bomb', { CAD_DESIGN_MEMORY: '64', CAD_DESIGN_TIMEOUT: '30' });
    assert.notEqual(r.status, null, `the check hung (${r.ms} ms)`);
    assert.equal(r.status, 1, r.out);
    assert.equal(r.json?.error?.code, 'design.memory', r.out);
    assert.equal(r.json.error.file.replaceAll('\\', '/'), 'projects/p/objects/bomb.js');
    assert.match(r.json.error.message, /more than the 64 MB/);
    assert.match(r.json.error.message, /designMemory/);
  } finally {
    done();
  }
});

test('sandbox limits: a design inside both limits builds as before', { skip }, () => {
  const { ws, done } = workspace({ designTimeout: 60, designMemory: 512 });
  try {
    const mm = (value) => ({ value, unit: 'mm', rule: 'A test box' });
    object(ws, 'p/box', { variables: { w: mm(10), d: mm(10), h: mm(10) } }, BOX);
    const r = runCad(ws, ['check', 'p/box'], { env: { CAD_DESIGN_TIMEOUT: undefined, CAD_DESIGN_MEMORY: undefined } });
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /fits the bed/);
    // a limit longer than a timer can hold (a month here) is still a long limit, not one that stops the design at once
    fs.rmSync(path.join(ws, '.cache'), { recursive: true, force: true }); // (built again, not read from the cache)
    const m = runCad(ws, ['check', 'p/box'], { env: { CAD_DESIGN_TIMEOUT: '2592000', CAD_DESIGN_MEMORY: undefined } });
    assert.equal(m.status, 0, m.out);
  } finally {
    done();
  }
});

test('sandbox limits: the limits come from the environment, then cad.config.json, then the defaults', () => {
  assert.deepEqual(designLimits({}, {}), { timeout: DESIGN_TIMEOUT, memory: DESIGN_MEMORY });
  assert.deepEqual(
    designLimits({}, { designTimeout: 900, designMemory: 6144 }, () => true),
    {
      timeout: 900,
      memory: 6144,
    },
  );
  assert.deepEqual(designLimits({ CAD_DESIGN_TIMEOUT: '5', CAD_DESIGN_MEMORY: '256' }, { designTimeout: 900 }), {
    timeout: 5,
    memory: 256,
  });
  assert.deepEqual(designLimits({ CAD_DESIGN_TIMEOUT: '' }, {}).timeout, DESIGN_TIMEOUT, 'an empty variable is unset');
  // a value that isn't a number is refused, saying where it was and what to write, never taken as no limit
  for (const [env, cfg, where] of [
    [{ CAD_DESIGN_TIMEOUT: 'ten' }, {}, /CAD_DESIGN_TIMEOUT is "ten"/],
    [{}, { designTimeout: -1 }, /"designTimeout" in cad.config.json is -1/],
    [{}, { designMemory: '4 GB' }, /"designMemory" in cad.config.json is "4 GB"/],
    [{}, { designMemory: 0 }, /"designMemory" in cad.config.json is 0/],
  ])
    assert.throws(
      () => designLimits(env, cfg),
      (e) => e.code === 'design.limit' && where.test(e.message) && /should be a number/.test(e.message),
    );
});

// Ways round the limits, found by trying to break them (#350): memory outside the JavaScript, output sent to the tool's
// own process, and a cloned workspace's cad.config.json taking the limits away

test(
  'sandbox limits: memory held outside the JavaScript (typed arrays) is stopped too, with design.memory',
  { skip },
  () => {
    const { ws, done } = workspace();
    try {
      // 1.5 GB of typed arrays at most (so a missed stop ends by itself), with 64 MB for its JavaScript
      object(
        ws,
        'p/typed',
        { variables: {} },
        'export function main () { const a = []; for (let i = 0; i < 24; i++) { const b = new Float64Array(8e6); b.fill(i + 0.5); a.push(b); const t = Date.now(); while (Date.now() - t < 100) {} } return [] }\n',
      );
      const r = checked(ws, 'p/typed', { CAD_DESIGN_MEMORY: '64', CAD_DESIGN_TIMEOUT: '60' });
      assert.notEqual(r.status, null, `the check hung (${r.ms} ms)`);
      assert.equal(r.json?.error?.code, 'design.memory', r.out);
      assert.equal(r.json.error.file.replaceAll('\\', '/'), 'projects/p/objects/typed.js');
      assert.match(r.json.error.message, /more than 576 MB in all/);
    } finally {
      done();
    }
  },
);

test('sandbox limits: what a design prints or sends back is kept only up to a bound', { skip }, () => {
  const { ws, done } = workspace();
  try {
    // 300 MB sent back, waiting each time until it has gone: kept, it would be in the tool's own memory
    object(
      ws,
      'p/sends',
      { variables: {} },
      "export async function main () { const s = 'x'.repeat(1e6); for (let i = 0; i < 300; i++) await new Promise((r) => process.stdout.write(s, r)); return [] }\n",
    );
    const r = checked(ws, 'p/sends', { CAD_DESIGN_MEMORY: '64', CAD_DESIGN_TIMEOUT: '60' });
    assert.equal(r.json?.error?.code, 'design.memory', r.out);
    assert.match(r.json.error.message, /sent back more than 64 MB/);
    // 200 MB printed: the build goes on, and only the last of it is passed on
    object(
      ws,
      'p/prints',
      { variables: {} },
      "export async function main () { const s = 'y'.repeat(1e6); for (let i = 0; i < 200; i++) await new Promise((r) => process.stderr.write(s, r)); return [] }\n",
    );
    const p = checked(ws, 'p/prints', { CAD_DESIGN_TIMEOUT: '60' });
    assert.equal(p.json?.error?.code, 'design.empty', p.out);
    assert.ok(p.stderr.length < 4 << 20, `${p.stderr.length} bytes passed on`);
    assert.match(p.stderr, /printed \d+ bytes more before this, not kept/);
  } finally {
    done();
  }
});

test("sandbox limits: a workspace's raised limits wait until it is trusted", { skip }, () => {
  const { ws, cad, done } = workspace({ designTimeout: 2592000, designMemory: 1e7 });
  try {
    // untrusted: the defaults hold (the environment's own limit, lower, still counts)
    assert.deepEqual(
      designLimits({}, { designTimeout: 2592000, designMemory: 1e7 }, () => false),
      {
        timeout: DESIGN_TIMEOUT,
        memory: DESIGN_MEMORY,
        held: { timeout: 2592000, memory: 1e7 },
      },
    );
    assert.deepEqual(designLimits({ CAD_DESIGN_MEMORY: '8192' }, { designMemory: 1e7 }, () => false).memory, 8192);
    assert.deepEqual(
      designLimits({}, { designTimeout: 60 }, () => false),
      { timeout: 60, memory: DESIGN_MEMORY },
    );
    // cad trust lists what it asks, as it does "sandbox": false, and asks again when it asks for more
    assert.match(cad('trust'), /for designs run for up to 2592000 s and designs use up to 10000000 MB/);
    fs.writeFileSync(path.join(ws, 'cad.config.json'), JSON.stringify({ designTimeout: 2592001 }));
    assert.match(cad('trust'), /for designs run for up to 2592001 s/);
    // limits at or below the defaults ask for nothing
    fs.writeFileSync(path.join(ws, 'cad.config.json'), JSON.stringify({ designTimeout: 60, designMemory: 4096 }));
    assert.match(cad('trust'), /asks for nothing/);
  } finally {
    done();
  }
});

test(
  "sandbox limits: a board design's solid, made by the tool from the holes it gives back, keeps to the time limit",
  { skip },
  () => {
    // The design ends at once, but drilling 1500 holes takes the tool itself minutes (twice the holes, some six times
    // as long): before, the tool went on with that after the design's own process had ended inside its limit
    const { ws, done } = workspace({});
    try {
      fs.mkdirSync(path.join(ws, 'projects/p/objects'), { recursive: true });
      fs.writeFileSync(path.join(ws, 'projects/p/project.json'), JSON.stringify({ name: 'p', objects: ['b'] }));
      const mm = (value) => ({ value, unit: 'mm', rule: 'A test board' });
      fs.writeFileSync(
        path.join(ws, 'projects/p/objects/b.json'),
        JSON.stringify({
          name: 'b',
          title: 'Board',
          version: '0.1.0',
          engine: 'pcb',
          role: 'board',
          uses: ['jlcpcb'],
          parts: { board: { label: 'PCB' } },
          variables: { w: mm(170), d: mm(170), thickness: { value: 'jlcpcb.thickness', unit: 'mm', rule: 'Standard' } },
        }),
      );
      fs.writeFileSync(
        path.join(ws, 'projects/p/objects/b.js'),
        "export function main (v) { const holes = []; for (let i = 0; i < 1500; i++) holes.push(v.pcb.mount('M2', (i % 39) * 4 - 78, Math.floor(i / 39) * 4 - 78)); return { center: { x: 0, y: 0 }, width: v.w, height: v.d, thickness: v.thickness, parts: [], traces: [], silk: [], holes } }\n",
      );
      const r = checked(ws, 'p/b', { CAD_DESIGN_TIMEOUT: '15', CAD_WORKSPACE: ws, CAD_TRUST: '', CAD_NO_CACHE: '1' });
      assert.notEqual(r.status, null, `the check hung (${r.ms} ms)`);
      assert.equal(r.json?.error?.code, 'design.time', r.out);
      assert.equal(r.json.error.file.replaceAll('\\', '/'), 'projects/p/objects/b.js');
      assert.match(r.json.error.message, /longer than 15 s[^]*drilling the board's solid/);
    } finally {
      done();
    }
  },
);

test(
  "sandbox limits: a board's checks, made by the tool on the circuit a design gives back, keep to the time limit",
  { skip },
  () => {
    // A design that sends back a circuit of 1500 tracks laid over each other: checked each against every other, that
    // takes the tool itself minutes, after the design's own process has ended inside its limit
    const { ws, done } = workspace({});
    try {
      fs.mkdirSync(path.join(ws, 'projects/p/objects'), { recursive: true });
      fs.writeFileSync(path.join(ws, 'projects/p/project.json'), JSON.stringify({ name: 'p', objects: ['b'] }));
      fs.writeFileSync(
        path.join(ws, 'projects/p/objects/b.json'),
        JSON.stringify({
          name: 'b',
          title: 'Board',
          version: '0.1.0',
          engine: 'pcb',
          role: 'board',
          uses: ['jlcpcb'],
          parts: { board: { label: 'PCB' } },
          variables: {
            w: { value: 30, unit: 'mm', rule: 'A test board' },
            d: { value: 20, unit: 'mm', rule: 'A test board' },
            thickness: { value: 'jlcpcb.thickness', unit: 'mm', rule: 'Standard' },
          },
        }),
      );
      const at = (x) => ({ route_type: 'wire', x, y: 0, width: 0.2, layer: 'top' });
      const circuit = [
        {
          type: 'pcb_board',
          pcb_board_id: 'pcb_board_0',
          center: { x: 0, y: 0 },
          width: 30,
          height: 20,
          thickness: 1.6,
          num_layers: 2,
          material: 'fr4',
        },
        ...Array.from({ length: 1500 }, (_, i) => ({
          type: 'pcb_trace',
          pcb_trace_id: `pcb_trace_${i}`,
          source_trace_id: `st${i % 2}`,
          route: [at(0), at(1)],
        })),
      ];
      const reply = JSON.stringify({ parts: [], read: [], board: { circuit } });
      fs.writeFileSync(
        path.join(ws, 'projects/p/objects/b.js'),
        `export const main = async () => {\n  process.stdout.write(${JSON.stringify(reply)}, () => process.exit(0))\n  await new Promise(() => {})\n}\n`,
      );
      const r = checked(ws, 'p/b', { CAD_DESIGN_TIMEOUT: '10', CAD_WORKSPACE: ws, CAD_TRUST: '', CAD_NO_CACHE: '1' });
      assert.notEqual(r.status, null, `the check hung (${r.ms} ms)`);
      assert.equal(r.json?.error?.code, 'design.time', r.out);
      assert.equal(r.json.error.file.replaceAll('\\', '/'), 'projects/p/objects/b.js');
      assert.match(r.json.error.message, /longer than 10 s[^]*checking the circuit/);
    } finally {
      done();
    }
  },
);
