// cad starts quickly (issue #515). Every command, even cad --version, loaded the whole kit before it read its
// arguments: some 500 modules, JSCAD, @rulecad/frames and every rule set's JSON among them, about a second of waiting
// on each run, and an agent runs cad dozens of times in a task. cad --version and cad help now answer from the table of
// commands alone. Each run here is watched by a small hook (module.register) that writes down every module Node loads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { workspace, write, runNode, CAD } from './helpers.mjs';

// The hook: registered by --import before cad loads, it hands each module's address to the main thread, which writes
// the list to the file CAD_TEST_MODULES names as the run ends
const REGISTER = `import { register } from 'node:module';
import { MessageChannel } from 'node:worker_threads';
import fs from 'node:fs';
const { port1, port2 } = new MessageChannel(), seen = [];
port1.on('message', (url) => seen.push(url));
port1.unref();
register('./hooks.mjs', { parentURL: import.meta.url, data: { port: port2 }, transferList: [port2] });
process.on('exit', () => fs.writeFileSync(process.env.CAD_TEST_MODULES, seen.join('\\n')));
`;
const HOOKS = `let port;
export function initialize(data) { port = data.port; }
export async function load(url, context, next) { port.postMessage(url); return next(url, context); }
`;

// The modules a run of cad loaded, by address
function modulesOf(ws, cad, ...args) {
  const list = path.join(ws, 'modules.txt'),
    out = cad
      .with({
        node: ['--import', pathToFileURL(path.join(ws, 'hook', 'register.mjs')).href],
        env: { CAD_TEST_MODULES: list },
      })
      .run(...args);
  assert.equal(out.status, 0, out.out);
  return { out: out.stdout, modules: fs.readFileSync(list, 'utf8').split('\n').filter(Boolean) };
}

// The command's own script (its name joined, so runner.test.mjs does not take this file for one that starts cad itself)
const COMMAND = new URL(`bin/${'cad'}.mjs`, CAD);

const heavy = (url) =>
  /[/\\]@jscad[/\\]/.test(url) ||
  /[/\\](@rulecad|packages)[/\\]frames[/\\]/.test(url) ||
  /[/\\](@rulecad|packages)[/\\]rules[/\\][^/\\]+\.json$/.test(url);

test('cad --version and cad help load no JSCAD, no frames and no rule set: only the table of commands', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'hook/register.mjs', REGISTER);
    write(ws, 'hook/hooks.mjs', HOOKS);
    const version = JSON.parse(fs.readFileSync(new URL('package.json', CAD), 'utf8')).version;
    for (const args of [['--version'], ['help'], ['help', 'check'], ['check', '--help'], []]) {
      const { out, modules } = modulesOf(ws, cad, ...args);
      assert.deepEqual(modules.filter(heavy), [], `cad ${args.join(' ')} loads none of the kit`);
      // (a handful of cad's own: the command, the Node check, the table of commands and its errors, the workspace)
      assert.ok(modules.length < 40, `cad ${args.join(' ')} loads ${modules.length} modules:\n${modules.join('\n')}`);
      if (args[0] === '--version') assert.equal(out.trim(), version);
      else if (args.length === 2) assert.match(out, /cad check/);
      else assert.match(out, /^cad: JSCAD designs you can trace/);
    }
    // and a command that does work still loads what it needs, once it has read its arguments
    const { modules } = modulesOf(ws, cad, 'rules', 'list');
    assert.ok(modules.some(heavy), 'cad rules list loads the kit');
  } finally {
    done();
  }
});

test('cad help in a workspace whose cad.config.json does not read still says so, as every command does', () => {
  const { ws, cad, done } = workspace();
  try {
    write(ws, 'cad.config.json', '{ not json');
    cad.refused('cad.config.json', 'help');
  } finally {
    done();
  }
});

// The salts in every build's key and in a flexure's stages hash the helper packages' sources, some 3.5 MB: worked out
// on the first build, not as design.mjs loads, so a command that builds nothing (cad status, cad set) never reads them.
// The probe counts design.mjs's own reads of those packages' modules, leaving out Node's, which loads them.
const PROBE = `import fs from 'node:fs';
const read = fs.readFileSync;
let reads = 0;
fs.readFileSync = function (f, ...rest) {
  const p = String(f instanceof URL ? f.pathname : f);
  if (/[/\\\\](flexures|fea|frames|fixings|gears|motors|shapes)[/\\\\][^/\\\\]+\\.mjs$/.test(p) && /design\\.mjs/.test(new Error().stack)) reads++;
  return read.call(this, f, ...rest);
};
const design = await import(process.argv[1]);
const atLoad = reads;
design.stageInputs();
console.log(JSON.stringify({ atLoad, asked: reads - atLoad }));
`;

test("design.mjs reads no helper package's source as it loads, only when a build asks for its salts", () => {
  const out = runNode('a probe loading lib/design.mjs', [
    '--input-type=module',
    '-e',
    PROBE,
    fileURLToPath(new URL('lib/design.mjs', CAD)),
  ]);
  const { atLoad, asked } = JSON.parse(out.trim().split('\n').at(-1));
  assert.equal(atLoad, 0, 'no helper source is read as design.mjs loads');
  assert.ok(asked > 0, 'the probe sees the reads once the stage salt is asked for');
});

// The command's own script is the file npm links as the cad command: it keeps the mark that lets it run as a program, as it had
// before the command moved to lib/cad-command.mjs (Windows has no such mark)
test(
  "the command's own script can be run as a program",
  { skip: process.platform === 'win32' && 'no such mark on Windows' },
  () => {
    assert.ok(fs.statSync(COMMAND).mode & 0o111, 'it is executable');
    assert.ok(fs.readFileSync(COMMAND, 'utf8').startsWith('#!/usr/bin/env node\n'));
  },
);

// What the command's own script may do before the whole command loads: read cad's own package.json, the table of commands and the
// workspace's settings, and nothing else. It writes nothing and runs nothing, so no write or design gets past the
// guards and the sandbox, which load with lib/cad-command.mjs; the sweeps of writes (design-writes, cache-writes and
// output-writes tests) read the command's body there, where its one plain write is listed.
test("the command's own script writes nothing and loads only the table of commands, the workspace and the whole command", () => {
  const text = fs.readFileSync(COMMAND, 'utf8');
  const loads = [...text.matchAll(/^import\s[^;]*?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/gm)].map(
    (m) => m[1] ?? m[2],
  );
  assert.deepEqual(loads.sort(), [
    '../lib/cad-command.mjs',
    '../lib/commands.mjs',
    '../lib/node-version.mjs',
    '../lib/workspace.mjs',
    'node:fs',
  ]);
  assert.doesNotMatch(text, /\b(?:write|append|rm|unlink|rename|copy|mkdir|cp|spawn|exec|fork)\w*\s*\(/);
  const writes = fs.readFileSync(new URL('test/design-writes.test.mjs', CAD), 'utf8');
  assert.match(writes, /'lib\/cad-command\.mjs': \[/, "the command's plain write is listed under its own file");
});
