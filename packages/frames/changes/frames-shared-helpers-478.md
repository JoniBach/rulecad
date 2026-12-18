---
title: frames takes its small helpers from @rulecad/fixings, so they no longer drift apart
bump: patch
---

### Changed

- Frames' modules each kept their own copies of the small helpers (how a number or a value is said in a message, a
  finding, a rule, a step rounded up to, the printer's and a material's rule set): about ninety, some drifted apart. They
  now come from one module in @rulecad/fixings, which motors shares. Numbers are still said to two decimals (three in a
  frame generator's messages, as before), and no check's verdict or printed size moves. The longest messages in the rod,
  belt, printed-beam and wheel modules are put together from named parts, saying the same words.
- A value given as NaN or Infinity is said as itself in a message, where frames said `null` (what JSON writes for it):
  `beltLayout` given a rail length of NaN now ends "(got NaN)". A value over 80 characters is cut short with "..." in a
  profile's messages too, as everywhere else in frames, so a whole rule set handed in by mistake is not printed back.
- A fitting's, a panel's or a slot-nut carrier's material is read as fixings reads one: a name with spaces round it
  (`' PETG '`) is taken; a name frames does not know is refused by name, listing pla and petg and the figures a set of
  your own needs ("no material "abs". There are: pla, petg. For another, hand in its rule set ({ name, rules: {
  strength, modulus, density } })"), where it said "material is pla, petg or a material's rule set with ..."; and a set
  of your own whose figures are not all numbers above 0 (a strength of 0, a negative density) is refused, naming the
  figure, where it was used.
  **Upgrading:** nothing to do with the kit's materials. A rule set of your own with a figure of 0 or below now stops:
  give it its real value.
