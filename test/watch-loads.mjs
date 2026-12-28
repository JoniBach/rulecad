// Watches what Node loads and fails the run if a web framework is among it (React, or tscircuit's core, which is built
// on React). Use: node --import ./test/watch-loads.mjs <script>
//
// On Node 22.15 and later the hooks run in this thread (module.registerHooks) and see every import and require(). Node
// 22.13 and 22.14, which the packages also run on, have only module.register, whose hooks run in a thread of their own
// and see imports alone: there the hooks note each module they resolve in a file, read at exit, and the require()s are
// read from the CommonJS loader's own list of what it loaded (require.cache), so that a framework loaded either way is
// seen on every Node the packages support.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import nodeModule, { createRequire } from 'node:module';

const FRAMEWORK = /node_modules[\\/](react|react-dom|react-reconciler|@tscircuit[\\/]core|tscircuit)[\\/]/;
const seen = new Set();
const note = (url) => {
  if (FRAMEWORK.test(url))
    seen.add(
      url
        .replace(/\\/g, '/')
        .replace(/.*node_modules\//, '')
        .split('/')
        .slice(0, 2)
        .join('/'),
    );
};

let log = null;
if (typeof nodeModule.registerHooks === 'function')
  nodeModule.registerHooks({
    resolve(specifier, context, next) {
      const r = next(specifier, context);
      note(r.url);
      return r;
    },
  });
else {
  log = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'watch-loads-')), 'resolved.txt');
  fs.writeFileSync(log, '');
  // (the hooks' thread writes each resolved module's address as it goes, a line each, before the module loads)
  const hooks = `import fs from 'node:fs';
let log;
export function initialize(data) { log = data.log; }
export async function resolve(specifier, context, next) {
  const r = await next(specifier, context);
  fs.appendFileSync(log, r.url + '\\n');
  return r;
}`;
  nodeModule.register(`data:text/javascript,${encodeURIComponent(hooks)}`, { data: { log } });
}

process.on('exit', () => {
  if (log) {
    for (const url of fs.readFileSync(log, 'utf8').split('\n')) note(url);
    for (const file of Object.keys(createRequire(import.meta.url).cache)) note(file);
    fs.rmSync(path.dirname(log), { recursive: true, force: true });
  }
  if (seen.size) {
    console.log(`a web framework was loaded: ${[...seen].join(', ')}`);
    process.exitCode = 1;
  } else console.log('no web framework loaded');
});
