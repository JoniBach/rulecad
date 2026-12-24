#!/usr/bin/env node
// Builds the rulecad documentation site: a page for each package (what it is, how to use it, a live demonstration,
// and its README as the reference) and an index, under docs/ beside the model page on GitHub Pages
// (https://jonibach.github.io/rulecad/docs/). Packages that run in a browser are demonstrated live, with their own
// code; the rest (the CLI, the project maker, the board engine) are shown with real output made here, at build time.
// Each package also has a reference page, docs/reference/<package>/: every name its entries export, with its signature
// and the first sentence of its JSDoc (scripts/reference.mjs), and docs/reference/ lists them.
//   node docs/build.mjs [--out <dir>]   (default docs/_site; the model page's files are copied in too, so the
//                                        result is the whole site: serve it and open /docs/)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { markdown, inline, contents, slugger, notADrawing } from './md.mjs';
import { smallPackages, NODE_ONLY } from '../test/browser-promise.mjs';
import { importMap as importMapOf, publishedImportMap } from '../scripts/import-map.mjs';
import { shippedModules } from '../scripts/shipped.mjs';
import { reference as referenceOf, referencePackages } from '../scripts/reference.mjs';
import { newest } from '../scripts/changelog.mjs';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)),
  ROOT = path.dirname(HERE);
const OUT = path.resolve(
  process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : path.join(HERE, '_site'),
);
const DOCS = path.join(OUT, 'docs'),
  ASSETS = path.join(DOCS, 'assets');
const REPO = 'https://github.com/JoniBach/rulecad';
const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const copy = (from, to) => {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pkg = (dir) => JSON.parse(fs.readFileSync(path.join(ROOT, 'packages', dir, 'package.json'), 'utf8'));

// ---- the model page, as deployed (built first by packages/viewer/scripts/build.mjs) ----
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'packages/viewer/site'), OUT, { recursive: true });

// ---- assets: the style, the 3D stage, the demos, JSCAD and the packages that run in a browser ----
for (const f of fs.readdirSync(path.join(HERE, 'src')))
  if (f.endsWith('.css') || f.endsWith('.mjs')) copy(path.join(HERE, 'src', f), path.join(ASSETS, f));
for (const f of fs.readdirSync(path.join(HERE, 'src/demos')))
  copy(path.join(HERE, 'src/demos', f), path.join(ASSETS, 'demos', f));
copy(require.resolve('@jscad/modeling/dist/jscad-modeling.min.js'), path.join(ASSETS, 'jscad-modeling.min.js'));
// The file formats' schemas, at the address their $id names (jonibach.github.io/rulecad/schemas/…), for editors
for (const f of fs.readdirSync(path.join(ROOT, 'packages/cad/schemas')))
  copy(path.join(ROOT, 'packages/cad/schemas', f), path.join(OUT, 'schemas', f));
copy(
  path.join(path.dirname(require.resolve('@jscad/modeling/package.json')), 'LICENSE'),
  path.join(ASSETS, 'jscad.LICENSE'),
);
// Every small package (test/browser-promise.mjs: the packages that run in a browser), every module it ships, in a folder
// of its own (fixings has a seats.mjs, as shapes has), and the import map from each package's exports: its main entry
// and every subpath, less the Node-only extras. A module or a subpath a package gains loads on these pages with nothing
// to add here (scripts/import-map.mjs makes the map); test/docs.browser.mjs imports every name in it. fixings, frames
// and motors read their figures from the published rule sets, as the modules made from them (m3.mjs, issue #508): the
// map points @rulecad/rules/ at the copies made below, so the pages run on the same data the packages ship with.
const small = smallPackages(),
  lib = {};
