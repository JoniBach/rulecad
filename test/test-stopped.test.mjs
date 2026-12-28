// Stopping scripts/test.mjs from outside (an agent's time limit, a closed terminal, Ctrl+C: issue #815) ends the tests
// it had started, with every process under them, and takes its temporary folders away. Before, it only did either when
// the run came to its own end: a stopped run left its folders behind and its tests going, with nothing watching them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
// (a limit on a wait: its timer doesn't keep this file's process going for the rest of a minute once its tests are done)
const atMost = (ms) => new Promise((done) => setTimeout(done, ms).unref());

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return /** @type {NodeJS.ErrnoException} */ (e).code === 'EPERM';
  }
};

// Windows gives no process these signals: a kill from another process there ends the script outright, with no chance to
// tidy up, so there is nothing to test (the script's own comment says what Windows does send)
const options = {
  skip: process.platform === 'win32' ? 'Windows ends a process outright, with no signal to act on' : false,
};

for (const signal of /** @type {NodeJS.Signals[]} */ (['SIGTERM', 'SIGINT', 'SIGHUP']))
  test(
    `a test run stopped by ${signal} ends its tests, takes its temporary folders away and fails`,
    options,
    async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-stopped-')),
        tmp = path.join(dir, 'tmp'), // (the script's temporary folder, so that only this run's folders are in it)
        noted = path.join(dir, 'pids.txt');
      const pids = () => (fs.existsSync(noted) ? fs.readFileSync(noted, 'utf8').trim().split('\n').map(Number) : []);
      fs.mkdirSync(tmp);
      fs.mkdirSync(path.join(dir, 'test'));
      // (blocked in execFileSync, as most of cad's tests are: it can't answer a signal itself)
      fs.writeFileSync(
        path.join(dir, 'test/long.test.mjs'),
        `import { test } from 'node:test';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const sleeper = \`require('node:fs').appendFileSync(${JSON.stringify(noted)}, process.pid + '\\\\n'); setTimeout(() => {}, 3600e3)\`;
test('a long one', () => {
  fs.appendFileSync(${JSON.stringify(noted)}, process.pid + '\\n');
  execFileSync(process.execPath, ['-e', sleeper]);
});
`,
      );
      const run = spawn(process.execPath, [path.join(ROOT, 'scripts/test.mjs'), '--root', dir], {
        cwd: dir,
        // (without the test runner's own context, which would send the results to this run instead)
        env: { ...process.env, TMPDIR: tmp, NODE_TEST_CONTEXT: undefined, RULECAD_TEST_FILE_MINUTES: undefined },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let out = '';
      for (const from of [run.stdout, run.stderr]) from.on('data', (d) => (out += d));
      const ended = new Promise((resolve) => run.on('close', (code, by) => resolve({ code, by })));
      try {
        for (let i = 0; i < 600 && pids().length < 2; i++) await pause(100);
        assert.equal(pids().length, 2, `the test file and the process it waits on are running:\n${out}`);
        const mine = () => fs.readdirSync(tmp).filter((n) => n.startsWith('rulecad-test-'));
        assert.equal(mine().length, 2, 'the run has its two temporary folders');
        run.kill(signal);
        const end = await Promise.race([ended, atMost(60_000)]);
        assert.ok(end, `the script ends when it is stopped:\n${out}`);
        for (let i = 0; i < 100 && pids().some(alive); i++) await pause(100);
        assert.deepEqual(pids().filter(alive), [], 'no process of the tests is left running');
        assert.deepEqual(mine(), [], 'both temporary folders are gone');
        assert.equal(end.code, 128 + os.constants.signals[signal], `it fails, as a stopped command does:\n${out}`);
        assert.match(out, new RegExp(`Stopped from outside \\(${signal}\\): the tests that were running were ended`));
      } finally {
        for (const pid of [run.pid, ...pids()])
          try {
            process.kill(pid, 'SIGKILL');
          } catch {
            // (gone, as it should be)
          }
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      }
    },
  );
