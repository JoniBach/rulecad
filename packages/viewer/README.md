# @rulecad/viewer

A model page you can host anywhere, as plain static files: no server code, no build, no accounts. Try it at
[jonibach.github.io/rulecad](https://jonibach.github.io/rulecad/): drop an STL on it.

- **Open a model link** (`#m=…`, made by `cad link` or `@rulecad/model-link`): the model turns slowly, and you can
  drag to turn it yourself. A parts panel shows, hides and restyles each part and ticks the ones a download holds.
  Downloads are STL, or 3MF in Bambu Studio's layout with each part on its filament slot. A circuit board's link also
  carries its fab zip (Gerbers, drill files, parts list, placement): a **Download for JLCPCB** button saves it as it is.
- **On a phone:** the model and an info pane share the screen, with the model on top in portrait and on the left in
  landscape, so nothing covers it. The Parts button swaps the parts panel into the pane, and the rules sheet opens
  there too. Drag the grip between the two to change how the screen is shared (it's remembered), or double tap it
  to go back to half and half.
- **Things that move:** a link with joints (a `cad` assembly with joints and poses) gets a Motion panel. It has a
  slider for each joint, a button for each pose, and, when you let a slider go, a quick look for parts pushed into
  each other.
- **Machines:** a link for an assembly with a `task` (a pen, a sheet) adds, in the Motion panel:
  - **Draw with the pen:** the sheet and the region the arm reaches are drawn on the model (worked out off the page's thread). Drag on the sheet and the joints follow, by inverse kinematics in the page with `@rulecad/robots`; out of reach, the pen stops and says why.
  - **Playback:** a step file from `cad plot`, carried in the link, or dropped on the page, or chosen with the button, plays on the model with Play, a scrubber and a speed. The drawn line appears on the sheet in its predicted-error colour: green well inside the task's accuracy, red past it.
  - **The margins strip** over the model, for the pose on show: torque, reach, accuracy and heat, coloured by margin (red under, amber close). Torque and accuracy are worked out at each pose from what the link carries; heat is the same in every pose.
  - **Build:** a button that opens the rest of the project beside the model, or under it on a phone: the shopping list, the beams' cut list (each mark, the bars to buy and the cuts on each) with each beam's cut-and-drill sheet named, the plates, the wiring sheet, the assembly steps (each shown on the model) and the machine's settings. Nothing in it runs; it's the link's data, shown as text.
  Wires are drawn faint along their routes and move with their joints.
- **Frames:** a link for an assembly of beams lists each beam by its mark in the parts panel (`mark A: profile-2020-misumi-hfs5 x 300 mm`, with a count where several beams are the same), and carries each mark's cut-and-drill sheet, to scale, in a **Beams** tab over the model, one view a mark. Pick a beam in the model or the list and a **Sheet A ›** button opens its own sheet; drag to pan it, wheel or pinch to zoom, double-click to fit.
- **Sliced as the printer builds it:** the Slice panel has a layer slider. Everything above the layer is cut away and
  its outline drawn, so you can step up through the part from the bed. Off the page's thread, every layer is checked
  against the one below (`islands()` in `@rulecad/printcheck`). An island, a region with nothing under it that the
  printer would lay on air, shows in red over the model, with a button that jumps the slider to it. The layer height,
  overhang limit and line width come from the link's rules when it has them, and otherwise 0.2 mm, 45° and 0.42 mm.
- **Or drop an STL file on it**: the page draws it, checks it for printing (bed, flat base, overhangs, bridges,
  closed solid; `@rulecad/printcheck`), and turns the address into a link that holds the model, ready to share. The
  checks run beside the page, not in it, so a large or open mesh leaves the model turning and the page answering: the
  list says "checking…" until the quick checks come, then "slicing it" until the whole check is in. A file up to
  2,000,000 triangles (100 MB as a binary STL) is shown and checked; a file the page can't read is said in the drop box, which takes another.
- **How long a link can be:** a link holds the whole model, about 6 characters a triangle. Chat apps and email cut
  links over about 8,000 characters short, so the dropped file's list gives its link's length and warns past that,
  and so does Copy link: send the STL itself instead, or a short link. Browsers open links only up to about 2 million
  characters (Chrome opened 2.03 million and failed on 3 million), near 300,000 triangles: past that, and past a
  link's 400,000 triangles or 200,000 corners, the page makes no link and says so, and the model can still be viewed,
  checked and downloaded. A short link (`cad link --short`, `#s=<id>`) keeps the model in a GitHub Gist, so its length
  doesn't matter: it holds up to 400,000 triangles.
- **How fine a download is:** a link holds a model's corners on one grid, about a five-thousandth of the whole model's
  size. When that grid is coarser than 0.01 mm (a model 500 mm across or more), the page says how coarse under the
  download buttons: a small part of a big frame is finer from a link of its own.
- **Downloads are made beside the page:** an STL or 3MF is made in a worker, as the slicing is, so on a large model
  the page says "Making STL…" and goes on turning and answering until the file is saved.
- **Nothing is uploaded.** The model lives in the link's `#fragment`, which browsers never send to the web host, so a
  public page can open private designs. Links are read as data, never run as code. (Short links, `#s=<id>`, fetch
  their data from a GitHub Gist.) The page sets a content policy (a `Content-Security-Policy` in `index.html`): it
  loads only its own files, pictures it makes itself, and a short link's Gist from `api.github.com` and
  `gist.githubusercontent.com`, and runs no script or style written into the page, so a slip in showing a link's text
  can run nothing. Serve `view.css` as `text/css`, as any web host does.

## By keyboard and screen reader

Everything on the page can be reached with Tab, and used without a mouse:

- **The parts panel:** each part's row is a button; Enter or Space picks the part (its size shows on the status line)
  or opens a kind of part to its copies. Each row's download tick, show toggle (the dot) and style button come after
  it, named for the part: Space ticks or unticks, Enter shows or hides, and a screen reader says whether the part is
  shown. The keyboard stays where it was as the list redraws.
- **The model:** Tab to it, then the left and right arrows turn it, up and down tilt it, and plus and minus zoom in
  and out. Reset view in the panel puts it back as it opened.
- **On a phone:** the grip between the model and the info pane is reached by Tab too: the arrow keys move it, Home and
  End take it to either end, and Enter puts it back half and half.

The muted text is `#8a8a8a` on black, 6.1 to 1; every text colour in `site/view.css` is at least 4.5 to 1
(`test/a11y.test.mjs` checks them).

## Host your own

The page is the `site/` folder. Copy it anywhere that serves files:

```sh
npm pack @rulecad/viewer && tar xzf rulecad-viewer-*.tgz   # package/site/ is the page
```

- **GitHub Pages:** put the files of `site/` in a repository and turn on Pages (Settings → Pages → deploy from
  branch). `site/` already has the `.nojekyll` file that makes Pages serve the files as they are.
- **Anything else:** Netlify, Cloudflare Pages, a Raspberry Pi running `python3 -m http.server`. It needs no headers
  or rewrites, just a `.mjs` file served as JavaScript.
- Then point `cad` at it: `"viewUrl": "https://you.github.io/models/"` in your `cad.config.json`.
- With no link, the page welcomes the visitor: what rulecad is, links to its docs and its source, and the drop zone.
  It also offers up to three models to open, from `site/examples.json`: a list of `{ "title": "A soap tray", "hash":
  "#m=…" }`, each hash a long link's fragment (what follows the page's address in a link `cad link --long` prints).
  The package's own list is empty; the rulecad site's is made from the kit's designs when the site is built
  (`docs/build.mjs`). A hash of any other form is left out.

## Working on it

`site/view.mjs` opens the page, `site/index.html` is its layout (and its content policy) and `site/view.css` its
styles; `site/boot.js` says so when the page's script fails to load, or fails before the page is up (`view.mjs` marks
the page `data-ready` once it has started and drawn a frame; until then any error the script reports is put on the
status line, whatever is drawn by then). Each part of the page is a module of its own in
`site/`: `project.mjs` (the model, its parts panel and controls, with `scene.mjs` and `parts-list.mjs`), `slicing.mjs`,
`motion.mjs`, `wires.mjs`, `drawing.mjs` (a machine's pen, with `strip.mjs` and `playback.mjs`, loaded only for a link
that has one), `build-page.mjs`, `split.mjs`, `rules-sheet.mjs` and `flat-views.mjs`, sharing the helpers in
`common.mjs`. The page's workers are `@rulecad/printcheck`'s own Web Worker entry (a dropped STL's print check, in `site/printcheck/`),
`slice.mjs`, `reach.mjs` and `make-file.mjs` (a download's STL or 3MF). `node scripts/build.mjs` copies the link format
(into `site/model-link/`), the print check and its worker entry (built there as printcheck's prepack builds it) and
`@rulecad/robots` (into `site/robots/`) in beside them (`--three` rebuilds the trimmed three.js after a name is added to
its list). `node --test test/viewer.browser.mjs` from the repository root drops an STL into the page in headless Chrome
and saves screenshots, and walks the page with Tab; `node --test test/viewer-faults.browser.mjs` breaks the page on
purpose (a frame that throws, a file the host lacks) and reads what it says. `node --test
packages/viewer/test/a11y.test.mjs` checks the text colours and the parts list's buttons and names without a browser,
and `packages/viewer/test/build-sections.test.mjs` holds what the build page takes apart of a link to what
`@rulecad/model-link` checks a link for (`BUILD_SECTIONS` in its `fields-machine.mjs`): change the two together.

three.js (MIT, `site/three.LICENSE`) draws the model.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
