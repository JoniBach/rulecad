---
title: cad leaves files it did not make alone, holds project.json to its schema, and sees every reader of a variable
bump: minor
---

### Changed

- **`cad check` fails a `project.json` that does not match its schema.** It read the filaments alone, so a misspelt
  `"materal"` or `"printr"` was passed over, and every part was judged for the default plastic or printer. What newly
  fails, in the check of any object or assembly of the project: a key the schema does not list, a value of the wrong
  kind (`"objects"` as text), a `version` that is no version, a file with no `name`, and an object listed
  under a name `cad new` refuses (`nestedCase`: it takes lower case, digits and hyphens). `cad release` and `cad kit`,
  which need a passing check, are refused with it, and so is the check of an old release that holds such a file
  (#999).
- **`cad remove <project>/<object> <variable>` refuses a variable the code reads in more ways than `v.<name>`.** It now
  sees one read in a file the design imports, one unpacked into a name of its own (`const { h } = v`, `main ({ h })`),
  and one another object reads from a copy (`{ ...v.pip }`). Removing that last kind could change the other part's shape
  with every check passing. The refusal names each file and line, with `--dry-run` too. It also refuses where the code
  hands its values on past what cad can follow, and says which line (#1000).
- `cad remove` no longer refuses for a `v.<name>` that is only in a comment or a text, or where `v` is another
  function's own name.

Upgrading: where `cad check` newly fails your `project.json`, correct the key it names. Move a note of your own to
`"description"`, or to a file beside it. To put an object's name right, rename its folder, its entry in
`project.json`, and the `"object"` that names it in each assembly. Nothing else has to change.

### Fixed

- **`cad plates` and `cad kit` never write over an assembly they did not make.** An assembly of your own, or another
  assembly's plate, with the next plate's name was replaced with nothing said. The plate now takes the next free number
  (#998).
- A plate you copied or renamed to a name of your own is yours: `cad plates` no longer writes over it or removes it
  when a part changes, nor counts it as a plate.
- After a change of the project's material, `cad plates` and `cad kit` wrote a plate and then removed it, and stopped on
  the missing file. The plate is there now.
- `cad plates` no longer stops with a JavaScript error on a plate that has an item added by hand.

### Printed sizes that moved

- None.
