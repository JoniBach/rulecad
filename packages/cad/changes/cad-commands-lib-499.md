---
title: Status, releases and links are library calls, and the edits run on a workspace in memory
bump: minor
---

### Added

- `@rulecad/cad/status`: `status(project?)` gives each project with its version and its objects, each with its last
  release and what has changed since (`{ workspace, projects: [{ project, version, objects: [{ name, last, kind,
  reasons }] }] }`); `since(d)` gives one object's; `diff(d, from, to?)` compares two releases, or one with the object
  as it is now; `projects()` lists the workspace's projects.
- `@rulecad/cad/releases`: `release(ref, options, { onPlan, onTagged })` releases an object, a project, or with
  `all` a project's every changed object and then the project, and gives each release as data (`{ tag, kind, from,
  reasons, objects?, tagged, pushed }`); `history(ref)` gives an object's releases (with the prints logged of each)
  and what is unreleased, or a project's releases.
- `@rulecad/cad/links`: `link(ref, options)` builds an object and gives its links (`{ view, stl, 3mf, src, size,
  title, version }`); `objectLink` and `assemblyLink` do the same for what is built already; `shortLink` makes a link
  short through the workspace's shorten target; `linkTarget` says whether `cad link` would; `keepLinks` keeps long
  links in `.cache/links/`.

These used to be worked out inside the `cad` command, mixed with what it printed. The command now calls them and
prints what they give, so a program (an editor, a web page) gets the same answers without starting the command.

### Changed

- The edits (`@rulecad/cad/edit`: `setVariables`, `newObject`, `newAssembly`, `addToAssembly` and the rest) read and
  write every file through the host, so they run on a workspace in memory (`memoryHost`) as well as on disk. On disk a
  design file is still never written through a link (issues #706 and #707); in memory there are no links to follow.
- A workspace in memory keeps no git, so its objects all read as unreleased, rather than cad trying to run git there.

Upgrading: nothing to do. `cad status`, `cad release`, `cad history`, `cad diff`, `cad link` and `cad show` print
the same text and end the same way as before. Two small differences, both only when something goes wrong: where
`cad status` meets a fault part way through a workspace (an object it can't read), it now says the fault without first
printing the projects before it; and where an assembly's link can't be made, `cad link` no longer says first that the
link carries its drawing. No printed size moves.
