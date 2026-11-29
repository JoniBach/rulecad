---
title: frame sizing solves each profile it tries on that profile's own join springs
bump: patch
---
### Fixed

- `cad frame --size` (and the `frame.size` finding of `cad check`) solved every profile it tried on the springs of
  the joins as drawn. A join's stiffness grows as the cube of its beam's width, so a cantilever drawn in 4040 sized
  down to 2020 on the 4040's join, eight times too stiff: sizing promised it 1.48 times inside its sag limit, and once
  written in, `cad check` failed its sag. The other way round, a frame drawn in 2020 was refused every heavier
  profile, each solved on the 2020's soft join. Now each join's spring is worked out for each pair of profiles
  tried, as the check works it out: the kind's estimate scaled to the profile, a bought fitting's own figures, or a
  printed fitting drawn again for the new profiles and its stiffness by finite elements. A printed fitting that
  cannot be drawn for a pair of profiles is a join that does not go together, and is said as what set the group.

Upgrading: sizing now picks heavier profiles for frames whose sag rests on their joins (most open frames, every
cantilever), and the margins it prints change; racking, where it is a limit, now also counts the stiffer joins of
a deeper profile. Size again and write it in with `--size --write` to take up the new choice. A printed size moves
only where you write a new sizing in.
