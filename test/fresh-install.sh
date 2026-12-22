#!/bin/bash
# The packages as a stranger gets them: packed, installed into an empty project with no lockfile (npm resolves every
# dependency afresh, which rulecad's own lockfile hides), then used: a design checked, a board checked and its KiCad
# files exported (before the autorouter is installed, as a workspace with pcb alone has it), the board engine loaded, and no
# web framework (React and the like) anywhere among them. First, @rulecad/pcb alone, weighed: what installing it brings
# (test/install-weight.mjs says what it may not bring, and how much). Last, create-rulecad as a stranger runs it: through
# npm from its tarball, an arm and a leg made, each installed from its own package.json and a part of each checked.
# CI runs this on Node 22.13.0 and 24 (.github/workflows/test.yml).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
for p in "$ROOT"/packages/*/; do npm pack -s "$p" --pack-destination "$WORK" >/dev/null; done
# (pcb and the @rulecad packages it depends on, from the tarballs: the versions on npm may be older)
PCB=$(cd "$ROOT" && node -e "
const seen = new Set(), go = (d) => { if (seen.has(d)) return; seen.add(d);
  const j = require('./packages/' + d + '/package.json');
  for (const n of Object.keys({ ...j.dependencies, ...j.peerDependencies })) if (n.startsWith('@rulecad/')) go(n.slice(9)); };
go('pcb'); console.log([...seen].map((d) => 'rulecad-' + d + '-*.tgz').join(' '))")
mkdir "$WORK/pcb-alone" && cd "$WORK/pcb-alone" && npm init -y >/dev/null
(cd "$WORK" && for t in $PCB; do cp $t pcb-alone/; done)
npm install --silent --no-audit --no-fund ./*.tgz
node "$ROOT/test/install-weight.mjs" .
cd "$WORK" && rm -rf pcb-alone
npm init -y >/dev/null && npm pkg set type=module
# (@jscad/modeling and manifold-3d: what a new workspace's package.json lists beside the cad command, as
# packages/create-rulecad/index.mjs writes it. The autorouter comes later: it is installed on its own, and it brings
# packages of its own that would hide one pcb needs and does not name)
npm install --silent --no-audit --no-fund ./rulecad-*.tgz ./create-rulecad-*.tgz @jscad/modeling manifold-3d
node "$WORK/node_modules/create-rulecad/index.mjs" project --no-install >/dev/null
ln -s "$(cd "$WORK" && pwd -P)/node_modules" project/node_modules # (the real path: on macOS $WORK is spelled through /var, a link the sandbox may not read)
# A board, as a workspace with pcb and no autorouter has it (EXAMPLES chapter 6, every track drawn by rule): it checks
# with KiCad's design-rule check running wherever KiCad is installed, and exports its KiCad files beside the fab zip
cat > project/projects/home/objects/pad.json <<'EOF'
{ "name": "pad", "title": "Four-key pad", "version": "0.1.0", "engine": "pcb", "role": "board",
  "uses": ["mx", "pico", "sod123", "m2", "jlcpcb"],
  "variables": {
    "rows": { "value": 2, "rule": "Two rows" }, "cols": { "value": 2, "rule": "Two columns" },
    "track": { "value": "jlcpcb.track_min * 2.5", "unit": "mm", "rule": "Tracks well over the fab's least" },
    "clear": { "value": "jlcpcb.gap_min * 2.5", "unit": "mm", "rule": "Clearance well over the fab's least" },
    "thickness": { "value": "jlcpcb.thickness", "unit": "mm", "rule": "The usual board" },
    "margin": { "value": 5, "unit": "mm", "rule": "Board edge beyond the keys" },
    "mcu_gap": { "value": 2, "unit": "mm", "rule": "Between the keys and the Pico" },
    "mcu_side": { "value": "left", "choice": ["left", "right"], "rule": "Which way the Pico's USB faces" },
    "mcu_row": { "value": 0, "rule": "Which key row the Pico sits beside" },
    "mount_holes": { "value": 1, "rule": "A mounting hole in each corner" },
    "controller": { "value": "beside", "choice": ["beside", "under"], "rule": "The Pico beside the keys" } } }
EOF
cat > project/projects/home/objects/pad.js <<'EOF'
export function main (v) {
  const keys = v.pcb.grid(v.rows, v.cols, v.mx.pitch)
  return v.pcb.keyboard(v, keys)
}
EOF
(
  cd project
  npx cad check home/pad > pad-check.out 2>&1 || { cat pad-check.out; exit 1; }
  if grep -q "design-rule check didn't run" pad-check.out; then cat pad-check.out; echo "KiCad's check of the board didn't run"; exit 1; fi
  npx cad export home/pad > pad-export.out 2>&1 || { cat pad-export.out; echo "the board's export failed"; exit 1; }
  for f in kicad_pcb kicad_sch kicad_pro kicad_dru; do
    [ -s exports/home/pad@0.1.0.$f ] || { cat pad-export.out; echo "the board's export wrote no .$f file"; exit 1; }
  done
  echo "board checked, and its KiCad files exported, with no autorouter installed"
)
# The autorouter, which pcb leaves to be installed on its own, at the version pcb names as its peer: board-paths.mjs routes
ROUTER=$(node -p "Object.entries(require('$ROOT/packages/pcb/package.json').peerDependencies).map(([n, v]) => n + '@' + v).join(' ')")
npm install --silent --no-audit --no-fund $ROUTER
node -e "import('@rulecad/pcb').then(() => import('@tscircuit/checks')).then(() => console.log('board engine and its checks load'))"
# Framework-free where it counts: every board path runs without loading React (the autorouter, installed above, and the
# debugging drawings tscircuit's design checks import bring React's packages along, so they sit unused on disk)
cp "$ROOT/test/watch-loads.mjs" "$ROOT/test/board-paths.mjs" .
node --import ./watch-loads.mjs board-paths.mjs
[ -d node_modules/react ] && echo "(react is installed, unused: brought by the autorouter's and the design checks' dependencies)" || true
cd project
# A new workspace asks for the Manifold engine in its cad.config.json: cad must find the manifold-3d installed above,
# and not build with JSCAD instead, which it says in a note when it does
if ! npx cad check home/soap-tray > check.out 2> check.err; then cat check.out check.err; exit 1; fi
tail -2 check.out; cat check.err >&2
if grep -q "manifold-3d isn't installed" check.err; then echo "the new workspace built with JSCAD, though manifold-3d is installed"; exit 1; fi

# create-rulecad as a stranger runs it (issue #430): the packed initializer run through npm, in the form README and
# EXAMPLES give (npm create rulecad my-arm -- --machine arm; npm exec is what npm create runs, and it takes the
# tarball where npm create takes the name), then the new workspace installed from nothing but its own package.json:
# no link to this repository's modules, so a package the workspace needs and does not list is missed here as it is
# by a stranger. Its @rulecad packages come from the tarballs packed above, put in place of the registry's ranges
# (the versions on npm may be older): cad in its dependencies, what cad depends on in overrides. A part of the arm and
# a part of the leg are then checked: no failure and no warning but rules.estimate (a fresh machine's figures are
# estimates until its bench measures them), and built with Manifold, as the workspace's cad.config.json asks.
# The workspaces are made outside $WORK, whose node_modules would otherwise stand in for theirs.
STRANGER="$(mktemp -d)"; trap 'rm -rf "$WORK" "$STRANGER"' EXIT
CREATE=$(ls "$WORK"/create-rulecad-*.tgz)
OVERRIDES=$(cd "$ROOT" && node -e "
const seen = new Set(), go = (d) => { if (seen.has(d)) return; seen.add(d);
  for (const n of Object.keys(require('./packages/' + d + '/package.json').dependencies ?? {}))
    if (n.startsWith('@rulecad/')) go(n.slice(9)); };
go('cad'); console.log([...seen].join(' '))")
cd "$STRANGER"
# Without the --, npm keeps --machine and --no-install for itself and passes on only the bare words: the initializer
# must refuse, saying where the -- goes, and write nothing (it would have made a soap-tray workspace and installed it)
if npm exec --yes --package="$CREATE" create-rulecad my-arm --machine arm --no-install > no-dash.out 2>&1; then
  cat no-dash.out; echo "create-rulecad ran with the options npm kept for itself"; exit 1
fi
grep -q "put -- before the options" no-dash.out || { cat no-dash.out; echo "create-rulecad's refusal didn't say where the -- goes"; exit 1; }
[ ! -e my-arm ] || { ls my-arm; echo "create-rulecad's refusal left a folder behind"; exit 1; }
echo "without the --: refused, and nothing written"
for MACHINE in arm:sun leg:shin; do
  M=${MACHINE%%:*} PART=${MACHINE#*:}
  npm exec --yes --package="$CREATE" create-rulecad -- my-$M --machine $M --no-install > my-$M.out 2>&1 || { cat my-$M.out; exit 1; }
  (
    cd my-$M
    [ ! -e node_modules ] || { echo "create-rulecad --no-install made node_modules"; exit 1; }
    node -e "
const fs = require('fs'), p = JSON.parse(fs.readFileSync('package.json', 'utf8')), tgz = (d) =>
  'file:' + fs.readdirSync('$WORK').find((f) => new RegExp('^rulecad-' + d + '-\\\\d').test(f)).replace(/^/, '$WORK/');
if (!p.dependencies['@rulecad/cad']) throw new Error('the workspace lists no @rulecad/cad');
p.dependencies['@rulecad/cad'] = tgz('cad');
p.overrides = Object.fromEntries('$OVERRIDES'.split(' ').filter((d) => d !== 'cad').map((d) => ['@rulecad/' + d, tgz(d)]));
fs.writeFileSync('package.json', JSON.stringify(p, null, 2));"
    npm install --silent --no-audit --no-fund
    npx cad check $M/$PART --json > check.json 2> check.err || { cat check.json check.err; echo "cad check $M/$PART failed"; exit 1; }
    if grep -q "manifold-3d isn't installed" check.err; then cat check.err; echo "the $M workspace has no manifold-3d"; exit 1; fi
    node -e "
const r = JSON.parse(require('fs').readFileSync('check.json', 'utf8'));
if (!r.findings) throw new Error(JSON.stringify(r.error ?? r));
const bad = r.findings.filter((x) => (x.level === 'fail' || x.level === 'warn') && x.code !== 'rules.estimate');
if (bad.length) { console.log(bad.map((x) => x.level + ' ' + x.code + ': ' + x.text).join('\n')); process.exit(1); }
console.log('--machine $M through npm, installed from its package.json alone: $M/$PART checks clean (' + r.findings.length + ' findings)');"
  )
done
