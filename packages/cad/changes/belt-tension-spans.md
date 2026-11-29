---
title: belt spans shared by their lengths
bump: patch
---
### Fixed

- `belt.tension` shared the carriage's push half and half between the belt's two spans, which holds only with the
  carriage in the middle. The motor holds the pulley, so each span is as stiff as one over its length and the short
  one takes the most: near the travel's start, by the motor, span a takes about 90% of the push. The check now walks
  the travel for the worst place and fails a belt whose slack span falls below its least static tension there,
  saying where the carriage is, which span it is, both lengths and its share. Its findings carry `values.at` (the
  carriage's middle, mm along the beam), `span`, `a`, `b` and `share` beside `slack` and `tight`.
- What changes when you upgrade: every belt's slack and tight figures move apart (the bench's X axis from 24.2 to
  25.8 N to 23.46 to 26.54 N), and a fast or heavy belt axis near its limit now fails and asks for more tension or
  less acceleration. No printed size moves.
