---
title: PLA's strength across its layers, and one written rule for each kind
bump: minor
---
### Added

- `pla.strength_z`: 35 MPa (32 to 38) across the layers, from Bambu Lab's PLA Basic technical data sheet V2.0. Every
  printed plastic in the kit now gives its strength across the layers, and a test holds them to it.
- The README writes down what each `kind` means. **spec** is the maker's or a standard body's own document, and the
  source names it. **community** is a widely used figure from anyone else: a shop's listing, a wiki, a forum, KiCad, a
  layout convention. A test holds every spec rule to that.

### Changed

- `pla.density` is 1.24 g/cm³, the sheet's figure (it was 1.26): printed PLA parts weigh about 1.6% less.
  `pla.strength` (39 MPa) is now spec, with the sheet's address.
- These rules were spec and are now community, as their sources are a shop's listing, a wiki, a convention or someone
  else's page: the 12 bought figures in `bldc2204`; `mx.pitch`, `cutout`, `plate`, `plate_to_pcb`, `travel` and
  `height_pcb`; `choc.pitch`; `x1c.bed` and `x1c.nozzle`; `tap_drill` in the eight inch threads (`unc_*`, `unf_10_32`);
  and the figures read off a shop's page for OpenBuilds' wheel kit (`v-wheel-solid`'s bearings, thread and material,
  `v-wheel-mini`'s material).
  Their values are unchanged. `cad measured` now lists them among the figures to measure.
- Some sources say more plainly what they are (`nema14`'s product page, the ASM data sheets behind `al6061`, `al7075`,
  `ss304` and `ti64`); no value changed.

Upgrading: a part pulled across its layers in PLA is now worked out at 35 MPa, not 39, so `cad analyse` safety factors
and printed-bolt breaking loads fall by about 10%, and a part near its margin may now warn. A workspace keeps its own
copy of `pla.json`: `cad rules check` names the kit's correction, and `cad rules update pla` takes it. No printed size
moves.
