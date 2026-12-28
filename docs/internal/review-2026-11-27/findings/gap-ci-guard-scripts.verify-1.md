# Verify gap-ci-guard-scripts (checker 1)

## gap-ci-guard-scripts-1: confirmed, high
- Fetched dimensions job logs myself (gh run view --log --job) for 46006256847 (main push, base e71ed25), 45978059483 (PR, base e71ed25), 45861482509 (PR, base d9d07f7). Each: "building 163 of 163 objects at <base>", last progress "117 of 163 built at <base>", then "has timed out after 25 minutes". Zero lines "at HEAD". Step conclusion via API: success; job conclusion: success.
- Code: scripts/dimension-diff.mjs:253 awaits measuresAt(from) before measuresAt(to); table printed only at 254-257. test.yml:94, 118-119 continue-on-error. Deliberately advisory (test.yml:87-90), but the silent empty summary is not documented.
- Reach: owner/agents reading a PR or main run summary; every push touching packages/ since ~20 Nov. Makers are not affected directly.
- Tracked: no (open issues/PRs searched for dimension/diff/timeout/guard; docs/issues-2026-11-22.md has no "dimension").

## gap-ci-guard-scripts-2: confirmed, high
- Own repro: copied template twice into scratch, moved the four v.fixings pilots by +1,+1 in one copy, built home/box in each with cad's build(), ran measure()/compare() from the script: both {"body":{"volume":12650.44,"size":[60,40,20]}}, identical fixings lines (hole.drawn diameter/nominal/comp/count; hole.printable keeps only count, "into":"-z" dropped), compare -> rows [], same 1. Translated tetrahedron: same measures.
- Code: measure() lines 83-91 keep extent (hi-lo) only, no position. Caveat: a move made by changing a variable (e.g. inset) would show as that variable's row; only code edits and placement are blind. Assemblies not measured.
- Reach: owner/agent relying on the diff (or --fail) during refactors like the fixings migration; any edit that moves features in code.
- Tracked: no.
