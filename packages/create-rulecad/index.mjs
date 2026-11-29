#!/usr/bin/env node
// npm create rulecad [folder]: a new rulecad workspace with designs to start from (a soap tray, and a box whose lid is
// screwed on: a fasten, its holes from v.fixings), then npm install.
//   --machine arm | leg | frame   start from a whole machine instead: the arm drawn on a sheet (EXAMPLES chapter 12), a leg
//                         on a stand (chapter 14), sized when it is made, with its task, bought parts, wires and firmware;
//                         or a box frame of extrusion generated from its inside size, with its checks and its kit
//   --sheet a5 --accuracy 0.3 (for --machine arm), --robot 1.5 (for --machine leg), --size 300x300x350 --profile
//                         2020-misumi-hfs5 (for --machine frame, each profile within the sizes its box checks clean in):
//                         the sizes it is made to
//   --no-install   make the files only
//   --share gist   short model links: each model you share is stored in a secret GitHub Gist (needs gh, signed in)
//   --share long   links that carry the whole model (nothing is uploaded; too long for chat on bigger models)
// Without --share it asks, in a terminal; elsewhere it keeps links long, since nothing is uploaded without a choice.
import fs from 'node:fs';
import path from 'node:path';
import { execSync, execFileSync } from 'node:child_process';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2),
  install = !args.includes('--no-install');
const VALUED = new Set(['--share', '--machine', '--sheet', '--accuracy', '--robot', '--size', '--profile']);
const optionValue = (name) => (args.includes(name) ? (args[args.indexOf(name) + 1] ?? '') : null);
// The folder is the argument that isn't an option, or an option's value
const dir = path.resolve(args.find((a, i) => !a.startsWith('--') && !VALUED.has(args[i - 1])) || 'my-designs'),
  name = path.basename(dir);
const machine = optionValue('--machine'),
  MACHINES = ['arm', 'leg', 'frame'];
if (machine !== null && !MACHINES.includes(machine)) {
  console.error(`--machine is ${MACHINES.slice(0, -1).join(', ')} or ${MACHINES.at(-1)} (got "${machine}")`);
  process.exit(1);
}
for (const [flag, only] of [
  ['--size', 'frame'],
  ['--profile', 'frame'],
  ['--sheet', 'arm'],
  ['--accuracy', 'arm'],
  ['--robot', 'leg'],
])
  if (optionValue(flag) !== null && machine !== only) {
    console.error(`${flag} is for --machine ${only}`);
    process.exit(1);
  }
