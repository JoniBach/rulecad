---
title: links longer than a browser can open are refused, STL files of any size can be read, and closed parts are written much faster
bump: minor
---

### Added

- `encode(model, { target })`: `'address'` (the default) is a link that holds the model itself, and a token longer
  than a browser can open (`LIMITS.address`, 2,000,000 characters) is now refused, with a message giving the link's
  length and what to do (a short link, or a lighter model). `'gist'` is a short link's Gist, which holds any length,
  so only the model's own limits apply (400,000 triangles, 200,000 corners).
- `fromSTL(bytes, { limit })`: how many triangles to read. By default it still refuses more than a link holds
  (`LIMITS.triangles`), with the same message; a page that only shows and checks a model can read more
  (`Infinity` for any). A limit that is not a number of triangles (`NaN`, a negative number, text) is refused, rather
  than taken as no limit. A text (ASCII) STL is read in far less memory: one of 99 MB in short lines (2.5 million
  triangles) took 2.4 GB to turn away, enough to stop a browser tab, and now takes under a third of that.
- `LIMITS.address`, 2,000,000: the most characters in a link's token.

### Changed

- `mesh()`, which every file writer here runs on each part (`stl`, `threemf`, `stlFile`, `bambu3mf`), is about four
  times quicker on a closed part: a 320,000-triangle part took 10 s and takes about 2. It looked up the 27 cells
  around every corner by their names as text; it now looks them up by number, and a part with no open edge is written
  as soon as its corners are merged. A file of many separate small triangles is about twice as quick. The files
  written are the same as before, byte for byte.

**Upgrading:** a model whose link is over 2,000,000 characters (about 300,000 triangles) no longer makes a link with
`encode(model)`: such links never opened in Chrome. Use `encode(model, { target: 'gist' })` when the token goes in a
short link's Gist. No printed size moves.
