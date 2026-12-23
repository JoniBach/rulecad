#!/usr/bin/env node
// The gallery: a picture of each of the kit's showcase designs, made by `cad preview`, and the page that shows them,
// docs/guides/gallery.md (issue #437). The front pages (the root README, cad's README, TUTORIAL.md and EXAMPLES.md) show
// some of the same pictures, so a visitor on GitHub or npm sees what the kit makes before reading how.
//
//   node scripts/gallery.mjs              every picture, then the page
//     --only <slug>   only that picture (given more than once, each); the page is written all the same
//     --page          only the page, from the pictures already there
//     --list          each picture's name, workspace and design, one a line
//
// Where the designs come from:
// - starter: the workspace `npm create rulecad` makes, as it comes;
// - tutorial and examples: that workspace with every file TUTORIAL.md or EXAMPLES.md writes, in order, and the commands
//   in them that make files (`cad new`, `add`, `set`, `kit`, `export`, `measure`), so each design is the one the
//   document shows; the checks the document runs are the tests' to run (packages/cad/test/examples.test.mjs);
// - bench and thin-picro: a copy of the example workspace in examples/.
// Each workspace is made in .cache/gallery/ in this checkout (git ignores it), never in examples/ itself: cad copies
// the kit's rule sets into a workspace that lacks them. A workspace's own .cache is kept from one run to the next, so an
// optimisation already worked out is read back, not worked out again (keyed as the examples sweep keys it).
//
// Each picture is cad preview's six views, made smaller (900 × 600) and written to docs/gallery/<slug>.png. The pages
// name a picture by its address on raw.githubusercontent.com, so npm's page for a package shows it too, and none of
// them goes into a package's files: a picture made on a branch shows once the branch is merged. Rendering needs Chrome
// (packages/cad/lib/preview.mjs) and takes about 20 minutes for every picture with nothing kept from a run before (8
// of them the macropad's, whose board is routed); no test renders.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
/** Where a picture of the repository is, for a page outside it: GitHub's own address for the file on main */
export const RAW = 'https://raw.githubusercontent.com/JoniBach/rulecad/main/';
/** The pictures' folder, from the repository's root */
export const PICTURES = 'docs/gallery';
/** The gallery page, from the repository's root */
export const PAGE = 'docs/guides/gallery.md';
const CAD = path.join(ROOT, 'packages', 'cad', 'bin', 'cad.mjs');
const CREATE = path.join(ROOT, 'packages', 'create-rulecad', 'index.mjs');
const WIDTH = 900;
// (a guide's links are read from the repository's root on the docs site and from its own folder on GitHub, so the
// gallery page names the documents it links to by their address on GitHub, as the other guides do)
const BLOB = 'https://github.com/JoniBach/rulecad/blob/main/';

/**
 * Where each picture's design comes from, and how a reader makes the same workspace.
 * @type {Record<string, { doc?: string, copy?: string, how: string }>}
 */
export const WORKSPACES = {
  starter: { how: 'in a workspace `npm create rulecad my-designs` makes' },
  tutorial: { doc: 'packages/cad/TUTORIAL.md', how: `at the end of [the tutorial](${BLOB}packages/cad/TUTORIAL.md)` },
  examples: { doc: 'packages/cad/EXAMPLES.md', how: `in [the worked examples](${BLOB}packages/cad/EXAMPLES.md)` },
  bench: { copy: 'examples/bench', how: `in [the bench](${BLOB}examples/bench)` },
  'thin-picro': { copy: 'examples/thin-picro', how: `in [the thin RP2040 module](${BLOB}examples/thin-picro)` },
};

/**
 * @typedef {object} Picture
 * @property {string} slug its file's name, docs/gallery/<slug>.png
 * @property {string} group the heading it is listed under on the page
 * @property {string} title what it is, in a few words
 * @property {string} shows what the picture shows, in a sentence
 * @property {keyof typeof WORKSPACES} ws the workspace its design is in
 * @property {string} target the design, as cad names it (project/object, project/assembly, or with :variant)
 */

