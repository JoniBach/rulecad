# Changelog: @rulecad/model-link

What changed in each release, for someone upgrading a workspace. This file was started after the first releases: those
are described in their pull requests on GitHub.

Where it stands: the link format the model page (`@rulecad/viewer`) and `cad link` share, and the STL and 3MF writers.
Every page keeps reading the links earlier versions made, and refuses a link from a newer format by name. The functions
around it are experimental, as every rulecad package is for now
([STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md)): a patch only fixes faults, and a minor may
change what it offers.

## 0.9.0: parts that are not printed, on a link's build page

### Added

- A link's build page may hold `list.unprinted`, the parts of a design that are not prints. `decode` and `encode` check
  that it is a list of objects, as they do `list.printed`. A link without one is read as before. No printed size moves.

## 0.8.0: a cut list in a link must give its kerf and trim; every export described; homepage on the docs site; a model made from mid.stl is saved as mid.stl; one sentence for a fastening, shared by cad and the model page; bad input named, readers documented; the package ships its CHANGELOG.md; a written stability policy; transform sums on /matrix

### Changed

- A link's build page is now refused, when the link is made (`encode`) and when it is read (`decode`), if its cut list
  lacks the saw's `kerf` or the `trim` under `list.cut.rules`. The model page reads both to write the cut list, and a
  link without them passed the check and then failed on the page ("Couldn't make this part of the page"). Every link
  `cad` makes carries both, so none of those is affected; a link written by another program must give
  `rules: { kerf: { value }, trim: { value } }` with its cut list.
