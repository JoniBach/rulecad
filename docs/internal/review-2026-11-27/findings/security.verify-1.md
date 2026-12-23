# verify-1 notes (security)

## security-1 (S1 stage key escape -> trust file): CONFIRMED, critical
Own repro scratch/verify-security-1/v1 (config sandbox:false, untrusted, CAD_TRUSTED -> scratch file). Run 1 cad check p/a: trust file written with WS entry. Run 2 (CAD_NO_CACHE=1): "V1 UNSANDBOXED: verify spawned". Code: sandbox.mjs:88 stages.put for every key of child stdout; design.mjs:148 path.join(STAGES, k+'.json') no check; host.writeText mkdir -p. Default trust path needs the home dir: derivable from import.meta.url of the design (realpath of WS). Overwrite also wipes other trust entries.

## security-2 (S5 target ../): CONFIRMED, critical
Own repro v2: targets.show "../../../../scratch/verify-security-1/v2/helper/show", empty trust list: cad show p/a printed "TARGET RAN IN THE TOOL PROCESS: V2 spawned". Control "helper/show.mjs" refused with the trust message. targets.mjs:17-19: existsSync(own) skips needTrust. Installed depth from node_modules/@rulecad/cad/lib/targets/ is 5 x ../ to WS. Needs cad show or cad link --short (less common than check).

## security-3 (S12 engine pcb in-process): CONFIRMED, critical
Copy of ws5 as v3, empty trust list: cad check p/b printed "BOARD DESIGN RAN IN THE TOOL PROCESS: spawned". design.mjs:246-250 skips the sandbox when engine is pcb; asks() (workspace.mjs:60-63) does not count it. README:389 does mention in-process board designs, but README:393 says a cloned workspace can't turn the sandbox off: contradictory, not a documented limit of trust. Needs @rulecad/pcb installed.

## security-4 (S2 import hook bypass via ..): CONFIRMED, high
v4: import('@jscad/modeling/../../graceful-fs/graceful-fs.js') returns node:fs; read cad.config.json. A helper loaded via @jscad/modeling/../../../.../helper/net.mjs (parent URL outside project) imported node:net ("node:net LOADED"). Direct node:fs import still refused. hooks: after() only checks relative specs; bare @jscad/modeling/ prefix passes, @jscad/modeling has no exports map so .. resolves out. On Node 24 permission model doesn't cover net = exfiltration path (reviewer opened an actual socket). node:fs reads still bounded to allowed dirs by permission model.

## security-5 (S6 publish job powers): CONFIRMED, high
publish.yml: single job, permissions contents:write + id-token:write; runs npm ci (446 lock pkgs; esbuild, fsevents have install scripts), npm test, test/fresh-install.sh (installs packed tgz + @jscad/modeling with no lockfile, runs npx cad), then publish.mjs. main has no branch protection (gh api 404 Branch not protected). Any step can request the OIDC token -> publish any trusted package with provenance. Conditional on a dependency/test-code compromise, but blast radius total. High (defense-in-depth of the release pipeline).

## Tracked search
No open security issues (gh issue list: all enhancements, Frames/Robots/Motors/Gears). docs/issues-2026-11-22.md: no sandbox/trust/security/publish entry. All five: tracked = no.
