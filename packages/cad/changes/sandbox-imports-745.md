---
title: A sandboxed design can no longer hide the files it imports from its kept build, a release or the raw-number check
bump: patch
---

### Fixed

- Security: a design run in the sandbox (the default for every workspace) told cad which files of its project it had
  imported, in the reply it sends back, and cad kept its build only while those files read the same. The design runs in
  the same process as the code that writes that reply, so a helper it imports could leave itself out of the list (by
  wrapping `JSON.stringify`). Its build was then kept as if it imported nothing: once that helper was replaced by a
  plain one (a `git pull`, a fix someone sent), `cad check`, `cad export` and a model link still used what the hidden
  helper had made, while the files a reviewer read were plain. A release left the helper out of its record of what
  the design read, and the raw-number check never read it. cad now works the list out itself: the files the design's
  code imports by a path, and those they import in turn, with every file of the project the sandbox's import hooks saw
  it reach as it ran (an import whose path is built as the design runs among them: the hooks write each down a pipe of
  their own, which the design has no way to write to or take a note back from). A reply whose own list names a
  file the hooks never saw, or one that is not a file of the project, is refused (`design.sandbox`), as other replies
  cad never makes are. And a sandboxed design's kept build is used only while
  every file of its project reads as it did, so a file it imports, by any path, can't change without the build being
  made again. The one exception is what cad writes there itself: the assembly and
  plate files directly in the project's `assemblies/` folder (`assemblies/<name>.json`, plain files: a folder or a
  link with such a name is counted by what is in it or where it leads, as anywhere else) are counted by their names
  alone, not what they hold, so that a plate packed again or an assembly edited does not build every part again (a
  new one, or one taken away, does). That is sound only while a design can't read those. Two ways a design had to make
  Node read a file without an import are taken away in the sandbox: `process.setSourceMapsEnabled` (with it, Node
  read the file a module's last comment names as its source map, and an error's message then showed what that file held) and
  `process.chdir` (which told whether a path is a folder, a file or nothing). And an import whose path is a `.json` file
  directly in `assemblies/`, or leads through one, is now refused (`design.sandbox`), however it is spelled and
  whether or not the file is there, and by another name a disk may give it (other letters in capitals; on a Windows
  disk, which may be plugged into any machine, a short name such as `ASSEMB~1/KIT~1.JSO` or a stream such as
  `kit.json:x`). An ordinary name with a `~` or `:` in it (`data~v2/t.json`, `assemblies/my~helper.js`) is not
  refused. Every other file there (a helper, a `node_modules` folder) is still the design's to import, and in the key.
  An import whose path leaves the project's folder is refused before Node looks for it, even where it would lead back
  in (the project's folder in other capitals, a link elsewhere in the workspace), as is a name with a NUL in it, so
  the answer is the same whether or not a file is there. A design may still tell whether such a file is there by a
  way only Node's own look-up answers (a copy of an allowed package kept in the project whose `package.json` names one
  as its `main`), never what it holds; as the names are in the key, a part made from that answer is built again when
  one appears or goes. One way is known, and not closed here, for a design to read what such a file holds: to make a
  package it may import read the file for it (manifold-3d, which `@rulecad/shapes` and `@rulecad/flexures` load, takes
  the path of its own file from an option a design can set on every object). Until issue #779 is fixed, a part made
  from a file read that way stays as it was after the file is changed under the same name (`CAD_NO_CACHE=1` builds it
  again); the same way reads files outside the project the sandbox may read, such as the workspace's `package.json`,
  as it did before this change, and neither a release's record of what the design read nor the raw-number check sees
  such a read. Each of the project's files is read a piece at a time, never whole into memory,
  and a named pipe in the project is never waited on: a project holding one, a file of more than 256 MB, or more than
  1 GB in all keeps no build (its designs are built each time) rather than stopping `cad check` or filling the memory.
  The sandbox's project is now the folder the design is in by its name (`<project>/objects/<name>.js`), where it was
  the folder above where the design's file really is: a project whose `objects` folder was a link to the project itself
  let its designs import any other project's files, which the kept build, the release's record and the raw-number
  check never named. Such an import is now refused, as any import from outside the project is.

For someone upgrading: builds kept before are made again once. After that, an edit to any file of a project builds
that project's sandboxed designs again, where before only the designs that import the edited file were (a trusted
workspace, `"sandbox": false`, keeps the narrower rule). A build is known by a different hash in the sandbox than in
the tool's own process, so the print checks are worked out again once where a workspace switches between the two. A
design that imported a `.json` file directly in its project's `assemblies/` folder is now refused, as is one whose
path there is shaped as a Windows short name (`ASSEMB~1/KIT~1.JSO`) or names a stream (`kit.json:x`): move what it
reads to a file of its own (in `objects/`, say). A design that calls `process.setSourceMapsEnabled` or
`process.chdir` now finds them gone (an error "is not a function"): neither has any use in making a shape. An import
that leaves the project and comes back into it (`../../Demo/`
for `demo`, or through a link elsewhere in the workspace) is now refused before Node looks for it; most such paths
were refused before too, once Node had found them. A path that climbs out and back in must spell the project's folder
exactly as it is on the disk (`../../demo/objects/box.js` still works), or better, not climb out at all (`./box.js`). The first run after cad writes a
new plate or assembly (or one is taken away) builds the project's sandboxed parts again and packs every plate again,
once: about 20 seconds for a project of six gears. The raw-number check and a release's record now also name a file the design's code imports by a path on a line that did
not run (an import inside an `if`). No printed size moves.
