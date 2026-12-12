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
// Through npm the options go after --, as `npm create rulecad my-arm -- --machine arm`: npm 7 and later keep an option
// given before -- for themselves, so it is refused here with that fix. Every value is checked, and every question
// asked, before anything is written, so a refusal leaves no folder behind.
import fs from 'node:fs';
import path from 'node:path';
import { execSync, execFileSync } from 'node:child_process';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { FRAME_PROFILES, refusal } from './frame-sizes.mjs';

const stop = (message) => {
  console.error(message);
  process.exit(1);
};
const MACHINES = ['arm', 'leg', 'frame'];
const SHEETS = { a6: [148, 105], a5: [210, 148], a4: [297, 210] };
// The options, each with what it takes (said when it is refused); --no-install is install: false
const OPTIONS = {
  machine: { type: 'string', takes: 'arm, leg or frame' },
  sheet: { type: 'string', takes: `${Object.keys(SHEETS).join(', ')} (for --machine arm)` },
  accuracy: { type: 'string', takes: 'above 0 mm, as 0.3 (for --machine arm)' },
  robot: { type: 'string', takes: "the robot's weight in kg, as 1.5 (for --machine leg)" },
  size: { type: 'string', takes: 'the inside width x depth x height in mm, as 300x300x350 (for --machine frame)' },
  profile: { type: 'string', takes: `${Object.keys(FRAME_PROFILES).join(', ')} (for --machine frame)` },
  share: { type: 'string', takes: 'gist or long' },
  install: { type: 'boolean', default: true },
};
const NAMES = Object.keys(OPTIONS).map((o) => (o === 'install' ? '--no-install' : `--${o}`));

// npm 7 and later keep an option given before -- as a setting of their own (npm_config_machine, say) and pass on only
// the bare words: `npm create rulecad my-arm --machine arm` would reach here as [my-arm, arm] and make a soap tray
const kept = Object.keys(OPTIONS).filter((o) => process.env[`npm_config_${o}`] !== undefined);
if (kept.length)
  stop(
    `npm kept ${kept.map((o) => (o === 'install' ? '--no-install' : `--${o}`)).join(' and ')} for itself, so ${kept.length > 1 ? 'they' : 'it'} never reached rulecad: put -- before the options, as npm create rulecad my-arm -- --machine arm`,
  );

// Each option as given (--machine arm or --machine=arm); anything else is refused by name rather than ignored
let values, positionals;
try {
  ({ values, positionals } = parseArgs({
    options: Object.fromEntries(Object.entries(OPTIONS).map(([o, { type, default: d }]) => [o, { type, default: d }])),
    allowPositionals: true,
    allowNegative: true,
    strict: true,
  }));
} catch (e) {
  const given = e.message.match(/'(-[^' ]*)/)?.[1] ?? '';
  const o = OPTIONS[given.replace(/^--(no-)?/, '')];
  if (e.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' || !o)
    stop(`${given || 'that'} isn't an option of npm create rulecad: the options are ${NAMES.join(', ')}`);
  if (o.type === 'boolean') stop('--no-install takes no value');
  // no value after it, or one that starts with a dash (taken only in the = form, so that an option isn't read as one)
  const next = process.argv[process.argv.indexOf(given) + 1] ?? '';
  stop(
    `${given} is ${o.takes} (${/ambiguous/.test(e.message) && !next.startsWith('--') ? `a value that starts with a dash goes after =, as ${given}=${next}` : 'got nothing'})`,
  );
}
if (positionals.length > 1)
  stop(
    `one folder at most, then the options: "${positionals[1]}" is neither (got ${positionals.map((p) => `"${p}"`).join(' ')})`,
  );
const dir = path.resolve(positionals[0] || 'my-designs'),
  name = path.basename(dir),
  install = values.install;
const machine = values.machine ?? null;
if (machine !== null && !MACHINES.includes(machine))
  stop(`--machine is ${MACHINES.slice(0, -1).join(', ')} or ${MACHINES.at(-1)} (got "${machine}")`);
for (const [flag, only] of [
  ['size', 'frame'],
  ['profile', 'frame'],
  ['sheet', 'arm'],
  ['accuracy', 'arm'],
  ['robot', 'leg'],
])
  if (values[flag] !== undefined && machine !== only) stop(`--${flag} is for --machine ${only}`);
