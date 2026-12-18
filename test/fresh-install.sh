#!/bin/bash
# The packages as a stranger gets them: packed, installed into an empty project with no lockfile (npm resolves every
# dependency afresh, which rulecad's own lockfile hides), then used: a design checked, the board engine loaded, and no
# web framework (React and the like) anywhere among them. First, @rulecad/pcb alone, weighed: what installing it brings
# (test/install-weight.mjs says what it may not bring, and how much).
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
# packages/create-rulecad/index.mjs writes it; and the autorouter, which pcb leaves to be installed on its own, at the
# version pcb names as its peer: board-paths.mjs routes)
ROUTER=$(node -p "Object.entries(require('$ROOT/packages/pcb/package.json').peerDependencies).map(([n, v]) => n + '@' + v).join(' ')")
npm install --silent --no-audit --no-fund ./rulecad-*.tgz ./create-rulecad-*.tgz @jscad/modeling manifold-3d $ROUTER
node -e "import('@rulecad/pcb').then(() => import('@tscircuit/checks')).then(() => console.log('board engine and its checks load'))"
# Framework-free where it counts: every board path runs without loading React (the autorouter, installed above, and the
# debugging drawings tscircuit's design checks import bring React's packages along, so they sit unused on disk)
cp "$ROOT/test/watch-loads.mjs" "$ROOT/test/board-paths.mjs" .
node --import ./watch-loads.mjs board-paths.mjs
[ -d node_modules/react ] && echo "(react is installed, unused: brought by the autorouter's and the design checks' dependencies)" || true
node "$WORK/node_modules/create-rulecad/index.mjs" project --no-install >/dev/null
cd project && ln -s "$(cd "$WORK" && pwd -P)/node_modules" node_modules # (the real path: on macOS $WORK is spelled through /var, a link the sandbox may not read)
# A new workspace asks for the Manifold engine in its cad.config.json: cad must find the manifold-3d installed above,
# and not build with JSCAD instead, which it says in a note when it does
if ! npx cad check home/soap-tray > check.out 2> check.err; then cat check.out check.err; exit 1; fi
tail -2 check.out; cat check.err >&2
if grep -q "manifold-3d isn't installed" check.err; then echo "the new workspace built with JSCAD, though manifold-3d is installed"; exit 1; fi
