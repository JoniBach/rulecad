# verify-1 of pcb-smooth

## pcb-smooth-1 (do35 polarity)
Own script scratch/verify-pcb-smooth-1/do35b.mjs: D1 source_port pin1 (hints anode) has pcb_port at -3.81 (the square pad, port_hints 'cathode');
pin2 (hints cathode) at 3.81 (round pad). Trace J1.pin1 -> D1.cathode ends at (3.81,0), the round anode pad. Confirmed.
Verdict confirmed, high. Not tracked (gh issue/pr search diode/pcb/kicad empty; issues-2026-11-22.md nothing).

## pcb-smooth-2 (install size)
Repo's node_modules (whole monorepo) 853M, 11 react copies; tscircuit 104M, runframe 138M, cli 80M: consistent with the report.
Git dep comes from @tscircuit/capacity-autorouter 0.0.982 (direct dep) and tscircuit's own autorouter (lockfile 2082, 5439), spec github:...#sha.
Test: npm pack of that github spec with PATH holding only node (no git): fetched fine (https tarball). So "machines without git cannot install" is wrong;
only GitHub-blocked networks fail. Size claim true. README admits React may be installed. Verdict partly, medium.

## pcb-smooth-3 (edge hole on shaped board)
Code pcb.mjs:1319 edgeHoles = [] when b.outline; :1361-1362 tests (e.points || [e]) centres only. Reran edgehole.mjs: round and rounded boards
give no fail/warn, rect board fails. Confirmed, high (a check passes what it should fail). Not tracked.

## pcb-smooth-4 (fill clearance)
finish.mjs:61 before() = -Infinity without was; :66 condition `d < need && d < -Inf` never true; :230 fill call passes no was. README:55 promises clearance.
Reran fill-clear.mjs: clean case arms 0.062 mm -> fill 0.007 mm (clearance 0.05), reported filled, left 0. Detail: the overlap (-0.075) case
starts from arms already under clearance (0.018/0.006). pcb re-runs DRC and undoes it. Confirmed; severity medium (reach: standalone smooth only).

## pcb-smooth-5 (fromKicad -> footprint crash)
Own minimal .kicad_mod (one oval 1.2x2 THT pad, no slot) -> fromKicad gives rect {w,h} no offset -> render TypeError at circuit.mjs:181:82.
So any THT pad with w != h (oval, rect, roundrect) crashes, slot or not. footprint() (pcb.mjs:484) drops slot. test.mjs:118 tests fromKicad only,
never render. No rule set holds footprints today, so the path is documented (README:48) but unused. Confirmed, high. Not tracked.
