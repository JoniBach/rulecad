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
    assert.equal(r.json.error.file, 'projects/p/objects/loop.js');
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
    assert.equal(r.json.error.file, 'projects/p/objects/bomb.js');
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
  assert.deepEqual(designLimits({}, { designTimeout: 900, designMemory: 6144 }), { timeout: 900, memory: 6144 });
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