// The profiles a generated box is made in, each with the join and feet its box checks clean with on a fresh install,
// and the inside sizes it checks clean in: width and depth (sides) and height, each from its least to its most, in mm.
// A box grows worse as any side grows (the top front beam sags with the width, and a side push at the top racks it
// more as it gets taller and wider), so the box is clean wherever its largest corner is; the smallest is set by the
// fittings (a 3030 box under 100 mm crowds its brackets). The create-rulecad test checks both corners of every one.
// Found by cad check: 2020 boxes 1400 x 1400 x 700 sway 1.82 mm against 1.87 (blind joins), the top beam at 1600 wide
// sags 4.38 mm against 4.44; a 3030 box on printed brackets 600 x 600 x 350 sways 1.04 mm against 0.99, 800 x 800 x 300
// 0.81 against 0.86. Another profile, or a size outside these, is the frame's to make by hand: cad check says what it needs.
// rise: how much longer an upright is than the inside height (two profile widths, and with blind joins the 18.5 mm
// the bottom ring rises to clear the feet's tapped ends); its cut length beside the width's and the depth's must be one
// length or 1 mm apart or more (two cuts at the profile's ±0.5 mm, cad check's frame.cut)
const FRAME_PROFILES = {
  '2020-misumi-hfs5': {
    join: 'blind',
    feet: 'levelling',
    sides: [50, 1400],
    height: [50, 600],
    rise: 58.5,
    why: "blind joins (a screw in each end, its head in the other beam's slot), printed levelling feet",
  },
  '2020-openbuilds': {
    join: 'blind',
    feet: 'levelling',
    sides: [50, 1400],
    height: [50, 600],
    rise: 58.5,
    why: 'blind joins, printed levelling feet',
  },
  '3030-misumi-hfs6': {
    join: { kind: 'bracket', fitting: 'printed' },
    feet: 'foot',
    sides: [100, 800],
    height: [100, 300],
    rise: 60,
    why: 'printed corner brackets on drop-in nuts, printed feet',
  },
};
const CUT_APART = 1; // mm: two cuts at ±0.5 mm (the profiles' cut_tolerance, MISUMI's "L Dimension Tolerance ±0.5mm")
// --machine frame's size and profile, refused by name before anything is written
const frameAsk =
  machine === 'frame'
    ? (() => {
        const size = optionValue('--size') ?? '300x300x350',
          profile = optionValue('--profile') ?? '2020-misumi-hfs5',
          p = FRAME_PROFILES[profile];
        const inside = /^\d+(\.\d+)?x\d+(\.\d+)?x\d+(\.\d+)?$/i.test(size)
          ? size.toLowerCase().split('x').map(Number)
          : null;
        if (!inside) {
          console.error(`--size is the inside width x depth x height in mm, as 300x300x350 (got "${size}")`);
          process.exit(1);
        }
        if (!p) {
          console.error(
            `--profile is ${Object.keys(FRAME_PROFILES).join(', ')}: the profiles this box checks clean in (got "${profile}"; for another, make the box and change its "profile", "join" and "feet" by hand)`,
          );
          process.exit(1);
        }
        const [w, d, h] = inside,
          within = ([lo, hi], x) => x >= lo && x <= hi;
        if (!within(p.sides, w) || !within(p.sides, d) || !within(p.height, h)) {
          console.error(
            `--size in ${profile} is width and depth ${p.sides.join(' to ')} mm, height ${p.height.join(' to ')} mm: the sizes its box checks clean in (got "${size}"; for another size, make one in range and change its "inside" by hand: cad check says what it needs)`,
          );
          process.exit(1);
        }
        // the beams' cut lengths: the width's and the depth's beams are the inside, the uprights the height and the rise
        const cuts = [
          ['width', w],
          ['depth', d],
          ['upright', +(h + p.rise).toFixed(3)],
        ];
        for (const [i, [n1, a]] of cuts.entries())
          for (const [n2, b] of cuts.slice(i + 1)) {
            const gap = Math.abs(a - b);
            if (gap > 1e-6 && gap < CUT_APART - 1e-9) {
              console.error(
                `--size ${size} in ${profile} cuts the ${n1}'s beams at ${a} mm and the ${n2}'s at ${b} mm, ${+gap.toFixed(3)} mm apart: two cuts at ±0.5 mm cannot hold them apart (cad check warns frame.cut). Make them one length or ${CUT_APART} mm apart or more${n2 === 'upright' ? ` (the uprights are the height and ${p.rise} mm)` : ''}`,
              );
              process.exit(1);
            }
          }
        return { inside, profile, ...p };
      })()
    : null;
if (fs.existsSync(dir) && fs.readdirSync(dir).length) {
  console.error(`${dir} isn't empty: name a new folder (npm create rulecad my-designs)`);
  process.exit(1);
}

const TEMPLATE = fileURLToPath(new URL('./template/', import.meta.url));
fs.cpSync(TEMPLATE, dir, { recursive: true });
fs.renameSync(path.join(dir, 'gitignore'), path.join(dir, '.gitignore')); // npm drops files named .gitignore from packages
const readme = path.join(dir, 'README.md');
fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8').replaceAll('NAME', name));
// The cad command a new workspace gets. Before 1.0 a caret covers one minor version only, so this follows
// @rulecad/cad's minor (test/create-rulecad-cad.test.mjs fails when it falls behind, and a new workspace would get an old cad).
const CAD = '^0.8.0';
// $RULECAD_LOCAL: a rulecad checkout to use instead of npm (to try unpublished changes)
const from = (pkg) =>
  process.env.RULECAD_LOCAL ? `file:${path.join(path.resolve(process.env.RULECAD_LOCAL), 'packages', pkg)}` : CAD;
fs.writeFileSync(
  path.join(dir, 'package.json'),
  `${JSON.stringify(
    {
      name:
        name
          .toLowerCase()
          .replace(/[^a-z0-9._~-]+/g, '-')
          .replace(/^[._-]+|-+$/g, '') || 'my-designs', // a name npm takes, whatever the folder is called
      private: true,
      type: 'module',
      scripts: { check: 'cad check home/soap-tray' },
      dependencies: { '@rulecad/cad': from('cad'), '@jscad/modeling': '^2.12.0' },
    },
    null,
    2,
  )}\n`,
);

console.log(
  `made ${path.relative(process.cwd(), dir) || '.'}: a soap tray and a box with a screwed lid to start from, in projects/home`,
);

