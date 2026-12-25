# @rulecad/model-link

Share a printable model as a link. The model is compressed into the URL's `#fragment`, which browsers never send to
the server, so a public web page can open a private design and nothing is uploaded. It also writes STL files, and 3MF
files in Bambu Studio's project layout with each part on its own filament (AMS) slot. No dependencies: it uses the
browser's own `CompressionStream`, which Node 22.13 or later has too.

```js
import { fromParts, encode, decode, stl, threemf } from '@rulecad/model-link';

const triangles = [[[0, 0, 0], [40, 0, 0], [0, 30, 0]]], logoTriangles = [[[5, 5, 0], [15, 5, 0], [5, 15, 0]]]; // yours
const model = {
  title: 'Soap tray', version: '1.0.0',
  ...fromParts([
    { name: 'tray', triangles },                                  // [[[x, y, z] ×3], …], mm, Z up
    { name: 'logo', triangles: logoTriangles, slot: 2 },          // printed in the AMS's second filament
  ]),
};
const link = `https://your-viewer.example/#m=${await encode(model)}`;

const back = await decode(link.split('#m=')[1]);
const stlBytes = stl(back);              // Uint8Array, binary STL
const zip = await threemf(back);         // Uint8Array, a .3mf (one object, two parts on slots 1 and 2)
```

A JSCAD solid becomes a part's `triangles` with `triangles()` from `@rulecad/printcheck` (`npm install
@rulecad/printcheck`; it reads the solid as plain data, transforms and all):

```js
import jscad from '@jscad/modeling';
import { triangles } from '@rulecad/printcheck';
import { fromParts, encode } from '@rulecad/model-link';

const tray = jscad.primitives.cuboid({ size: [40, 30, 4], center: [0, 0, 2] });
const link = `https://your-viewer.example/#m=${await encode({ title: 'Tray', ...fromParts([{ name: 'tray', triangles: triangles(tray) }]) })}`;
```

- **Precision:** corners are snapped to a grid about 1/5000 of the model's size, and shared corners are stored once. The
  model's `q` is the grid in mm, and a corner moves by up to half of it along each axis. The whole model has one grid, so
  a 20 mm bracket in the link of a 600 mm frame sits on the frame's 0.1 mm grid, not the 0.001 mm of a link of its own.
- **Many copies of one shape** (nine keycaps): `fromShapes()` stores each shape once and a transform per copy, and
  `decode()` expands them.
- **Things that move:** a model can carry `motion`: its items, the joints between them (fixed, revolute, prismatic,
  cylindrical, ball, path), named poses, and which item each part moves with. `jointValues(motion, pose)` gives every
  joint's values, followers included, and `placeItems(motion, values)` gives where each item is. The page uses these
  for its sliders, and `cad` uses the same functions to place an assembly, so both agree. The format is described at
  the top of `motion.mjs`. What each joint type means (its values, how it moves its child, whether a motor turns or
  slides it) is one table, `JOINTS`; `jointType(name)` looks a type up in it, and gives nothing for a name that is not
  one of its own entries, such as `"__proto__"` from a crafted link. `DOFS` is the same table read by kind.
- **The transform sums:** an item's place is a 3 × 4 transform, 12 numbers by rows. `@rulecad/model-link/matrix` gives
  the sums on them that `cad` and the page share: `mul(m, n)` (n, then m), `inv(m)` (a rigid one undone) and
  `turn([x, y, z])` (turned about x, then y, then z, in degrees, as an assembly's `rotate`). Import them from there:
  `import { mul, inv, turn } from '@rulecad/model-link/matrix'`. The main entry still gives them for one release, the
  same functions, marked deprecated.
- **A machine's link:** a model can carry `task` (the tool's anchor and the plane it moves on, with what the margins read), `steps` (a step file cut down by `compactSteps(file)`, small enough for a link), `wires` (routes drawn faint, never parts) and `build` (the build page's text and numbers). All of it is checked as data when a link is decoded, and a page never runs any of it. The formats are in the comment at the top of the "a machine's link" section in `fields-machine.mjs`.
- **A build's words:** `fastenerText(f)` says one fastening of a build step in words: the fit, its screws by count and
  name, the key that turns them and how tight (`lid to box (2 × M3 cap 12) with a 2.5 mm hex key, to 0.6 N m`). A
  printed bolt is said as one: `to 0.2 N m and no further (a printed bolt, turned by hand, not tightened)`. `cad order`
  and the model page's build page both write with it, so a shared link says what cad says.
- **Safety:** links are data, never code. `decode()` checks the format and sizes (`LIMITS`), refuses damaged links,
  and refuses links from a newer format version. A part's filament slot must be a whole number from 1 to 16, and a
  board's fab file must be a zip holding only a board's files (Gerbers, drill files, parts list, placement and notes,
  by their file extensions), so a link can't put text of its own into a 3MF or hand out any other file. The 3MF writers
  refuse a slot that isn't a whole number from 1 to 16 too. The rules card's lines must each be a name, a value and
  perhaps a unit; the build page's parts must be in the form the page reads; and every piece of text, wherever it is
  in the link, is held to `LIMITS.text` (a flat view's drawing and a fab file's bytes have limits of their own).
  `encode()` makes the same checks and throws an error saying what is wrong, so a link the page would turn away is
  refused when it is made, not when someone opens it.
- **One table of fields:** every field a link may hold is described once, in a table in `fields.mjs` (`FIELDS`
  lists their names), and every check reads it. A refusal names the field that is wrong by its path and says what it
  should be: "broken motion: motion.joints[3].dofs must be 1 [least, most, value] for a revolute joint, not 2".
  `check(model)` gives the same as findings, `{ level, text, code: 'link.data', values: { path } }`. A field the table
  doesn't have (from a newer cad, say) is not refused: `decode(token, { warnings })` leaves it out of the model and
  adds a warning to `warnings`, and `check()` gives it as a `warn` finding. `encode()` refuses one, so a link made
  today holds only what the page reads.
- **Short links:** `parseHash(location.hash)` also reads `#s=<id>`, a GitHub Gist holding the data, and
  `fromGist(id)` fetches it without signing in. GitHub answers about 60 such requests an hour from one internet
  connection; past that the error (code `link.limit`) says in how many minutes to try again.
