// The kit's own short-link target, "gist" (lib/targets/gist.mjs): a model link's data stored in a secret GitHub Gist by
// the gh command, and the Gist's ID given back for the link (#s=<id>). Tested with a stand-in gh on PATH, a small shell
// script that keeps what it was given and answers as gh does, so no test reaches GitHub (issue #453: the module had no
// test). Windows starts only .exe and .com programs found on PATH (lib/programs.mjs), which a script is not, so these
// tests run on Linux and macOS. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { workspace, object, runNode, remove, BOX } from './helpers.mjs';

const GIST = pathToFileURL(fileURLToPath(new URL('../lib/targets/gist.mjs', import.meta.url))).href;
const skip = process.platform === 'win32' && 'a stand-in gh is a shell script, which Windows does not start from PATH';
const ID = '0123456789abcdef0123';

// A folder holding a stand-in gh, outside any workspace: it writes its arguments, one a line, and what it was given on
// its input into the folder, then prints the Gist's address as gh gist create does, or fails as gh does when told to
function standIn() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-gh-'));
  fs.writeFileSync(
    path.join(dir, 'gh'),
    [
      '#!/bin/sh',
      `for a in "$@"; do printf '%s\\n' "$a"; done > '${dir}/args.txt'`,
      `/bin/cat > '${dir}/input.txt'`,
      'if [ -n "$GH_STAND_IN_FAILS" ]; then echo "HTTP 401: Bad credentials (https://api.github.com/gists)" >&2; exit 1; fi',
      `echo 'https://gist.github.com/someone/${ID}'`,
      '',
    ].join('\n'),
    { mode: 0o755 },
  );
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  return { dir, args: () => read('args.txt').trimEnd().split('\n'), input: () => read('input.txt') };
}

// shorten() run in a node of its own, with PATH as given and the workspace given (so lib/programs.mjs looks for gh
// afresh, and only outside that workspace): { id } or { code, message }
function shorten(ws, PATH, data, desc, env = {}) {
  const out = runNode(
    'the gist target run',
    [
      '--input-type=module',
      '-e',
      `const { shorten } = await import(${JSON.stringify(GIST)});
       try { console.log(JSON.stringify({ id: await shorten(${JSON.stringify(data)}, { desc: ${JSON.stringify(desc)} }) })); }
       catch (e) { console.log(JSON.stringify({ code: e.code ?? null, message: e.message })); }`,
    ],
    { cwd: ws, env: { ...process.env, ...env, PATH, CAD_WORKSPACE: ws } },
  );
  return JSON.parse(out.trim().split('\n').pop());
}

test("the gist target hands gh the link's data on its input and gives back the Gist's ID", { skip }, () => {
  const { ws, done } = workspace({ targets: { shorten: 'gist' } }),
    gh = standIn();
  try {
    const r = shorten(ws, `${gh.dir}${path.delimiter}${process.env.PATH}`, '1.abc-DEF_42', 'model: demo/box');
    assert.deepEqual(r, { id: ID }, 'the last part of the address gh printed');
    assert.deepEqual(gh.args(), ['gist', 'create', '--filename', 'model.txt', '--desc', 'model: demo/box', '-']);
    assert.equal(gh.input(), '1.abc-DEF_42', 'the data on its input, not on the command line');
  } finally {
    done();
    remove(gh.dir);
  }
});

test(
  'the gist target says plainly when gh is not installed, and passes on what gh said when it fails',
  { skip },
  () => {
    const { ws, done } = workspace({ targets: { shorten: 'gist' } }),
      gh = standIn(),
      empty = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-nogh-'));
    try {
      // No gh on PATH at all
      const missing = shorten(ws, empty, '1.abc', 'model: demo/box');
      assert.equal(missing.code, 'ENOENT');
      assert.match(missing.message, /^gh, GitHub's command that makes the short link's Gist, is not installed/);
      assert.match(missing.message, /Install it, or add its folder to PATH/);
      // A gh in the workspace is not used, even first on PATH (lib/programs.mjs)
      fs.mkdirSync(path.join(ws, 'bin'));
      fs.copyFileSync(path.join(gh.dir, 'gh'), path.join(ws, 'bin', 'gh'));
      fs.chmodSync(path.join(ws, 'bin', 'gh'), 0o755);
      assert.equal(shorten(ws, `${path.join(ws, 'bin')}${path.delimiter}${empty}`, '1.abc', 'x').code, 'ENOENT');
      // gh found, but it fails (signed out): the error carries gh's own words, and no ID comes back
      const failed = shorten(ws, `${gh.dir}${path.delimiter}${process.env.PATH}`, '1.abc', 'model: demo/box', {
        GH_STAND_IN_FAILS: '1',
      });
      assert.equal(failed.id, undefined);
      assert.match(failed.message, /Bad credentials/);
    } finally {
      done();
      remove(gh.dir);
      remove(empty);
    }
  },
);

test(
  'cad link --short makes a short link through the gist target, and the same model reuses its Gist',
  { skip },
  () => {
    const { ws, cad, done } = workspace({ targets: { shorten: 'gist' } }),
      gh = standIn();
    try {
      object(
        ws,
        'demo/box',
        {
          variables: {
            w: { value: 20, unit: 'mm', rule: 'Width' },
            d: { value: 10, unit: 'mm', rule: 'Depth' },
            h: { value: 5, unit: 'mm', rule: 'Height' },
          },
        },
        BOX,
      );
      const short = cad.with({ env: { PATH: `${gh.dir}${path.delimiter}${process.env.PATH}` } });
      const first = short('link', 'demo/box', '--short');
      assert.match(first, new RegExp(`#s=${ID}\\b`), first);
      const args = gh.args();
      assert.deepEqual(args.slice(0, 5), ['gist', 'create', '--filename', 'model.txt', '--desc']);
      assert.match(args[5], /^model: demo\/box@/, 'described by the model and its version');
      assert.match(gh.input(), /^\d+\.[\w-]+$/, "the link's token, as the long link carries it after #m=");
      // the same model again: its ID is kept (.cache/links.json), and gh is not asked a second time
      fs.rmSync(path.join(gh.dir, 'args.txt'));
      assert.match(short('link', 'demo/box', '--short'), new RegExp(`#s=${ID}\\b`));
      assert.ok(!fs.existsSync(path.join(gh.dir, 'args.txt')), 'no second Gist for the same model');
    } finally {
      done();
      remove(gh.dir);
    }
  },
);