for (const dir of small) {
  lib[dir] = shippedModules(path.join(ROOT, 'packages', dir)).filter((f) => !NODE_ONLY.includes(`${dir}/${f}`));
  for (const f of lib[dir]) copy(path.join(ROOT, 'packages', dir, f), path.join(ASSETS, 'lib', dir, f));
}
// topopt runs in a worker on its page, and a worker cannot use the page's import map: its copies' imports of
// @rulecad/fea (and of its shared geometry, @rulecad/fea/geom) point at fea's copies instead, and a copy left importing
// any package by its name would stop the worker, so the build stops first
const fromFea = "from '@rulecad/fea';",
  fromGeom = "from '@rulecad/fea/geom';",
  byName = /(?:\bfrom|^import|\bimport\()\s*'(?![./])/m;
for (const f of lib.topopt) {
  const text = fs
    .readFileSync(path.join(ROOT, 'packages/topopt', f), 'utf8')
    .replaceAll(fromFea, "from '../fea/fea.mjs';")
    .replaceAll(fromGeom, "from '../fea/geom.mjs';");
  // (a comment that shows an import is no import)
  if (byName.test(text.replace(/^\s*\/\/.*$/gm, '')))
    throw new Error(
      `docs: topopt's ${f} imports a package by its name, which its page's worker cannot load: point its copy at the file, as @rulecad/fea's imports are pointed at fea.mjs`,
    );
  write(path.join(ASSETS, 'lib', 'topopt', f), text);
}
const importMap = importMapOf({
  lib: (dir, file, name) => {
    if (!lib[dir].includes(file))
      throw new Error(`docs: ${name} points at ${file}, which ${dir}'s package.json "files" leaves out of the package`);
    return `../assets/lib/${dir}/${file}`;
  },
  rules: '../assets/data/rules/',
  jscad: '../assets/jscad.mjs',
});
// The map for everyone else's pages: every package on jsDelivr at the version released, for the browser guide
// (docs/guides/browser.md) to point at
write(path.join(DOCS, 'importmap.json'), `${JSON.stringify(publishedImportMap(), null, 2)}\n`);

// ---- data: the published rule sets ----
const ruleDir = path.join(ROOT, 'packages/rules'),
  sets = [];
for (const f of fs
  .readdirSync(ruleDir)
  .filter((f) => f.endsWith('.json') && !['package.json', 'vocabulary.json'].includes(f))
  .sort()) {
  const set = JSON.parse(fs.readFileSync(path.join(ruleDir, f), 'utf8'));
  copy(path.join(ruleDir, f), path.join(ASSETS, 'data/rules', f));
  copy(path.join(ruleDir, f.replace(/\.json$/, '.mjs')), path.join(ASSETS, 'data/rules', f.replace(/\.json$/, '.mjs'))); // (the module the packages import)
  sets.push({ name: set.name || f.replace('.json', ''), doc: set._doc || '', rules: set.rules });
}
write(path.join(ASSETS, 'data/rulesets.json'), JSON.stringify(sets));
// frames also reads the vocabulary the sets are written in, and the measured outlines beside them
for (const f of ['vocabulary.json', 'vocabulary.mjs']) copy(path.join(ruleDir, f), path.join(ASSETS, 'data/rules', f));
for (const f of fs.readdirSync(path.join(ruleDir, 'outlines')).filter((f) => /\.(json|mjs)$/.test(f)))
  copy(path.join(ruleDir, 'outlines', f), path.join(ASSETS, 'data/rules/outlines', f));

// ---- made here: boards from @rulecad/pcb, a project from create-rulecad, cad's own output ----
const made = { boards: [], cad: {}, examples: [] };
try {
  // A 3 × 3 macropad from pcb's keyboard recipe: MX switches, a diode each, a Raspberry Pi Pico beside them, every track
  // drawn by rule from the published rule sets. Then the same board on a rounded outline.
  const pcb = await import('@rulecad/pcb'),
    { resolve } = await import('@rulecad/variables');
  const load = (n) => require(`@rulecad/rules/${n}.json`);
  const v = resolve(
    {
      uses: ['mx', 'pico', 'sod123', 'm2', 'jlcpcb'],
      variables: {
        track: { value: 'jlcpcb.track_min * 2.5' },
        clear: { value: 'jlcpcb.gap_min * 2.5' },
        thickness: { value: 'jlcpcb.thickness' },
        margin: { value: 5 },
        mcu_gap: { value: 2 },
        mcu_side: { value: 'left', choice: ['left', 'right'] },
        mcu_row: { value: 0 },
        mount_holes: { value: 1 },
        controller: { value: 'beside', choice: ['beside', 'under'] },
      },
    },
    { load },
  ).values;
  const { board, matrix } = pcb.keyboard(v, pcb.keyGrid(3, 3, v.mx.pitch));
  const json = await pcb.render(board),
    found = await pcb.checks(json, v, matrix);
  const [drawing, schematic] = await pcb.views(json);
  made.boards.push({
    title: 'A 3 × 3 macropad: nine MX switches, a diode each, and a Pico beside them',
    note: 'keyboard(v, grid(3, 3, v.mx.pitch)): the switch, Pico and diode sizes come from the mx, pico and sod123 rule sets; every matrix track is drawn by rule.',
    svg: drawing[1],
    schematic: schematic[1],
    found,
  });
  const rounded = await pcb.render({
    ...board,
    outline: pcb.shape.rounded(board.width, board.height, 6, { at: [board.center.x, board.center.y] }),
  });
  made.boards.push({
    title: 'The same macropad on a shaped board',
    note: 'outline: shape.rounded(width, height, 6): any outline works (rounded, bevelled, circle, or your own points), and the checks find any pad outside it.',
    svg: (await pcb.views(rounded))[0][1],
  });
} catch (e) {
  console.warn(`boards not drawn: ${e.message}`);
}
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'rulecad-docs-'));
try {
  execFileSync(process.execPath, [path.join(ROOT, 'packages/create-rulecad/index.mjs'), 'project', '--no-install'], {
    cwd: work,
    stdio: 'ignore',
  });
  const proj = path.join(work, 'project');
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(proj, 'node_modules'), 'junction'); // (junction: Windows makes one with no rights)
  const tree = (dir, pre = '') =>
    fs
      .readdirSync(dir)
      .filter((f) => f !== 'node_modules' && f !== '.git')
      .sort()
      .flatMap((f) => {
        const p = path.join(dir, f),
          d = fs.statSync(p).isDirectory();
        return [`${pre}${f}${d ? '/' : ''}`, ...(d ? tree(p, pre + '  ') : [])];
      });
  made.cad.tree = tree(proj).join('\n');
  const cad = (...a) =>
    execFileSync(process.execPath, [path.join(ROOT, 'packages/cad/bin/cad.mjs'), ...a], {
      cwd: proj,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 1 << 26,
    }).trim();
  made.cad.check = cad('check', 'home/soap-tray');
  made.cad.rules = cad('rules', 'home/soap-tray').split('\n').slice(0, 24).join('\n');
  // a design's long link, as its #m= fragment alone: it opens on the model page wherever that is served
  const fragment = (target) => {
    const view = cad('link', target, '--long')
      .split('\n')
      .find((l) => l.trim().startsWith('view'));
    const m = view?.match(/#m=\d+\.[\w-]+$/);
    if (!m) throw new Error(`cad link ${target} gave no long link`);
    return m[0];
  };
  made.cad.link = `../../${fragment('home/soap-tray')}`;
  // The models the model page's welcome offers to open (examples.json beside it, read by welcome() in the viewer's
  // view.mjs): the soap tray, a keycap from the thin-picro example, and the starter's lidded box, an assembly. (The
  // bench's drawing arm was the third choice: its link is 616 KB and takes a minute to make.)
  for (const f of ['keycap.js', 'keycap.json'])
    copy(
      path.join(ROOT, 'examples/thin-picro/projects/thin-picro/objects', f),
      path.join(proj, 'projects/home/objects', f),
    );
  made.examples = [
    { title: 'A soap tray', hash: made.cad.link.slice('../../'.length) },
    { title: 'An MX keycap', hash: fragment('home/keycap') },
    { title: 'A box and its lid', hash: fragment('home/lidded-box') },
  ];
  // (the picture last: one that can't be drawn here leaves the examples made)
  cad('preview', 'home/soap-tray');
  copy(path.join(proj, '.preview/home/soap-tray.png'), path.join(DOCS, 'cad/soap-tray.png'));
} catch (e) {
  console.warn(`project not made: ${e.message.split('\n')[0]}`);
} finally {
  fs.rmSync(work, { recursive: true, force: true });
}
// (written even when empty, over the viewer's own empty list: a model page served without this site offers none)
write(path.join(OUT, 'examples.json'), `${JSON.stringify(made.examples, null, 1)}\n`);

// ---- the packages, grouped ----
// Every folder in packages/ has a page: one that is in no group stops the build, as a library left off the site is
// one nobody browsing it can find (fea, gears, motors and smooth were, until issue #432)
const groups = [
  [
    'Design',
    'Describe a part by its rules and check it.',
    ['cad', 'create-rulecad', 'variables', 'rules', 'shapes', 'fixings', 'frames', 'flexures', 'topopt', 'versions'],
  ],
  ['Check', 'Will it print? Does it fit?', ['printcheck', 'fit']],
  [
    'Strength and motion',
    'How far a part bends, how gears mesh, and what a motor can drive.',
    ['fea', 'gears', 'motors'],
  ],
  ['Boards', 'Circuit boards from the same rules.', ['pcb', 'smooth']],
  ['Share', 'A model in a link, and the page that opens it.', ['model-link', 'viewer']],
  ['Keyboards', 'One layout file for plate, keycaps, case and board.', ['keyboard-layout']],
  ['Machines', 'Arms and axes as plain data: where they reach and how they draw.', ['robots']],
];
const order = groups.flatMap((g) => g[2]);
const packageDirs = fs
  .readdirSync(path.join(ROOT, 'packages'))
  .filter((d) => fs.existsSync(path.join(ROOT, 'packages', d, 'package.json')))
  .sort();
