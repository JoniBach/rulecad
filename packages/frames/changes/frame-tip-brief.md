---
title: frame.tip warns on a brief push
bump: minor
---
### Changed

- `frame.tip` tells a push that lasts a moment from the loads that last (issue #646). A frame that tips only while a
  joint's load marked `brief: true` acts (a belt's push, or a motor's reaction, while it accelerates) now gets a
  warning where it got a failure: such a push may only rock it on its feet. The warning names each brief push that
  turns it over (`refs.brief`) and says what holds the frame once the push is over (`values.lastingHold` in N·mm, or
  under the side push `values.lastingTips` in N, with how many times the side push each is). The `frame.tip` code now
  lists `warn` among its levels.
- `frame.rack` says both pushes beside its sway: `values.tips` while a brief push acts, and a new `values.lastingTips`
  under the loads that last, given only where a brief push brings the figure down. Its `values.tips` can be lower than
  before, down to 0, where a brief push steadied the frame against another push in every case solved.
- A frame the loads that last tip still fails, as before. Where a case also has a brief push, the failure's figures
  are those without it, and the case is named with "its brief pushes left out".
- **A design can newly fail.** The loads that last are now read by themselves too. A frame they tip once a brief push
  is over fails, even where that brief push steadied it in every case solved, which used to pass. That is why this
  is a minor.
- **A design can newly be warned.** One brief push is not counted on to steady the frame against another, as nothing
  says they act at one time. A frame that one brief push tips and another steadied in every case solved, which used
  to pass in silence, now gets the warning, on the first by itself. A warning does not fail a design.
- A motor stalled against its stop pushes on the stop and back on its own mount, equal and opposite, so it tips
  nothing: its case is read on its weights, as before.
- The model `structuralModel` gives has `briefPushes(case)`: each brief push of a load case by itself, as
  `{ on, load }`. `tipOf` gives `rocks` (the cases only a brief push tips) beside `falls`, each case's readings edge by
  edge (`over`), and for each way `last` (the least push under the loads that last) and `briefly`. `pushes[].tips` is
  now the least push in any reading, so it can be lower than before where a brief push steadied the frame against
  another push. `tipsWay` gives `lastingTips`.

Upgrading: a frame standing free that stood only because a brief push steadied it against a load that lasts may now
fail `frame.tip`, and one that a second brief push steadied may now be warned. Widen its base, carry the weight lower,
or bolt it down and say so with its `supports`. A frame with no `brief` load gives every finding as before. No printed
size moves.
