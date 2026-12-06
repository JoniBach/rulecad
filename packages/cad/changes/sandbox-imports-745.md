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
  it reach as it ran (an import whose path is built as the design runs among them: the hooks write each straight to
  the sandbox's output, where the design can add to them but never take one back). A reply whose own list names a
  file the hooks never saw, or one that is not a file of the project, is refused (`design.sandbox`), as other replies
  cad never makes are. And a sandboxed design's kept build is used only while
  every file of its project reads as it did (all the sandbox lets it read), so no file it reaches, by any path, can
  change without the build being made again.

For someone upgrading: builds kept before are made again once. After that, an edit to any file of a project builds
that project's sandboxed designs again, where before only the designs that import the edited file were (a trusted
workspace, `"sandbox": false`, keeps the narrower rule). A build is known by a different hash in the sandbox than in
the tool's own process, so the print checks are worked out again once where a workspace switches between the two. The
raw-number check and a release's record now also name a file the design's code imports by a path on a line that did
not run (an import inside an `if`). No printed size moves.