let share = values.share ?? null;
if (share !== null && !['gist', 'long'].includes(share)) stop(`--share is gist or long (got "${share}")`);
// The profiles a generated box is made in, the sizes each takes and why others are refused: frame-sizes.mjs
// --machine frame's size and profile, refused by name before anything is written
const frameAsk =
  machine === 'frame'
    ? (() => {
        const size = values.size ?? '300x300x350',
          profile = values.profile ?? '2020-misumi-hfs5',
          p = FRAME_PROFILES[profile];
        const inside = /^\d+(\.\d+)?x\d+(\.\d+)?x\d+(\.\d+)?$/i.test(size)
          ? size.toLowerCase().split('x').map(Number)
          : null;
        if (!inside) stop(`--size is the inside width x depth x height in mm, as 300x300x350 (got "${size}")`);
        const why = refusal(inside, profile, size);
        if (why) stop(why);
        return { inside, profile, ...p };
      })()
    : null;

// The folder: new, or empty but for what a cloned repository or the computer leaves in it
const IGNORED = new Set(['.git', '.DS_Store', 'Thumbs.db', '.gitkeep']);
if (fs.existsSync(dir)) {
  if (!fs.statSync(dir).isDirectory()) stop(`${dir} is a file: name a new folder (npm create rulecad my-designs)`);
  if (fs.readdirSync(dir).some((f) => !IGNORED.has(f)))
    stop(`${dir} isn't empty: name a new folder (npm create rulecad my-designs)`);
}

// The questions a terminal is asked, all before anything is written: the machine's sizes, then how links are shared
const terminal = process.stdin.isTTY && process.stdout.isTTY;
const ask = { sheet: values.sheet ?? null, accuracy: values.accuracy ?? null, robot: values.robot ?? null };
if (terminal && (machine === 'arm' || machine === 'leg') && Object.values(ask).every((v) => v === null)) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  if (machine === 'arm') {
    ask.sheet = (await rl.question('Sheet to draw on (a6, a5, a4) [a5]: ')).trim() || null;
    ask.accuracy = (await rl.question('Accuracy at the pen, in mm [0.3]: ')).trim() || null;
  } else ask.robot = (await rl.question('Robot this leg is for, in kg [1.5]: ')).trim() || null;
  rl.close();
}
const sheet = (ask.sheet || 'a5').toLowerCase(),
  accuracy = ask.accuracy == null ? 0.3 : Number(ask.accuracy),
  robot = ask.robot == null ? 1.5 : Number(ask.robot);
if (machine === 'arm') {
  if (!SHEETS[sheet])
    stop(
      `--sheet is ${Object.keys(SHEETS).join(', ')} (got "${ask.sheet}"; a larger sheet's links wouldn't fit a 256 mm bed)`,
    );
  if (!(accuracy > 0 && Number.isFinite(accuracy)))
    stop(`--accuracy is a number of mm above 0, as 0.3 (got "${ask.accuracy}")`);
}
// The heaviest robot the leg's stand is checked for: the quadruped as drawn (leg.robot_mass), whose share the knee's
// motor carries with a little torque to spare (cad check leg/stand at 4.2 kg passes, its knee warned at 1.2 times)
const LEG_RULES = fileURLToPath(new URL('./machines/leg/rules/leg.json', import.meta.url)),
  heaviest = machine === 'leg' ? JSON.parse(fs.readFileSync(LEG_RULES, 'utf8')).rules.robot_mass.value : null;
if (machine === 'leg' && !(robot > 0 && robot <= heaviest))
  stop(
    `--robot is the robot's weight in kg, above 0 and at most ${heaviest}, the quadruped the stand is checked for (got "${ask.robot}")`,
  );
if (!share && terminal) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const a = await rl.question(
    '\nModel links: short ones are easy to paste into chat, but each model you share is stored in a secret\nGitHub Gist (needs the gh command, signed in). Long ones carry the model and upload nothing. Short links? [y/N] ',
  );
  rl.close();
  share = /^y/i.test(a.trim()) ? 'gist' : 'long';
}
const start = { arm: 'arm/arm', leg: 'leg/stand', frame: 'frame/box' }[machine] ?? 'home/soap-tray';

