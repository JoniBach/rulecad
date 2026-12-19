---
title: the page shows dropped STLs past a link's size, makes downloads beside the page, and says how long a link is
bump: minor
---

### Changed

- A dropped STL of more than 400,000 triangles (up to 2,000,000) is now shown and checked. It used to replace the
  whole page with "more than a link can hold", with reloading the only way back. Past a link's limits the page makes
  no link and says what still works: viewing, checking and downloading here, and a short link (`cad link --short`)
  for up to 400,000 triangles.
- A link longer than a browser can open (over about 2,000,000 characters, near 300,000 triangles) is no longer made:
  the page says so, with its length. Such links failed to open.
- The dropped file's list gives its link's length, and warns past about 8,000 characters that chat apps and email cut
  such links short; Copy link says the same.
- A file the page can't read (not an STL, damaged, over 2,000,000 triangles or over 100 MB) is said in the drop box, which takes
  another file, rather than in place of the page.
- STL and 3MF downloads are made in a worker (`site/make-file.mjs`), as the slicing is: on a large model "Making STL…"
  now shows and the page goes on turning and answering. A 320,000-triangle STL froze the page for about 10 seconds.

**Upgrading:** if you host the page, copy the whole `site/` folder as before: it holds one more file,
`make-file.mjs`. No printed size moves.
