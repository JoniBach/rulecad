# architecture verify-1

## architecture-1 (host/browser)
- Own closure walk (scratch/verify-architecture-1/closure.mjs): 14 of 16 exports reach node:/process/Buffer; only ./threemf and ./errors clean. host.mjs:7-10 imports node:fs, node:module, node:url at top level. 14 modules import host.mjs, 32 import node:fs. Reproduced.
- But: README:372-374 and host.mjs:2 say browser is "later"; memoryHost by design reads tool packages from disk. design.mjs direct fs is for the tool's own sources and kit rule hashing (matches "outside the workspace from disk"). workspace.mjs trust list is user-global, not workspace.
- No browser path promised today; it is an aspirational design gap -> partly, medium.

## architecture-2 (flexures wall_min)
- Repro scratch/verify-architecture-1/p.mjs: wall_min 'line * 2' -> warn 0.71 lines; 0.84 or omitted -> fail; {} -> warn NaN lines. Same unchecked expression in core:1222, gearteeth:153, developable:178, kirigami:216, lattices:249, lamina:486. Confirmed mechanics.
- Mitigation: JSDoc types wall_min as number; README example passes numbers; cad resolves rules to numbers, so cad users never hit it. rules README says "read the JSON from anywhere", so raw string is plausible for JS devs. Result is warn (still flagged), not pass. -> partly (severity), medium.

## architecture-3 (sandbox allowlist)
- sandbox-hooks.mjs:8 ALLOWED hard-coded, :32 enforced, no config to extend; only escape is "sandbox": false. Code shows it beyond doubt (no cad check run needed).
- Deliberate and documented: README:383 and AGENTS.md:76 list the allowed packages as a security choice ("to keep it to making shapes"), with sandbox:false for trusted workspaces (README:388). topopt runs via cad optimise and designs read results. Small doc drift: README list omits @rulecad/frames. -> partly, low (design limitation / feature request, not a bug).
