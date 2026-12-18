---
title: Rule sets for cable plugs and their sockets
bump: minor
---

### Added

- `usb-c`, `usb-a`, `micro-usb` and `barrel-jack-5-5`: a cable's plug (its metal shell and its overmould, the moulded
  grip round it) and the socket it goes into, for sizing a case's port and checking it against the plug with
  `@rulecad/shapes` `plug()`. USB-C's plug, overmould and socket mouth are the USB-IF's own figures (the compliance
  document, revision 1.2, figures B-1 and B-5), the overmould at the largest allowed, 12.35 x 6.5 mm. The others are
  community figures or estimates until measured: measure your own cables and sockets and put the figures in your
  workspace's copy. Nothing that exists changes, and no printed size moves.