const START = 'Where you start',
  WORKED = 'The worked examples',
  BENCH = 'The bench';
/** @type {(n: number, title: string, slug: string, target: string, shows: string) => Picture} */
const chapter = (n, title, slug, target, shows) => ({
  slug: `examples-${String(n).padStart(2, '0')}-${slug}`,
  group: WORKED,
  title: `${n}. ${title}`,
  shows,
  ws: 'examples',
  target,
});

/** Every picture, in the page's order. @type {Picture[]} */
export const GALLERY = [
  {
    slug: 'soap-tray',
    group: START,
    title: 'The soap tray',
    shows: 'The design every new workspace starts with: a tray with drainage slots, 110 × 75 × 12 mm in PLA.',
    ws: 'starter',
    target: 'home/soap-tray',
  },
  {
    slug: 'tutorial-hook-on-screw',
    group: START,
    title: 'A wall hook on its screw',
    shows: "The tutorial's finished part: a hook of your own, checked against the screw that holds it up.",
    ws: 'tutorial',
    target: 'home/hook-on-screw',
  },
  chapter(
    1,
    'Parts',
    'tag',
    'home/tag',
    'A tag with a raised legend in a second filament, on a brim that breaks away.',
  ),
  chapter(2, 'Variants', 'tag-long', 'home/tag:long', 'The long variant of the same tag: 80 mm, from the same design.'),
  chapter(3, 'Joints and poses', 'hinged-box', 'home/hinged-box', 'A box with its lid on a hinge, shut.'),
  chapter(4, 'A model from elsewhere', 'hinge-base', 'home/hinge-base', 'The box base that cad measure reads back.'),
  chapter(5, 'An optimised part', 'arm', 'home/arm', 'A lever arm with its material where it bends least.'),
  chapter(6, 'A board and its case', 'padcase', 'home/padcase', 'A four-key pad on its board, screwed into its case.'),
  chapter(7, 'A mechanism printed flat', 'flick', 'home/flick', 'A leaf spring and a block that flicks, in one piece.'),
  chapter(8, 'Gears', 'slider', 'home/slider', 'A focus slider: a knob turns a pinion, a rack carries the slide.'),
  chapter(9, 'A gearbox', 'winder', 'home/winder', 'A spool winder: a crank through a 4:1 planetary gearbox.'),
  chapter(10, 'A motor', 'driven', 'home/driven', 'The focus slider again, driven by a small geared stepper.'),
  chapter(11, 'A robot joint', 'shoulder', 'home/shoulder', 'A shoulder: a NEMA 17 through a 38:1 compound planetary.'),
  chapter(12, 'A machine from its task', 'arm-scara', 'arm/arm', 'A two-link arm that draws on an A5 sheet.'),
  chapter(13, 'The same arm, lifting', 'arm-upright', 'arm/arm-upright', 'The arm on a wall, with a gripper.'),
  chapter(14, 'A leg from the arm', 'leg-stand', 'leg/stand', "One leg on a stand made from the arm's gearboxes."),
  chapter(15, 'Fixings', 'shelf', 'fix/shelf', 'A shelf bracket screwed to its wall plate.'),
  chapter(16, 'A frame', 'frame-box', 'frame/box', 'A box of 2020 beams with a moving axis along its top.'),
  chapter(17, 'Printed beams', 'case-printed', 'case/printed', 'A case for a Raspberry Pi 4 with every beam printed.'),
  // (the bench's arm and leg are worked examples 12 and 14, above)
  ...[
    ['x-belt', 'axes/x-belt', 'An X axis', 'A belt-driven X axis on a 2020 beam.'],
    [
      'lever-bench',
      'bench/lever-bench',
      'A bench of levers',
      'Five levers of the same mass, to load and compare: is the optimised one stiffer?',
    ],
    ['fit-bar', 'benchmarks/fit-bar', 'A fit bar', 'A test print that measures how tight a fit your printer makes.'],
    [
      'snap-pot',
      'enclosures/snap-pot-closed',
      'A pot with a snap lid',
      'A pot whose lid snaps on, sized from the pull it must hold.',
    ],
    [
      'fittings',
      'fittings/kit-2020',
      'Fittings for 2020 beams',
      'A kit of printed fittings for 2020 beams, sized from their loads.',
    ],
    [
      'flexure-sampler',
      'flexures/sampler',
      'A flexure sampler',
      'A sampler of printed flexures, each with its predicted stiffness.',
    ],
    [
      'gear-sampler',
      'gears/sampler',
      'A gear sampler',
      "A gear sampler that sets the kit's backlash and smallest module.",
    ],
    [
      'launcher',
      'launcher/launcher',
      'A disc launcher',
      'A disc launcher whose spring, catch and trigger are printed flexures.',
    ],
    ['key', 'mechanisms/key', 'A key that clicks', 'A key with a click, printed flat in one piece.'],
    [
      'tree',
      'showcase/tree',
      'An optimised tree stand',
      'What topology optimisation does with empty space: a tree-like support.',
    ],
    ['twist', 'showcase/twist', 'An optimised twisted tube', 'A part optimised to resist twisting.'],
    ['bin', 'showcase/bin', 'An optimised bin', "A bin whose walls are the optimiser's lattice."],
  ].map(
    ([slug, target, title, shows]) =>
      /** @type {Picture} */ ({ slug: `bench-${slug}`, group: BENCH, title, shows, ws: 'bench', target }),
  ),
  {
    slug: 'thin-picro-macropad',
    group: 'A board',
    title: 'A macropad on the thin RP2040 module',
    shows: 'A keyboard controller board redrawn long and thin, on a macropad of twelve MX keys and a 2 in display.',
    ws: 'thin-picro',
    target: 'thin-picro/macropad-front',
  },
];

