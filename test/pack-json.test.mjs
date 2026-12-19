// `npm pack --json` prints JSON alone on stdout, scripts and all: the viewer's prepack (scripts/build.mjs) builds its
// site/ first, and anything it printed to stdout would come before the JSON and break every tool that reads it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

test("npm pack --dry-run --json parses for every package, the viewer's build included", () => {
  const out = execFileSync('npm', ['pack', '--dry-run', '--json', '--workspaces'], {
    cwd: root,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 64 << 20,
  });
  let packed;
  assert.doesNotThrow(() => (packed = JSON.parse(out)), `npm pack's output is not JSON alone: ${out.slice(0, 80)}`);
  const viewer = packed.find((p) => p.name === '@rulecad/viewer');
  assert.ok(viewer, 'the viewer was packed');
  assert.ok(
    viewer.files.some((f) => f.path.replace(/\\/g, '/') === 'site/model-link/model-link.mjs'),
    'its prepack ran: site/model-link/model-link.mjs is in it',
  );
});
