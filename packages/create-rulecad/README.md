# create-rulecad

```sh
npm create rulecad my-designs
cd my-designs
npx cad check home/soap-tray
```

Makes a [rulecad](https://github.com/JoniBach/rulecad) workspace with two designs to start from, every measurement a
variable that names its rule: a soap tray with ribs and drain slots, and a box with its lid screwed on. The box's
assembly (`npx cad check home/lidded-box`) says how the parts screw together with a `fasten`: the holes are drawn from
`v.fixings` by the thread's name, so no screw size is typed anywhere, and the check chooses each screw's length and
lists the screws (`npx cad list home/lidded-box`: 4 × M3x8 cap). `--no-install` makes the files without
running `npm install`. It asks how you'll share models: short links keep each shared model in a secret GitHub Gist
(needs the `gh` command, signed in); long links carry the model and upload nothing. `--share gist` or `--share long`
answers in advance (without either, and with no one to ask, links stay long).

## A machine to start from

The options go after `--`: npm keeps an option given before it for itself, so a command with its options before `--`
stops and says to put `--` in. A misspelt option, a stray word or a value it can't make is refused before anything is
written, so the same command, put right, runs again in the same folder. A folder holding only `.git` (a cloned empty
repository) is taken as empty.

```sh
npm create rulecad my-arm -- --machine arm --sheet a5 --accuracy 0.3
cd my-arm
npx cad check arm/base
npx cad check arm/arm
npx cad plot arm/arm projects/arm/drawings/test.svg
```

Check one part first (`npx cad check arm/base`, or `leg/thigh` for the leg): it takes seconds. The first check of the
whole machine builds every part and checks each pair that touches, which takes a minute or more, with a line on the
terminal saying what it is doing; what it works out is kept in the workspace's `.cache`, so the checks after it take
seconds.

`--machine arm` also makes a two-link arm that draws: sized for a landscape A5 or A4 sheet (`--sheet`, default A5; an A6 sheet
fits inside the A5 arm's reach, as an A6 arm's 80 mm forearm is too short to carry its pen holder) and an
accuracy at the pen (`--accuracy` in mm, default 0.3), with its task, bought items, wires, plates, a test drawing fitted to the
sheet, and the streamer for an Uno. `--machine leg` makes a leg on a test stand, for a robot of `--robot` kg (default 1.5; at most 4.2, the quadruped its stand is checked for), with the same streamer and sender. In a
terminal with neither given it asks; given a flag, or with no terminal, it uses the defaults without asking. The arm and the leg
are explained part by part in EXAMPLES chapters 12 and 14, and [the machines guide](https://jonibach.github.io/rulecad/docs/machines/)
walks the arm from task to drawing. Both turn every joint on the same planetary gearbox: its parts are the same files in
the arm and the leg, and its sizes and its motor are `rules/gearbox.json`, beside the machine's own `rules/arm.json` or
`rules/leg.json`. The machines are made from the kit's own examples (`examples/bench` in the repository, where the
gearbox is kept once, in `gearbox/`) each time the package is packed.

## A frame to start from

```sh
npm create rulecad my-frame -- --machine frame --size 300x300x350 --profile 2020-misumi-hfs5
cd my-frame
npx cad check frame/box
npx cad kit frame/box
```

`--machine frame` makes a box frame of aluminium extrusion in `projects/frame`, asked for by its inside size
(`--size`, width x depth x height in mm; default 300x300x350) in one profile (`--profile`). Its
beams, joins, feet and end caps are generated from that each time it is built (`"frame": { "kind": "box" }` in
`projects/frame/assemblies/box.json`), with a 5 kg load on its top, half on the middle of the front beam and half on
the back's, to change to what it carries. Each profile offered comes with the join and feet its box checks clean with,
on a fresh install, and the sizes it checks clean in:

| `--profile` | Joins | Feet | Width and depth | Height | And stands up to |
|---|---|---|---|---|---|
| `2020-misumi-hfs5` (the default) | blind: a screw in each butting beam's end, its head in the upright's slot | printed levelling feet | 50 to 1400 mm | 50 to 600 mm | twice the narrower side less 120 mm |
| `2020-openbuilds` | blind | printed levelling feet | 50 to 1400 mm | 50 to 600 mm | twice the narrower side less 120 mm |
| `3030-misumi-hfs6` | printed corner brackets on drop-in slot nuts | printed feet | 100 to 800 mm | 100 to 300 mm | twice the narrower side less 50 mm |

What limits each end, as measured by `cad check`:

- **Too narrow for its height, it tips over.** A box stands free on its four feet, and a 20 N push at its top (a hand
  steadying it) tips it over two of them once the push's turn passes its weight's (`frame.tip`). So its height may be
  at most twice its narrower side less the figure in the last column: a 300 x 300 box of 2020 up to 480 mm, a 2020
  box 100 mm wide up to 80 mm. At the bound a 2020 box 200 x 200 x 280 tips at 21 N; a 50 x 50 x 600 box tips
  at 1 N empty, and a 3030 box 100 x 100 x 300 at 13.5 N with its load. The narrowest 2020 box is 85 mm a side, which
  stands only at the least height, 50 mm. The 5 kg sits over the middle of the top for this: on the front beam alone,
  a 300 x 300 x 350 box tips forward at 8 N. Move it where your box carries its load, and `cad check` says whether it
  still stands.
- **Taller, it sways.** A 20 N push at the top sways it past its height over 400 (`frame.rack`): the most offered,
  2020 at 1400 x 1400 x 600, sways 1.33 mm against 1.62, and 3030 at 800 x 800 x 300 sways 0.81 mm against 0.86 (the
  printed brackets of the 3030 box give more than the blind joins of the 2020 ones: at 600 x 600 x 350 it sways 1.04 mm
  against 0.99). A 2020 box 1400 x 1400 x 700 still sways within its limit (1.82 mm against 1.87), so 600 mm is the
  most offered rather than where its checks stop.
- **Wider, its top beams sag.** A top beam may sag by its width over 360 under its load (`frame.deflection`): at
  1400 mm, with its 2.5 kg, it is well within that. Wider boxes are not offered, as they have not been checked with the
  load shared this way (with all 5 kg on the front beam, a 2020 box 1600 mm wide sagged 4.83 mm against 4.44 and failed).
- **Smaller, the fittings crowd.** Under 100 mm the 3030 brackets crowd each other.

Inside the ranges, a size whose beams' cut lengths lie under 1 mm apart (and are not one length) is refused too: two cuts at ±0.5 mm cannot hold them apart. A 2020 box's uprights are its height and 58.5 mm
(two widths and the 18.5 mm its bottom ring rises over the feet's taps), a 3030 box's its height and 60 mm, so 358 x
300 x 300 in 2020 (358 mm beams, 358.5 mm uprights) is refused, and 357.5 x 300 x 300 is made. Another profile, a
size outside these, or one that would tip over, is refused by name, before anything is written:
make the box in range and change its `"inside"`, `"profile"`, `"join"` or `"feet"` by hand, and `cad check` says
what that needs. `npx cad kit frame/box` writes the
folder to build it from without the model: the build page, the shopping list, the plates to print, the jigs and each
beam's cut-and-drill sheet. It does not ask: with no `--size` or `--profile` it makes the default.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
