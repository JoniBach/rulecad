# NAME

Designs for 3D printing, made with [rulecad](https://github.com/JoniBach/rulecad). Every measurement is a variable,
and every variable says where it comes from.

```sh
npx cad check home/soap-tray                    # is it printable? (and: no raw numbers in the design)
npx cad check home/soap-tray --set length=140   # try another size (each tweakable variable has a range)
npx cad preview home/soap-tray                  # six views, in .preview/
npx cad export home/soap-tray                   # a 3MF for your slicer, in exports/
npx cad link home/soap-tray --md                # a link that opens the model in a browser: nothing is uploaded
npx cad new home/my-part                        # your own design
```

New to rulecad? [The tutorial](https://github.com/JoniBach/rulecad/blob/main/packages/cad/TUTORIAL.md) starts in this
workspace and goes to a part of your own, checked against the screw it hangs on, in about twenty minutes.
[Your own part](https://jonibach.github.io/rulecad/docs/your-own-part/) is the next step: round corners, chamfers,
screw holes from `v.fixings` and a fit of your own. [The worked examples](https://github.com/JoniBach/rulecad/blob/main/packages/cad/EXAMPLES.md) carry on from there:
parts, variants, joints, boards, mechanisms, gears, motors and frames. Both name their designs so that nothing here is
replaced as you follow them. Once `npm install` has run, the same pages are in `node_modules/@rulecad/cad/`
(`TUTORIAL.md`, `EXAMPLES.md`).

A second example is a box with its lid screwed on:

```sh
npx cad check home/lidded-box                   # the lid on the box, and each screw followed through its holes
npx cad list home/lidded-box                    # what to buy: 4 × M3x8 cap, the length the check chose
npx cad order home/lidded-box                   # how it goes together, with the key that turns the screws
```

- `projects/home/objects/box.js` and `lid.js` draw the screws' holes with `v.fixings`, named by the thread (`'M3'`):
  the pilot in each corner post and the clearance hole in the lid are sized from the thread's rule set and your
  printer's, so no screw size is typed. `projects/home/assemblies/lidded-box.json` says how they screw together with
  a `fasten`: the screw by thread and head (`M3 cap`), the part it passes and the part it ends in.

- `projects/home/objects/soap-tray.json` holds the variables, `soap-tray.js` the shape ([JSCAD](https://openjscad.xyz)).
  Assemblies, in `projects/home/assemblies/`, place objects together and check how they fit and fasten.
- `rules/` holds the facts designs use, such as your printer's (`x1c.json`, copied in on first use). Measure your own
  printer and correct them: every design that uses them follows. `npx cad coupons` adds the kit's test prints for
  that, in `projects/coupons`, with a `MEASURE.md` that says how to read each; `npx cad measured printer.pilot_m3=<figure>`
  writes a result back into your printer's set, and `npx cad measured --export` gives what you measured as a change
  to send to the kit.
- `cad.config.json` names the printer, the Bambu Lab X1C (`x1c`), and a project's `project.json` can name another.
  The designs read it as `printer` (`printer.line * 4`), so they follow whichever printer is named. The kit also has
  `p1s` (Bambu Lab P1S), `mk4` (Original Prusa MK4) and `ender3-v3` (Creality Ender-3 V3), their figures from the
  makers' pages or estimates to measure: `npx cad set home printer=mk4`. For any other,
  `npx cad rules draft printer <name>` writes one to edit, and the guide "Your printer" on the docs site says how.
- `AGENTS.md` tells an AI agent (Claude Code and others) how to design here: rules first, look at the preview,
  report fits with numbers. `CLAUDE.md` includes it. What only some designs need (frames, machines, circuit boards,
  cases, gears and more) is a topic note: `npx cad agents frames` adds that one, and `npx cad check` names the one a
  design needs the first time it does. A circuit board's autorouter is installed on its own: a board that leaves
  connections to it stops, when built without it, with the `npm install` line to run here.
