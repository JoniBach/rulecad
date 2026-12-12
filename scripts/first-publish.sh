#!/bin/bash
# A package npm has never seen can't be published by the release workflow: npm only trusts a workflow for a package
# that already exists. This publishes each such package once from your terminal and then trusts the workflow for it,
# so every later release needs no terminal. npm asks you to approve in the browser (two-factor) for each step: let
# each finish before answering the next.
#   scripts/first-publish.sh                  every package that isn't on npm yet
#   scripts/first-publish.sh fixings frames   just these (folder names under packages/)
#   scripts/first-publish.sh --dry-run        make the same checks, say what it would publish, and publish nothing
# A package that is already on npm is left alone. Before anything goes out it checks, and stops if any fails:
#   - the checkout has no uncommitted or untracked files (what is published is what is committed);
#   - the commit checked out is on origin/main (fetched first), so the first version is code main has, tested by CI;
#   - each package's own tests pass here (packages/<dir>/test.mjs and packages/<dir>/test/*.test.mjs).
# The packages go out in the order scripts/publish-plan.mjs gives (plan()): each after the new packages it depends on.
# Naming a package whose new dependency is not named too is refused.
set -euo pipefail
cd "$(dirname "$0")/.."
dry=""; dirs=()
for a in "$@"; do if [ "$a" = "--dry-run" ]; then dry="yes"; else dirs+=("$a"); fi; done

if [ -n "$(git status --porcelain)" ]; then
  echo "The checkout has uncommitted or untracked files (git status lists them): commit or remove them first, so that what is published is what main has." >&2
  exit 1
fi
if ! git fetch --quiet origin main; then
  echo "Could not fetch origin/main, so cannot tell whether this commit is on main: check the network and try again." >&2
  exit 1
fi
if ! git merge-base --is-ancestor HEAD origin/main; then
  echo "The commit checked out ($(git rev-parse --short HEAD)) is not on origin/main: a first publish is made from main. Merge it first, then check out main and pull." >&2
  exit 1
fi

# The folders to publish, in order (what npm has already is said on stderr)
new="$(node scripts/publish-plan.mjs --first ${dirs[@]+"${dirs[@]}"})"
if [ -z "$new" ]; then echo "Nothing new to publish."; exit 0; fi
if [ -n "$dry" ]; then
  for dir in $new; do echo "would run the tests of packages/$dir, publish $(node -p "const p = require('./packages/$dir/package.json'); p.name + '@' + p.version") and trust the workflow for it"; done
  exit 0
fi

# Every package's tests first, so that a failure publishes nothing
for dir in $new; do
  files=()
  if [ -f "packages/$dir/test.mjs" ]; then files+=("packages/$dir/test.mjs"); fi
  for f in packages/"$dir"/test/*.test.mjs; do if [ -f "$f" ]; then files+=("$f"); fi; done
  if [ "${#files[@]}" -eq 0 ]; then echo "packages/$dir has no tests (test.mjs or test/*.test.mjs): add some before its first publish." >&2; exit 1; fi
  echo "== packages/$dir: tests"
  if ! node --test --test-concurrency=2 "${files[@]}"; then
    echo "packages/$dir's tests failed: nothing was published. Put them right on main first." >&2
    exit 1
  fi
done

node scripts/types.mjs >/dev/null # the declarations each package ships, which are never committed
for dir in $new; do
  name="$(node -p "require('./packages/$dir/package.json').name")"
  echo "== $name: first publish"
  npm publish --workspace "packages/$dir" --access public
done
# shellcheck disable=SC2086
scripts/trust.sh $new
echo
# npm takes a few minutes to process a new package before the registry shows it: say which it is, and how to look
echo "On npm:"
for dir in $new; do
  name="$(node -p "require('./packages/$dir/package.json').name")"
  echo "  $name $(npm view "$name" version --prefer-online 2>/dev/null || echo "published, still being processed by npm: look again in a few minutes with 'npm view $name version'")"
done
echo "Later releases go out through the workflow: bump a version, merge, done."
