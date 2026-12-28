# Use it in a browser

The kit's libraries (fixings, frames, motors, flexures, gears, shapes and the rest of the small packages) are plain
JavaScript modules that run in a web page as they are, with no build step. This guide shows the three ways to load
them in a page: from a CDN with an import map, from a CDN with nothing else, and from your own copy of the files. The
`cad` command, `@rulecad/pcb`, the viewer and `create-rulecad` are tools for your computer, not for a page.

The words used:

- **CDN** (content delivery network): a website that serves the packages published on npm, file by file, to any page.
  This guide uses jsDelivr (`cdn.jsdelivr.net`) and esm.sh.
- **Import map**: a block of JSON in the page that tells the browser where each package name is, so a module can say
  `import { hole } from '@rulecad/fixings'` and the browser knows which file that is.
- **Rule set**: a file of figures in `@rulecad/rules`, such as `pla` (the plastic) or `m3` (the screw thread), each
  figure with where it comes from.

## 1. From a CDN, with the kit's import map

This is the way to use when a page uses more than one of the libraries. The documentation site publishes an import
map for every release, made from what each package exports:
[jonibach.github.io/rulecad/docs/importmap.json](https://jonibach.github.io/rulecad/docs/importmap.json). It names
every library, each of its subpaths, the rule sets, JSCAD (`@jscad/modeling`, which the libraries draw their solids
with) and Manifold, all on jsDelivr at the versions that were released together.

A browser cannot read an import map from another file, so copy the text of that file into your page, in a
`<script type="importmap">` block before any module:

```html
<!doctype html>
<meta charset="utf-8">
<script type="importmap">
{ "imports": { "...": "paste the contents of importmap.json's \"imports\" here" } }
</script>
<script type="module" src="./main.mjs"></script>
```

Then a module of your own, `main.mjs`, imports the libraries by name. This one works out an M3 screw's hole and cuts
it from a plate, reads a NEMA 17 motor's mounting holes and an aluminium beam's size, and works out a PLA spring:

```js
import { booleans, primitives, measurements } from '@jscad/modeling';
import * as fixings from '@rulecad/fixings';
import * as motors from '@rulecad/motors';
import * as frames from '@rulecad/frames';
import { leafModel, flexureMaterial } from '@rulecad/flexures';
import pla from '@rulecad/rules/pla.mjs';

// the rule sets this page reads, each fetched now and no other: the M3 thread, the motor and the beam
await fixings.load(['m3']);
await motors.load(['nema17']);
await frames.load(['profile-2020-misumi-hfs5']);
const { fixingModel, hole } = fixings,
  { motorModel } = motors,
  { profileModel } = frames;

const m3 = fixingModel('M3x12 cap'); // an M3 cap screw, 12 mm long
const plate = booleans.subtract(
  primitives.cuboid({ size: [20, 20, 6], center: [0, 0, 3] }),
  hole(m3, { depth: 6, at: [0, 0, 6] }), // the hole it passes through, as the kit's printer prints it
);
const nema17 = motorModel('nema17');
const beam = profileModel('2020-misumi-hfs5');
const r = pla.rules;
const material = flexureMaterial({
  modulus: r.modulus.value,
  strength: r.strength.value,
  density: r.density.value,
  name: 'PLA',
});
const spring = leafModel({ length: 40, thickness: 1.26, width: 8 }, material);

document.body.append(
  `M3 clearance hole: ${m3.figures.clearance.value} mm. `,
  `The plate: ${measurements.measureVolume(plate).toFixed(0)} mm³. `,
  `NEMA 17 holes: ${nema17.mount.spacing} mm apart. `,
  `The beam: ${beam.width} × ${beam.height} mm. `,
  `A 40 mm PLA leaf spring: ${spring.stiffness.toFixed(2)} N/mm.`,
);
```

fixings, frames and motors load their rule sets when asked, so a page fetches only the sets it uses: `await
frames.load(['profile-2020-misumi-hfs5'])` fetches that profile's set and the sets it names (its slot, its bore's
thread), and nothing else. A call that reads a set not loaded yet is refused with `rules.not-loaded`, which names the
set and the load to make; `load()` with no names loads every set, and `load(['slot_nut'])` every set of a part.