/**
 * A picture's address, as the pages name it.
 * @param {string} slug
 * @returns {string}
 */
export const pictureUrl = (slug) => `${RAW}${PICTURES}/${slug}.png`;

/**
 * The gallery page, docs/guides/gallery.md, for these pictures: one line each, saying what it shows and the command
 * that made it.
 * @param {Picture[]} [pictures]
 * @returns {string}
 */
export function galleryPage(pictures = GALLERY) {
  const out = [
    '# Gallery',
    '',
    "Pictures of the kit's own designs, each made by `cad preview`: six views, front, side, top, bottom and two from",
    'three-quarters. Each line says what the picture shows and the command that made it. Photographs of printed parts',
    "will join them as parts are printed and measured (the root README's table, Printed and measured, says which).",
    '',
    'The pictures are made again by `node scripts/gallery.mjs`, which writes this page too: change the list in that',
    'script, not this page.',
  ];
  let group = null;
  for (const p of pictures) {
    if (p.group !== group) out.push('', `## ${(group = p.group)}`);
    out.push(
      '',
      `![${p.title}](${pictureUrl(p.slug)})`,
      '',
      `**${p.title}.** ${p.shows} Made with \`npx cad preview ${p.target}\` ${WORKSPACES[p.ws].how}.`,
    );
  }
  return `${out.join('\n')}\n`;
}

// A workspace made fresh in .cache/gallery/<name>, its own .cache kept from the run before
function workspace(name, into) {
  const ws = path.join(into, name),
    kept = path.join(into, `${name}.cache`),
    spec = WORKSPACES[name];
  if (fs.existsSync(path.join(ws, '.cache'))) fs.renameSync(path.join(ws, '.cache'), kept);
  fs.rmSync(ws, { recursive: true, force: true });
  if (spec.copy)
    fs.cpSync(path.join(ROOT, spec.copy), ws, {
      recursive: true,
      filter: (f) => !/[\\/](\.cache|\.preview|\.versions|exports|node_modules)$/.test(f),
    });
  else {
    run(process.execPath, [CREATE, ws, '--no-install'], into);
    if (spec.doc) replay(path.join(ROOT, spec.doc), ws);
  }
  if (fs.existsSync(kept)) fs.renameSync(kept, path.join(ws, '.cache'));
  return ws;
}