// A machine: copy it in, and size it to what was asked
const SHEETS = { a6: [148, 105], a5: [210, 148], a4: [297, 210] };
function frameSized() {
  const { inside, profile, join, feet, why } = frameAsk;
  fs.cpSync(fileURLToPath(new URL('./machines/frame/', import.meta.url)), dir, { recursive: true });
  const file = path.join(dir, 'projects/frame/assemblies/box.json'),
    a = JSON.parse(fs.readFileSync(file, 'utf8'));
  a.title = `Box frame ${inside.join(' x ')}`;
  Object.assign(a.frame, { inside, profile, join, feet });
  fs.writeFileSync(file, `${JSON.stringify(a, null, 2)}\n`);
  console.log(
    `  a box frame round ${inside.join(' x ')} mm inside, in ${profile}: ${why}: projects/frame/assemblies/box.json`,
  );
}
async function sized() {
  if (machine === 'frame') return frameSized();
  const arm = machine === 'arm',
    o = { sheet: optionValue('--sheet'), accuracy: optionValue('--accuracy'), robot: optionValue('--robot') };
  const asking =
    process.stdin.isTTY && process.stdout.isTTY && o.sheet === null && o.accuracy === null && o.robot === null;
  if (asking) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    if (arm) {
      o.sheet = (await rl.question('Sheet to draw on (a6, a5, a4) [a5]: ')).trim() || null;
      o.accuracy = (await rl.question('Accuracy at the pen, in mm [0.3]: ')).trim() || null;
    } else o.robot = (await rl.question('Robot this leg is for, in kg [1.5]: ')).trim() || null;
    rl.close();
  }
  const sheet = (o.sheet || 'a5').toLowerCase(),
    accuracy = o.accuracy == null ? 0.3 : Number(o.accuracy),
    robot = o.robot == null ? 1.5 : Number(o.robot);
  fs.cpSync(fileURLToPath(new URL(`./machines/${machine}/`, import.meta.url)), dir, { recursive: true });
  if (machine === 'leg') {
    if (!(robot > 0)) {
      console.error(`--robot is a mass in kg (got "${o.robot}")`);
      process.exit(1);
    }
    const file = path.join(dir, 'rules/leg.json'),
      rules = JSON.parse(fs.readFileSync(file, 'utf8'));
    rules.rules.robot = { ...rules.rules.robot, value: robot };
    fs.writeFileSync(file, `${JSON.stringify(rules, null, 2)}\n`);
    // The stand steps under the robot's share, or under what rides its rods (the leg and its carriage) if that is more
    const riding = rules.rules.riding.value,
      load = Math.max(robot / 2, riding);
    return console.log(
      `  a leg on its stand, for a ${robot} kg robot; its share of the weight is ${robot / 2} kg, and the stand steps under ${load} kg${load > robot / 2 ? ', what the leg and its carriage weigh' : ''}: rules/leg.json`,
    );
  }
  if (!SHEETS[sheet]) {
    console.error(
      `--sheet is ${Object.keys(SHEETS).join(', ')} (got "${o.sheet}"; a larger sheet's links wouldn't fit a 256 mm bed)`,
    );
    process.exit(1);
  }
  if (!(accuracy > 0)) {
    console.error(`--accuracy is above 0 mm (got "${o.accuracy}")`);
    process.exit(1);
  }
  const [w, h] = SHEETS[sheet],
    near = 70;
  // Reach from the sheet: the far corner at 88% of the links' stretch, the shortest forearm that folds to the near edge (EXAMPLES chapter 12)
  const far = Math.hypot(near + h, w / 2),
    reach = Math.round(far / 0.88);
  let fore = 60;
  for (; fore < reach; fore += 5) {
    const upper = reach - fore;
    if (Math.sqrt(upper ** 2 + fore ** 2 - 2 * upper * fore * Math.cos((20 * Math.PI) / 180)) <= near) break;
  }
  const upper = reach - fore;
  const rulesFile = path.join(dir, 'rules/arm.json'),
    set = JSON.parse(fs.readFileSync(rulesFile, 'utf8')),
    label = sheet.toUpperCase();
  Object.assign(set.rules.sheet_w, { value: w, rule: `A ${label} sheet's long side, across the arm's front` });
  Object.assign(set.rules.sheet_h, { value: h, rule: `A ${label} sheet's short side, away from the arm` });
  Object.assign(set.rules.upper, { value: upper });
  Object.assign(set.rules.fore, { value: fore });
  fs.writeFileSync(rulesFile, `${JSON.stringify(set, null, 2)}\n`);
  const file = path.join(dir, 'projects/arm/assemblies/arm.json');
  fs.writeFileSync(
    file,
    fs
      .readFileSync(file, 'utf8')
      .replace('"size": "a5"', `"size": "${sheet}"`)
      .replace('"accuracy": 0.3', `"accuracy": ${accuracy}`),
  );
  // A test drawing that fits the sheet: a square, and a circle in it
  const side = Math.round(Math.min(w, h) * 0.675),
    svg = path.join(dir, 'projects/arm/drawings/test.svg');
  fs.writeFileSync(
    svg,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><rect id="square" x="${(w - side) / 2}" y="${(h - side) / 2}" width="${side}" height="${side}" fill="none"/><circle id="circle" cx="${w / 2}" cy="${h / 2}" r="${Math.round(side * 0.35)}" fill="none"/></svg>\n`,
  );
  console.log(
    `  an arm for a landscape ${label} sheet at ${accuracy} mm: upper arm ${upper} mm, forearm ${fore} mm: rules/arm.json`,
  );
}
if (machine) {
  await sized();
  fs.appendFileSync(
    readme,
    machine === 'frame'
      ? '\n## The frame\n\nA box frame of aluminium extrusion in `projects/frame`, made by `--machine frame`. Its assembly, `projects/frame/assemblies/box.json`, asks for it by its inside size (`"frame": { "kind": "box", "inside": [...] }`): the beams, joins, feet and end caps are generated from that when it is built, and a load on its top says what it carries. `npx cad check frame/box` checks it (the joins, the screws, the feet, the cut list, its sag, stress, buckling, racking and lowest mode); `npx cad frame frame/box` says what it expands into; `npx cad kit frame/box` writes the folder to build it from (the plates to print, the cut list and each beam\'s sheet, the screws and bought parts, the build steps).\n'
      : `\n## The machine\n\nA ${machine === 'arm' ? 'two-link arm that draws' : 'leg on a test stand'}, in \`projects/${machine}\`, made by \`--machine ${machine}\`: its task, bought parts, wires and firmware are in the assembly (EXAMPLES chapters 12 and 14 explain every part). \`npx cad check ${machine === 'arm' ? 'arm/arm' : 'leg/stand'}\` first.\n`,
  );
}

