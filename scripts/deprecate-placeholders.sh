#!/bin/bash
# Marks each package's 0.0.0-stage version on npm as deprecated. npm made one for every package when the packages were
# first set up for staged publishing ("Temporary package placeholder for staged publishing"): it installs an empty
# package, and it sits in every version list. Deprecated, npm warns anyone who installs it and names a real version.
# The owner runs this, in a terminal logged in to npm (npm login): trusted publishing, which the release workflow uses,
# cannot deprecate. npm asks for a two-factor approval for each package, so let each finish before answering the next.
#   scripts/deprecate-placeholders.sh              every package whose placeholder is not deprecated yet
#   scripts/deprecate-placeholders.sh fit smooth   just these (folder names under packages/)
#   scripts/deprecate-placeholders.sh --dry-run    say which it would deprecate, and change nothing
# A package with no placeholder, or one already deprecated, is left alone, so running it again is safe.
# Afterwards: npm view @rulecad/fit@0.0.0-stage deprecated  gives the reason.
set -uo pipefail
cd "$(dirname "$0")/.."
reason="placeholder from first publishing; install a numbered version"
dry=""; dirs=""
for a in "$@"; do if [ "$a" = "--dry-run" ]; then dry="yes"; else dirs="$dirs $a"; fi; done
if [ -z "$dirs" ]; then dirs="$(ls packages)"; fi
failed=""
for dir in $dirs; do
  if [ ! -f "packages/$dir/package.json" ]; then echo "no package in packages/$dir" >&2; exit 1; fi
  name="$(node -p "require('./packages/$dir/package.json').name")"
  private="$(node -p "!!require('./packages/$dir/package.json').private")"
  if [ "$private" = "true" ]; then continue; fi
  if ! npm view "$name@0.0.0-stage" version >/dev/null 2>&1; then echo "$name has no 0.0.0-stage on npm: left alone"; continue; fi
  if [ -n "$(npm view "$name@0.0.0-stage" deprecated 2>/dev/null)" ]; then echo "$name@0.0.0-stage is deprecated already: left alone"; continue; fi
  if [ -n "$dry" ]; then echo "would deprecate $name@0.0.0-stage: \"$reason\""; continue; fi
  echo "== $name@0.0.0-stage: deprecating"
  if ! npm deprecate "$name@0.0.0-stage" "$reason"; then failed="$failed $name"; fi
done
if [ -n "$failed" ]; then
  echo "Not deprecated:$failed. Run the script again for them (npm whoami says whether you are logged in)." >&2
  exit 1
fi