- **How long a link can be:** browsers open an address only up to about 2 million characters (Chrome opened 2.03
  million and failed on 3 million; a link is about 6 characters a triangle). `encode(model)` refuses a token longer than
  `LIMITS.address` (2,000,000 characters), with a message giving its length and what to do. A token for a short link's
  Gist can be any length: `encode(model, { target: 'gist' })` holds it only to the model's own limits (400,000
  triangles, 200,000 corners). Links made before still open: `decode()` reads any length.
- **Reading an STL:** `fromSTL(bytes)` gives the triangles of a binary or text STL. A few bytes of padding after a
  binary file's last triangle (under the 50 that one more would take) are left unread; more than that is refused, with
  how many bytes are extra. It also refuses a file of more triangles than a link holds (`LIMITS.triangles`);
  `fromSTL(bytes, { limit: 2e6 })` reads up to that many (`Infinity` for any), for a page that only shows and checks
  a model.
- **The file says who made it:** `stl(m, keep, { generator })` and `threemf(m, keep, { generator })`; the default is
  `rulecad`.
- **Reproducible files:** a 3MF records the day it was made; `bambu3mf(objects, { date: '2026-10-14' })` fixes it, so
  the same model gives the same bytes.
- `bambu3mf([{ name, parts: [{ name, triangles, slot }] }])` writes a 3MF from triangles directly. It has been
  checked by loading the files back into Bambu Studio; other slicers read the same file as plain objects.
- **On the bed:** each object of a 3MF stands on the bed (its lowest point at z = 0) with its middle at the bed's
  centre, wherever it was drawn. Several keep their places, the group centred, when none overlaps another seen from
  above and they fit the bed; otherwise they go side by side in rows, and a set that can't fit one bed is refused with
  a message saying so (the error is marked `tooMany: true`, so a program can tell it from any other failure and offer
  fewer parts, as the model page does). `bambu3mf(objects, { bed: [250, 210], gap: 5 })` sets the bed (256 mm by
  default) and the gap between objects laid side by side.
- **The material:** `bambu3mf(objects, { material: 'PETG' })`, and `threemf(m)` for a link with a `material`, name it
  in the model's metadata (`rulecad:material`) and as each filament slot's type (`filament_type` in
  `Metadata/project_settings.config`), so a slicer can show it. Without a material the file has neither.
- `stlFile([triangles, …], { name })` writes a binary STL of parts given as triangles, one mesh, each part mended as
  for the 3MF: what `stl(m)` writes from a link.
- `zip([[name, text], …])` writes a ZIP of text files, with the platform's own compression (no library).

## Reading a model back

`decode(token)` gives a model; `partsOf(m)` lists its parts and `triangles(m, part)` gives a part's triangles in mm
(`triangles(m)` gives them all). `fromSTL(bytes)` reads an STL file into the same triangles:

```js
import { decode, encode, fromParts, fromSTL, partsOf, stl, triangles } from '@rulecad/model-link';

const corner = [[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 10]]; // a small solid: four corners, four faces
const faces = [[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]].map((f) => f.map((i) => corner[i]));
const token = await encode({ title: 'Corner', ...fromParts([{ name: 'corner', triangles: faces }]) });

const model = await decode(token);
for (const part of partsOf(model)) {
  const [name, role] = part;                    // then its label, its first triangle, how many, and its slot
  console.log(name, role, triangles(model, part).length, 'triangles');
}
console.log(fromSTL(stl(model)).length, 'triangles in the STL');
```

```text
corner part 4 triangles
4 triangles in the STL
```

The file writers (`stl`, `stlFile`, `threemf`, `bambu3mf`) mend each part as they write it, so a file can hold a few
more or fewer triangles than the model: a face is split where a neighbour's corner lies along its edge, a pinhole less
than a millimetre round is closed, and faces with no area are dropped.

## Stability

Experimental: what this package offers may change in any minor version (0.8 to 0.9), and never in a patch (0.8.1 to
0.8.2), which only fixes faults. [STABILITY.md](https://github.com/JoniBach/rulecad/blob/main/STABILITY.md) says what each version number
promises, and how a part of the kit is deprecated before it is removed.
