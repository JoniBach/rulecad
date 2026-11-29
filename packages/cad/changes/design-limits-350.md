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
  refused with a `design.limit` message saying where it was, never taken as no limit. A value in cad.config.json
  above the default is used once the workspace is trusted (`cad trust` lists it); until then the default holds.
- The memory limit covers the design's whole process too: 512 MB more than its JavaScript's limit, for Node itself
  and what lies outside the JavaScript (typed arrays, WebAssembly memory, output not yet sent), looked at four times
  a second. What a design sends back is kept only up to its memory limit and what it prints only its last
  megabyte, so it can't fill the tool's own process instead.
- A board design's solid, which the tool drills from the holes the design gives back, and the board's checks
  (`cad check`, `cad release`), which the tool makes on the circuit the design gives back, are made within the same
  time and memory limits: both take far longer the more the circuit holds (1000 holes, nearly two minutes to drill;
  1000 tracks laid over each other, more than a minute to check), so a board of thousands kept the tool busy for
  hours after the design itself had ended.

### Changed

- A trusted workspace (`"sandbox": false`, after `cad trust`) runs its designs in the tool's own process as before,
  without either limit.

Upgrading: a design that really does take more than an hour to build from nothing, or needs more than 4 GB,
now stops with `design.time` or `design.memory`: raise `designTimeout` or `designMemory` in cad.config.json. The kit's
slowest example, the launcher's in-line action, built from nothing in about 37 minutes on a busy small machine. No printed size moves.
