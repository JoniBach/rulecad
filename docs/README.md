# docs

**Looking for help with rulecad?** Read the documentation site,
[jonibach.github.io/rulecad/docs](https://jonibach.github.io/rulecad/docs/): a page for each package, with a
demonstration, and the guides. The guides are also here, in [`guides/`](guides/), one Markdown file each.

The rest of this page is for people working on the site. This folder holds its builder and the guides, and the fixings
and frames specification, [`fixings-and-frames.md`](fixings-and-frames.md). The project's working papers (reviews,
triage and plans) are in [`internal/`](internal/).

## The site builder

The libraries' documentation site is published beside the model page at https://jonibach.github.io/rulecad/docs/.

- `build.mjs` makes it: a page for each package (what it's for, how to install it, a demonstration, and its README as
  the reference) and an index. The packages that run in a browser are demonstrated live with their own code (copied
  into the site with JSCAD's browser build, joined by an import map); the rest are shown with real output made at
  build time: boards from @rulecad/pcb, a project from create-rulecad, and `cad check`, `cad rules`, `cad preview`
  and `cad link` on it.
- It publishes `importmap.json` beside the pages: the import map for everyone else's pages, every small package on
  jsDelivr at the version in the repository, made from the packages' exports by `scripts/import-map.mjs` (which makes
  the site's own map too). The guide [Use it in a browser](guides/browser.md) points readers at it, and
  `test/cdn.browser.mjs` loads every package through it.
- It makes a reference page for each package too, `reference/<package>/`, and a list of them at `reference/`: every
  name each of its entries exports, with its signature and the first sentence of its JSDoc, read from the modules by
  `scripts/reference.mjs` with the TypeScript compiler, as `npm run types` makes the declarations.
  `test/exports-documented.test.mjs` fails for an export that its README does not name and its JSDoc gives no
  sentence: give it a JSDoc block that opens on what it is.
- `md.mjs` turns the READMEs into HTML (no dependency). Every heading gets an anchor as GitHub makes it (lower case,
  spaces to hyphens, symbols dropped, `-1` and `-2` for repeats), so a `#link` works on GitHub and here alike, and a
  page with three headings or more opens on a contents list. An anchor is only a-z, 0-9 and hyphens, and never one of
  the ids a page's demonstration uses: a README heading that would need another anchor here than on GitHub stops the
  build, saying which, so give it other words.
- The cad, fixings, frames and flexures READMEs open on a contents list of their own, for GitHub and npm, between
  `<!-- contents -->` and `<!-- /contents -->`: `node scripts/contents.mjs` writes it, `test/readme-contents.test.mjs`
  fails when it is out of date, and the site leaves it out (its pages make their own).
- `guides/` holds guides that stand on their own, one Markdown file each, built into a page of their own and listed on the
  index (`machines.md`: the arm from task to drawing, in commands, and a machine on a frame; `building-frames.md`: a profile from
  its spec sheet to a checked box, built square; `pilot-insert-nut.md`: choosing what a screw grips at its far end; `your-printer.md`: a printer's rule set, picked or
  drafted, then measured with the coupons; `your-own-part.md`: a part of your own from an empty workspace to a checked
  fit and a 3MF, replayed by `packages/cad/test/own-part-guide.test.mjs`; `finding-codes.md`: every finding code with its meaning and fix, written by
  `node scripts/codes.mjs --write` from each package's `codes.mjs`, never by hand). A guide
  is never named as a library, nor `reference`: its page would replace that page.
- A package's `docs/` folder holds its topic pages (cad's reference is split into them: fits, fasten, frames, guides,
  how designs run and more). Each is built into a page of its own under the package's, `<package>/<topic>/`, and a
  link between them, or to the package's README, goes to its page on the site.
- `src/` holds the style, the 3D stage the demos share, and one demo module per package.
- `gallery/` holds the pictures of the kit's own designs that `node scripts/gallery.mjs` makes with `cad preview`, and
  `guides/gallery.md`, the page that shows them, which the script writes too. The front pages (the root README, cad's
  README, TUTORIAL.md and EXAMPLES.md) show some of them. Every page names a picture by its address on
  raw.githubusercontent.com, so GitHub, npm and this site all show it; the site copies it beside the page.
  `photos/` is for photographs of printed parts, named the same way. `test/pictures.test.mjs` fails for a picture
  that is not there, a front page with none, or a gallery page the script would write otherwise.

```sh
npm run docs                               # builds the model page and the docs into docs/_site
npx serve docs/_site                       # then open /docs/
node --test test/docs.browser.mjs          # every page in headless Chrome: no script errors, every demo draws
```

The pages workflow builds and deploys it from main whenever a package or the docs change.
