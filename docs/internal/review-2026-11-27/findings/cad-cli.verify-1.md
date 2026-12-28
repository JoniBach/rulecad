# Verify cad-cli (checker 1)

## cad-cli-1 (rule-set name traversal)
Code: lib/rules.mjs:13-22 joins name unchecked into RULE_DIRS paths and own=WS/rules/<name>.json; host.writeText mkdirs.
project.schema.json "printer" is a bare string, no pattern. Reproduced in scratch/verify-cad-cli-1/wsA: printer
"../../scratch/verify-cad-cli-1/evilv" -> cad check printed "copied ... into rules/../../scratch/verify-cad-cli-1/evilv.json"
and the file appeared at scratch/verify-cad-cli-1/scratch/verify-cad-cli-1/evilv.json (outside wsA). CONFIRMED.
Limits: only .json, only where no file exists, content attacker-chosen. Severity critical (cloned workspace, first cad check).

## cad-cli-2 (cache misses imports)
design.mjs:229 key = [CACHE_VERSION, own, framed.hash, booleans, readText(d.js), reads, ruleText, files, problems, set, display]: no imported file.
Repro in wsA: p/imp imports ./helper.js size=20 -> xmax 10 cached; helper size=50 -> still cached xmax 10; CAD_NO_CACHE=1 -> 25. CONFIRMED, high.

## cad-cli-3 (release blind to helpers etc.)
versions.mjs snapshot() = object, entries of "uses" sets, own js, layouts. Repro wsA (git): release p/imp 0.1.0, change helper.js size 20->50, commit:
status "imp 0.1.0 up to date", release --dry-run "nothing has changed", diff "no changes". CONFIRMED (helper case reproduced; fixings-set case from code; object-ref case follows from unpinned uses resolving to today's object on both sides, which the comment at cad.mjs:997 half intends, but it still means lid@0.1.0 is no longer what was released). high.

## cad-cli-4 (release with import cannot rebuild)
Same repro: cad check p/imp@0.1.0 -> "Cannot find module .../.versions/p/imp@0.1.0/helper.js". Template lid.js:4 imports ./box.js. README.md:250 "any release can be rebuilt". CONFIRMED, high.

## cad-cli-5 (nested workspace)
versions.mjs:17 git cwd WS; :54 git show tag:<ws-relative> is root-relative. Repro /tmp/.../verify-cad-cli-1/sub (git at sub, ws at sub/designs): release p/block tagged; cad status -> "fatal: path 'designs/projects/...' exists, but not 'projects/...'", exit 1. CONFIRMED, high.

## cad-cli-6 (project release breaks cad set)
cad.mjs:1104-1105 writes p.version/p.release; project.schema.json additionalProperties false, no such fields. Repro wsA: release p --all tagged p@0.1.0; cad set p material=PETG -> "version: not allowed here", exit 1. CONFIRMED, high (blocked command; hand edit works).

## cad-cli-1 severity note
Path algebra: source = kitdir/<name>.json, dest = WS/rules/<name>.json, same name. With kit at WS/node_modules/@rulecad/rules, dest = WS/../../<S> where source = WS/<S>: attacker content only if the attacker controls WS (a cloned workspace), and that clone needs npm install for a local kit, whose root lifecycle scripts already run attacker code (unless --ignore-scripts). A project folder copied into one's own workspace can only plant ~/projects/... style files. Mechanism real; critical overstated -> high, verdict partly.

## cad-cli-7 (engine pcb)
design.mjs:246-247: pcb engine -> host.loadModule in process. Repro wsA (untrusted): plain.js importing node:fs refused; same js under brd.json with "engine":"pcb" wrote marker7; cad trust "asks for nothing". README.md:389 documents boards run in process, but :390-393 trust promise is undercut. Needs @rulecad/pcb installed. CONFIRMED, high.

## cad-cli-8 (extensionless target)
workspace.mjs:61 asks() counts only '/', .mjs, .js; targets.mjs:17-19 imports WS/<name> when not lib/targets/<name>.mjs (only gist.mjs exists). Repro wsA: "targets": {"show": "show"}, extensionless ESM file "show" at root: cad trust "nothing to trust"; cad show p/block exit 0, marker8 written. CONFIRMED, high.

Tracking: no open PRs; open issues (18) are all measurement/feature tracking; docs/issues-2026-11-22.md has nothing on these. None tracked.
