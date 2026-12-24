---
title: a page whose script fails partway says so
bump: patch
---

### Fixed

- A page whose script failed after it had set the model's title stayed half drawn, with no word of what went wrong:
  the message for a script that fails ("The page didn't load (…). Reload the page; if it still fails, the link may be
  damaged.") was shown only while the title was empty. It is now shown for any error the script reports until the page
  says it has finished starting, whatever is drawn by then: `view.mjs` marks the page (`data-ready` on its root
  element) once it has run to its end and drawn a frame, and `boot.js` reads that mark. A promise that fails with
  nothing to take it counts as an error too. Once the page is up, a later fault is not reported as a failure to load,
  and a drawing from a link that fails to show never is (issue #657).

### Changed

- The build page (`site/build-page.mjs`) and the table `@rulecad/model-link` checks a link's build page against are
  now held together by a test, so the page cannot come to take apart something a link is not checked for. The page
  shows the same as before.

Upgrading: a page hosted from this package needs nothing new (copy `boot.js` and `view.mjs` together, as always). No
printed size moves.
