---
title: refuse is now refusal
bump: minor
---

### Changed

- `refuse(code, text)` is now `refusal`: it gives the Error back for you to throw (`throw refusal(code, text)`), where
  @rulecad/fea's `refuse` throws it itself (#490). One name now means one thing across the kit.

Upgrading: `refuse` still works for one more release and is the same function; move to `refusal`. No result changes.
