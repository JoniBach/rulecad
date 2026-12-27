---
title: designs may import more of the kit
bump: minor
---
### Added

- A sandboxed design may import more of the kit: eight packages that use none of Node's own modules. Beside JSCAD,
  shapes, flexures, gears, motors, frames and fixings, it may now import `@rulecad/fea`, `@rulecad/topopt`,
  `@rulecad/robots`, `@rulecad/printcheck`, `@rulecad/fit`, `@rulecad/variables`, `@rulecad/keyboard-layout` and
  `@rulecad/versions`. A design that imported one of these was refused with `designs can't import`, and the only way
  to use one was to turn the sandbox off. The list is in one place, `lib/sandbox-allowed.mjs`, and a test walks
  everything each name on it imports: it fails if any of it reaches one of Node's modules, the network, an import made
  as it runs or a package from outside the kit, and if a module of the kit that passes is neither on the list nor left
  out with its reason. No printed size moves.

### Changed

- One of the kit's packages is imported by its own name or by a subpath it offers (`@rulecad/fea/frame`,
  `@rulecad/gears/diagram`). A subpath that needs Node or starts a thread stays refused: `@rulecad/fea/threads`, and
  the `/worker` subpath of fea, fit, printcheck and topopt. So does any other name inside one of these packages, which
  Node itself refused before with its own error (`ERR_PACKAGE_PATH_NOT_EXPORTED`) unless the project kept a copy of
  the package that offered it; the refusal is now cad's, `design.sandbox`, and names what the package may be imported
  by.
- A package from outside the kit is still refused, and no setting allows one. `@rulecad/cad`, `@rulecad/pcb`,
  `@rulecad/rules`, `@rulecad/model-link` and `@rulecad/smooth` are left out too, and the refusal says why for each.
- A kept build is keyed by the code of every package of the kit a design may import, where it was keyed by seven of
  them. So every kept build is made again once after this upgrade, and again when one of those packages changes. No
  printed size moves.

### Fixed

- A sandboxed design that changed functions it shares with the check of its imports (such as `Array.prototype.find`)
  could be handed `manifold-3d`, a package from outside the list that reads files. The sandbox now also checks the file
  each import leads to, with nothing a design can change, so such a design is refused. This was so on Node 22.15 and
  above, where the check runs in the design's own thread.
