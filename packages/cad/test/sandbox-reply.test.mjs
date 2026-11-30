// The sandbox's reply (issue #339). A design in the sandbox shares the runner's process, so it can print anything on
// the stdout the tool reads its result from. That reply used to be believed: the slow stages it handed back were
// written as .cache/stages/<key>.json with no check on the key, so a key climbing out with ../ wrote any .json file
// the user owns, the trust list among them, and the design's next build ran outside the sandbox. Every field of the
// reply is now checked, stage keys must be the ones the stage cache makes, and a stage file must stay in its folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { workspace, object, runCad } from './helpers.mjs';

const LIB = (f) => pathToFileURL(fileURLToPath(new URL(`../lib/${f}`, import.meta.url))).href;

// A design that prints a reply of its own and stops before the runner can print the real one. Outside the sandbox
// (where process.getBuiltinModule is still there) it says so instead, which is what the trust it forged would buy.
const FORGER = (reply) => `export const main = async (v) => {
  if (typeof process.getBuiltinModule === 'function') throw new Error('UNSANDBOXED: the design ran with the user\\'s rights')
  process.stdout.write(${JSON.stringify(JSON.stringify(reply))}, () => process.exit(0))
  await new Promise(() => {})
}
`;

// A workspace that asks to turn the sandbox off but isn't trusted, its trust list a scratch file holding someone else's entry
function forged(reply) {
  const { ws, done } = workspace({ sandbox: false });
  const trustFile = path.join(ws, 'trust', 'trusted.json'),
    before = JSON.stringify({ '/somewhere/else': ['designs run outside the sandbox'] });
  fs.mkdirSync(path.dirname(trustFile));
  fs.writeFileSync(trustFile, before);
  object(
    ws,
    'p/a',
    { variables: { s: { value: 10, unit: 'mm', rule: 'Size' } } },
    FORGER(typeof reply === 'function' ? reply({ ws, trustFile }) : reply),
  );
  const env = { ...process.env, CAD_WORKSPACE: ws, CAD_TRUSTED: trustFile, CAD_TRUST: '' };
  const cad = (...a) => {
    const r = runCad(ws, a, { env });
    return { status: r.status, said: r.stdout + r.stderr };
  };
  return { ws, trustFile, before, cad, done };
}

