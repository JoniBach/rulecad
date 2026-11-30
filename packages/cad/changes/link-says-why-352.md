---
title: cad link refuses a model the page would turn away, using model-link's own checks
bump: patch
---
### Changed

- `cad link` and `cad show` check a model once, through `encode()` from `@rulecad/model-link`, which now makes every check the model page makes (the rules card's lines, the build page's form, the length of every piece of text). A design whose link the page would refuse stops with "no link: " and the reason, as before.
- Upgrading: nothing to do; every design in the kit's examples and templates still makes a link. No printed size changes.
