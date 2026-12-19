// The sandbox's guard: a small process of its own that ends a design's sandboxed process when the cad command that
// started it ends, however it ends. Started by sandbox.mjs (guardChild), once a command, with a pipe from the command
// as its input. The command writes `+<pid>` when it starts a sandboxed process and `-<pid>` when that process has
// ended. When the pipe closes (the command finished, was killed from outside, its terminal was closed, a test or CI
// job that ran it was stopped), the guard stops every process still listed and exits.
// The check can't be in the sandboxed process itself: a design that loops for ever holds that process's only thread,
// so no timer of its own would ever run, and a thread of its own would need the sandbox to allow workers. Nor can the
// command's own time limit do it, as a timer in the command dies with the command.
// It runs no design and reads nothing but its input. It ignores the signals a terminal sends to all its processes
// (Ctrl-C, a closed window), so it is the closing of the pipe that ends it, after the command, never before.
const listed = new Set();
for (const s of ['SIGINT', 'SIGHUP', 'SIGTERM', 'SIGBREAK']) {
  try {
    process.on(s, () => {}); // (the command's end closes the pipe, which is what this waits for)
  } catch {
    // (a signal this system doesn't have: nothing to ignore)
  }
}
let rest = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (text) => {
  const lines = (rest + text).split('\n');
  rest = lines.pop();
  for (const line of lines) {
    const m = /^([+-])(\d+)$/.exec(line.trim());
    if (!m) continue;
    if (m[1] === '+') listed.add(Number(m[2]));
    else listed.delete(Number(m[2]));
  }
});
const end = () => {
  for (const pid of listed) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // (it has ended already)
    }
  }
  // and stops itself outright, not by process.exit, which on Node 24 can wait for ever on V8's helper threads
  // (nodejs/node#64274, issue #798): nobody reads how it ended, only that it has
  try {
    process.kill(process.pid, 'SIGKILL');
  } catch {
    process.exit(0);
  }
};
process.stdin.on('end', end);
process.stdin.on('close', end);
process.stdin.on('error', end);