const ungrouped = packageDirs.filter((d) => !order.includes(d)),
  gone = order.filter((d) => !packageDirs.includes(d));
if (ungrouped.length)
  throw new Error(
    `docs: ${ungrouped.join(', ')} ${ungrouped.length === 1 ? 'is' : 'are'} in no group, so the site would have no page for ${ungrouped.length === 1 ? 'it' : 'them'}: add ${ungrouped.length === 1 ? 'it' : 'each'} to a group in docs/build.mjs, with an intro`,
  );
if (gone.length)
  throw new Error(`docs: the groups in docs/build.mjs name ${gone.join(', ')}, which packages/ no longer has`);
const referenced = referencePackages(); // the packages with a reference page: every one with modules to import
const name = (dir) => pkg(dir).name;
// A page runs its package's own code when it has a demonstration script in docs/src/demos (rules' page searches the
// rule sets in the page)
const live = (dir) => dir === 'rules' || fs.existsSync(path.join(HERE, 'src/demos', `${dir}.mjs`));

// ---- what each page demonstrates ----
const stage3d = '<div class="stage"><span class="hint">Drag to turn, scroll to zoom</span></div>';
const demo = {
  robots: () =>
    `<div class="demo stack" id="demo"><p class="muted">Drag on the drawing: the pen goes where you drag, and a 150 + 120 mm two-link arm follows it through <code>ik()</code>, the closed form, running here. The shading is <code>reach()</code> over an A5 sheet.</p><div class="controls"><label>Elbow <select id="elbow"><option value="either">either</option><option value="right" selected>right</option><option value="left">left</option></select></label></div><svg id="arm" role="img" aria-label="A two-link arm following a pen over a sheet" style="width:100%;max-height:520px;background:#0a0a0a;touch-action:none"></svg><p class="muted" id="readout"></p><p class="muted" id="sheet-note"></p></div>`,
  shapes: () =>
    `<div class="demo" id="demo"><div class="controls"><p class="muted">The enclosure kit's own code, running here: a macropad's case as a <code>shell</code> with a gabled opening for the USB cable, its <code>lid</code> (printed face down; shown lifted and turned over), and a <code>dovetail</code> rail. Its four screw holes are named by their thread, so they come from <code>@rulecad/fixings</code>: <code>countersink('M2', …)</code> reads the M2 rule set and the printer's, and draws with this package's <code>countersink</code>.</p><div class="row"><button id="open">Open in the model page</button></div></div>${stage3d}</div>`,
  variables:
    () => `<div class="demo stack" id="demo"><div><p class="muted">A design's variables, resolved against the published <code>x1c</code> printer rules as you type. Change a rule name, a sum or a value.</p><textarea id="object" spellcheck="false">${esc(
      JSON.stringify(
        {
          uses: ['x1c'],
          variables: {
            wall: { value: 'x1c.line * 4', unit: 'mm', rule: 'Four print lines' },
            floor: { value: 'x1c.layer * 8', unit: 'mm', rule: 'Eight layers' },
            slot: {
              value: '4 + x1c.fit * 2',
              unit: 'mm',
              rule: "A 4 mm tab slides in, with the printer's fit each side",
              interface: true,
            },
            outside: { value: 'slot + wall * 2', unit: 'mm', rule: 'The slot and a wall each side' },
          },
        },
        null,
        2,
      ),
    )}</textarea><p class="muted" id="msg"></p><div class="table"><table id="values"></table></div></div>
    <div><p class="muted">The lint that keeps measurements out of the shape's code: only 0, 1 and 2 may appear.</p><textarea id="code" spellcheck="false" style="min-height:120px">export function main (v) {\n  const box = cuboid({ size: [v.outside, 30, v.floor + 12] })\n  return subtract(box, translate([0, 0, 2], cuboid({ size: [v.slot, 28, 24] })))\n}</textarea><pre class="out" id="lint"></pre></div></div>`,
  fixings: () =>
    `<div class="demo" id="demo"><div class="controls"><p class="muted">The package's own code, running here on the published rule sets: a bolt and its nut drawn by <code>screw</code> and <code>nut</code> with <code>display: 'thread'</code>, as they print on a Bambu X1C. The bolt stands on its head. Below them, what <code>threadModel</code> says of the thread.</p><label>Thread <select id="thread"><option>M6</option><option>M8</option><option selected>M10</option><option>M12</option><option>1/4-20</option></select><span></span></label><label>Flanks <select id="flanks"><option value="printed" selected>laid back to the printer's overhang</option><option value="standard">the standard's own</option></select><span></span></label><ul class="findings"></ul><p class="muted" id="count"></p></div>${stage3d}</div><div class="demo stack" id="holes-part" style="margin-top:16px"><p class="muted">The holes a design asks for by a thread's name, as <code>v.fixings</code> gives them in cad, and as the kit's examples and templates now draw every screw hole: <code>holeModel</code> for each purpose, <code>counterboreModel</code> and <code>countersinkModel</code> for the seats, on the X1C. Each says what it rests on.</p><label>Holes for <select id="hole-thread"><option>M2</option><option>M2.5</option><option selected>M3</option><option>M4</option><option>M5</option></select><span></span></label><div class="table"><table id="holes"><thead><tr><th>Hole</th><th>Drawn, mm</th><th>Rests on</th><th>Kind</th></tr></thead><tbody></tbody></table></div></div>`,
  frames: () =>
    `<div class="demo" id="demo"><div class="controls"><p class="muted">The package's own code, running here on the published rule sets: a beam drawn by <code>beam</code> from a profile's set, a printed carrier by <code>carrier</code> in its top slot, holding the largest hex nut that fits, and the bought nut <code>nutFor</code> finds for its front slot, where its maker makes one. Below, what the carrier says of itself.</p><label>Profile <select id="profile"><option value="profile-2020-generic">20 × 20, slot 6, unbranded</option><option value="profile-2020-misumi-hfs5" selected>MISUMI HFS5-2020</option><option value="profile-3030-misumi-hfs6">MISUMI HFS6-3030</option><option value="profile-3030-bosch">Bosch Rexroth 30 × 30</option><option value="profile-4040-generic">40 × 40, unbranded</option></select><span></span></label><ul class="findings"></ul><p class="muted" id="count"></p></div>${stage3d}</div><div class="demo" id="section-part" style="margin-top:16px"><div><p class="muted">The same profile drawn from its rules alone, as <code>cad rules check</code> holds a new one and <code>cad rules draw</code> draws it: <code>outline</code> draws the section from the set's dimensions and its slot family's, and <code>section</code> works out what it is worth as a beam, beside the figures on the maker's sheet. A figure more than 5% off the sheet's is a warning: a dimension typed wrong, or a section its dimensions do not describe.</p><div class="table"><table id="figures"><thead><tr><th>Figure</th><th>Sheet</th><th>Outline</th><th>Off by</th></tr></thead><tbody></tbody></table></div></div><div class="figure"><svg id="section" role="img" aria-label="The profile's section, drawn from its rule set"></svg></div></div><div class="demo" id="join-part" style="margin-top:16px"><div class="controls"><p class="muted">A join's parts: <code>joinModel</code> says what joining a post's end to the rail's back face does to each beam. The post's end is tapped, the rail is drilled (an access hole for the key, or a clearance hole right through), and one screw holds them; the beams are drawn with those operations cut in. Its stiffness is an estimate until the joint rig measures it, and it says so.</p><label>Join <select id="join"><option value="blind" selected>blind, head in the slot</option><option value="end-tap">end-tap, screw through</option></select><span></span></label><ul class="findings" id="join-parts"></ul></div>${stage3d}</div>`,
  printcheck: () =>
    `<div class="demo" id="demo"><div class="controls"><label>Shape <select id="shape"><option value="lean">A leaning wall</option><option value="bridge">A bridge</option><option value="shelf">A shelf</option></select><span></span></label><ul class="findings"></ul><p class="muted">Checked against a Bambu X1C: 256 mm bed, 45° overhangs, 5 mm bridges.</p></div>${stage3d}</div>`,
  topopt: () =>
    `<div class="demo stack" id="demo"><p class="muted">The package's own code, running in this page: the MBB beam, a beam on two supports pushed down in the middle, optimised in a worker so the page stays free. It works on half the beam (the other half is its mirror image) on 60 × 20 cells, as Andreassen and others' 88-line code does, and fills the share of the beam you choose. Each step moves material to where it stiffens the beam most; the compliance, how much the beam gives under its load, falls as it does.</p><div class="controls"><label>Fill <select id="volume"><option value="0.3">30%</option><option value="0.4">40%</option><option value="0.5" selected>50%</option></select><span></span></label><label>Filter, cells <select id="filter"><option value="1.5" selected>1.5</option><option value="2.5">2.5</option><option value="4">4</option></select><span></span></label><div class="row"><button id="run">Run again</button><button id="stop">Stop</button></div></div><canvas id="beam" role="img" aria-label="The beam's material, step by step: white is solid" style="width:100%;image-rendering:pixelated;background:#000;border-radius:8px"></canvas><svg id="chart" role="img" aria-label="The compliance, falling step by step" style="width:100%;height:160px"></svg><p class="muted" id="readout"></p></div>`,
  fit: () =>
    `<div class="demo" id="demo"><div class="controls"><p class="muted">A 5 mm peg in a hole. <code>closest()</code> measures the smallest gap between the two meshes.</p><p id="gap"></p></div>${stage3d}</div>`,
  'model-link': () =>
    `<div class="demo" id="demo"><div class="controls"><p class="muted">A model made in this page, packed into a link. The model rides in the link's #fragment, which browsers never send, so nothing is uploaded.</p><p id="info" class="muted"></p><div class="row"><a class="button" id="open" target="_blank" rel="noopener">Open in the model page</a><button id="stl">Download STL</button><button id="mf">Download 3MF</button></div></div>${stage3d}</div>`,
  'keyboard-layout': () => `<div class="demo stack" id="demo"><textarea id="layout" spellcheck="false">${esc(
    JSON.stringify(
      {
        defaults: { legend: '@label' },
        rows: [
          { row: 'R1', keys: ['Esc', '1', '2', '3', '4', '5'] },
          { row: 'R2', keys: [['Tab', 1.5], 'Q', 'W', 'E', 'R'] },
          { row: 'R3', keys: [['Caps', 1.75], 'A', 'S', 'D', { label: 'F', homing: true }] },
          { row: 'R4', keys: [['Shift', 2.25], 'Z', 'X', 'C'] },
        ],
      },
      null,
      1,
    ),
  )}</textarea><svg id="keys" role="img" aria-label="The layout, key by key" style="width:100%;max-height:340px"></svg><p class="muted" id="msg"></p>
    <details><summary class="muted">Bring in a keyboard-layout-editor.com layout</summary><textarea id="kle" spellcheck="false" style="min-height:90px">["Esc","Q","W","E","R"],\n[{w:1.5},"Tab","A","S",{n:true},"D"]</textarea><button id="kle-go">Convert with fromKLE()</button></details></div>`,
  versions: () =>
    `<div class="demo" id="demo"><div><p class="muted">Before</p><textarea id="before" spellcheck="false">${esc(JSON.stringify({ variables: { slot: { value: 4.2, interface: true }, wall: { value: 1.68 }, lip: { value: 2, interface: true } } }, null, 1))}</textarea></div><div><p class="muted">After: edit it. An interface value changed is a major release (old prints may not fit); a value that isn't interface, a patch.</p><textarea id="after" spellcheck="false">${esc(JSON.stringify({ variables: { slot: { value: 4.25, interface: true }, wall: { value: 2.1 }, lip: { value: 2, interface: true } } }, null, 1))}</textarea><p id="verdict"></p><div class="row" style="flex-wrap:nowrap"><input type="text" id="v" value="0.3.1" aria-label="Version"><input type="text" id="range" value="^0.3.0" aria-label="Range"></div><p class="muted" id="ok"></p></div></div>`,
  rules: () =>
    `<div class="demo stack" id="demo"><input type="text" id="q" placeholder="Filter: m2, overhang, jlcpcb, xiao…" aria-label="Filter the rules"><p class="muted" id="count"></p><div class="table"><table id="rules"><thead><tr><th>Rule</th><th>Value</th><th>Why</th><th>Kind</th><th>Source</th></tr></thead><tbody></tbody></table></div></div>`,
  pcb: () =>
    made.boards.length
      ? made.boards
          .map(
            (b) =>
              `<h3>${esc(b.title)}</h3>${b.note ? `<p class="muted">${esc(b.note)}</p>` : ''}<div class="figure">${b.svg}</div>${b.schematic ? `<details><summary class="muted">Its schematic, drawn from the same description</summary><div class="figure">${b.schematic}</div></details>` : ''}${b.found ? `<ul class="findings" style="margin-top:12px">${b.found.map((f) => `<li><span class="lv ${f.level}">${f.level}</span><span>${esc(f.text)}</span></li>`).join('')}</ul>` : ''}`,
          )
          .join('')
      : '<p class="muted">The boards are drawn when the site is built.</p>',
  cad: () =>
    made.cad.check
      ? `<p class="muted">A project made with create-rulecad, checked with the published packages as this site was built:</p><pre class="out">$ npx cad check home/soap-tray\n${esc(made.cad.check)}</pre><div class="demo"><div class="figure" style="background:#000;padding:0"><img src="soap-tray.png" alt="The soap tray: front, side, top, bottom and three-quarter views, as cad preview draws them"></div><div><pre class="out nowrap">$ npx cad rules home/soap-tray\n${esc(made.cad.rules)}\n…</pre>${made.cad.link ? `<p><a class="button" href="${esc(made.cad.link)}">Turn it round in the model page</a></p>` : ''}</div></div>`
      : '',
  'create-rulecad': () =>
    made.cad.tree
      ? `<p class="muted">What <code>npm create rulecad@latest project</code> makes, as this site was built:</p><pre class="out">${esc(made.cad.tree)}</pre>`
      : '',
  viewer: () =>
    `<div class="demo stack"><p class="muted">The model page itself, live on this site. Open the soap tray from create-rulecad's starter project, or drop an STL file on the page to check it for printing.</p><div class="row">${made.cad.link ? `<a class="button" href="${esc(made.cad.link)}">Open the soap tray</a>` : ''}<a class="button" href="../../">Open an empty model page (drop an STL)</a></div></div>`,
};
const intro = {
  robots:
    'Arms and axes as plain data: forward and inverse kinematics, the Jacobian, reach over a sheet, and an SVG drawing turned into joint moves and step blocks.',
  cad: 'The command line at the centre: every measurement a variable with its rule, checks for printing and fit, previews, print files and links.',
  'create-rulecad':
    "Start a project: a workspace with a printer's rules, a starter design and the notes an AI agent needs.",
  variables:
    'Variables that say where each number comes from: expressions over rule sets, resolved, and a lint that keeps numbers out of code.',
  rules:
    'Published facts: printers, screws, switches, fabs and parts, each value with its source and the date it was checked.',
  shapes: 'Shape helpers for printed parts: text that prints, anchors on a face, clean cuts, and an enclosure kit.',
  fixings:
    'Screws, nuts and inserts by name: holes sized by what they are for, seats that print, threads cut for printing, and the sums on a joint. cad, motors and pcb take every screw size from it.',
  frames:
    'Structures from beams: profiles of any maker as rule sets, beams and the joins between them, slot nuts, printed and bought fittings, guides for motion, printed beams, frames generated from a size, the cut list, sheets and jigs, and building square.',
  flexures:
    'Parts that move by bending: leaf springs, guides, serpentine springs and notch hinges, each with its stiffness, its strain, and how it prints.',
  versions: 'Semver for physical parts: a major release means an earlier print may no longer fit.',
  printcheck:
    'Is this mesh printable? Bed size, overhangs, bridges, floating undersides and closed solids, in plain words.',
  topopt:
    'Topology optimisation for flat and solid parts: the stiffest layout of the material you give, or the lightest under a stress limit, printable without supports if asked.',
  fit: 'Do these parts fit? The smallest gap between two meshes, and whether a point is inside one.',
  pcb: 'Circuit boards from the same rules: parts from rule sets or KiCad footprints, nets, routing, any board shape, fab files.',
  'model-link':
    'A model in a link: compressed into the URL fragment, never uploaded; STL and Bambu-ready 3MF made in the browser.',
  viewer:
    'The model page: opens model links, checks dropped STL files, writes print files. Plain static files you can host anywhere.',
  'keyboard-layout':
    'One layout file that the plate, keycaps, case and board all read; and an importer for keyboard-layout-editor.com.',
  fea: 'How far a part bends under load: finite elements on a grid of squares or cubes, frames of beams, and which members a frame should have. topopt, flexures, frames and gears work out their strength with it.',
  gears:
    "Gears for printed parts: spur gears, racks and ring gears drawn from their module, teeth and pressure angle, with each gear's numbers, how a pair meshes and how it prints.",
  motors:
    'Motors for printed machines: steppers, DC gear motors, servos and brushless motors by name, the solid to place, the mount that holds one, and the torque that reaches the output.',
  smooth:
    "Autorouted circuit-board tracks pulled tight: wiggles, detours and doubling-backs straightened, never closer to anything than the router left them. pcb's tracks go through it.",
};
for (const dir of order)
  if (!intro[dir]) throw new Error(`docs: ${dir} has no intro in docs/build.mjs: one sentence on what it is for`);

