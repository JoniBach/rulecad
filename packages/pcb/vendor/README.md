# Code copied into @rulecad/pcb as it was published

## circuit-json-to-gerber

The Gerber and drill (Excellon) writer that `fabFiles` in `files.mjs` uses, by tscircuit
(https://github.com/tscircuit/circuit-json-to-gerber), under the MIT licence in
[circuit-json-to-gerber/LICENSE](circuit-json-to-gerber/LICENSE).

It is copied here rather than installed because its package names the whole of tscircuit as a required peer (`tscircuit:
'*'`), although its code never loads it: installing it brought 300 more packages and about 800 MB, React among them.
The copy is the published package's own files, unchanged, from:

- package: `circuit-json-to-gerber` version `0.0.113`
- tarball: https://registry.npmjs.org/circuit-json-to-gerber/-/circuit-json-to-gerber-0.0.113.tgz
- integrity (as npm records it):
  `sha512-RBXu61Yz/wbZo+kmp3jVjWkkjYenD1K2Gv9UzSwpnNyzzSIE2zd9QVS0xnkBaM30eQ8yNXMST14siS38kY0LqQ==`

| file here | file in the tarball | SHA-256 |
|---|---|---|
| `circuit-json-to-gerber/LICENSE` | `package/LICENSE` | `a5f5fb24026081322e48c6de970de4300dbc516fcddf02468d74b3978909f156` |
| `circuit-json-to-gerber/dist/index.js` | `package/dist/index.js` | `8762167672469f2dbc3b6f2184f74f4e3848670292eefa0569541947d19fe4db` |
| `circuit-json-to-gerber/dist/chunk-QMCYEX4Y.js` | `package/dist/chunk-QMCYEX4Y.js` | `28f33321832e0bf9fc81e91e9854072dbdc307902c22a25efc79634c584dbf01` |

Left out: its command-line tool (`dist/cli.*`), its type declarations, its source maps and its README, none of which
`fabFiles` uses. `packages/pcb/test/vendored-gerber.test.mjs` holds the files to these hashes.

What the writer imports is in pcb's own `dependencies`, at the ranges its package asked for:
`@tscircuit/alphabet` `^0.0.25` (the letters of silkscreen text: 0.0.27 draws `i` and `l` differently, so this range
keeps the Gerbers as they were), `fast-json-stable-stringify` `^2.1.0`, `polygon-clipping` `^0.15.7`,
`transformation-matrix` `^3.0.0`, and two it used without naming, `@tscircuit/math-utils` and `zod` (`3`, as
`circuit-json` asks).

To move to a newer version: download its tarball (`npm pack circuit-json-to-gerber@<version>`), check its integrity
against `npm view circuit-json-to-gerber@<version> dist.integrity`, copy the same files over these (the chunk's name
changes with each build), update this page and the test's hashes, check its imports against pcb's dependencies, and
compare every board's Gerbers and drill files before and after: any difference is a change to what a fab makes and
needs a change note saying so.
