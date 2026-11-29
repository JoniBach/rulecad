---
title: a design that runs for ever or fills memory is stopped, with design.time or design.memory
bump: minor
---

### Added

- A design run in the sandbox now has a time limit (3600 s, an hour) and a memory limit (4096 MB for its
  JavaScript). Past either, its process is stopped and the build fails with a `design.time` or `design.memory` finding that names the
  design and the limit. Before, a design with an endless loop made `cad check`, `cad preview`, `cad link` and
  `cad export` wait for ever with nothing said, and one that filled memory grew until the system stopped it, or
  ended with a few lines of Node's own crash report.
- `"designTimeout"` (seconds) and `"designMemory"` (megabytes) in cad.config.json change the limits for a workspace;
  `CAD_DESIGN_TIMEOUT` and `CAD_DESIGN_MEMORY` change them for one run, and win. A value that is not a number is
  refused with a `design.limit` message saying where it was, never taken as no limit.

### Changed

- A trusted workspace (`"sandbox": false`, after `cad trust`) runs its designs in the tool's own process as before,
  without either limit.

Upgrading: a design that really does take more than an hour to build from nothing, or needs more than 4 GB,
now stops with `design.time` or `design.memory`: raise `designTimeout` or `designMemory` in cad.config.json. The kit's
slowest example, the launcher's in-line action, built from nothing in about 37 minutes on a busy small machine. No printed size moves.