// ---- pages ----
// (No content policy on these pages, unlike the model page's index.html: everything on them is written here, from the
// repository, when the site is built, and no page reads a link or its own address: a demonstration shows only what
// the visitor types into it. The model page shows whatever a link holds, from anyone, so it sets one.)
// (base: the way from the page up to docs/, '../' from a library's page and '../../' from a reference page)
const nav = (here, base = '../') =>
  `<header class="top"><nav aria-label="Libraries"><a class="home" href="${base}">rulecad</a>${order.map((d) => `<a href="${base}${d}/"${d === here ? ' aria-current="page"' : ''}>${d}</a>`).join('')}<a href="${base}../">model page</a><a href="${REPO}">GitHub</a></nav></header>`;
const page = (title, desc, here, body, { map = false, script = '', base = '../' } = {}) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 16 16%27%3E%3Crect x=%272%27 y=%272%27 width=%2712%27 height=%2712%27 rx=%273%27 fill=%27none%27 stroke=%27%23fff%27 stroke-width=%272%27/%3E%3C/svg%3E">
<link rel="stylesheet" href="${here ? base : ''}assets/style.css">
${map ? `<script type="importmap">${JSON.stringify(importMap)}</script>` : ''}
</head>
<body>
${here === null ? `<header class="top"><nav aria-label="Libraries"><a class="home" href="./">rulecad</a>${order.map((d) => `<a href="${d}/">${d}</a>`).join('')}<a href="../">model page</a><a href="${REPO}">GitHub</a></nav></header>` : nav(here, base)}
<main>
${body}
</main>
<footer class="site">rulecad is MIT licensed; its rule data is CC0. Made from the commons, for the commons. <a href="${REPO}">Source on GitHub</a>.</footer>
${script}
</body>
</html>
`;
// A package's topic pages: the Markdown files in its docs/ folder (the cad reference's, issue #439), each built into a
// page of its own under the package's, docs/<package>/<topic>/
const topicsOf = (dir) => {
  const folder = path.join(ROOT, 'packages', dir, 'docs');
  return fs.existsSync(folder)
    ? fs
        .readdirSync(folder)
        .filter((f) => f.endsWith('.md'))
        .sort()
        .map((f) => f.replace(/\.md$/, ''))
    : [];
};
const linkFor = (dir) => (u) => {
  if (/^(https?:|mailto:|#)/.test(u)) return u;
  const m = u.match(/^(?:\.\.\/)?(?:packages\/)?([a-z-]+)\/README\.md(#.*)?$/);
  if (m && order.includes(m[1])) return `../${m[1]}/${m[2] || ''}`;
  // a link to one of the package's topic pages goes to its page beside this one
  const t = u.match(/^(?:\.\/)?docs\/([a-z0-9-]+)\.md(#.*)?$/);
  if (t && topicsOf(dir).includes(t[1])) return `${t[1]}/${t[2] || ''}`;
  return `${REPO}/blob/main/packages/${dir}/${u.replace(/^\.\//, '')}`;
};
// A topic page's links, from docs/<package>/<topic>/: the package's README is its page, another topic page the page
// beside this one, another package's README its page; anything else is the file in the repository
const topicLinkFor = (dir) => (u) => {
  if (/^(https?:|mailto:|#)/.test(u)) return u;
  const [file, hash] = u.split('#'),
    at = hash ? `#${hash}` : '';
  const to = path.posix.normalize(path.posix.join('packages', dir, 'docs', file));
  if (to === `packages/${dir}/README.md`) return `../${at}`;
  const topic = to.match(/^packages\/([a-z-]+)\/docs\/([a-z0-9-]+)\.md$/);
  if (topic && topic[1] === dir && topicsOf(dir).includes(topic[2])) return `../${topic[2]}/${at}`;
  const other = to.match(/^packages\/([a-z-]+)\/README\.md$/);
  if (other && order.includes(other[1])) return `../../${other[1]}/${at}`;
  return `${REPO}/blob/main/${to}${at}`;
};
// A README's picture, copied beside its page as img/<slug>.<ext>: a path from the package's folder (drawings/m3.svg), or
// the repository's own file by its raw.githubusercontent.com address (as frames and gears give theirs, so npm shows
// them too). A picture from anywhere else is shown as its words: the site loads nothing from other sites. An SVG is
// read first, and one that could run a script or load anything (opened by its own address, it is a page of the site)
// stops the build: md.mjs's notADrawing() says what it holds.
const RAW = 'https://raw.githubusercontent.com/JoniBach/rulecad/main/';
const imageFor = (dir) => {
  const named = new Map();
  return (u) => {
    const ext = u.match(/\.(svg|png|jpe?g|gif|webp)$/i)?.[1].toLowerCase();
    if (!ext || u.includes('..') || /[?#]/.test(u)) return null;
    const from = u.startsWith(RAW)
      ? path.join(ROOT, u.slice(RAW.length))
      : /^[\w./-]+$/.test(u) && !u.startsWith('/')
        ? path.join(ROOT, 'packages', dir, u)
        : null;
    if (!from || !fs.existsSync(from)) return null;
    // (a link in the repository that leads out of it is no picture of the repository's)
    const real = path.relative(fs.realpathSync(ROOT), fs.realpathSync(from));
    if (real.startsWith('..') || path.isAbsolute(real)) return null;
    const unsafe = ext === 'svg' && notADrawing(fs.readFileSync(from, 'utf8'));
    if (unsafe)
      throw new Error(
        `docs: ${path.relative(ROOT, from)} holds ${unsafe}: an SVG on the site must be a drawing only, so take it out`,
      );
    const slug = path
      .relative(ROOT, from)
      .split(path.sep)
      .join('/')
      .replace(/\.[^.]+$/, '')
      .replace(/^packages\/[^/]+\//, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const src = `img/${slug}.${ext === 'jpeg' ? 'jpg' : ext}`;
    if (named.has(src) && named.get(src) !== from)
      throw new Error(`docs: ${dir}'s README has two pictures that would both be ${src}: rename one`);
    named.set(src, from);
    copy(from, path.join(DOCS, dir, src));
    return src;
  };
};
// The ids a page's demonstration uses, in its HTML and in what its scripts look up (#count, getElementById('demo')):
// a heading's anchor never takes one (docs/md.mjs), or the script would find the heading in its element's place
const SCRIPT_IDS = fs
  .readdirSync(path.join(HERE, 'src'), { recursive: true })
  .filter((f) => f.endsWith('.mjs'))
  .map((f) => fs.readFileSync(path.join(HERE, 'src', f), 'utf8'))
  .join('\n');
const idsIn = (text) =>
  [
    ...text.matchAll(
      /(?:\bid=["']?|getElementById\(\s*['"`]|querySelector(?:All)?\(\s*['"`][^'"`]*#)([A-Za-z][\w-]*)/g,
    ),
  ].map((m) => m[1]);
const pageIds = new Set(idsIn(SCRIPT_IDS));
// a page's own h2, with its anchor as a README's headings have theirs
const h2 = (id, text) =>
  `<h2 id="${id}">${esc(text)} <a class="anchor" href="#${id}" aria-label="Link to this section">#</a></h2>`;
for (const dir of order) {
  const p = pkg(dir),
    whole = fs.readFileSync(path.join(ROOT, 'packages', dir, 'README.md'), 'utf8'),
    readme = whole.replace(/^# .*\r?\n/, '');
  const runs = live(dir);
  const install =
    dir === 'create-rulecad'
      ? 'npm create rulecad@latest my-project'
      : dir === 'viewer'
        ? 'npm install @rulecad/viewer   # then serve node_modules/@rulecad/viewer/site'
        : `npm install ${p.name}`;
  const shown = demo[dir] ? demo[dir]() : '',
    tryIt = runs ? ['try-it', 'Try it'] : ['see-it', 'See it'];
  // the README's headings get anchors GitHub's way, none of them an id the page has already
  const headings = [],
    reference = markdown(readme, {
      link: linkFor(dir),
      image: imageFor(dir),
      shift: 1,
      ids: [...pageIds, ...idsIn(shown), tryIt[0], 'reference'],
      headings,
    });
  // Each anchor must be the one GitHub gives the heading (numbered over the whole README, its # title included), so
  // that a #link works in both places: one moved on by an id the page uses already stops the build, with what to do
  const onGitHub = slugger(),
    title = whole.match(/^# (.*)/);
  if (title) onGitHub(title[1].replace(/\s+#+\s*$/, '').trim());
  for (const h of headings) {
    const want = onGitHub(h.text);
    if (h.id !== want)
      throw new Error(
        `packages/${dir}/README.md: the heading "${h.text}" would be linked as #${h.id} on the docs site but #${want} on GitHub (the page uses some ids of its own), so a link to it would work in one place only. Give the heading other words.`,
      );
  }
  // (a contents list: the demonstration, then the README's ## and ###, which sit under "Reference")
  const toc = contents([...(shown ? [{ depth: 2, id: tryIt[0], html: tryIt[1] }] : []), ...headings]);
  const body = `<h1>${esc(p.name)}</h1>
<p class="lede">${esc(intro[dir] || p.description)}</p>
<div class="chips"><a class="chip" href="https://www.npmjs.com/package/${p.name}">npm ${esc(p.version)}</a><a class="chip" href="${REPO}/tree/main/packages/${dir}">source</a><span class="chip">${esc(p.license)}</span>${p.engines?.node ? `<span class="chip">Node ${esc(p.engines.node)}</span>` : ''}${runs ? '<span class="chip">runs in this page</span>' : ''}</div>
<pre><code>${esc(install)}</code></pre>
${toc}
${shown ? `${h2(...tryIt)}\n${shown}` : ''}
${h2('reference', 'Reference')}
${referenced.includes(dir) ? `<p class="muted">Every name the package exports, with its signature and what it is: <a href="../reference/${dir}/">the ${esc(p.name)} reference</a>.</p>` : ''}
<div class="readme">${reference}</div>`;
  const script = fs.existsSync(path.join(HERE, 'src/demos', `${dir}.mjs`))
    ? `<script type="module" src="../assets/demos/${dir}.mjs"></script>`
    : '';
  write(
    path.join(DOCS, dir, 'index.html'),
    page(`${p.name}: rulecad`, intro[dir] || p.description, dir, body, { map: !!script, script }),
  );
}
// ---- topic pages: a package's docs/*.md, each a page under the package's own (the cad reference's, issue #439) ----
const topics = order.flatMap((dir) =>
  topicsOf(dir).map((topic) => {
    const text = fs.readFileSync(path.join(ROOT, 'packages', dir, 'docs', `${topic}.md`), 'utf8'),
      title = text.match(/^# (.*)$/m)?.[1] || topic;
    // (a topic page sits beside the package page's own files: img/, and the pictures a demonstration makes)
    if (topic === 'img' || fs.existsSync(path.join(DOCS, dir, topic)))
      throw new Error(`packages/${dir}/docs/${topic}.md would write over docs/${dir}/${topic} on the site: rename it`);
    const pictures = imageFor(dir),
      headings = [],
      html = markdown(text, {
        link: topicLinkFor(dir),
        image: (u) => (u.startsWith(RAW) ? pictures(u) : null),
        headings,
      });
    // the contents list goes under the page's title, as a guide's does
    const toc = contents(headings),
      body = /<\/h1>/.test(html) ? html.replace(/<\/h1>/, () => `</h1>${toc}`) : toc + html;
    write(
      path.join(DOCS, dir, topic, 'index.html'),
      page(`${title}: ${pkg(dir).name}: rulecad`, title, dir, `<div class="readme">${body}</div>`, { base: '../../' }),
    );
    return { dir, topic, title };
  }),
);

// ---- reference pages: every export of each package, with its signature and the first sentence of its JSDoc ----
// (read from the modules by scripts/reference.mjs, as the type declarations are made; a name with no sentence is one
// its README describes, test/exports-documented.test.mjs holds that, and the page sends the reader there)
const readmeOf = (dir) =>
  order.includes(dir) ? `../../${dir}/#reference` : `${REPO}/tree/main/packages/${dir}#readme`;
const references = referenced.map((dir) => {
  const ref = referenceOf(dir),
    p = pkg(dir),
    ids = slugger(['contents']);
  const modules = ref.entries.map((e) => ({ ...e, id: ids(e.name) }));
  const item = (x) =>
    `<li><code class="name">${esc(x.name)}</code><pre><code>${esc(x.signature)}</code></pre>${x.summary ? `<p>${esc(x.summary)}</p>` : `<p class="muted">Described in <a href="${readmeOf(dir)}">its README</a>.</p>`}</li>`;
  const body = `<h1>${esc(p.name)} reference</h1>
<p class="lede">Every name the package exports, entry by entry: its signature, as the type declarations give it, and the first sentence of its documentation. <a href="${readmeOf(dir)}">The README</a> says how they go together.</p>
${contents(
  modules.map((e) => ({ depth: 2, id: e.id, html: esc(e.name) })),
  { min: 2 },
)}
${modules
  .map(
    (e) =>
      `${h2(e.id, e.name)}<pre><code>import { … } from '${esc(e.name)}';</code></pre><ul class="exports">${e.exports.map(item).join('')}</ul>`,
  )
  .join('\n')}`;
  write(
    path.join(DOCS, 'reference', dir, 'index.html'),
    page(`${p.name} reference: rulecad`, `Every export of ${p.name}, with its signature.`, dir, body, {
      base: '../../',
    }),
  );
  return { dir, name: p.name, count: modules.reduce((n, e) => n + e.exports.length, 0) };
});
write(
  path.join(DOCS, 'reference', 'index.html'),
  page(
    'rulecad reference',
    "Every package's exports, with their signatures.",
    'reference',
    `<h1>Reference</h1>
<p class="lede">Every name each package exports, with its signature and the first sentence of its documentation, read from the code as the type declarations are made.</p>
<ul class="exports">${references.map((r) => `<li><a href="${r.dir}/"><code class="name">${esc(r.name)}</code></a> <span class="muted">${r.count} names</span></li>`).join('')}</ul>`,
  ),
);

// ---- guides: pages of their own, written in Markdown in docs/guides ----
const guides = fs
  .readdirSync(path.join(HERE, 'guides'))
  .filter((f) => f.endsWith('.md'))
  .sort()
  .map((f) => {
    const text = fs.readFileSync(path.join(HERE, 'guides', f), 'utf8'),
      dir = f.replace(/\.md$/, ''),
      title = text.match(/^# (.*)$/m)?.[1] || dir;
    // a guide's page sits beside the libraries' pages, so one named as a library would write over its page
    if (order.includes(dir) || dir === 'reference' || dir === 'whats-new')
      throw new Error(`docs/guides/${f} would replace the ${dir} page: give the guide another name`);
    return { dir, title, text };
  });
// (the index's headings can be linked too)
const indexId = slugger();
const index = `<h1>rulecad</h1>
<p class="lede">Design physical things as code, where every measurement says which rule it comes from: a printer's line width, a screw's clearance, a switch's stem. Check that they print and fit, version them by what fits what, draw their circuit boards from the same rules, and share them as links.</p>
<pre><code>npm create rulecad@latest my-project
cd my-project && npx cad check home/soap-tray</code></pre>
<p>${inline('Each library below has a page: what it is for, how to use it, and a demonstration. The ones marked *live* run their own code in this page.')}</p>
${guides.length ? `${h2(indexId('Guides'), 'Guides')}<p class="muted">Walked from start to finish, in commands.</p><div class="grid">${guides.map((g) => `<a class="card" href="${g.dir}/"><span class="kind">guide</span><h3>${esc(g.title)}</h3></a>`).join('')}</div>` : ''}
${groups.map(([title, line, dirs]) => `${h2(indexId(title), title)}<p class="muted">${esc(line)}</p><div class="grid">${dirs.map((d) => `<a class="card" href="${d}/"><span class="kind">${esc(name(d))}${live(d) ? ' · live' : ''}</span><h3>${esc(d)}</h3><p>${esc(intro[d] || pkg(d).description)}</p></a>`).join('')}</div>`).join('\n')}
${h2(indexId("What's new"), "What's new")}
<p>${inline("The newest release of every package, in its CHANGELOG's words, on one page: [what's new](whats-new/). [STABILITY.md](" + REPO + '/blob/main/STABILITY.md) says what a version number promises.')}</p>
${h2(indexId('Reference'), 'Reference')}
<p>${inline('Every name each package exports, with its signature and what it is: [the reference](reference/).')}</p>
${h2(indexId('How they fit together'), 'How they fit together')}
<p>${inline('`cad` is the command line. It reads designs whose variables come from `variables` and rule sets such as `rules`, builds shapes with JSCAD and `shapes`, sizes holes and seats for screws with `fixings`, builds frames from aluminium beams with `frames`, works out how far parts bend with `fea` (which `topopt` and `flexures` build on), draws gears with `gears` and picks motors with `motors`, checks them with `printcheck` and `fit`, releases them with `versions`, lays out keyboards with `keyboard-layout`, draws boards with `pcb` (its tracks pulled tight by `smooth`), and shares them with `model-link`, which the `viewer` opens. `create-rulecad` starts a project with all of it in place.')}</p>`;
for (const g of guides) {
  // a guide's pictures are named by their raw.githubusercontent.com address (a relative one is read from another
  // folder on GitHub than here), and copied beside its page as a README's are; any other is shown as its words
  const pictures = imageFor(g.dir);
  const headings = [],
    html = markdown(g.text, {
      link: (u) => (u.startsWith('../') || /^(https?:|mailto:|#)/.test(u) ? u : `${REPO}/blob/main/${u}`),
      image: (u) => (u.startsWith(RAW) ? pictures(u) : null),
      headings,
    });
  // the contents list goes under the guide's title (a function, so that no "$&" in a heading is read as a pattern)
  const toc = contents(headings),
    body = /<\/h1>/.test(html) ? html.replace(/<\/h1>/, () => `</h1>${toc}`) : toc + html;
  write(
    path.join(DOCS, g.dir, 'index.html'),
    page(`${g.title}: rulecad`, g.title, g.dir, `<div class="readme">${body}</div>`),
  );
}
// ---- what's new: the newest section of every package's CHANGELOG, on one page (issue #464) ----
// (a CHANGELOG's own links are read from its package's folder, as GitHub reads them)
const whatsNewIds = slugger(['contents']);
const releasesNow = order.map((dir) => {
  const p = pkg(dir),
    file = path.join(ROOT, 'packages', dir, 'CHANGELOG.md'),
    s = fs.existsSync(file) ? newest(fs.readFileSync(file, 'utf8')) : null;
  return { dir, p, s, id: whatsNewIds(p.name) };
});
/** One package's newest release on the page: its name and version, the section's title and its entries. */
function releaseNow({ dir, p, s, id }) {
  const heading = h2(id, `${p.name} ${s?.version ?? ''}`.trim());
  const link = (u) => (/^(https?:|mailto:|#)/.test(u) ? u : `${REPO}/blob/main/packages/${dir}/${u}`);
  const said = s
    ? `${s.title ? `<p class="muted">${esc(s.title)}</p>` : ''}<div class="readme">${markdown(s.body, { ids: whatsNewIds, link })}</div>`
    : '<p class="muted">No release written up yet.</p>';
  return `${heading}${said}<p><a href="${REPO}/blob/main/packages/${dir}/CHANGELOG.md">Every release of ${esc(p.name)}</a> · <a href="../${dir}/">its page</a></p>`;
}
const whatsNew = `<h1>What's new</h1>
<p class="lede">The newest release of each package, as its CHANGELOG gives it: what changed, for someone upgrading. A patch only fixes faults; a minor may add, change or break (<a href="${REPO}/blob/main/STABILITY.md">the stability policy</a>).</p>
${contents(
  releasesNow.map((r) => ({ depth: 2, id: r.id, html: esc(`${r.p.name} ${r.s?.version ?? ''}`.trim()) })),
  { min: 2 },
)}
${releasesNow.map(releaseNow).join('\n')}`;
write(
  path.join(DOCS, 'whats-new', 'index.html'),
  page(
    "What's new: rulecad",
    "The newest release of every rulecad package, in its CHANGELOG's words.",
    'whats-new',
    whatsNew,
  ),
);
write(
  path.join(DOCS, 'index.html'),
  page(
    'rulecad libraries',
    'Design physical things as code: the rulecad libraries, with live demonstrations.',
    null,
    index,
  ).replace('href="assets/style.css"', 'href="assets/style.css"'),
);
console.log(
  `docs: ${order.length} library pages, ${topics.length} topic pages, ${references.length} reference pages, what's new and an index in ${path.relative(process.cwd(), DOCS) || DOCS}${made.boards.length ? `, ${made.boards.length} boards drawn` : ''}${made.cad.check ? ', the starter project checked' : ''}`,
);
