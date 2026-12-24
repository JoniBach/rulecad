---
title: rule sets load on demand
bump: minor
---
### Changed

- fixings loads its thread sets when asked, not all 24 as it starts (about 20 KB each). `await load(['m4'])` before
  `hole('M4', ...)`; the calls stay as they were, not async. M3, the kit's most common screw, still loads up front.
  A call that reads a thread not loaded yet is refused with the new code `rules.not-loaded`, naming the load to make;
  `threads()` and the names a fixing is written in read the package's index and need nothing loaded. A check that
  catches a refusal and reports it as a finding throws this one on instead.
- With a set of your own for a thread (`{ sets }`), the kit's set for it must be loaded too, as before it was always
  there: its figures fill in what yours leaves out.
- The hint that names the smallest thread that would print says the pitch instead when the threads are not all loaded.

### Added

- `load(names)`, `isLoaded(name)` and `ruleSets()`. `load()` or `load(['thread'])` loads every thread. A name fixings
  reads no set by is refused with `rules.unknown`, and nothing is fetched. For @rulecad/frames and @rulecad/motors, on
  `@rulecad/fixings/internal`: `ruleCatalogue`, the loader all three use, `adoptRuleSets`, which hands their catalogues
  sets imported already (cad and pcb use it), and `rethrowUnloaded`.

Upgrading: add `await load([...])` before calls on threads other than M3 (or `await load()` once), or use
@rulecad/cad, which loads every set before a design runs. The figures are the same, so no printed size moves.
