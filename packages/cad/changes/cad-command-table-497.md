---
title: An option a command does not take is refused by name, and cad help is made from one table of commands
bump: minor
---

### Changed

- Every option used to be taken by every command, and passed over without a word where it meant nothing:
  `cad status home --torque 5` printed the status as if the option were not there, so a script with a stray or
  misplaced option never knew it was ignored (issue #497). Now each command takes only its own options, and any other
  is refused by name with the code `option.not-taken`, saying which commands do take it and which this one takes:
  `cad status takes no --torque (cad add takes it): it takes --json`.
- `--json` is taken by every command: where the command gives no data, a refusal still comes out as data
  (`{ "error": { "code", "message" } }`), as before.
- `cad help` is made from one table of commands (`lib/commands.mjs`), which also checks each command line and says
  which function runs it. `cad help <command>`, or `cad <command> --help`, is new: the command's forms, its usage and
  every option it takes. The help is grouped a little differently (each command's forms together) and lists
  `cad help` itself.
- The refusals of the command line now carry codes, as other refusals do, for `--json` and for scripts:
  `command.unknown` (no such command), `command.usage` (a word missing), `option.unknown` (no such option; the guess
  is now from the command's own options first), `option.not-taken` and `option.value` (an option given no value). The
  value an option needs is now asked for when the command starts, not only where the command reads it.
- A word of one dash other than `-m` (`-x`, `-json`) is refused as no option (`option.unknown`), where before it was
  taken as a word of the command and passed over.

Upgrading: a script that passes an option its command never used now fails, naming it: take the option out. The
options each command takes are in `cad help <command>`. Among those now refused: `--progress`, `--pose` and
`--part` outside the design commands that use them (check, preview, export, show, link, animate and match; `--part`
also on rules list and rules find, where it names a kind of part), `--set`
on `cad release`, `status`, `history`, `diff` and `why`, which built nothing with it, and `--dry-run` as before on any
command that would pass it over. Nothing printed or made moves.
