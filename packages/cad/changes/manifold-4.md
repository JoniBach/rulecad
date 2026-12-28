---
title: overlaps measured with manifold-3d 4, which the kit's packages now need
bump: minor
---

### Changed

- **A design built with Manifold is refused on manifold-3d 3**, as `@rulecad/shapes` and `@rulecad/flexures` now need
  version 4. Where cad says to install it, it says `npm install manifold-3d@4`: a plain `npm install manifold-3d` stays
  on version 3 in a workspace whose package.json says `^3`. No printed size moves.
- **An overlap beside flush faces reads as deep as it is, which is deeper than before.** On version 3 a boolean left
  films with no thickness where faces of the two parts lie flush, and their area made the overlap read shallower: 0.015
  to 0.1 mm for a tongue 0.1 mm too long for its pocket. In the kit's own arm, a servo in its palm reads 1.4 mm, and
  read 1.014 and 1.089 mm. So a press fit (a fit whose `min` is negative) that passed can now fail, as deeper than its
  `min` allows.

Upgrading: in a workspace that lists manifold-3d, run `npm install @rulecad/cad@latest manifold-3d@4`. If version 3 is
left in place, a design built with Manifold is refused with that advice, and in a workspace on JSCAD's engine overlaps
are measured as they are with no manifold-3d installed. Where a press fit newly fails, the depth it gives is the real
one: draw the part smaller, or give the fit the `min` you mean.