Serve the folder (step 3 says how) and open the page. The kit's own test (`test/cdn.browser.mjs`) runs this example
through the published map.

## 2. From a CDN, with nothing else

For a quick try of one library, import it by its full address. Both of these work with no import map:

```text
https://esm.sh/@rulecad/fixings
https://cdn.jsdelivr.net/npm/@rulecad/fixings/+esm
```

Each CDN rewrites the library's own imports (JSCAD, the rule sets, the other libraries) to addresses of its own. Put
the version after the name (`@rulecad/fixings@<version>`) so the page keeps working when a new one comes out.

fixings 0.8.0, frames 0.9.0, motors 0.6.0 and flexures 0.15.0, and the releases before them, read their rule sets as
JSON files (flexures through fixings), which neither CDN can hand on as a module: esm.sh fails with "Failed to fetch
dynamically imported module", jsDelivr with "Unexpected identifier 'assert'". For one of those, add `?bundle` to the
esm.sh address (`https://esm.sh/@rulecad/fixings@0.8.0?bundle`), which joins the library and its data into one file.

## 3. From your own copy of the files

Install the libraries and JSCAD into your project, as for Node:

```sh
npm install @rulecad/fixings @rulecad/frames @jscad/modeling
```

A browser loads modules only from a web address, never from a file opened from disk, so serve the folder: any small
web server does, such as `npx serve .` or `python3 -m http.server`, then open `http://localhost:3000/` (or the
address it prints).

The page needs two things the CDN did for you:

- **An import map pointing at `node_modules`.** Take the published map and change each address from
  `https://cdn.jsdelivr.net/npm/<name>@<version>/` to `/node_modules/<name>/`, keeping the file name after it:
  `"@rulecad/fixings": "/node_modules/@rulecad/fixings/fixings.mjs"` and
  `"@rulecad/rules/": "/node_modules/@rulecad/rules/"`. Keep only the packages you installed.
- **A small module for JSCAD.** `@jscad/modeling` ships for browsers only as a script that sets a global
  (`dist/jscad-modeling.min.js`), so the libraries cannot import it as it is. Save these lines as `jscad.mjs` beside
  your page and point the map's `"@jscad/modeling"` at `/jscad.mjs`:

```js
import '/node_modules/@jscad/modeling/dist/jscad-modeling.min.js';
const jscad = globalThis.jscadModeling;
export default jscad;
export const { booleans, colors, curves, expansions, extrusions, geometries, hulls, maths, measurements, minkowski, modifiers, primitives, text, transforms, utils } = jscad;
```

A bundler (esbuild, Vite, webpack) needs neither: it reads the packages' exports as Node does.

## The rule sets as modules

Every rule set in `@rulecad/rules` comes in two forms with the same figures: `pla.json`, and `pla.mjs`, a module whose
default export is the same object. The libraries use the `.mjs` form, so they load everywhere. In your own code:

- `import pla from '@rulecad/rules/pla.mjs'` works everywhere: Node, a bundler, an import map and both CDNs.
- `import pla from '@rulecad/rules/pla.json' with { type: 'json' }` works in Node, in a bundler and through an import
  map, but not through esm.sh or jsDelivr's `+esm`.
- `await (await fetch(url)).json()` reads any rule set file as data, such as one of your own.

## Heavy work off the page's thread

A print check of a large model, a fit between two big meshes, a fine finite-element solve and above all a topology
optimisation take from a second to minutes, and a page that runs them on its own thread stops answering meanwhile.
`@rulecad/printcheck`, `@rulecad/fit`, `@rulecad/fea` and `@rulecad/topopt` each offer `./worker`
(`import { printcheckWorker } from '@rulecad/printcheck/worker'`), which runs the same functions in a Web Worker and
gives each call as a promise: `await printcheckWorker().check(faces, printer)`. topopt's reports each step as it goes
and can be stopped part way. A worker cannot use the page's import map, so each package ships its worker's module
built into one file, `dist/worker.mjs`, that needs none; it loads the same way from a CDN and from your own copy of
the files. With a bundler, make sure that file is served too, and give its address as `{ url }` if it moves. Each
package's README says more under "Run it in a worker".
