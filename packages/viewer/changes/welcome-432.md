---
title: The page with no link says what rulecad is and offers models to open
bump: patch
---

### Changed

- Opened with no link, the page shows a short welcome above the drop zone: the name, one sentence on what rulecad is,
  up to three example models to open, and links to the docs and to the source on GitHub (#432). Before, it showed the
  drop zone alone. The examples come from a new file, `site/examples.json`, which is empty in this package: list your
  own models there as `{ "title", "hash" }`, each hash a long link's `#m=…` fragment (the README's "Host your own"
  says how).

Upgrading: nothing to do. Links open as before, and the drop zone works as before; a page you host shows no examples
until you list some. No printed size changes.
