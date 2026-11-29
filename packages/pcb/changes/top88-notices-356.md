---
title: pcb ships tscircuit's notice for the code it follows
bump: patch
---
### Added

- A note, THIRD-PARTY.md, shipped with the package and linked from a new Licence section in the README: `fixedTraces` in circuit.mjs follows `withFixedTraces` in tscircuit's core, which is under the MIT licence, and the note carries that licence's copyright notice and text, as the licence asks. It also says that `@tscircuit/copper-pour-solver`, one of pcb's dependencies, is published without a licence although its repository is MIT. The code is unchanged: no board, and no printed size, changes.
