# Verify tests-ci (checker 1)

## tests-ci-1
- gh api jobs for runs 46006256847 / 45977886335: ubuntu Node 20 83.8 / 83.4 min; ubuntu 24 63.4 / 73.0; macOS 70.8 / 73.1; Windows 45.2 / 47.2. timeout-minutes: 90 at test.yml:17. Confirmed.
- Node 20 trend on the last 10 main runs: 47.6 to 83.8 min, rising.
- Ubuntu 24 log of 46006256847: EXAMPLES.md walk-through 1586 s, lamina broken 459 s, --machine leg 295 s; 94 lines with tests at 10 s or more. Confirmed.
- Severity: no run has timed out yet, and it is not a wrong result or a passed check, so medium on this scale (high only if it starts timing out). Not tracked.

## tests-ci-2
- test.yml has `on: [push, pull_request]` and no concurrency key: confirmed. publish.yml reruns npm test with no timeout-minutes (default 360): confirmed; publish run 45977886193 took 66 min.
- Run 45846551199: jobs created 15:11, started 16:13 to 17:51, so queued 62 to 160 min: confirmed.
- My count, created 24..27 Nov (399 runs, a wider window than the reviewer's 300): 281 branch push (189 cancelled), 92 pull_request, 26 main push. Every one of the 92 PR-run commits also had a branch push run: each PR commit ran twice. Substance confirmed, counts depend on the window.
- Impact ("pushes the owner to merge early") is inference. Severity medium: throughput, not correctness. Not tracked (no open issue/PR on concurrency, CI or timeout; nothing in docs/issues-2026-11-22.md).
