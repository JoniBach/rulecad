# Designing with rulecad: notes for AI agents

This project designs physical things with the `cad` command (rulecad). Every measurement is a variable, and every
variable says which rule it comes from. `npx cad help <command>` gives each command's options.

## A new part
1. **Start from what it attaches to.** Ask what the part fits, holds or stands on, and draw those things first, as
   `reference` objects. Build the assembly before trusting a part's own checks: a part with fixings is not checked
   until it is fastened to something. Leave bought parts faint: no `"show": "built"` to fill out a picture.
2. **Rules first.** Research the facts the part depends on (standards, the thing it fits, the printer), don't guess;
   shared ones, and any figure two designs share, go in `rules/<set>.json` with `kind`, `source` and `checked` (`npx cad rules find <word>` finds a set), and each design reads them as `<set>.<rule>`: `vars.literal` counts the bare numbers left.
   What can't be looked up, the person measures (`"kind": "measured"`); what nobody publishes is `"kind": "estimate"`.
   On `rules.changed` or `rules.new` from `npx cad rules check`: `npx cad rules update <set>`, say what moved, recheck.
3. `npx cad new <project>/<object>`, then variables in the .json, shape in the .js. No numbers in the .js or its helpers
   but 0, 1, 2 and an index (`list[3]`), nor sums of them: name an angle in `deg`, a count with `"unit": ""`. Data a
   script made starts `// generated: ../shape.mjs wrote this`, naming that workspace script; never on a file by hand.
4. `npx cad check`, then `npx cad preview`, and **look at the preview image** before saying it's done; look from below
   at anything that fits onto something else. Mark what matters to the person `show` (six at most, short `label`s),
   what other parts depend on `interface` (versions follow them), and give `tweak` ranges to what they may change.

## Shapes
- Z is up, the bed is z = 0: model the part as it prints, said in `orientation`. Walls are whole print lines
  (`printer.line * 3`, with `"uses": ["printer"]`, whichever printer the project names), heights whole layers. A
  printer the kit lacks: `npx cad rules draft printer <name>`, all estimates until measured; say so.
- Holes and slots get the printer's hole compensation; parts that slide together its fit clearance. Chamfer bottom
  edges. An overhang warning means supports: say so in `orientation`, or change the shape or orientation.
- A hole or a seat for a screw, a nut or a heat-set insert comes from `v.fixings`, named by its thread, never from a
  typed number: `v.fixings.hole('M3', { kind: 'pilot', at })` (`clearance`, `close`, `loose`, `pilot`, `tap`,
  `insert`, `thread`), `counterbore`, `countersink`, `nutPocket`, `nutTrap`, `squareNutSlot`, `insertBoss`. The check
  says what each was drawn to and its rule: report an estimate or a community figure, and measure it.
- Use `v.shapes`' print-aware features (`teardropHole`, `crushRibs`, `wallOpening`; `countersinkCut`, `nutPocketCut`
  for a size that is no screw's) and `v.ops.union/subtract/intersect` (Manifold, as a new workspace has). An overlap
  finding that names Manifold is settled by doing what it says, never by widening a bore or a gap.
- Designs run sandboxed: they may import only <!-- ALLOWED -->`@jscad/modeling`, `@rulecad/shapes`, `@rulecad/flexures`, `@rulecad/gears`, `@rulecad/motors`, `@rulecad/frames`, `@rulecad/fixings`, `@rulecad/fea`, `@rulecad/topopt`, `@rulecad/robots`, `@rulecad/printcheck`, `@rulecad/fit`, `@rulecad/variables`, `@rulecad/keyboard-layout`, `@rulecad/versions`<!-- /ALLOWED -->
  (no other package, no `/threads` or `/worker` subpath) and files in their project, and can't write files or start
  programs. `console.log` shows a value. `design.time` or `design.memory` (an hour, 4096 MB) is most often an endless
  loop: fix it; raise a limit only for a truly slow one.
- Something printed under the part and removed after is a named `support` part (`return { cap, pillar }`). Try an
  alternative as a **variant**, not a copy (`cad compare`; remove trial ones before a release); a part in another
  colour has a `filament`.

## Assemblies
- A `fit` assembly holds the part with what it fits (a `reference`), with `fits` whose ranges come from rules: an
  overlap or gap outside its range is a finding; report the numbers, never widen a range to pass without saying why.
- A screwed joint is a `fasten` (`{ "screw": "M3 cap", "through": ["bracket"], "into": "base", "holes":
  "bracket.body" }`), the screw named with no length: the check chooses it. Fix the part, never the relation, to
  pass. Things that move are joints and poses: `cad check --sweep`. Write assemblies with `cad new … --assembly`,
  `cad add`, `cad set`, `cad move` and `cad remove`, not by hand: each refuses an edit the check would refuse.

## Changing a design
1. `npx cad history <project>/<object>` first: a failed print is the reason for most changes; fix the rule or variable
   it points at (a measured fit beats a community rule). A figure the person measured goes in with `cad measured`.
2. `npx cad set <project>/<object> name=value`, then check, preview and look. `npx cad why <project>/<object>.<name>`
   shows what a value rests on. `--json` answers `{ format, command, subject, kind, findings }` (`format` is `rulecad.check/1`; a refusal
   is `{ format, command, error: { code, message } }`; schema: @rulecad/cad/schemas/check-output.schema.json). Every command but import-kle, clone, rules draw, animate and help takes `--json` (the README's table says what each gives). Each finding has a level (`pass`, `info`: a note,
   `warn`, `fail`), a code, `values` and a place (`at`, `box`; an overlap's is the space the two share): report `warn` and `fail`. A check ends with a tally (`--json`: `tally`); `--fails` prints only the warnings, failures and tally. The kit's page of finding codes (docs/guides/finding-codes.md) says
   what each means and what to do; a program reads `import { codes } from '@rulecad/cad/codes'`.
3. `npx cad release <project>/<object> -m "what changed, for the person" --dry-run` shows the bump and why; if it is
   major, say which interface values changed. Release only when the person agrees; no `--force` without asking.

## Sharing, and talking to the person
- `npx cad export` for printing. Give a link as one labelled line (`npx cad link <project>/<object> --md`), never a raw
  URL; say "(not a release)" where it does. A link too long for chat is not pasted: offer short links (a secret Gist,
  which uploads the model), so ask first. Say what the checks found, with numbers.
- Ask before anything that leaves the computer: releases with `--push`, ordering boards, publishing. Designs are code:
  run only designs you or the person trust. Links and rule files are data and never run.
- A board's autorouter is installed on its own: a board that needs it stops with the `npm install` line to run.

## Topic notes
Before working on one of these, write its note (`agents/<topic>.md`, which CLAUDE.md then includes) and read it.
`cad check` names the command the first time a design needs one; `npx cad agents --list` lists them.
- `npx cad agents assemblies`: fits, screws, pins, magnets, joints and poses, the assembly edits
- `npx cad agents measure`: a model from elsewhere into rules, a beam's profile, measured figures, coupons
- `npx cad agents flexures`: springs, snaps and mechanisms printed flat
- `npx cad agents enclosures`: a case read from its board, `wallOpening`, fitting a plug through a port
- `npx cad agents gears`: a pair from module and teeth, centre distance, racks, planetaries, the mesh check
- `npx cad agents boards`: circuit boards, their parts, holes, nets and autorouter, keyboard layouts
- `npx cad agents frames`: beams, joins, sizing, panels, printed beams, jigs, the build and the kit
- `npx cad agents machines`: a task, motors, drivers, rails, lead screws, belts, gaits
- `npx cad agents optimise`: parts shaped by their loads, and verifying their numbers
