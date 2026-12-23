# Verify journey-agent (checker 1)

## journey-agent-1: CONFIRMED, high
- Copied the reviewer's workspace to /tmp/rulecad-review/scratch/verify-journey-agent-1/ws (node_modules linked by real /tmp path; a /tmp-spelled link is refused by the sandbox).
- wheel.json anchors.axis.at = [0,0,"0 - width - x1c.line"] (6.42 mm lift; width = 0.2*30 = 6 mm), removed the wheel engage fit.
- Repo cad (e71ed25) `cad check winder/drive --sweep --steps 12`: exit 0, contact ratio 1.45, 0.166-0.169 mm play, sweep nothing collides, no overlap. Exactly as reported.
- Code: packages/cad/lib/assembly.mjs:730-731 checks axes parallel (so the reviewer's "also check axes are parallel" is already done), then `d = along(sub(O2, O1), Z1)` drops the axial component; nothing compares face widths along the axis. measured() teeth check also uses only len(d).
- Not documented as a limit (cad README Joints "Gears", line 579-588).
- Tracked: no open issue/PR found (searches "mesh gear face", "gear axial"; open PR list; docs/issues-2026-11-22.md only gear items #123/#129/#130/#133/#162/#278, none about it).
