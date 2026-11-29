---
title: frame sizing refuses a choice without a strength or section modulus, and frames refuse keys they do not know
bump: minor
---
### Fixed

- `sizing` with a stress limit passed over, without a word, any member whose material had no strength or whose section had no section modulus, and then called the lightest section good: a 5 mm bar at 96,000 MPa came back as meeting every limit. Now every choice a group may take is asked, before anything is solved, for a strength (its own material's, or the member's where it gives no material) and a section modulus (`cy` and `cz`, or `Wy` and `Wz`). One without is refused by name: `fea.frame.material` or `fea.frame.section`, with `choice` and `group`.
- `frame()`, `statics()`, `buckling()` and `modes()` took any key and ignored the ones they did not know, so `load:` for `loads:` gave a frame that did not move, which reads as perfectly stiff. A key that the model, an element, a load, `frame()`'s options or a solve's options do not have is now refused as `fea.frame.input`, naming the nearest key it has (`did you mean "loads"?`, and `suggest` on the error). `sizing` also refuses unknown keys in a load case (`cases`) and in a limit (`limits.stress`, `limits.buckling`, `limits.frequency`, each `limits.deflection`).

### Added

- `statics(model, o)`, `buckling(model, o)` and `modes(model, o)` say in their types that they take the solve's own options (`loads`, `gravity`, `masses`, `samples`, `count`) beside `shear`, as they always did.
- A frame's material says in its types that it takes `strength` (MPa), which sizing's stress limit reads.

Upgrading: a call that passes a key a frame does not use, or misspells one, now gets an error where it got a result; take the key out or spell it as the error says. Sizing with a stress limit now refuses a choice without a strength or section modulus: give each one, or leave the stress limit out. Results that were right before do not change, and no printed size moves.
