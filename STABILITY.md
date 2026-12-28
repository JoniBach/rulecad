# Stability

What a rulecad version number promises, what may change without warning and what may not, and how a part of the kit is
taken away. It holds for every package in `packages/`.

A few words used here:

- **Patch, minor:** the last and the middle number of a version. 0.8.1 to 0.8.2 is a patch; 0.8.2 to 0.9.0 is a minor.
- **Caret range:** how npm records a dependency by default, such as `"^0.8.1"`. Before 1.0 it takes any later patch of
  the same minor (0.8.2, 0.8.3) and never the next minor (0.9.0).
- **Refuse:** stop with a message naming what is wrong, rather than build. **Fail:** a check's finding at its worst
  level, which stops `cad check` passing.

## What a version number says

Every package is below 1.0. Until it reaches 1.0:

- **A patch fixes faults, and nothing else.** A design that built and passed its checks still builds and passes them.
  No name, option, field or command is taken away or renamed, and no printed size moves unless the fix is to that size
  (the change note says so).
- **A minor may add, change or break.** Anything that newly fails a design that passed, or refuses input that was
  taken (a new check, a stricter limit, a field newly refused), is a minor, even when it is the fix for a fault. So is
  anything new: a name, an option, a command, a rule set.
- So a project whose dependencies are caret ranges, as `npm create rulecad` writes them, takes fixes on its own and
  never a change that could stop its designs building. To take a minor, raise the range (`npm install @rulecad/cad@0.21`)
  and read the package's CHANGELOG first.

A change note's `bump:` says which it is (`patch` or `minor`, CONTRIBUTING.md, Releasing), and the reviewer of a pull
request holds it to the rule above. A version 1.0 or later will follow npm's usual meaning (a major for anything that
breaks), and this page will say so before it is published.

This is about the kit's own versions. The versions **you give your designs** (`cad release`, `@rulecad/versions`)
follow a rule of their own, made for printed parts: a major is a change to what other parts fit against. The
versions package's README explains it.

## Taken away in two steps

A name, an option, a field of a file or a command that is to go is first **deprecated**: it still works, for at least
one minor, and says that it will go and what to use instead (in a warning or a finding where it is used, in the
package's README, and under `### Deprecated` in the CHANGELOG). It is **removed** in a later minor, under
`### Removed`. An experimental part (below) may skip the first step, but never in a patch.

## Stable and experimental

- **Stable:** meant to be kept. It changes only as above: added to in a minor, and taken away only after a minor in
  which it was deprecated.
- **Experimental:** may change in any minor, without a deprecation first. Never in a patch.

Until the owner of the kit names the parts that are stable, **every package and every subpath below is experimental**.
Two formats are versioned on their own, and their READMEs already say how; they keep that promise in every release:

- the answers `cad` gives with `--json`: their `format` field (`rulecad.check/1`) goes up when a key is taken away or
  renamed, or what a key means changes (the cad README, "What `--json` answers");
- model links: `decode()` reads every earlier link format, and refuses a link from a newer one by name (the model-link
  README, "Safety").

| Package | What it offers | Status |
|---|---|---|
| `@rulecad/cad` | the `cad` command, its options and what it prints | experimental |
| `@rulecad/cad` | subpaths `./workspace`, `./rules`, `./design`, `./layout`, `./assembly`, `./versions`, `./status`, `./releases`, `./preview`, `./targets`, `./threemf`, `./host`, `./host-node`, `./links`, `./edit`, `./explain`, `./schema`, `./errors`, `./optimise`, `./check`, `./codes` | experimental |
| `create-rulecad` | `npm create rulecad` and the workspace it writes | experimental |
| `@rulecad/fea` | main entry; `./threads`, `./frame`, `./layout`, `./geom`, `./codes`, `./worker` | experimental |
| `@rulecad/fit` | main entry; `./codes`, `./worker` | experimental |
| `@rulecad/fixings` | main entry; `./check`, `./codes` (`./internal` is for the kit's own packages, never stable) | experimental |
| `@rulecad/flexures` | main entry; `./bistables`, `./pivots`, `./lattices`, `./inputs`, `./codes` | experimental |
| `@rulecad/frames` | main entry; `./check`, `./guides`, `./panels`, `./joints`, `./codes` | experimental |
| `@rulecad/gears` | main entry; `./diagram`, `./codes` | experimental |
| `@rulecad/keyboard-layout` | main entry; `./codes` | experimental |
| `@rulecad/model-link` | main entry; `./matrix`, `./codes` (the link format: as above) | experimental |
| `@rulecad/motors` | main entry; `./diagram`, `./codes` | experimental |
| `@rulecad/pcb` | main entry; `./codes` | experimental |
| `@rulecad/printcheck` | main entry; `./codes`, `./worker` | experimental |
| `@rulecad/robots` | main entry; `./codes` | experimental |
| `@rulecad/rules` | the rule sets, each a file (`./*`) | experimental |
| `@rulecad/shapes` | main entry; `./codes` | experimental |
| `@rulecad/smooth` | main entry | experimental |
| `@rulecad/topopt` | main entry; `./codes`, `./worker` | experimental |
| `@rulecad/variables` | main entry; `./codes` | experimental |
| `@rulecad/versions` | main entry; `./codes` | experimental |
| `@rulecad/viewer` | the model page and its files | experimental |

A test, `test/stability.test.mjs`, fails when a package or a subpath is missing from this table, or a package's README
does not link here.

## Where changes are written

- Each package's `CHANGELOG.md`: a section for every version on npm, newest first, under the headings `### Added`,
  `### Changed`, `### Deprecated`, `### Removed` and `### Fixed`.
- The package's GitHub Release, which opens with that version's CHANGELOG section.
- [What's new](https://jonibach.github.io/rulecad/docs/whats-new/) on the documentation site: the newest section of
  every package's CHANGELOG, on one page.
