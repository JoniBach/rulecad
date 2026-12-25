---
title: the arm's and the leg's shared figures are in their rule sets
bump: minor
---

### Changed

- In the arm and the leg that `--machine arm` (or `leg`) makes, the figures that more than one part is drawn from (the
  gears' teeth and module, the posts, the columns, the bolt circle, the forearm's yoke, the switch posts) are kept once,
  in `rules/gearbox.json` and `rules/arm.json`, each with its kind and source, and the parts read them. Before, each
  part typed its own copy, so a change to one had to be made in every part by hand. A part changes size with one edit
  to the rule.

- The notes for AI agents a new workspace starts with (`AGENTS.md`) say that a figure two designs share goes in a rule
  set, and that `cad check` counts the bare numbers left.

Upgrading: a workspace already made is left as it is. No printed size moves.