// How models are shared: short links need somewhere to keep the model (a secret Gist); long links carry it
let share = args.includes('--share') ? args[args.indexOf('--share') + 1] || '' : null;
if (share !== null && !['gist', 'long'].includes(share)) {
  console.error(`--share is gist or long (got "${share}")`);
  process.exit(1);
}
if (!share && process.stdin.isTTY && process.stdout.isTTY) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const a = await rl.question(
    '\nModel links: short ones are easy to paste into chat, but each model you share is stored in a secret\nGitHub Gist (needs the gh command, signed in). Long ones carry the model and upload nothing. Short links? [y/N] ',
  );
  rl.close();
  share = /^y/i.test(a.trim()) ? 'gist' : 'long';
}
if (share === 'gist') {
  const cfg = path.join(dir, 'cad.config.json'),
    c = JSON.parse(fs.readFileSync(cfg, 'utf8'));
  c.targets = { ...c.targets, shorten: 'gist' };
  fs.writeFileSync(cfg, `${JSON.stringify(c, null, 2)}\n`);
  let ready = true;
  try {
    execFileSync('gh', ['auth', 'status'], { stdio: 'ignore' });
  } catch {
    ready = false;
  }
  console.log(
    ready
      ? 'short links: models you share go into secret Gists (unlisted: only people with the link find them)'
      : "short links are on, but the gh command isn't installed or signed in: install it from cli.github.com and run gh auth login",
  );
} else
  console.log(
    `model links carry the whole model${share ? '' : ' (no --share given)'}; for short ones later, add "shorten": "gist" to "targets" in cad.config.json`,
  );
if (install) execSync('npm install', { cwd: dir, stdio: 'inherit' });
const start =
  machine === 'arm'
    ? 'arm/arm'
    : machine === 'leg'
      ? 'leg/stand'
      : machine === 'frame'
        ? 'frame/box'
        : 'home/soap-tray';
console.log(
  `\n  cd ${path.relative(process.cwd(), dir)}\n  npx cad check ${start}\n  npx cad preview ${start}${machine === 'arm' ? '\n  npx cad plot arm/arm projects/arm/drawings/test.svg' : machine === 'frame' ? '\n  npx cad kit frame/box' : ''}\n\nREADME.md says what's where.`,
);
