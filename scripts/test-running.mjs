// Loaded by scripts/test.mjs into the process of each test file node --test starts (node --import, which node --test
// passes on to each file's process; a process a test starts itself does not get it). It notes the file as running, in
// a file of its own in the folder RULECAD_TEST_RUNNING names: the test file's path, this process's id and when it
// started. scripts/test.mjs looks at that folder every few seconds and stops a file that has run past its time limit,
// with every process it started (a file blocked in execFileSync can't stop itself: no timer of its own runs).
// While the file waits on a process it started (execFileSync, execSync, spawnSync: the calls that block it), the note
// says which command and from which line, so that a file stopped there says what it was waiting for: a file blocked
// that way can't send node --test the results of the tests it had finished, nor say which test it was in. The note is
// taken away when the file's process ends.
import fs from 'node:fs';
import path from 'node:path';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { isMainThread } from 'node:worker_threads';

const dir = process.env.RULECAD_TEST_RUNNING;
// (node --test's own process loads this too: only a file's process, which node --test marks so, notes itself; and
// a thread a test starts loads it again, in the same process, where it must neither note nor take away the note)
if (dir && process.env.NODE_TEST_CONTEXT && process.argv[1] && isMainThread) {
  const note = path.join(dir, `${process.pid}.json`),
    base = { file: process.argv[1], pid: process.pid, start: Date.now() };
  const write = (o) => {
    try {
      fs.writeFileSync(note, JSON.stringify(o));
    } catch {
      // (the folder has gone: the run that made it has ended, and nothing watches this file)
    }
  };
  write(base);
  process.on('exit', () => fs.rmSync(note, { force: true }));
  // (the command, cut short: a design given inline with -e can run to pages)
  const command = (args) =>
    [args[0], ...(Array.isArray(args[1]) ? args[1] : [])].map(String).join(' ').replace(/\s+/g, ' ').slice(0, 400);
  for (const name of ['execFileSync', 'execSync', 'spawnSync']) {
    const real = childProcess[name];
    childProcess[name] = function (...args) {
      const from = (new Error().stack ?? '')
        .split('\n')
        .slice(2)
        .filter((l) => !l.includes('node:'))
        .slice(0, 4)
        .map((l) => l.trim());
      write({ ...base, waiting: { call: name, command: command(args), since: Date.now(), from } });
      try {
        return real.apply(this, args);
      } finally {
        write(base);
      }
    };
  }
  syncBuiltinESMExports(); // (so that `import { execFileSync } from 'node:child_process'` gets these too)
}
