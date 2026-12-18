---
title: plug() draws a cable's plug to check a port against; where wallOpening's at sits
bump: minor
---

### Added

- `plug(set, { at, into, length })`: a cable's plug pushed home in its socket, from a connector's rule set in
  `@rulecad/rules` (`usb-c`, `usb-a`, `micro-usb`, `barrel-jack-5-5`), as a reference solid to fit a case's port
  against. `at` is the centre of the socket's mouth and `into` the way the plug goes in: the metal shell runs on into
  the socket, the overmould (the moulded grip) back out of the mouth. A port placed wrong then fails `cad check` by
  the fit, where before every check passed it.

### Changed

- The README and `wallOpening`'s own notes now say that `at` is the opening's centre, not its bottom edge, and that a
  roof wider than the printer's bridge rises a further `(width - bridge) / 2` above `height / 2`, with a worked figure.
  The code is unchanged, and no printed size moves.
