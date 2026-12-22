---
title: The page reads what a joint does from model-link's table of joint types
bump: patch
---

### Changed

- The page's joint sliders (degrees or mm, a ball's x, y and z) and its motor strip (a slide's weight along it) read
  each joint's type from `@rulecad/model-link`'s `JOINTS` table through `jointType`, not by the type's name (#474).

Upgrading: nothing to do. Every link opens and moves as before.
