// What npm packs into create-rulecad: the initializer, its templates and machines, and none of what a design's commands
// write (drawings, exports, caches, previews) or a test leaves behind. The arm's test drawing is written for each
// workspace by index.mjs, sized to its sheet, so a copy in the package would only be written over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('..', import.meta.url));

test('create-rulecad packs no drawing, export, cache or other output a command or a test writes', () => {
  const [packed] = JSON.parse(
    execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
      cwd: DIR,
      encoding: 'utf8',
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 16 << 20,
    }),
  );
  const files = packed.files.map((f) => f.path.replace(/\\/g, '/'));
  assert.ok(
    files.includes('index.mjs') && files.some((f) => f.startsWith('machines/arm/')),
    'the initializer and machines',
  );
  const written = files.filter((f) =>
    /(^|\/)(drawings|exports|\.cache|\.preview|node_modules)\/|\.steps\.json$|(^|\/)test\.svg$/.test(f),
  );
  assert.deepEqual(written, [], 'files a command or a test writes, packed by mistake');
});
