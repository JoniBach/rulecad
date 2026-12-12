# Changelog: @rulecad/viewer

What changed in each release, for someone upgrading a workspace.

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

