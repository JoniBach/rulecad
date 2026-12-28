// The load step of frames, fixings and motors, from a design in the sandbox (issue #509). Each package now loads its
// rule sets by name (await frames.load([...])); a name is looked up as a key of the package's generated index, and
// nothing else is ever imported. A design may call load, through v.frames and v.fixings or by importing the packages:
// here it tries paths, addresses, the prototype's names, a file of its own workspace, a name no index holds and a set
// the package does not read, and each is refused with rules.unknown, nothing fetched. The kit's own sets are loaded
// before a design runs, so a design that names none of this draws as it always did.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object } from './helpers.mjs';

const vars = { w: { value: 10, unit: 'mm', rule: 'Width' } };

// Names a design might hand load to reach a file: each must be refused. (MINE is the workspace's own file, below.)
const NAMES = [
  '../../x',
  '../../../package.json',
  '../rules/m3.mjs',
  '@rulecad/rules/m3.mjs',
  '/etc/passwd',
  'C:\\Windows\\win.ini',
  'file:///etc/passwd',
  'data:text/javascript,export default {}',
  'https://example.com/m3.mjs',
  'node:fs',
  '__proto__',
  'constructor',
  'prototype',
  'hasOwnProperty',
  'MINE',
  'no-such-set',
];

// A design that hands each name to `how`'s load, and says what came back (the code of each refusal, and whether any
// set was loaded by it), in the error it throws
const design = (how) => `import jscad from '@jscad/modeling'
${how.imports}
const NAMES = ${JSON.stringify(NAMES)}.map((n) => (n === 'MINE' ? 'mine' : n))
export async function main (v) {
  const out = {}
  for (const [pkg, api] of Object.entries(${how.apis})) {
    const before = api.ruleSets().filter((n) => api.isLoaded(n)).length
    for (const n of [...NAMES, ...${how.notRead}[pkg]]) {
      try { await api.load([n]); out[pkg + ' ' + n] = 'LOADED' }
      catch (e) { out[pkg + ' ' + n] = e.code ?? String(e.message) }
    }
    if (api.ruleSets().filter((n) => api.isLoaded(n)).length !== before) out[pkg + ' count'] = 'CHANGED'
  }
  throw new Error('SAID ' + JSON.stringify(out))
}
`;
// (a set of @rulecad/rules that each package does not read: a profile for fixings, a thread for none, a driver for frames)
const NOT_READ = { frames: ['a4988'], fixings: ['nema17', 'slot-6-misumi'], motors: ['slot-6-misumi', 'pla'] };

function said(ws, cad, ref, how) {
  object(ws, ref, { variables: vars }, design(how));
  const out = cad.refused(/SAID /, 'check', ref);
  return JSON.parse(out.match(/SAID (\{.*?\})(?=\s|$)/m)[1]);
}

test('sandbox rule sets: load, through v.frames and v.fixings or the packages imported, refuses every name not in its index', () => {
  const { ws, cad, done } = workspace({});
  try {
    // the workspace's own file, named as a set would be
    fs.writeFileSync(path.join(ws, 'mine.mjs'), "export default { name: 'mine', rules: {} }\n");
    fs.mkdirSync(path.join(ws, 'rules'), { recursive: true });
    fs.writeFileSync(path.join(ws, 'rules', 'mine.json'), JSON.stringify({ name: 'mine', part: 'profile', rules: {} }));
    const ways = {
      bound: { imports: '', apis: '{ frames: v.frames, fixings: v.fixings }', notRead: JSON.stringify(NOT_READ) },
      imported: {
        imports:
          "import * as frames from '@rulecad/frames'\nimport * as fixings from '@rulecad/fixings'\nimport * as motors from '@rulecad/motors'",
        apis: '{ frames, fixings, motors }',
        notRead: JSON.stringify(NOT_READ),
      },
    };
    for (const [way, how] of Object.entries(ways)) {
      const got = said(ws, cad, `demo/${way}`, how);
      const pkgs = way === 'bound' ? ['frames', 'fixings'] : ['frames', 'fixings', 'motors'];
      const want = Object.fromEntries(
        pkgs.flatMap((p) =>
          [...NAMES.map((n) => (n === 'MINE' ? 'mine' : n)), ...NOT_READ[p]].map((n) => [`${p} ${n}`, 'rules.unknown']),
        ),
      );
      assert.deepEqual(got, want, `${way}: every name refused, nothing loaded`);
    }
  } finally {
    done();
  }
});

test('sandbox rule sets: the kit sets are loaded before a design runs, so its calls draw as they did', () => {
  const { ws, cad, done } = workspace({});
  try {
    object(
      ws,
      'demo/nut',
      { variables: vars },
      `import { slotNut, isLoaded } from '@rulecad/frames'
export async function main (v) {
  // (load is a no-op for a set loaded already)
  if (!isLoaded('slot-nut-6-misumi-m5-slide-in')) throw new Error('NOT LOADED')
  await v.frames.load(['slot-nut-6-misumi-m5-slide-in'])
  return slotNut('slot-nut-6-misumi-m5-slide-in')
}
`,
    );
    // (the nut is drawn where slotNut puts it, below the bed: only that check fails)
    const r = cad.run('check', 'demo/nut');
    assert.match(r.out, /✓ .*fits the bed/);
    assert.doesNotMatch(r.out, /NOT LOADED|rules\.not-loaded/);
  } finally {
    done();
  }
});
