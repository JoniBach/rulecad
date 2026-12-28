---
title: every refusal carries a code, the field and the value
bump: minor
---

### Added

- **Every refusal carries a code.** What a helper refuses now carries a `code`, the `field` refused and the value it
  `got`. `shapes.input` is one thing given wrong: a size missing, below 0 or not a number, or a name that is not one.
  `shapes.fit` is sound sizes that do not go together. `engine.gap` carries a field and a value too. The words are
  the same (#1002).

### Changed

- A helper handed nothing where it reads an object (`slab()`, `shaftBore(5, null)`) refuses it by name with
  `shapes.input`. It stopped with a JavaScript error, such as "Cannot destructure property 'width' of 'undefined'".
  `cut`, `fromOutlines`, `optimisedOutline` and `optimisedSolid` say what they take in the same way.
- An option JSCAD could not draw with is refused by its name: `at`, `segments`, `crushRibs`' points and directions,
  `nutTrapCut`'s `fit`, `depth` and `flange_thickness`, and a `text` of infinite height or stroke. Each stopped with
  JSCAD's own error, which carried no code. The words stay JSCAD's for `at` and `segments`.
- Slopes that leave no face on a `slab`, `shell` or `lid` are refused as `shapes.fit`, by the slope's name. The message
  was `rectOutline`'s, about a size nobody gave.
- Some wrong inputs that were drawn are refused: `beltComb`'s `at` that is no list, `rectOutline`'s sizes as texts
  (with a bevel), `crushRibs`' points as texts, and `nutTrapCut`'s `fit`, `depth` or `flange_thickness` as a text or
  (the last two) below 0.
- Where a message said "got null" for NaN or Infinity (`gabled`, `crushRibs`, `anchor`), it says which it got.
- `fromOutlines` refuses a text. It drew a shape of its letters, which was no shape at all.
- The type declarations of `rectOutline`, `slab`, `shell`, `lid`, `vents`, `countersinkCut`, `teardropHole`,
  `nutPocketCut`, `crushRibs` and `wallOpening` say a size is a number. They said `any`, and asked for options that may
  be left out.

Upgrading: nothing to do. If your code tells one of these errors by its words, use its `code`.

### Printed sizes that moved

- None.
