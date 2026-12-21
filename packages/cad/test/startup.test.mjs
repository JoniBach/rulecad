// cad starts quickly (issue #515). Every command, even cad --version, loaded the whole kit before it read its
// arguments: some 500 modules, JSCAD, @rulecad/frames and every rule set's JSON among them, about a second of waiting
// on each run, and an agent runs cad dozens of times in a task. cad --version and cad help now answer from the table of
// commands alone. Each run here is watched by a small hook (module.register) that writes down every module Node loads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { workspace, write, CAD } from './helpers.mjs';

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