- The table a build page is checked against, `BUILD_SECTIONS` in `fields-machine.mjs`, is exported from that module,
  and a test in `@rulecad/viewer` now holds it to what the page's build page takes apart, both ways: nothing the page
  takes apart goes unchecked, and nothing the page has stopped reading stays required (issue #657). That test found
  the kerf and the trim.

Upgrading: nothing to change for links made by `cad`. No printed size moves.

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/model-link/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The refusal of a 3MF whose objects cannot fit one bed (`bambu3mf`, and `threemf` through it) is marked
  `tooMany: true` on the error, so a program can tell it from any other failure and offer fewer parts. Its words are
  unchanged (issue #870).

Upgrading: nothing to change. No printed size moves.

- `fromParts([])` is refused; it gave a model of nothing, which made an empty link.

Upgrading: nothing to change unless you made models of no parts. No link, file or printed size moves.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.
- The CHANGELOG opens with where the package stands.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

### Fixed

- `VERSION`, `filename`, `fabName`, `thingOf`, `mendMesh`, `fromTriangles`, `partsOf`, `posesOf`, `frameMatrix`,
  `pathLength`, `jointMatrix`, `expand` and `codes` say what they are in their JSDoc (most had it as a plain comment,
  which an editor does not show). Every export now has a sentence of its own on the package's new reference page on
  the docs site (jonibach.github.io/rulecad/docs/reference/), read from its JSDoc, and in an editor's hover (#433).

Upgrading: nothing to change; no printed size moves and no finding changes.

- `filename(m, ext)` gave `mid.stl.stl` for a model whose source is a print file's name (`src: 'mid.stl'`, as a model
  dropped onto the model page has): the source kept its extension and the name added another. A source ending `.stl`
  or `.3mf`, in any case, now gives that up for the extension asked for: `mid.stl`, or `mid.3mf`. A source from `cad`
  is named as before (`cap@0.6.0.stl`: a version's dots are not an extension).

- `fromSTL` reads a binary STL with a few bytes of padding after its last triangle (under 50); it said "this isn't an
  STL file". A file that is larger than its count of triangles gives is refused with how many bytes are extra.
- `fromGist`, turned away by GitHub's hourly limit, says in how many minutes to try again; it always said a minute.
- `fromParts()` without its parts or a part's triangles, and `stl` or `threemf` given something that is not a model
  (a plain list of triangles, say), are refused with what to give, not with a TypeError.

- The package now ships its `CHANGELOG.md`. Its `"files"` list left the file out, so the package on npm came without
  it, and someone who installed it could not read what changed between versions. Each release still wrote to it, so
  the whole record is there from this version on.

Upgrading: nothing to change. No code changes, no check passes or fails differently, and no printed size moves.

### Added

- `fastenerText(f)`: one fastening of a build step in words, the fit, its screws by count and name, the key that turns
  them and how tight (`lid to box (2 × M3 cap 12) with a 2.5 mm hex key, to 0.6 N m`). It is the sentence `cad order`
  has always printed, moved here (a new module, `build-text.mjs`) so that cad and the model page's build page write
  with the same function: the page kept a copy of its own, which had fallen behind for a printed bolt (issue #589).

Upgrading: nothing to change. No link reads differently, and no printed size moves.

- The README shows how to read a model back: `partsOf`, `triangles` and `fromSTL`, and what the file writers add to a
  mesh as they mend it (#547).
- Three refusals carry a code for programs, listed in `@rulecad/model-link/codes`: `link.input`, `link.limit` and
  `link.stl`.

- `@rulecad/model-link/matrix` gives the sums on 3 × 4 transforms that place an assembly's items: `mul`, `inv` and
  `turn` (#491). `@rulecad/cad` and the model page import them from there.

### Deprecated

- `mul`, `inv` and `turn` from `@rulecad/model-link` itself are marked deprecated: the main entry still gives them for
  one release, the same functions, and then no longer will.

Upgrading: import `mul`, `inv` and `turn` from `@rulecad/model-link/matrix`. Nothing else changes; no link, file or
printed size moves.

## 0.7.0: One table of joint types, JOINTS, and jointType to look a type up safely; Finding codes listed with their meaning and fix; mesh is mendMesh and frame is frameMatrix; README examples run as written

### Added

- `JOINTS`: what each joint type means, in one table: its values (`dofs`), how it moves its child (`matrix`), whether a
  motor or a load works on it as a turn or a slide (`drive`), the names of a ball's values (`axes`), the fields it
  needs (a path joint's `path`) and the range a path sets. `jointMatrix`, the field table that checks a link, and
  `@rulecad/cad` all read it, so a new joint type is an entry there and its tests (#474).
- `jointType(name)`: a type's entry, or nothing where the name is not one of the table's own entries. A link is data
  from anyone: a type such as `"__proto__"`, `"constructor"` or `"toString"`, or one that is not text, names no type.

- `@rulecad/model-link/codes` gives every code the package's findings and refusals carry, keyed by code: the levels it is
  given at (`refused` for an error that refuses the input), what it means and what to do about it. The kit's page of
  finding codes (docs/guides/finding-codes.md, on the docs site) is written from it.

Upgrading: nothing to do. No finding, refusal or figure changes, and no printed size moves.

### Changed

- `DOFS` is now read from `JOINTS`: the same names and values as before.

Upgrading: nothing to do. Links read and written are the same, and a link with a joint type that is not in the table
is refused with the same message as before. No printed size moves.

- `mesh(triangles, work)` is now `mendMesh`: @rulecad/gears' `mesh` sets two gears in mesh (#490).
- `frame(at, axis, ref)` is now `frameMatrix`: @rulecad/fea/frame's `frame` analyses a frame of beams.

Upgrading: `mesh` and `frame` still work for one more release and are the same functions; move to the new names. No
file written changes.

### Fixed

- The README's JavaScript examples run as written, each copied into a file of its own. A new block shows a JSCAD solid
  as a part's triangles through `triangles()` from `@rulecad/printcheck`. A test now runs every block (#431).

Upgrading: nothing to change; no printed size moves.

## 0.6.2: The README's first example runs as written, in a browser or in Node

### Changed

- The README's first example now gives the triangles of its two parts (standing in for your own), so it runs as pasted;
  the repository's browser test runs it in headless Chrome. Nothing in the package's code changed, and no printed size
  moves.

## 0.6.1: findings are typed with the kit's one Finding type, its level pass, info, warn or fail

### Changed

- The package now ships `finding-type.mjs`, the kit's one `Finding` type (a level, its text, a code, values, refs, where
  it is), and its JSDoc names that type wherever it described findings or a level in its own words. The level is one of
  four: `pass`, `info` (a note, neither a pass nor a fault), `warn` or `fail`. A typed program that read the level as
  only pass, warn or fail now sees `info` too, which some findings already gave.
- The package's main module gives the type by name, as `Finding` and `Level`, so a typed program can write
  `import('@rulecad/model-link').Finding` (or `import type { Finding } from '@rulecad/model-link'`) rather than spell the shape out.

Upgrading: nothing to do unless you read the types: the findings themselves do not change, and no printed size moves.

## 0.6.0: links longer than a browser can open are refused, STL files of any size can be read, and closed parts are written much faster; the package's code is split into modules, one for each part of the format; the names it gives are the same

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

- `model-link.mjs` was one file of over 2,000 lines. It is now a module that gathers the package's others, each for one
  part of the format or of what is made from it: `model.mjs` (a model's corners, triangles and parts), `codec.mjs` (a
  model as a link and back), `nodes.mjs`, `fields.mjs` and `fields-machine.mjs` (the table of a link's fields),
  `read.mjs` (a link read against the table), `fab-zip.mjs` (a board's fab zip), `motion.mjs` (joints),
  `files.mjs` (file names, STL and the 3MF of the parts picked), `mesh.mjs` (a part mended for a slicer),
  `bambu3mf.mjs` (Bambu Studio's 3MF) and `zip.mjs`. Every name `@rulecad/model-link` gave it still gives, doing the
  same; a new test holds the list. The package still runs in a browser, with nothing from Node.

**Upgrading:** nothing to change when you import `@rulecad/model-link`. If you copied `model-link.mjs` alone into a
site of your own, copy every `.mjs` file of the package beside it now (the viewer's build does). No printed size
moves.

## 0.5.0: 3MF objects stand centred on the bed and name the material; stlFile writes an STL from triangles

### Fixed

- `bambu3mf` (and `threemf`, the model page's Download 3MF) placed every object by moving its own origin to the bed's
  centre: a part drawn from its corner hung off the plate, and objects that overlap as drawn (an assembly's parts)
  all landed on top of each other. Each object now stands on the bed (its lowest point at z = 0) with its middle at
  the bed's centre. Several keep their places, the group centred, when none overlaps another seen from above and they
  fit the bed; otherwise they go side by side in rows, and a set that can't fit one bed is refused with a message
  that says so.

### Added

- `bambu3mf` options `bed` (the bed's size, 256 mm or `[x, y]`; `centre` defaults to its middle) and `gap` (mm
  between objects laid side by side, 5), and `material`: named in the model's metadata (`rulecad:material`) and as
  each filament slot's type (`filament_type` in `Metadata/project_settings.config`). `threemf(m)` passes a link's
  `material` on. A `bed`, `centre` or `gap` that is not a size in mm is refused, saying so.
- `stlFile([triangles, …], { name })`: a binary STL of parts given as triangles, the mesh `stl(m)` writes from a link.

### Changed

- Upgrading: no printed size moves. A 3MF's objects land in a different place on the plate. A call to `bambu3mf`
  with many large objects that used to write them all on one spot is now refused; pass a larger `bed`, or fewer
  objects.

## 0.4.0: an unused counter removed; a link's filament slots and fab files are checked before the page offers them; decode() refuses links with a broken rules card, build page or overlong text, and encode() checks a model as decode() does; a link is checked against one table of its fields, and every refusal names the field; needs Node 22.13 or later, the version the kit is tested on

### Changed

- A counter the code never read is gone. No printed size moves, and nothing a design or a check does changes.

- A link's fields are now described once, in one table in `model-link.mjs`, and `decode()`, `encode()`, `check()` and `expand()` all check a link against it. Before, the same fields were checked by hand in several places, and the header comment and the `Model` type listed them again; a field could be left out of one of them and nothing noticed (as the rules card was).
- Every refusal now names the field that is wrong, by its path, and says what it should be: "broken motion: motion.joints[3].dofs must be 1 [least, most, value] for a revolute joint, not 2" where it used to say only "broken motion". `check()` gives the path as `values.path` on each finding (`{ level, text, code: 'link.data', values: { path } }`), and `decode()` and `encode()` throw the first refusal's words. Code that compared a message word for word ("broken task", "broken step file", "broken parts list", "33 flat views") needs to match its start, or `values.path`, instead.
- `check()` gives the first fault in each field, not only the first in the link, and reads the placed-shapes form (`shapes`, `place`) as well as a model.
- The placed-shapes form is checked field by field before it is expanded: a shape's corners and triangles, its filament slot, and each place row, by path (`shapes[1].t[2]`, `place[1][0]`).
- The motion's `pose` (the pose the page opens in) must name one of its poses, and each name in `swap` too: a link naming a pose it doesn't have stopped the page.

- @rulecad/model-link now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package,
  and the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either. Its
  header said Node 18, where `encode` and `decode` could not run (their `deflate-raw` compression arrived in Node
  20.12); it now says Node 22.13 too.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

### Fixed

- A part's filament slot (the sixth field of a link's `parts`, or a placed shape's `slot`) was written into the 3MF's Bambu settings as it was, so a link whose slot read `2"/><metadata key="evil" value="1` put markup of its own into the slicer project. `decode()` now refuses a link whose slot is not a whole number from 1 to 16 ("a part's filament slot must be a whole number from 1 to 16"), and `threemf()` and `bambu3mf()` write each extruder as a number, refusing a slot that is not a whole number from 1 to 16 (no slot is slot 1, as before; a slot given as the text "2" is still written as 2). `fromParts()` and `fromShapes()` store a slot as a number.
- A board's fab file was checked only for a `.zip` name and base64, so a link could offer any bytes under the page's "Download for JLCPCB" button. `decode()` now reads the zip's list of files (nothing is unpacked) and refuses the link ("the link's fab file is not a board's zip …") unless the bytes are a zip from the first byte, its entries follow one another to its list with nothing hidden between them, the names in its list match its entries, no name leaves the zip's folder or holds a control character or a colon, each entry's own header agrees with its line in the list (name byte for byte, sizes, packing, check sum), the zip and its entries carry no comment, no zip64 records, no second name in an extra field (Info-ZIP's Unicode name) and no link to another file, no entry has its sizes after its bytes, names are UTF-8, and every file is a board's: Gerbers (`.gbr`, `.gtl`, `.gbl`, `.gto`, `.gbo`, `.gts`, `.gbs`, `.gtp`, `.gbp`, `.gko`, `.gm1`, inner layers `.g1`, `.g2`, …, `.gbrjob`), drill files (`.drl`, `.xln`), the parts list and placement (`.csv`, `.pos`) and notes (`.txt`).
- Upgrading: every link rulecad makes still opens; all 123 links in the public archive (7 of them with fab zips, 5 with parts on other slots) were decoded with the new checks. A hand-made link with a slot of 0, above 16 or written as text, or a fab zip holding other files, or made by another tool with a zip comment, data descriptors or links in it, is now refused. No printed size changes.

- `decode()` let through a link whose rules card was not a list of lines (`rules: 'abc'`, or `rules: [5, { a: 1 }]`), whose build page was data of the wrong shape (a bought row with no `items`, say), or whose text outside the six named fields was any length (a 1 MB name in the motion, a 3 MB cell of the rules sheet, a 5 MB view name). The model page then stopped half drawn. Such a link is now refused with a plain message: "broken rules card: each of its lines must be a name, a value and (if it has one) a unit", "broken build page: its part "What to buy" is not in the form the page reads …", or "a piece of text in the link's motion is 1000000 characters long, more than a link may hold (…)".
- A placed-shapes link (`shapes` and `place`) has each place row checked (which shape, its 12 numbers, perhaps a name) before the rows are counted, so a row that is not a list is refused as "broken placement" rather than failing inside the count.
- `encode()` now makes the same checks as `decode()` and throws an error saying what is wrong, so a tool refuses a bad link when it makes it.
- Upgrading: every link rulecad makes still opens and still encodes. Code that calls `encode()` on a model `decode()` would refuse now gets an error, where before it got a link that would not open. No printed size changes.

### Added

- A field the table doesn't have no longer passes silently. `decode()` opens the link, leaves the field out of the model it gives (so the page never reads anything unchecked), and adds a warning to `options.warnings` if given: `decode(token, { warnings })`. `check()` gives the same warning as a finding of level `warn`. `encode()` refuses such a field, so a link made today holds only what the page reads ("a link can't carry …").
- Past the first 20, a link's unknown fields are counted in one more warning, not each given their own: that warning's `values.more` says how many. All of them are left out. A field spelt as the table spells an optional one (`title?`) is unknown like any other.
- `FIELDS`, the names of a link's fields.
- The `sequence` of a gait may carry `kind` (earlier versions of cad wrote `kind: 'gait'`), and a joint `step` (a slider's step): both were in links already, and are in the table now.
- Upgrading: every link in the public archive (122, the oldest from October 2026) and 151 links made from the kit's examples and template still open as before, with nothing left out and nothing warned about; 27 of them are kept in `test/links` and checked on every test run. Messages for refused links change wording, as above. No printed size moves.

## 0.3.3: a link with long open edges no longer freezes the STL and 3MF writers

### Fixed

- Before writing an STL or 3MF, `stl()`, `threemf()` and `mesh()` look along each open edge for loose corners to mend it at. They searched every millimetre cell of the edge's box, so the work grew with the cube of a slanted edge's length: a link of 46 characters holding one open triangle 400 mm across took about 10 seconds to write, and one a metre across took minutes, locking the viewer's tab (a link ending `&get=stl` starts the download as the page opens). Each open edge now takes the cheapest of three searches: its box (a short or square-on edge), only the cells its line passes through (a long slanted edge, so the work grows with its length), or a look at each loose corner in turn (when there are few). The 400 mm triangle now writes in a few milliseconds.
- The searches also share a work budget sized from the mesh (two million cells or corners looked at, plus a hundred for each triangle). A mesh made to be slow, such as thousands of long open triangles side by side, used up to minutes even with the faster searches; once the budget is spent, the edges left are written as they are, not mended, so the writers finish in a second or two.
- The budget counts the loose corners met in each cell as well as the cells, so thousands of tiny open triangles packed into one millimetre cell (19 seconds for 6,000 of them) no longer get round it. The parts of one file share one budget, so a file of many such parts cannot spend a budget for each. `mesh()` takes the shared budget as an optional second argument, `{ budget }`; called with one argument it works as before.
- A link whose parts together name more triangles than a link can hold (400,000; parts may share triangles, so a few dozen characters of parts list could make the writers write and mend the model hundreds of times over), or that lists more parts than an assembly can have places (2,048), is refused as "model too big for a link". Every model rulecad makes is well inside both: the archive's largest has 250 parts.
- Nothing to do when upgrading: every part mends to exactly the same triangles as before (checked on all 1,021 parts of the 64 models in the public archive, none of which comes near the budget). No printed size changes.

