---
title: a sandboxed design can no longer write files through its reply
bump: patch
---
### Fixed

- A design in the sandbox can no longer write files through the reply it hands back. The tool used to write the slow stages a reply carried (a lamina's physics) as `.cache/stages/<name>.json` with no check on the name, so a design could climb out of the cache with `../` and overwrite any JSON file you own, your trust list among them, and its next build then ran outside the sandbox. Every field of the reply is now checked: a stage is written only under a name of the form the cache makes, directly in `.cache/stages/`, and a reply that is not one rulecad makes stops the build with a `design.sandbox` message, with nothing from it used or written.
- A workspace cloned from elsewhere can no longer use links in its `.cache/` folder to the same end: a cache file (a stage, or a build) is written only when it and the folders above it in the workspace are plain files and folders, never through a link, so a stage file shipped as a link to your trust list is left as it is.
- Upgrading: nothing to do. Designs build as before and cached stages are reused. A design that writes a reply of its own to the process's output (`process.stdout.write`, then `process.exit`) is now refused unless that reply is exactly of the form rulecad's runner makes. No printed size changes. If you made your workspace's `.cache/` (or a folder in it) a link to another disk, builds and stages are no longer kept there: they are made afresh each time until the link is replaced by a real folder.
