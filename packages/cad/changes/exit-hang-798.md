---
title: A cad command, and a design's sandbox, no longer hang at their very end on Node 24
bump: patch
---

### Fixed

- On Node 24, a process that ends by `process.exit` can wait for ever: Node waits for its helper threads, and one of
  them can be waiting for the main thread, which no longer answers (a fault in Node, nodejs/node#64274). It came most
  often to a process that ended a moment after loading WASM (Manifold, the copper pour solver), on a busy machine. Two
  of cad's processes ended that way. A command that failed (a refused `cad check`, say) printed its message and then
  could sit there until it was stopped from outside. And a design's sandbox, which since 0.14 loads its WASM before
  every design runs, could sit there after sending its reply, so the command waited the design's whole time limit,
  an hour, and printed nothing. CI met it in its tests five times on main in two days (issue #798).
- Now a command that fails ends as one that succeeds does, when it has nothing left to do, still with exit code 1 and
  its message; work still in hand five seconds on is let go as before. The sandbox's process, and the guard that ends
  it with the command, stop themselves outright once their work is sent: what they send is written in full first.
- An error a design throws outside what its `main` returns (from a timer, or a promise it didn't wait for) ended its
  sandbox by Node's own ending for an uncaught error, which can wait for ever in the same way. It is now the design's
  error, said with its line as any other, and the sandbox stops outright.

Upgrading: nothing to do. A design that calls `process.exit` itself now ends its sandbox outright, so where it sent
no reply the message says the sandbox stopped on a signal (SIGKILL) rather than its exit code. A design that throws
from a timer now fails with its own message and line, not "the design's sandbox stopped (exit code 1)". Nothing printed
or made moves.
