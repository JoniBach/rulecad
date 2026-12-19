// The board engine's identity names the versions of the libraries that build a board (the build cache keys boards on
// it, and a release records it). Since @rulecad/pcb 0.12 the autorouter is installed on its own (issue #456): the
// identity names it at the version pcb names as its peer, the only one pcb routes with, so it is the same whether the
// autorouter is installed or not, and a board does not read as changed on a machine without it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { engineId, engineLibs, packageVersion } from '../lib/versions.mjs';

const pcb = import.meta.resolve('@rulecad/pcb'),
  ROUTER = '@tscircuit/capacity-autorouter',
  peer = JSON.parse(fs.readFileSync(new URL('package.json', pcb), 'utf8')).peerDependencies[ROUTER];

test("the identity is the same where the autorouter isn't installed as where it is", () => {
  const missing = (name, from) => {
    if (name === ROUTER) throw Object.assign(new Error(`Cannot find module '${ROUTER}'`), { code: 'MODULE_NOT_FOUND' });
    return packageVersion(name, from);
  };
  assert.equal(engineLibs(pcb, missing), engineLibs(pcb));
  assert.ok(engineLibs(pcb).includes(`${ROUTER}@${peer}`), 'named at the version pcb names');
  // (a different version installed in its place is refused by pcb when a board routes, so it changes nothing either)
  assert.equal(
    engineLibs(pcb, (n, from) => (n === ROUTER ? '0.0.999' : packageVersion(n, from))),
    engineLibs(pcb),
  );
});

test("pcb's own libraries are named as installed, and the identity is made", () => {
  const changed = engineLibs(pcb, (n, from) => (n === '@tscircuit/checks' ? '9.9.9' : packageVersion(n, from)));
  assert.notEqual(changed, engineLibs(pcb), 'a library pcb installs moves the identity');
  assert.match(engineId(), /^[0-9a-f]{16}$/);
});
