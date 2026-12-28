// Packages installed with cad or pcb whose licence is not on the allow-list of test/notices.test.mjs, by name, with
// the licence they are known to have and why they are accepted. A package whose licence changes from the one given
// here fails that test again, to be looked at afresh; and test/pcb-leftovers.test.mjs fails on an entry for a package
// package-lock.json no longer holds (issue #885: six stayed on after pcb stopped installing the libraries that had
// brought them).

/** @type {{ name: string | RegExp, licence: string | RegExp, why: string }[]} */
export const EXCEPTIONS = [
  {
    name: '@tscircuit/copper-pour-solver',
    licence: '(none)',
    why: "one of pcb's own dependencies: published with no licence, though its repository (github.com/tscircuit/copper-pour-solver) is MIT; the owner is asking upstream to add it",
  },
  ...['stack-svgs', 'graphics-debug', '@tscircuit/mm', '@tscircuit/schematic-match-adapt'].map((name) => ({
    name,
    licence: '(none)',
    why: 'a tscircuit package published with no licence; its repository on GitHub is MIT (checked 2026-11-29)',
  })),
  {
    name: '@tscircuit/infgrid-ijump-astar',
    licence: '(none)',
    why: "brought in by tscircuit's core, published with no licence and no repository named; pcb's code does not import it",
  },
  {
    name: /^@img\/sharp-(libvips-|win32-|wasm32)/,
    licence: /LGPL-3\.0-or-later/,
    why: "sharp's own copy of the libvips image library, loaded as a separate library and not changed (LGPL allows that); installed for image comparison and texture reading",
  },
  { name: 'robust-predicates', licence: 'Unlicense', why: 'given to the public domain, as CC0 is' },
];
