# Seeded defects

A check that passes what it should fail is the hardest fault to see: nothing goes red. This folder holds small cases
that are each wrong in exactly one way, with the finding the check must give for them. `test/defects.test.mjs` runs
every case through its check on every `npm test`, in CI on every system; the cases of a slow check (a lamina's, a
minute or two each) run in `test/defects-slow.test.mjs` instead, so the quick job on a pull request still runs the rest.

Each case has a **good twin**: the same shape made right, which must pass. A fix that simply failed everything would
turn its twin red. Where the fault is a check failing what it should pass (a false failure), the twin is the same
shape truly wrong, which must still fail.

## A case

A case is two files side by side in the folder of its check:

- `<name>.json` or `<name>.mjs`: the input. A `.json` file is the input as it is. An `.mjs` file builds it, for a mesh
  too big to write out by hand: its `export default` is the input, or a function that returns it. Files and folders
  whose names start with `_` are helpers the cases share (`printcheck/_mesh.mjs`), not cases.
- `<name>.expect.json`: what the check must say.

and its twin is `<name>.good.json` (or `.mjs`) with `<name>.good.expect.json`. The runner refuses a case with no twin,
an input with no expectation, and a field it does not know.

## The expectation

| Field | What it says |
|---|---|
| `check` | which check reads the input (the list below) |
| `about` | one plain sentence: what is wrong with the case, or right with the twin; shown when it fails |
| `finding` | the review finding it comes from, if any (`foundations-3`) |
| `code` | the finding code the check must give; a list means any one of them |
| `level` | the level that finding must have; a list means any one of them |
| `text` | optional: words the finding's text must hold (not minding capitals) |
| `must_not` | optional: findings the check must not give. A code alone means that code at `warn` or `fail` (a pass, or an `info` note, is no fault); `{ "code", "level", "text" }` matches on each field given |
| `within_ms` | optional: the most time the check may take, in milliseconds |
| `todo` | the ticket that fixes the fault, `"#123 its title"`, while it is open (never on a twin) |

A case marked `todo` still runs, but a failure does not fail the suite: the fault shows as todo in the test report
until it is fixed. A todo case that passes is listed at the end of the run. The pull request that fixes the fault
takes `todo` out of its `.expect.json`, so the case guards the fix from then on.

## The checks

Each check is a file of its own in `checks/`, named for it: `checks/printcheck.mjs` is the check `printcheck`. Its
opening comment says what input it takes and what findings it gives; where a library gives an answer rather than
findings (fit gives a gap, versions a release kind), the finding codes are the check's own, and that comment lists
them. `checks.mjs` reads the folder and builds the list, in name order; a case that names a check with no file there is
refused, with the names of the checks there are, and a check that no case reads fails the suite.

The checks today: `beam-ops`, `fit`, `frame-sizing`, `gears`, `keyboard-layout`, `lamina` (slow), `lint`,
`model-link`, `pcb`, `printcheck`, `screwload`, `variables` and `versions`. The folder is the list: one added since
is there, not here.

### A new check

A new check is a new file, `checks/<name>.mjs`, and never an edit to a file that is already there: every pull request
that added a check to one shared file used to add it at the same two places, so any two in flight collided. The file
holds its own imports and exports `check`, a function from a case's input to findings `{ level, code, text }` (or a
promise of them). It opens with a comment saying what input it takes and what findings it gives. A check whose cases
take a minute or more each also exports `slow = true`: its cases then run in `test/defects-slow.test.mjs`, so the
quick job on a pull request still runs the rest. A library loaded only for its check's cases (a big one) is imported
inside the function, not at the top, so the other cases do not wait for it.

```js
// fit. Input: { a, b, reach }, two solids as faces. Findings: fit.overlap (fail) where they run into each other,
// else fit.clear (pass, text "gap <mm> mm").
import { closestAt } from '@rulecad/fit';

export const check = ({ a, b, reach = 2 }) => {
  const r = closestAt(a, b, reach);
  return [r.overlap ? { level: 'fail', code: 'fit.overlap', text: '…' } : { level: 'pass', code: 'fit.clear', text: `gap ${r.gap} mm` }];
};
```

Then add its cases, each with its good twin, in a folder named for the check.

## A worked example

printcheck counted a whole flat underside as resting on a breakaway support when the centre of each of its triangles
was over a support. `printcheck/breakaway-centroid.mjs` builds the shape that shows it, a 40 mm slab 0.2 mm above a
14 mm pad:

```js
import { box, printer } from './_mesh.mjs';
export default { triangles: [...box([-20, -20, 10], [20, 20, 12]), ...box([-7, -7, 0], [7, 7, 9.8])], printer };
```

`printcheck/breakaway-centroid.expect.json` says that 13 mm of slab hanging free on each side is a ledge (shown as
it was while the fault was open: the pull request that fixed it took the `todo` line out):

```json
{
  "check": "printcheck",
  "about": "a 40 mm slab on a 14 mm breakaway pad hangs 13 mm free each side, so it is a ledge, not wholly supported",
  "finding": "foundations-3",
  "code": "print.ledge",
  "level": "warn",
  "todo": "#407 Hardening 2.50: printcheck judges supports by the area they cover and catches short steep overhangs"
}
```

Its twin, `breakaway-centroid.good.mjs`, puts the same slab over a pad as big as itself, and
`breakaway-centroid.good.expect.json` asks for `print.breakaway` at `pass` with no `print.ledge`. Run the folder
alone with `node --test test/defects.test.mjs` (and `test/defects-slow.test.mjs`); set `DEFECTS_SHOW=1` to print every finding each check gave.

## The cases

The folders are the list of cases: each case's `about` says what is wrong with it, and its `todo` names the ticket
while the fault is open. So a new case, like a new check, is new files only, with no list here to add a line to (a
shared list is where two pull requests collide). `DEFECTS_SHOW=1` prints each case's findings as it runs, and the
test report names every case with its check and the finding it must give.

## cad's own checks

A check that `cad check` makes of a whole workspace (an assembly's joints, a fasten, a release) needs a workspace and
the command, not one input to one library, so its cases are tests in `packages/cad/test/`, by the same rule: each
builds a design wrong in one way and expects the finding's code at fail or warn, beside its good twin, and a fault
still open is marked `todo` with its ticket (`test(name, { todo: '#523 …' }, fn)`). Cases gathered for a review's
gaps are in files named for the area, `assembly-defects.test.mjs` and `release-cases.test.mjs`, and the cases that
gave every remaining code its fault (issue #390) in `<area>-defects.test.mjs` (edit, measured, workspace, fea,
assembly-fits, assembly-holds, motor-shaft, machine, frame, jig, gear). `node scripts/check-codes.mjs` lists every
finding code `cad` gives that has no such case yet, from either place.
