---
title: Solids typed with their models
bump: patch
---

### Fixed

- The functions that draw a fixing (`hole`, `screw`, `washer`, the seats, pins, threads and snaps) were declared to
  give a bare `object`, so `hole('M4', …).model` was refused in a strict TypeScript project. Each now gives a `Solid`
  (a JSCAD geom3), with its `model` beside it where it has one: `hole`'s is a `Hole`. The README shows it in
  TypeScript.

Upgrading: nothing to do in JavaScript. No shape or figure changes, and no printed size moves.
