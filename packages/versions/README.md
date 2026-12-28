# @rulecad/versions

Semver for physical parts. For software, a major version means "your code may break". For a printed part it means
**"an earlier print may no longer fit"**. So the version follows the part's *interface*: the measurements other parts
depend on, like a keycap's stem slot or a case's screw holes.

| Change | Bump |
|---|---|
| An interface value changed or went away; a named variant changed; an interface tweak range lost values (3 to 6 became 4 to 5) | **major**: old prints may not fit |
| A new interface value, option, variant or tweak range; an interface tweak range that only gained values (4 to 5 became 3 to 6); a rule set added to `uses` | **minor**: nothing that fitted stops fitting |
| Anything else: tolerances that aren't interface, a tweak range that isn't interface, the shape's code, a rule's value, a rule set dropped from `uses`, print settings | **patch** |

```js
import { compare, bump } from '@rulecad/versions';
import { resolve } from '@rulecad/variables';

const shapeCode = 'export const main = () => cuboid({ size: [20, 10, 4.2] });'; // the design's own code, as text
const snapshot = (object, js) => ({ object, entries: resolve(object).entries, js });
const before = snapshot({ variables: { slot: { value: 4.2, interface: true } } }, shapeCode);
const after  = snapshot({ variables: { slot: { value: 4.25, interface: true } } }, shapeCode);

compare(before, after)   // { kind: 'major', reasons: [{ kind: 'major', text: 'interface slot 4.2 → 4.25' }] }
bump('1.4.2', 'major')   // '2.0.0'
```

A snapshot needs all three of `object`, `entries` and `js`: `compare` refuses one without, saying which it lacks.
Every reason is a short line you can put straight into a changelog. Where releases are kept is up to you (git tags,
files, a database): this package only reads and compares.

`satisfies(version, range)` handles `^1.2.0`, `~1.2.0` and `1.2.0`, so an assembly can say which versions of a part it
takes. One difference from npm: `^0.2.0` accepts `0.3.0`, because here a minor release never breaks a fit, even before
1.0. Also exported: `parse`, `newer` and `bigger`.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
