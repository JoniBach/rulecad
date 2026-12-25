// The docs site marks a command's output as cut only where lines were left out (issue #883): the cad page put "…"
// under cad rules' output, all of which it showed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { firstLines } from '../docs/md.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('docs: output is marked cut only when it has more lines than the page shows', () => {
  assert.equal(firstLines('a\nb', 3), 'a\nb');
  assert.equal(firstLines('a\nb\nc', 3), 'a\nb\nc');
  assert.equal(firstLines('a\nb\nc\nd', 3), 'a\nb\nc\n…');
});

let out;
before(() => {
  out = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-docs-cut-test-'));
  execFileSync(process.execPath, [path.join(ROOT, 'docs/build.mjs'), '--out', out], {
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 240000,
    killSignal: 'SIGKILL',
  });
});
after(() => fs.rmSync(out, { recursive: true, force: true }));

test("docs: the cad page shows cad rules' output whole, with no mark of a cut under it", () => {
  const page = fs.readFileSync(path.join(out, 'docs/cad/index.html'), 'utf8');
  const shown = page.match(/<pre class="out nowrap">\$ npx cad rules home\/soap-tray\n([\s\S]*?)<\/pre>/);
  assert.ok(shown, "the page shows cad rules' output");
  const lines = shown[1].split('\n');
  assert.ok(lines.length > 5 && lines.length <= 24, `the output is short enough to show whole (${lines.length} lines)`);
  assert.notEqual(lines.at(-1), '…');
});
