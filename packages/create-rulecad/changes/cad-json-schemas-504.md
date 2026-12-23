---
title: AGENTS.md says the shape of cad's --json answers
bump: patch
---

### Changed

- The workspace's AGENTS.md tells an agent the shape of `cad ... --json` answers (`format`, `command`, `subject`,
  `kind`, `findings`, or a refusal's `error`), where its schema is, and that a finding's `at` is a point and `box` the
  space it covers.

Upgrading: nothing to do; `npx cad agents` writes the new AGENTS.md into a workspace. No printed size moves.
