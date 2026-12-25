---
title: the buckled switch's default frame is deep enough to pass its own check
bump: minor
---
### Changed

- `buckledSwitch`, `buckledSwitchModel`, `balancedStrip` and `balancedStripModel`: the frame's bar under the strip
  (`base`) is 12 mm deep unless you give one, where it was 10 (#863). The switch the README shows, called with its
  defaults, warned of its own frame (`switch.frame`): the 10 mm bar gave 0.120 mm of the 0.4 mm squeeze, over the
  quarter the check allows. The 12 mm bar gives 0.082 mm, about a fifth, so a first switch no longer warns. The check
  itself is unchanged: a switch given `base: 10` still warns as before.

### Printed sizes that moved

- A buckled switch or a balanced strip cell drawn without a `base` prints its frame 2 mm deeper, and a few tenths of a
  gram heavier (the README's switch: 10.6 g, from 9.6 g). The strip, its pockets and its knob are as they were. The
  stiffer frame squeezes the strip a little harder, so the same strip bows further and takes more to switch, and its
  strain is higher: the README's switch bows 2.19 mm (from 2.03), switches at 7.00 N (from 5.70) and sees 1.62% (from
  1.39%). A design whose strain was close to its material's limit can newly warn or fail `flexure.strain`.

Upgrading: to keep the frame you printed before, give `base: 10`. A design that already gives a `base` is untouched.
