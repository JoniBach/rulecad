---
title: A design file outside a project's objects folder is refused before it runs
bump: patch
---

### Fixed

- Security: in the sandbox a design reads, of the workspace, only its own project, and cad took that project to be
  the folder two above the design's `.js` file. A design file put directly in a project's folder (`projects/b/d.js`,
  with no `objects` folder), named by its path (`cad check projects/b/d.js`) or as `projects/b/d`, so had the whole
  `projects` folder as its project: it could import any file of any other project, and `cad check` and `cad preview`
  ran it with status 0. One function now works out a design file's project, for naming a design, building it, the
  checks before a kept build is used and the sandbox, and a design file that is not
  `projects/<project>/objects/<name>.js` (its `.json` beside it) in the workspace's `projects` folder is refused before
  it runs, with code `design.place` and a message that says where a design file belongs. That covers a file directly
  in a project's folder, one in a folder below `objects`, a project folder inside another project, a design at the
  top of the workspace, and one in another workspace named by its full path; it is refused trusted or not, and
  whether or not a build of it is kept from before. `cad export projects/b/d.js`, which looked for
  `projects/projects/project.json`, now gives the same refusal.
- A design in its place may still be named by its path, from the workspace or by its full path
  (`cad check projects/keyboard/objects/case.js`), and runs as before; releases are untouched.

For someone upgrading: a design file kept anywhere but a project's `objects` folder has to be moved there, with its
`.json`, and named as `<project>/<name>`. No printed size moves.
