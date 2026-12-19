---
title: each type of motor's torque curve is one table entry
bump: minor
---

### Added

- `MOTOR_TYPES` (stepper, dc, servo, brushless) and `TORQUE_CURVES`, each type's torque at a speed, as `performance()`
  reads it.

### Fixed

- `performance()` read a motor of a type it had no curve for as a brushless motor, and refused it for having no kv.
  It now says the type has no torque curve and lists the types there are.

**Upgrading:** nothing to do. Every kit motor's torque, limit and working are the same.