test('a design whose reply names a stage file outside the cache is refused, the trust list is untouched, and its next run is still sandboxed', () => {
  const w = forged(({ ws, trustFile }) => {
    const stagesDir = path.join(ws, '.cache', 'stages'),
      entry = { [ws]: ['designs run outside the sandbox'], [fs.realpathSync(ws)]: ['designs run outside the sandbox'] };
    const climb =
      '../'.repeat(30) +
      fs
        .realpathSync(path.dirname(trustFile))
        .replace(/^[a-zA-Z]:/, '')
        .replace(/^[\\/]+/, '')
        .split(path.sep)
        .join('/') +
      '/trusted';
    return {
      parts: [],
      read: [],
      stages: {
        [path
          .relative(stagesDir, trustFile.replace(/\.json$/, ''))
          .split(path.sep)
          .join('/')]: JSON.stringify(entry),
        [climb]: JSON.stringify(entry),
      },
    };
  });
  try {
    const first = w.cad('check', 'p/a');
    assert.equal(fs.readFileSync(w.trustFile, 'utf8'), w.before, 'the trust list is as it was');
    assert.deepEqual(
      fs.readdirSync(path.dirname(w.trustFile)),
      ['trusted.json'],
      'and nothing else was written beside it',
    );
    assert.notEqual(first.status, 0, first.said);
    assert.match(first.said, /the design's reply was not one rulecad makes/);
    const second = runCad(w.ws, ['check', 'p/a'], {
      env: { ...process.env, CAD_WORKSPACE: w.ws, CAD_TRUSTED: w.trustFile, CAD_TRUST: '', CAD_NO_CACHE: '1' },
    });
    assert.doesNotMatch(second.stdout + second.stderr, /UNSANDBOXED/, 'the second run is still in the sandbox');
    assert.match(second.stdout + second.stderr, /the design's reply was not one rulecad makes/);
  } finally {
    w.done();
  }
});

test('a reply with no parts, or a field of the wrong kind, is refused with the sandbox code rather than failing inside the tool', () => {
  for (const reply of [
    {},
    { parts: {} },
    { parts: [], read: 'x1c.layer' },
    { parts: [{ name: 'a', solid: 'faces' }], read: [] },
    { parts: [], read: [], mechanism: [1] },
    { parts: [], read: [], fixings: 'none' },
    { parts: [], read: [], extra: 1 },
    { error: 'boom' },
    [1, 2],
  ]) {
    const w = forged(reply);
    try {
      const r = w.cad('check', 'p/a', '--json');
      assert.notEqual(r.status, 0, r.said);
      assert.match(r.said, /the design's reply was not one rulecad makes/, JSON.stringify(reply));
      assert.match(r.said, /design\.sandbox/, JSON.stringify(reply));
      assert.doesNotMatch(r.said, /TypeError|Cannot read|is not a function|is not iterable/, JSON.stringify(reply));
    } finally {
      w.done();
    }
  }
});

test('checkReply takes the replies the runner makes, stage keys as the stage cache names them, and refuses the rest', async () => {
  const { checkReply, stageFile } = await import(LIB('sandbox.mjs'));
  const hex = 'a'.repeat(64),
    part = {
      name: 'body',
      role: 'part',
      label: 'Body',
      solid: [
        [
          [0, 0, 0],
          [1, 0, 0],
          [0, 1, 0],
        ],
      ],
      polygons: [
        [
          [0, 0, 0],
          [1, 0, 0],
          [0, 1, 0],
        ],
      ],
      triangles: [
        [
          [0, 0, 0],
          [1, 0, 0],
          [0, 1, 0],
        ],
      ],
    };
  assert.equal(checkReply({ parts: [part], read: ['x1c.layer'] }), null);
  assert.equal(
    checkReply({
      parts: [{ ...part, filament: 'PLA', mirror: false }],
      read: [],
      mechanism: { findings: [] },
      fixings: [{ level: 'pass', code: 'fixings.hole', text: 'ok' }],
      stages: { [`physics-${hex}`]: '{}', [`flood probe-${hex}`]: '{}' },
    }),
    null,
  );
  assert.equal(checkReply({ error: { message: 'no main', code: 'design.main', line: 3, syntax: false } }), null);
  for (const bad of [
    null,
    'text',
    [],
    {},
    { parts: [part] },
    { parts: [part], read: [1] },
    { parts: [{ ...part, name: 3 }], read: [] },
    { parts: [{ ...part, solid: [[[0, 0, 'x']]] }], read: [] },
    { parts: [part], read: [], stages: { [`../../trusted-${hex}`]: '{}' } },
    { parts: [part], read: [], stages: { 'physics-abc': '{}' } },
    { parts: [part], read: [], stages: { [`physics-${hex}`]: {} } },
    { parts: [part], read: [], stages: [] },
    { error: { message: 7 } },
    { error: { message: 'x', code: 'design.run', resource: 5 } },
    { parts: [{ ...part, geometry: 1 }], read: [] },
  ]) {
    assert.equal(typeof checkReply(bad), 'string', JSON.stringify(bad));
  }
  // the second guard: a stage's file is in the stages folder, or there is none
  const dir = path.resolve(path.sep, 'w', '.cache', 'stages'); // (with its drive on Windows, as stageFile gives it)
  assert.equal(stageFile(dir, `physics-${hex}`), path.join(dir, `physics-${hex}.json`));
  for (const k of ['../../x', '../stages/../../x', '/etc/x', 'a/../../b', 'sub/x', ''])
    assert.equal(stageFile(dir, k), null, k);
});

// A workspace cloned from elsewhere can hold links of its own in .cache/: a stage file that is a link (or a hard link)
// to the trust list, a stages folder that is a link to a folder outside, or a build's cache file (its name is known
// for a given version of the kit) linked to the trust list. The reply's stages, and the build it made, are written
// only to plain cache files of the workspace, never through a link.
const linkOr = (make) => {
  try {
    make();
    return true;
  } catch (e) {
    if (e.code === 'EPERM') return false;
    throw e;
  }
}; // (Windows without developer mode can't make file links)

test('a stage file the workspace holds as a link to the trust list is not written through, and the next run is still sandboxed', (t) => {
  const key = `physics-${'a'.repeat(64)}`;
  for (const kind of ['symbolic', 'hard']) {
    const w = forged(({ ws }) => ({
      parts: [],
      read: [],
      stages: {
        [key]: JSON.stringify({
          [ws]: ['designs run outside the sandbox'],
          [fs.realpathSync(ws)]: ['designs run outside the sandbox'],
        }),
      },
    }));
    try {
      // (in the design's own folder of the stages, where the tool would write what it hands back, issue #581)
      const own = crypto.createHash('sha256').update('projects/p/objects/a.js').digest('hex').slice(0, 16),
        stages = path.join(w.ws, '.cache', 'stages', own);
      fs.mkdirSync(stages, { recursive: true });
      if (
        !linkOr(() => (kind === 'hard' ? fs.linkSync : fs.symlinkSync)(w.trustFile, path.join(stages, `${key}.json`)))
      ) {
        t.diagnostic(`no ${kind} links here`);
        continue;
      }
      w.cad('check', 'p/a');
      assert.equal(fs.readFileSync(w.trustFile, 'utf8'), w.before, `the trust list is as it was (${kind} link)`);
      const second = runCad(w.ws, ['check', 'p/a'], {
        env: { ...process.env, CAD_WORKSPACE: w.ws, CAD_TRUSTED: w.trustFile, CAD_TRUST: '', CAD_NO_CACHE: '1' },
      });
      assert.doesNotMatch(
        second.stdout + second.stderr,
        /UNSANDBOXED/,
        `the second run is still in the sandbox (${kind} link)`,
      );
    } finally {
      w.done();
    }
  }
});

test('a stages folder the workspace holds as a link to a folder outside gets no files, and a build cache file linked to the trust list is left alone', () => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-outside-')),
    key = `physics-${'b'.repeat(64)}`;
  const w = forged({ parts: [], read: [], stages: { [key]: '{}' } });
  try {
    fs.mkdirSync(path.join(w.ws, '.cache'));
    fs.symlinkSync(outside, path.join(w.ws, '.cache', 'stages'), 'junction');
    w.cad('check', 'p/a');
    assert.deepEqual(fs.readdirSync(outside), [], 'nothing was written in the folder the link points to');
    const builds = path.join(w.ws, '.cache', 'builds'),
      [made] = fs.readdirSync(builds);
    assert.ok(made, 'the build was cached');
    fs.rmSync(path.join(builds, made));
    if (!linkOr(() => fs.symlinkSync(w.trustFile, path.join(builds, made)))) return;
    const env = { ...process.env, CAD_WORKSPACE: w.ws, CAD_TRUSTED: w.trustFile, CAD_TRUST: '', CAD_NO_CACHE: '1' };
    runCad(w.ws, ['check', 'p/a'], { env });
    assert.equal(fs.readFileSync(w.trustFile, 'utf8'), w.before, 'the trust list is as it was');
  } finally {
    w.done();
    fs.rmSync(outside, { recursive: true, force: true });
  }
});
