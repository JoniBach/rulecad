---
title: Finding codes listed with their meaning and fix
bump: minor
---

### Added

- `@rulecad/cad/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.
- The README's Checks section lists what `cad check` checks, written from the registries, and says the bed is the
  workspace's printer's (`printer.bed`) rather than a fixed 256 mm. AGENTS.md points at the page of finding codes.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.
