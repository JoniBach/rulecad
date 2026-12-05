---
title: exports/ and .preview/ written only inside the workspace
bump: patch
---

### Fixed

- Security: what cad makes for you was written into the workspace's `exports/` and `.preview/` folders, and old files
  there removed, with no check for links. A workspace from someone else could bring either folder, or a folder or file
  in it, as a link to a place outside, and an ordinary command then wrote outside the workspace: `cad export` overwrote
  a file elsewhere with its 3MF, or wrote the 3MF into a folder elsewhere; `cad kit` removed a folder elsewhere, with
  all in it, named like the kit; `cad beams` and its jigs removed files elsewhere by the start of their names; and the
  pictures Chrome and the board engine draw landed elsewhere. Now every file cad writes there is written whole and
  only inside the workspace, and every one it removes is removed only there: a link on the way (either folder, a
  project's folder in one, a kit's folder, one of the files) stops the command with `output.link`, naming it, and
  nothing is written or removed through it. The pictures Chrome and the board engine draw are made in a temporary
  folder outside the workspace and only then put in place.

For someone upgrading: nothing changes in a workspace whose `exports/` and `.preview/` are folders of its own. Where
one of them, or something in one, is a link, the command now stops and names it: remove the link (cad makes what goes
there again whenever it is asked) and run the command again. `cad wires --out` refuses a file inside the workspace
that is a link the same way, also when the workspace is named another way than the path given (through a link above
it, or in other letters). A file in `exports/` with a second name elsewhere (a hard link) is refused as well,
rather than replaced through both names. No printed size moves.