const MAKES = new Set(['new', 'add', 'set', 'kit', 'export', 'measure']);
// The files a document writes, in order, and its commands that make files (as the tests replay it, helpers.mjs)
function replay(doc, ws) {
  const text = fs.readFileSync(doc, 'utf8').replace(/\r\n/g, '\n');
  for (const [, info, body] of text.matchAll(/^```(\S*(?: \S+)?)\n([\s\S]*?)^```$/gm)) {
    const [lang, file] = info.split(' ');
    if (file) {
      fs.mkdirSync(path.dirname(path.join(ws, file)), { recursive: true });
      fs.writeFileSync(path.join(ws, file), body);
    } else if (lang === 'sh')
      for (const line of body.split('\n').map((l) => l.replace(/\s+#.*$/, '').trim())) {
        const args = [...line.replace(/^npx cad /, '').matchAll(/"([^"]*)"|(\S+)/g)].map((x) => x[1] ?? x[2]);
        if (line.startsWith('npx cad ') && MAKES.has(args[0])) run(process.execPath, [CAD, ...args], ws);
      }
  }
}

function run(cmd, args, cwd, env = process.env) {
  const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.status !== 0)
    throw new Error(
      `${path.basename(args[0])} ${args.slice(1).join(' ')} (in ${cwd}) stopped:\n${r.stdout}${r.stderr}`,
    );
  return r.stdout;
}

// One picture: cad preview in its workspace, made smaller and written to docs/gallery
async function render(p, ws, key) {
  const said = run(process.execPath, [CAD, 'preview', p.target], ws, {
    ...process.env,
    CAD_CACHE_KEY: process.env.CAD_CACHE_KEY || key,
  });
  // (the picture's path is the last line cad preview prints)
  const made = said.trim().split('\n').pop()?.trim() || '';
  if (!made.endsWith('.png') || !fs.existsSync(made))
    throw new Error(`cad preview ${p.target} made no picture:\n${said}`);
  const sharp = (await import('sharp')).default;
  const out = path.join(ROOT, PICTURES, `${p.slug}.png`);
  await sharp(made).resize({ width: WIDTH }).png({ palette: true, compressionLevel: 9 }).toFile(out);
  return out;
}

async function main(argv) {
  const only = [],
    page = argv.includes('--page');
  for (let i = 0; i < argv.length; i++) if (argv[i] === '--only') only.push(argv[++i]);
  if (argv.includes('--list')) {
    for (const p of GALLERY) console.log(`${p.slug}  ${p.ws}  ${p.target}`);
    return;
  }
  const unknown = only.filter((s) => !GALLERY.some((p) => p.slug === s));
  if (unknown.length) throw new Error(`no picture is called ${unknown.join(', ')}: node scripts/gallery.mjs --list`);
  if (!page) {
    const todo = GALLERY.filter((p) => !only.length || only.includes(p.slug));
    const into = path.join(ROOT, '.cache', 'gallery'),
      homes = new Map();
    fs.mkdirSync(into, { recursive: true });
    fs.mkdirSync(path.join(ROOT, PICTURES), { recursive: true });
    const failed = [];
    for (const p of todo) {
      // (a picture that fails is said and the rest are still made; the run then ends with exit 1, naming each)
      try {
        if (!homes.has(p.ws)) homes.set(p.ws, workspace(p.ws, into));
        const began = Date.now(),
          out = await render(p, homes.get(p.ws), path.join(into, 'cache-key'));
        console.log(
          `${path.relative(ROOT, out)}  ${p.target}  ${Math.round((Date.now() - began) / 1000)} s, ${Math.round(fs.statSync(out).size / 1024)} KB`,
        );
      } catch (e) {
        failed.push(p.slug);
        console.error(`${p.slug} (${p.target}): no picture made\n${/** @type {Error} */ (e).message}`);
      }
    }
    if (failed.length) process.exitCode = 1;
    if (failed.length) console.error(`no picture made for ${failed.join(', ')}: the ones there before are kept`);
  }
  fs.writeFileSync(path.join(ROOT, PAGE), galleryPage());
  console.log(`${PAGE}: ${GALLERY.length} pictures`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href)
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
