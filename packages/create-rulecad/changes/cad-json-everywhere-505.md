---
title: AGENTS.md says which cad commands answer --json
bump: patch
---

### Changed

- The workspace's AGENTS.md tells an agent that `--json` gives data on every cad command but `import-kle`, `clone`,
  `rules draw`, `animate` and `help`, which refuse it, and where the cad README says what each gives.

Upgrading: nothing to do; `npx cad agents` writes the new AGENTS.md into a workspace. No printed size moves.
