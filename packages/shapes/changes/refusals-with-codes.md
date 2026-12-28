---
title: every refusal carries a code, the field and the value
bump: minor
---

### Added

- **Every refusal carries a code.** What a helper refuses now carries a `code`, the `field` refused and the value it
  `got`. `shapes.input` is one thing given wrong: a size missing, below 0 or not a number, or a name that is not one.
  `shapes.fit` is sound sizes that do not go together. `engine.gap` and `engine.missing` carry a field and a value too.
  The words are the same (#1002).

### Changed

- A helper handed nothing where it reads an object (`slab()`, `shaftBore(5, null)`) refuses it by name with
  `shapes.input`. It stopped with a JavaScript error, such as "Cannot destructure property 'width' of 'undefined'".
  `cut`, `fromOutlines`, `optimisedOutline` and `optimisedSolid` say what they take in the same way.
- `fromOutlines` refuses a text. It drew a shape of its letters, which was no shape at all.
- The type declarations of `rectOutline`, `slab`, `shell`, `lid`, `vents`, `countersinkCut`, `teardropHole`,
  `nutPocketCut`, `crushRibs` and `wallOpening` say a size is a number. They said `any`, and asked for options that may
  be left out.

Upgrading: nothing to do. If your code tells one of these errors by its words, use its `code`.

### Printed sizes that moved

- None.
