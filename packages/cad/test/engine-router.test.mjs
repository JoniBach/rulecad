// The board engine's identity names the versions of the libraries that build a board (the build cache keys boards on
// it). Since @rulecad/pcb 0.12 the autorouter is installed on its own (issue #456): where it isn't, the identity names
// it as not installed, rather than every board's build stopping on a package that couldn't be found.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engineId, engineLibVersion, packageVersion } from '../lib/versions.mjs';

const pcb = import.meta.resolve('@rulecad/pcb');

test("a board library that isn't installed is named as such in the engine's identity", () => {
  assert.throws(() => packageVersion('@tscircuit/not-installed-here', pcb), { code: 'MODULE_NOT_FOUND' });
  assert.equal(engineLibVersion('@tscircuit/not-installed-here', pcb), 'not installed');
});

test('one that is installed is named by its version, and the identity is made', () => {
  assert.match(engineLibVersion('@tscircuit/capacity-autorouter', pcb), /^\d+\.\d+\.\d+/);
  assert.match(engineId(), /^[0-9a-f]{16}$/);
});
