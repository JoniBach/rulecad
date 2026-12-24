---
title: rule sets load on demand
bump: minor
---
### Changed

- frames loads its rule sets when asked, not all as it starts. It imported all 243 of them (every profile, slot, slot
  nut, fitting, rail, wheel, thread and material), so a page that drew one slot nut fetched about 300 files, or a
  1.4 MB bundle. Now `await load(['slot-nut-6-misumi-m5-slide-in'])` loads that set and every set it names (its slot,
  its thread, here and in @rulecad/fixings), and the calls read it from then on as they always have, not async. A
  bundle of `{ slotNut }` is about 120 KB up front, each set a file of its own fetched when it is loaded.
- A call that reads a set not loaded yet is refused with the new code `rules.not-loaded`, naming the set and the load
  to make; a call that looks through every set of a part (`nutFor`, the generator's fittings) names the part
  (`load(['slot_nut'])`). Only the vocabulary, PLA and PETG and the one outline the kit draws itself load up front.
- Listing the sets (`profiles()`, `slotNuts()`, `ruleSets()`) reads the package's index and needs nothing loaded.

### Added

- `load(names)`, `isLoaded(name)` and `ruleSets(part)`. `load()` with nothing loads every set; a part's name
  (`'profile'`, `'slot_nut'`) loads every set of that part. A name frames reads no set by (a path, an address,
  `'__proto__'`, a set of @rulecad/rules frames does not read) is refused with `rules.unknown`, and nothing is fetched:
  a set is found only as a key of the package's generated index (`rule-index.mjs`), never by a path made from a name.

Upgrading: add `await load([...])` (or `await load()` once, where start-up time does not matter) before the calls, or
use @rulecad/cad, which loads every set before a design runs. The figures are the same, so no printed size moves.
