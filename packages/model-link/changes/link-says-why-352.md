---
title: decode() refuses links with a broken rules card, build page or overlong text, and encode() checks a model as decode() does
bump: patch
---
### Fixed

- `decode()` let through a link whose rules card was not a list of lines (`rules: 'abc'`, or `rules: [5, { a: 1 }]`), whose build page was data of the wrong shape (a bought row with no `items`, say), or whose text outside the six named fields was any length (a 1 MB name in the motion, a 3 MB cell of the rules sheet, a 5 MB view name). The model page then stopped half drawn. Such a link is now refused with a plain message: "broken rules card: each of its lines must be a name, a value and (if it has one) a unit", "broken build page: its part "What to buy" is not in the form the page reads …", or "a piece of text in the link's motion is 1000000 characters long, more than a link may hold (…)".
- A placed-shapes link (`shapes` and `place`) has each place row checked (which shape, its 12 numbers, perhaps a name) before the rows are counted, so a row that is not a list is refused as "broken placement" rather than failing inside the count.
- `encode()` now makes the same checks as `decode()` and throws an error saying what is wrong, so a tool refuses a bad link when it makes it.
- Upgrading: every link rulecad makes still opens and still encodes. Code that calls `encode()` on a model `decode()` would refuse now gets an error, where before it got a link that would not open. No printed size changes.
