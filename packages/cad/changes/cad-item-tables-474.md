---
title: Joint types and item kinds each come from one table
bump: patch
---

### Changed

- What a joint does (whether it moves, turns or slides, its unit, its transform) is read from `@rulecad/model-link`'s
  `JOINTS` table, not from the name of its type in each check; the kinds of item an assembly holds, how each is built
  and the fields each carries on are one table, `lib/items.mjs`; and the joint fields a link carries are one table that
  `motionData` copies from (#474). Gears on revolutes, motors on revolutes and seats on turning joints are checked as
  before. An assembly file's joint types are read from the same table, so the schema and the checks agree.

Upgrading: nothing to do. `cad check` and model links give the same findings and links as before. No printed size
moves.
