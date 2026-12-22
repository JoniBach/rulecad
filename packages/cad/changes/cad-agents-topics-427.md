---
title: AGENTS.md is a short core, with topic notes from cad agents <topic>
bump: minor
---

### Added

- `cad agents <topic>` writes a topic's notes for AI agents into the workspace's `agents/` folder and adds its
  include line to CLAUDE.md, once. The topics: assemblies, measure, flexures, enclosures, gears, boards, frames,
  machines and optimise; `cad agents --list` names them with what each is about. A note edited here is kept unless
  `--force`, as AGENTS.md is; an unknown topic is refused with the list (code `agents.unknown`).
- Two notes are new: enclosures (a case read from its board, `wallOpening` centred on what passes through, fitting
  the plug through a port; EXAMPLES chapter 6) and gears (a pair from module and teeth, the centre distance, racks
  and planetaries, how a mesh is checked; EXAMPLES chapters 8 and 9).
- `cad check` adds one note (`agents.topic`, level info) the first time a design uses a topic whose note a workspace
  with AGENTS.md lacks (a frame, a motor or a guide, gears, a board, an optimised part, a flexure, a case's opening),
  naming the `npx cad agents` command. Once a topic; a workspace with no AGENTS.md is told nothing.

### Changed

- AGENTS.md is a 79-line core (7 KB, from 366 lines and 37 KB): a new part (start from what it attaches to, rules
  first), shapes, holes from `v.fixings`, assemblies in brief, changing a design, sharing and talking to the person,
  and the list of topic notes. Everything it said on frames, machines, boards, optimised parts, flexures, measuring
  and assemblies is in those notes, with the frames note now asking agents to pass on `frame.size.unchecked` with any
  sizing.

Upgrading: a workspace keeps its AGENTS.md until `npx cad agents --force` replaces it with the core; then add the
notes its designs need (`npx cad agents frames`, or as `cad check` names them). No check passes or fails where it did
not, and no printed size moves.
