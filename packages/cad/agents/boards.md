# Boards: circuit boards drawn by rule

Notes for AI agents on circuit boards (a design with `"engine": "pcb"`), from `npx cad agents boards`. They add to
AGENTS.md. EXAMPLES chapter 6 draws a four-key pad and a case that reads it; @rulecad/pcb's README has the rest. The
case around a board is in the enclosures note (`npx cad agents enclosures`).

- `"engine": "pcb"` in the .json; `main(v)` returns a board built with `v.pcb` (see @rulecad/pcb's README).
  `"role": "board"` says the fab makes it: it is not printed, and a list leaves it out of the plastic.
- A board design runs in the sandbox as any design does, with `v.pcb` as its only way to the board engine: it can't
  import Node's modules, read files outside the workspace or write any. A workspace with boards asks for no trust.
- Parts come from rule sets where one exists (`v.pcb.xiao`, `qwiic`, `jstph`, `header`), or any standard footprint by
  name (`v.pcb.part('U2', 'soic8', x, y)`). Turn parts in quarter turns with `rotation`, held in a variable.
  `npx cad rules find <word>` lists the rule sets with that word in their name, part or description.
- A board's mounting holes are named by their screws' thread, never typed: `v.pcb.mountHole('M2', x, y)` in its
  `holes` is the thread's clearance hole from its rule set, as the fab drills it (`{ fit: 'close' }` or `'loose'` for
  the others).
- Join pins with `nets` (`GND: ['U1.GND', 'J1.GND']`) and let the autorouter draw them; `cad check` runs the fab's
  design rules. Look at the copper preview: connectors should face the edge their plug comes from.
- The autorouter is installed on its own, beside @rulecad/pcb, at the version pcb names: a board that leaves
  connections to it stops, when built without it, with the `npm install` line to run in the workspace; run it and
  build again.
- A published board can be brought in to redraw by rules: `npx cad clone <board.kicad_pcb | GitHub link> <name>`
  (`--source`, `--licence`). Keep to what its licence allows, and say so.
- What differs key by key on a keyboard belongs in a **layout file**, read through `per`. `cad import-kle` brings one
  in from keyboard-layout-editor.com.
