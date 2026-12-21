---
title: Commands start faster
bump: patch
---

### Changed

- `cad --version`, `cad help`, `cad help <command>` and `cad <command> --help` answer from the table of commands
  alone, without loading the rest of the kit. Every command used to load some 500 modules before it read what it was
  asked (JSCAD, the helper packages and every rule set among them), which took about a second on each run. The
  command itself (`bin/cad.mjs`) now reads the command line first and loads the rest (`lib/cad-command.mjs`) only for
  a command that does work. Everything that command needs, the sandbox and the guards on writes among it, still loads
  before it runs any design or writes any file.
- A build's key and the key of a flexure's slow stages are worked out from the helper packages' sources the first
  time a run builds something, not as cad loads, so a command that builds nothing no longer reads them.

Times, the middle of seven runs on a Mac with Node 24, other work running beside them (Node alone, `node -e 0`,
0.10 s):

| Command | Before | After |
| --- | --- | --- |
| `cad --version` | 1.04 s | 0.10 s |
| `cad help` | 1.02 s | 0.12 s |
| `cad list` (no assembly named: refused) | 0.97 s | 0.73 s |
| `cad check` of a small box, kept from before | 1.00 s | 0.96 s |

Upgrading: nothing to do. Every command says and writes the same as before, a fault in the command line or in
`cad.config.json` included. No printed size moves.
