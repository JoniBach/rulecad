---
title: small slips at the command line end in the right result or one plain line
bump: minor
---

### Changed

- A design's name with a third part is refused (`cad new home/a/b`, `cad check home/box/extra`). Before, the last
  part was dropped without a word and the command went on with `home/a`. A path to a design's own file
  (`projects/home/objects/box.json`) is read as before.
- A variant whose name holds a slash, a backslash or two dots together is refused. Its name goes into the names of the
  files cad writes, so `cad export "home/tag:../../../up"` wrote `exports/up.3mf`. Rename such a variant in the
  object's `"variants"`. The same holds for a problem's variant, and for the variants `cad compare` is given, which
  could write a picture outside `.preview/`.
- `cad set`, `cad add` and `cad remove` refuse to change a key that its file writes twice in one object
  (`edit.twice`), or a key inside an object that is itself written twice. Only the last of them is read, and the edit changed the first, so the file read as before. Remove
  all but one by hand, then make the edit again.
- `cad why --depth 0` gives the value alone, and a depth that is no whole number (`--depth abc`) is refused. Both
  printed the whole tree before.
- A project's `filaments.<name>.slot` must be a whole number from 1 to 16, as an AMS slot is. `cad set` refuses any
  other, and `cad export` and `cad link` refuse one written by hand, saying where it is. Before, a 0 was passed over
  and the rest were refused only on export, without a word of where they were written.

### Fixed

- An option whose value may be left out (`--sweep`, `--watch`, `--nut`, `--assembly`) no longer takes the design's
  name as its value: `cad check --sweep home/lidded-box` runs the check, where it printed a usage line.
- An option's value may be joined to it by an `=`, for every option that takes one: `--bump=minor` is `--bump minor`.
  It was refused as an unknown option. A flag given a value that way (`--json=yes`) is refused by name.
- `cad remove` keeps the key after the one it takes out when the file spells that key with an escape, or when the
  key's value is its own name. Before, that key was lost too, or the file was left broken.
- On Windows a design can be named by its file's full path (`C:\work\projects\home\objects\box.json`), and a path may
  be written with `/`. The drive's colon was read as the start of a variant's name.
- A design named by its file's full path is found when that path spells the workspace's folder another way than the
  command was given it, as with a short name on Windows (`C:\Users\RUNNER~1` for `C:\Users\runneradmin`). It was
  refused as outside the workspace. A design file out of its place is now also said by its place in the workspace,
  however the folder was spelt. The folder is known by the number the disc gives it, read in full, and by the full
  name the system gives it, both: a design in a folder elsewhere that the disc numbers like the workspace's is still
  refused as outside the workspace.
- `cad add pose` with a joint that has no value (`cad add pose bench/rig --name open j9`) says which word is not
  `joint=value`. It ended in an error of Node's.
- `cad release <project>` reads a `project.json` with no `"objects"` list as a project with no objects. It ended in
  "objects is not iterable".
- A reader that leaves before cad has printed its answer (`cad measured --export | head -2`) no longer ends the
  command in a stack trace: it goes on to its end without printing.

Upgrading: rename a variant whose name holds a slash, a backslash or `..`, give a design's name as two parts, and
keep a filament's slot between 1 and 16.
Nothing else needs changing. No printed size moves.
