// The arm's and leg's sender (send.mjs), its dry run read by another program: every line it says arrives, the last too
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ARM = fileURLToPath(new URL('../machines/arm/projects/arm/', import.meta.url));

test('a dry run read slowly through a pipe still ends with its summary line', { timeout: 60_000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sender-'));
  try {
    // more than a pipe holds (about 1 MB said), so that its last lines are still waiting when the sender is done
    const n = 40_000,
      file = path.join(dir, 'long.steps.json');
    fs.writeFileSync(
      file,
      JSON.stringify({
        format: 'rulecad.steps/1',
        axes: [{ name: 'out' }],
        blocks: Array.from({ length: n }, () => ({ type: 'dwell', time: 1000 })),
      }),
    );
    const sender = spawn(process.execPath, [`${ARM}send.mjs`, file, '--dry-run'], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    const ended = new Promise((done) => sender.on('close', done));
    await new Promise((go) => setTimeout(go, 500)); // (nobody reads yet)
    let out = '';
    sender.stdout.setEncoding('utf8').on('data', (d) => (out += d));
    assert.equal(await ended, 0);
    const lines = out.trimEnd().split('\n');
    assert.match(lines.at(-1), /^dry run: 40002 lines, 0 blocks/);
    assert.equal(lines.length, n + 3, 'e, the waits, d, and the summary');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
