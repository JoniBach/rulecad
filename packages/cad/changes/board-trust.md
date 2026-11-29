---
title: a design in a workspace held in memory runs in the tool's own process only when the caller trusts it
bump: minor
---
### Changed

- A workspace held in memory (`memoryHost`) runs a design in the tool's own process only when `build` is called with `{ trusted: true }`, and `true` there means `true` itself, not any value that looks true. Otherwise the design runs in the sandbox (board-sandbox.md). No shipped command uses `memoryHost`.
- Upgrading: code that builds through `memoryHost` and needs a design run in its own process passes `{ trusted: true }` to `build`. No printed size changes.
