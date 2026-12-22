# docs

The libraries' documentation site, published beside the model page at https://jonibach.github.io/rulecad/docs/.

- `build.mjs` makes it: a page for each package (what it's for, how to install it, a demonstration, and its README as
  the reference) and an index. The packages that run in a browser are demonstrated live with their own code (copied
  into the site with JSCAD's browser build, joined by an import map); the rest are shown with real output made at
  build time: boards from @rulecad/pcb, a project from create-rulecad, and `cad check`, `cad rules`, `cad preview`
  and `cad link` on it.
- `md.mjs` turns the READMEs into HTML (no dependency).
- `guides/` holds guides that stand on their own, one Markdown file each, built into a page of their own and listed on the
  index (`machines.md`: the arm from task to drawing, in commands, and a machine on a frame; `building-frames.md`: a profile from
  its spec sheet to a checked box, built square; `pilot-insert-nut.md`: choosing what a screw grips at its far end; `your-printer.md`: a printer's rule set, picked or
  drafted, then measured with the coupons; `finding-codes.md`: every finding code with its meaning and fix, written by
  `node scripts/codes.mjs --write` from each package's `codes.mjs`, never by hand). A guide
  is never named as a library: its page would replace the library's.
- `src/` holds the style, the 3D stage the demos share, and one demo module per package.

```sh
npm run docs                               # builds the model page and the docs into docs/_site
npx serve docs/_site                       # then open /docs/
node --test test/docs.browser.mjs          # every page in headless Chrome: no script errors, every demo draws
```

The pages workflow builds and deploys it from main whenever a package or the docs change.
