---
title: A design file or project folder that is a link out of its project is stopped before it runs
bump: patch
---

### Fixed

- Security: in the sandbox a design reads, of the workspace, only its own project. A project folder that was itself a
  link to another project of the workspace (`projects/second` a link to `projects/home`) ran its designs with that
  other project readable, so a workspace from someone else could read your other projects through it. Such a design
  is now stopped before it runs, with code `workspace.outside`, naming the link; so is one whose `projects` folder is
  a link to another folder of the workspace. A design file, or its `objects` folder, that is a link to a file outside
  its project (another project's design, a file in `projects/`, or one at the top of the workspace, which made the
  folder holding the workspace readable) is stopped the same way, and the refusal now says what to do. It is stopped
  even where a build of it is kept from before (made by an earlier cad, or before the link was put in): that build is
  not used. Likewise a link anywhere else in the project (a file the design imports, its `.json`, a data file, a
  folder) to what a design may not read, which a run already refused: it is now refused before a kept build is used
  too, including one kept by a run outside the sandbox (`CAD_TRUST=1`). Two kinds of link the look through the
  project missed are now refused the same way: a hard link (a file of the project that is a second name for another
  project's file, or one of yours), and any link in a folder of the project that can be passed through but not
  listed (such a folder is now refused itself, since what is in it can't be looked at).
- A design file that is a link to another design of the same project (`objects/tray.js` a link to
  `objects/sub/real.js`) still runs. The files it imports are now found beside the real file, as Node finds them: the
  raw-number check had read a file of the same name beside the link instead, and failed the design on numbers in a
  file it never imported, and the build's key and a release's record named that file too.
- An imported file the raw-number check can't read (gone since the build) is now a plain `lint.numbers` failure that
  names the file, never the system's own "ENOENT" error.

For someone upgrading: a design whose file, `objects` folder, project folder or `projects` folder is a link to
something outside its project has to be copied into the project, in the link's place; so does a file of the project
with a second name (a hard link), and a folder of the project whose files can't be listed has to be made listable
(`chmod u+r`) or taken out. No printed size moves.
