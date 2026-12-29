# Changelog: @rulecad/viewer

What changed in each release, for someone upgrading a workspace.

## 0.9.1: three 0.188

### Changed

- Uses `three` 0.188, from 0.187. No printed size changes.

## 0.9.0: the build page lists each plastic apart, and what is not printed

### Added

- The build page's list of prints has a heading for each plastic, and a part of a metal is under "Not printed" with its
  grams and material. A link made before this shows as it did. No printed size moves.

## 0.8.0: homepage on the docs site; a dropped file's download is named rightly, and a failed download says truly why; the build page says of a printed bolt what cad order says; the grid of a large model's downloads; a page whose script fails partway says so; a written stability policy; model-link's transform sums from their subpath; a dropped STL is checked through printcheck's own worker entry

### Changed

- The package's homepage, which npm links to, is now its page on the documentation site
  (https://jonibach.github.io/rulecad/docs/viewer/) instead of its folder on GitHub (#441).

Upgrading: nothing to change; no printed size moves and no finding changes.

- The build page (`site/build-page.mjs`) and the table `@rulecad/model-link` checks a link's build page against are
  now held together by a test, so the page cannot come to take apart something a link is not checked for. The page
  shows the same as before.
- A link whose cut list lacks the saw's kerf or the trim is now refused as it is opened, with a message naming the
  part of the build page at fault. Before, the page opened and said in place of the cut list that it could not be made.
  Every link `cad` makes carries both, so this bears only on a link written by another program or edited by hand.

Upgrading: a page hosted from this package needs nothing new (copy `boot.js` and `view.mjs` together, as always), and
links made by `cad` open as before. No printed size moves.

- The README ends on a Stability section, linking to the kit's new stability policy (STABILITY.md): until the
  owner names the stable parts, everything this package offers is experimental. A patch only fixes faults; anything
  that newly fails a design or refuses input that was taken now comes in a minor, so a caret range takes fixes only.

Upgrading: nothing to change; the code is as it was, and no printed size moves.

- The model page imports `mul` and `inv` from model-link's new `matrix` module rather than its main one (#491). The page
  works as before.

Upgrading: nothing to change.

- A dropped STL's print check runs through `@rulecad/printcheck`'s own Web Worker entry (copied into
  `site/printcheck/` by the build), in place of the page's own `site/check.mjs`, which is gone. The page shows the same
  findings, the quick checks first, as before. A model dropped while another is still being checked now stops that
  one's check, so its findings can no longer arrive over the new model's.

Upgrading: a page hosted from this package needs nothing new. No check passes or fails differently, and no printed size
moves.

### Fixed

- A model dropped onto the page as `mid.stl` was downloaded as `mid.stl.stl`. It is now saved as `mid.stl` (and its
  3MF as `mid.3mf`).
- Any download that failed told the maker to "Tick fewer parts in the parts panel", even when fewer parts could not
  help, as when the download's worker did not start. The page now adds that only where the failure is one of size:
  the things picked are more than one bed takes, or the file is more than the browser could hold. Any other failure
  is said as it is, for example "No STL: the page couldn't make it (its worker failed to start)." (issue #870).

Upgrading: a page hosted from this package needs nothing new. No printed size moves.

- A link's build page said of a printed bolt only "to 0.2 N m", as of a steel screw done up with a key, where
  `cad order` says "to 0.2 N m and no further (a printed bolt, turned by hand, not tightened)". The page kept its own
  copy of cad's sentence and the copy had fallen behind. Both now write with one function, `fastenerText` in
  `@rulecad/model-link` (copied into `site/model-link/` with the rest), so the two cannot differ again (issue #589).

Upgrading: a page hosted from this package needs nothing new; links already shared show the fuller sentence when
opened on the new page. No printed size moves.

- A page whose script failed after it had set the model's title stayed half drawn, with no word of what went wrong:
  the message for a script that fails ("The page didn't load (…). Reload the page; if it still fails, the link may be
  damaged.") was shown only while the title was empty. It is now shown for any error the script reports until the page
  says it has finished starting, whatever is drawn by then: `view.mjs` marks the page (`data-ready` on its root
  element) once it has run to its end and drawn a frame, and `boot.js` reads that mark. A promise that fails with
  nothing to take it counts as an error too. Once the page is up, a later fault is not reported as a failure to load,
  and a drawing from a link that fails to show never is (issue #657).

### Added

- Under the download buttons, the page says how coarse a link's grid is when it is over 0.01 mm (a model 500 mm across
  or more), and that a small part is finer from a link of its own (#547). A 20 mm bracket downloaded from a 600 mm
  frame's link can be 0.05 mm off, which nothing said.

Upgrading: nothing to change. The files downloaded are the same, so no printed size moves.

## 0.7.0: The page reads what a joint does from model-link's table of joint types; The page with no link says what rulecad is and offers models to open

### Changed

- The page's joint sliders (degrees or mm, a ball's x, y and z) and its motor strip (a slide's weight along it) read
  each joint's type from `@rulecad/model-link`'s `JOINTS` table through `jointType`, not by the type's name (#474).

Upgrading: nothing to do. Every link opens and moves as before.

- Opened with no link, the page shows a short welcome above the drop zone: the name, one sentence on what rulecad is,
  up to three example models to open, and links to the docs and to the source on GitHub (#432). Before, it showed the
  drop zone alone. The examples come from a new file, `site/examples.json`, which is empty in this package: list your
  own models there as `{ "title", "hash" }`, each hash a long link's `#m=…` fragment (the README's "Host your own"
  says how).

Upgrading: nothing to do. Links open as before, and the drop zone works as before; a page you host shows no examples
until you list some. No printed size changes.

## 0.6.1: follows @rulecad/model-link 0.6.2

### Changed

- Bundles @rulecad/model-link 0.6.2.

## 0.6.0: Newer build tools; The page's print check reports a half-millimetre ledge however it is cut into triangles

### Changed

- The tools the viewer's page is built with move on: esbuild 0.28 (was 0.25) and three.js 0.187 (was 0.186). They
  are used only when the bundled copy of three.js is rebuilt; the page and its files are the same as before.

Upgrading: nothing to do.

- The page checks a model with the print check of @rulecad/printcheck 0.8, which it carries in its own files. That
  check now reads an underside's width to within 0.01 mm however the surface is cut into triangles, so a ledge just over
  a print line wide (half a millimetre, say) that the page passed before is now reported as needing support.

Upgrading: if you host the page, copy the whole `site/` folder as before. A model that passed the page's check may now
show a ledge warning. Nothing printed moves.

## 0.5.0: the model page can be used by keyboard and screen reader, and its muted text is easier to read; the page shows dropped STLs past a link's size, makes downloads beside the page, and says how long a link is; the page's code is split into modules, one for each part of the page; the page works as before

### Added

- Every part in the parts panel can be reached with Tab: each row's name is a button, and Enter or Space picks the
  part, or opens a kind of part to its copies. The show toggle (the dot), the download tick and the style button of
  each row are named for the part, and the show toggle says whether the part is shown, so a screen reader announces
  them. After a toggle is used, the keyboard stays on it.
- The model can be turned by keyboard: Tab reaches it, the arrow keys turn and tilt it, and plus and minus zoom in and
  out. Reset view puts the zoom back too.
- On a phone, Tab reaches the grip between the model and the info pane: the arrow keys move it, Home and End take it
  to either end, and Enter puts it back half and half.

### Changed

- The muted text colour (the notes, the panel headings, the counts in the parts list) is lighter, `#8a8a8a` for
  `#5c5c5c`: 6.1 to 1 on the black ground, where it was 3.1 to 1, under the 4.5 to 1 asked of text this size. Faint
  parts (supports, references) are drawn in the same lighter grey, and buttons' outlines are lighter too.
- Rows of the parts panel show a ring when the keyboard is on them.

**Upgrading:** nothing to do; if you host the page, copy the whole `site/` folder as before. No printed size moves.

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

- `site/view.mjs` was one file of over 2,600 lines. It now opens the page, and each part of the page is a module of its
  own in `site/`: `project.mjs` (the model, its parts panel and controls, with `scene.mjs` and `parts-list.mjs`),
  `slicing.mjs`, `motion.mjs`, `wires.mjs`, `drawing.mjs` (a machine's pen, with `strip.mjs` and `playback.mjs`),
  `build-page.mjs`, `split.mjs`, `rules-sheet.mjs` and `flat-views.mjs`. The helpers they share (an element made, a
  file saved, a point of the model placed on the page) are written once, in `common.mjs`.
- A machine's pen and playback (`drawing.mjs`) load only for a link that has a machine, as `@rulecad/robots` already
  did.
- The build copies `@rulecad/model-link`, now several modules, into `site/model-link/` (it was `site/model-link.mjs`).

**Upgrading:** nothing changes on the page. If you host the page, copy the whole `site/` folder, as before: it holds a
few more files. No printed size moves.

## 0.4.3: released with every release of the packages it bundles; The model page says why a 3MF can't be made; npm pack --json reads cleanly while the viewer builds its site

### Changed

- The viewer's package.json lists the packages it copies into its site (`bundles`: model-link, printcheck and robots),
  and the release script now releases the viewer whenever one of them is released. Before, a new print check or robots
  release left the viewer's npm package holding an older copy under the same version. Nothing changes in the page; no
  printed size moves.

### Fixed

- Download 3MF now lays the ticked parts out on the bed (each standing on it, centred; parts that overlap as drawn
  side by side), from @rulecad/model-link. When the ticked parts can't fit one bed, the page says so in its status
  line and asks for fewer parts, where before a failure to make a file was silent.
- Upgrading: nothing to do.

- The viewer's build (`scripts/build.mjs`, run by npm before packing) now writes its list of site files to the error
  stream, not the output. Before, `npm pack --json` printed that line ahead of its JSON, so tools that read npm's JSON
  could not read the viewer's. Upgrading: nothing to do; the page and the files shipped are the same. No printed size
  moves.

## 0.4.2: a dropped STL is checked beside the page, so the page keeps answering; the slice panel no longer shows an island over a breakaway support

### Fixed

- Dropping an STL ran the quick print checks on the page itself before the model was shown, so a large or open mesh
  (a downloaded file with holes) froze the tab for seconds, or minutes. All the checks now run beside the page: the
  model opens and turns at once, the list says "checking…" until the quick checks come, then "slicing it" until the
  whole check is in. Build the site with the `@rulecad/printcheck` release whose open-edge test is fast.

For someone upgrading: nothing to do. No printed size moves.

- A part resting on a built-in breakaway support, one support gap above it, was drawn in red as an island when sliced:
  the gap is an empty layer, so nothing was seen under the part. The slice panel now takes the printer's `support_gap`
  (from the link's rules, 0.2 mm when it has none) and holds that layer by what lies the gap below, as the print check
  does. The fix is in the copy of `@rulecad/printcheck` the site is built with: build it with the release that gives
  `islands()` its `support_gap`.

For someone upgrading: nothing to do. No printed size moves.

## 0.4.1: the cut list on a model page names each bar's material where a profile comes in more than one

### Fixed

- Where a frame has one profile in two materials, the cut list now has bars for each, and the page heads each with its
  profile and material, so the two can be told apart.

For someone upgrading: nothing to do. No printed size moves.

## 0.4.0: unused names removed and an ignored failure explained; the model page sets a content policy, and its fallback message is for any visitor; a link the page cannot show says why, instead of leaving an empty page; a link holding fields this page doesn't read opens, and says so; needs Node 22.13 or later, the version the kit is tested on; the build page says "half what the seat takes" for a seat's torque; a machine page's torque chip counts the weight of the parts, as the check does

### Changed

- An option the page passed and never read is gone, and the place that ignores a browser with storage turned off says
  why in a comment. Nothing the page shows changes.

- A link holding a field this page doesn't read (one made by a newer version of cad, say) opens as before, without that field, and says so under Details: "This link holds a field this page doesn't read (…), left out: it may have been made by a newer version of cad." Past the first 20 such fields, the note names the first of the rest and how many more there are. A link that is refused now says which field is wrong, by its path. No printed size moves.

- @rulecad/viewer now states Node 22.13 or later in its `engines`, the same lowest Node as every rulecad package, and
  the tests run on exactly Node 22.13.0 as well as the newest Node 24. Node 20 reached the end of its support on 30
  April 2026, and the kit's packages stated five different lowest versions, some of them too low: on Node 20.6 to 20.9
  `cad` stopped at start-up with "Unexpected token 'with'", and on Node 22.0 to 22.12 every `cad` command that runs a
  design stops, because the sandbox designs run in cannot start there. npm gave no warning at install for either.

Upgrading: on a Node older than 22.13, npm now warns at install that this package needs Node 22.13; install Node 22.13
or later (24 recommended). Nothing else changes, and no printed size moves.

### Fixed

- The page now sets a content policy (a `Content-Security-Policy` in `index.html`): it loads only its own files, pictures it makes itself (`blob:` and `data:`), workers from its own files, and a short link's Gist from `api.github.com` and `gist.githubusercontent.com`; it runs no script or style written into the page, loads no plug-ins and sends no forms. A slip in showing a link's text could otherwise run whatever the link held; now there is a second line of defence. To keep to it, the page's styles moved from `index.html` into `site/view.css`, and its fallback error handler into `site/boot.js`.
- When the page's script fails to load, it said "send this line to Claude", which meant nothing to a visitor. It now says "Reload the page; if it still fails, the link may be damaged."
- A link whose fab file is not a board's zip is refused with a plain message, and no "Download for JLCPCB" button is shown (the check is in `@rulecad/model-link`).
- Upgrading: if you host `site/` yourself, copy the two new files, `view.css` and `boot.js`, with the rest, and serve `.css` files as `text/css`, as web hosts do. No printed size changes.

- A link the page's checks let through but its drawing code could not read (from a newer or older cad, or edited by hand) left the title and buttons over an empty black stage, with nothing to report. The page now shows a message instead: "This page couldn't show the model in this link …", saying the link may come from another version of cad and where to report it, with the error to quote.
- Each part of the build page is made on its own: a part whose data the page can't read says so in its place, and the other parts still show.
- Dropping an STL file too big for a link onto the page still shows and checks the model; the copy-link button is hidden and the findings say why no link could be made.
- Upgrading: nothing to do. No printed size changes.

- A step on the build page said a screw was tightened "at most (what the seat takes)", where `cad` now tightens it to
  half what the seat under its head takes, as it does under a load. It now says "at most (half what the seat takes)",
  as `cad order` does.

Upgrading: nothing to do. No printed size moves.

- The torque chip on a machine's page added up only the loads the assembly declared, while `cad check`'s
  `motor.torque` now also counts the weight of every part the motor moves (issue #366). The chip now reads the same
  masses the check does (the parts as drawn, the bought parts, the declared masses and the payload, which the link
  carries in `task.loads`), and a declared torque or force adds the way that makes the load worse, as in the check.
  A link made by an older `cad` carries only its declared loads, so its chip still leaves the parts' weight out. No
  printed size moves.

## 0.3.14: the build page says when a screw's torque is held to half what its thread strips at

### Fixed

- A step on the build page said "at most (what the seat takes)" for a torque that `cad` now holds to half what a printed thread is estimated to strip at. Where the thread sets it (`tighten.thread`), it now says "at most (half what the thread strips at)", as `cad order` does. Nothing else changes, and no printed size moves.

## 0.3.13: parts in hand on the build page

### Changed

- A build page's bought part in hand (`"have": true` in the assembly) says so: `nema17 (17HS4401), in hand`.

## 0.3.12: a frame's sheets (Frames 3)

### Added

- A link's cut-and-drill sheets (`Beams: A`, `Beams: B` ..) open in a Beams tab, as a board's views do, and a beam
  picked in the model (labelled by its mark, `mark A: ...`) offers its own sheet with a `Sheet A ›` button.

## 0.3.11: a frame's build

### Added

- The build page's "Building the frame" section: each numbered step is a button that shows the model at that step.