const TEMPLATE = fileURLToPath(new URL('./template/', import.meta.url));
fs.cpSync(TEMPLATE, dir, { recursive: true });
fs.renameSync(path.join(dir, 'gitignore'), path.join(dir, '.gitignore')); // npm drops files named .gitignore from packages
const readme = path.join(dir, 'README.md');
// The folder's name in the README's heading only (# NAME), so a NAME elsewhere in it stays as written
fs.writeFileSync(
  readme,
  fs.readFileSync(readme, 'utf8').replace(/^# NAME$/m, () => `# ${name}`),
);
// The cad command a new workspace gets. Before 1.0 a caret covers one minor version only, so this follows
// @rulecad/cad's minor (test/create-rulecad-cad.test.mjs fails when it falls behind, and a new workspace would get an old cad).
const CAD = '^0.13.0';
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
      scripts: { check: `cad check ${start}` },
      // (manifold-3d: the boolean engine cad.config.json's "engine" asks for, watertight where JSCAD's leaves seams)
      dependencies: { '@rulecad/cad': from('cad'), '@jscad/modeling': '^2.12.0', 'manifold-3d': '^3.5.4' },
    },
    null,
    2,
  )}\n`,
);

console.log(
  `made ${path.relative(process.cwd(), dir) || '.'}: a soap tray and a box with a screwed lid to start from, in projects/home`,
);

// A machine: copy it in, and size it to what was asked (each size checked above, before anything was written)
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
function sized() {
  if (machine === 'frame') return frameSized();
  fs.cpSync(fileURLToPath(new URL(`./machines/${machine}/`, import.meta.url)), dir, { recursive: true });
  if (machine === 'leg') {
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
  // A test drawing that fits the sheet: a square, and a circle in it. Written here for each workspace (the package
  // ships no drawings: one would only be written over)
  const side = Math.round(Math.min(w, h) * 0.675),
    svg = path.join(dir, 'projects/arm/drawings/test.svg');
  fs.mkdirSync(path.dirname(svg), { recursive: true });
  fs.writeFileSync(
    svg,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><rect id="square" x="${(w - side) / 2}" y="${(h - side) / 2}" width="${side}" height="${side}" fill="none"/><circle id="circle" cx="${w / 2}" cy="${h / 2}" r="${Math.round(side * 0.35)}" fill="none"/></svg>\n`,
  );
  console.log(
    `  an arm for a landscape ${label} sheet at ${accuracy} mm: upper arm ${upper} mm, forearm ${fore} mm: rules/arm.json`,
  );
}
if (machine) {
  sized();
  fs.appendFileSync(
    readme,
    machine === 'frame'
      ? '\n## The frame\n\nA box frame of aluminium extrusion in `projects/frame`, made by `--machine frame`. Its assembly, `projects/frame/assemblies/box.json`, asks for it by its inside size (`"frame": { "kind": "box", "inside": [...] }`): the beams, joins, feet and end caps are generated from that when it is built, and a load on its top says what it carries. `npx cad check frame/box` checks it (the joins, the screws, the feet, the cut list, its sag, stress, buckling, racking and lowest mode); `npx cad frame frame/box` says what it expands into; `npx cad kit frame/box` writes the folder to build it from (the plates to print, the cut list and each beam\'s sheet, the screws and bought parts, the build steps).\n'
      : `\n## The machine\n\nA ${machine === 'arm' ? 'two-link arm that draws' : 'leg on a test stand'}, in \`projects/${machine}\`, made by \`--machine ${machine}\`: its task, bought parts, wires and firmware are in the assembly (EXAMPLES chapters 12 and 14 explain every part). \`npx cad check ${machine === 'arm' ? 'arm/arm' : 'leg/stand'}\` first.\n`,
  );
}

// How models are shared (asked above): short links need somewhere to keep the model (a secret Gist); long links carry it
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
// No cd when it was made in the folder you are in
const where = path.relative(process.cwd(), dir);
console.log(
  `\n${where ? `  cd ${where}\n` : ''}  npx cad check ${start}\n  npx cad preview ${start}${machine === 'arm' ? '\n  npx cad plot arm/arm projects/arm/drawings/test.svg' : machine === 'frame' ? '\n  npx cad kit frame/box' : ''}\n\nREADME.md says what's where.`,
);
