// The guides that walk a newcomer through commands, docs/guides/building-frames.md, machines.md and
// pilot-insert-nut.md, replayed from an empty folder (issue #656), so that their commands and figures cannot drift from
// the kit. The replay is in ./guide-replay.mjs. Each step below names a command of the guide, in the guide's order, and
// what the guide says it prints; a command with no step need only succeed. The two long walks run with the slowest tests
// (nightly); that the guides still say what the steps hold them to is checked on every run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CAD, SLOW, object, remove, testDesign, write } from './helpers.mjs';
import { guideBlocks, guideText, holds, replayGuide, stepProblems } from './guide-replay.mjs';

const kitRules = (name) => JSON.parse(fs.readFileSync(new URL(`../rules/${name}.json`, CAD), 'utf8'));

// The reader fills the drafted profile in by hand from the maker's sheet, which the guide names: MISUMI's HFS5-2020,
// whose figures the kit's own set holds. With `area`, the slip the guide shows
const fillProfile = (area) => (ws) => {
  const set = kitRules('profile-2020-misumi-hfs5');
  if (area) set.rules.area.value = area;
  write(ws, 'rules/2020-acme.json', { ...set, name: '2020-acme' });
};
// The printed plate section 7 of the frames guide takes as drawn
const drawPlate = (ws) =>
  object(
    ws,
    'frame/plate',
    {
      uses: ['printer'],
      parts: { body: { label: 'The plate' } },
      variables: {
        width: { value: 20, unit: 'mm', rule: "The beam's own width" },
        thick: { value: 'printer.layer * 25', unit: 'mm', rule: 'Whole layers' },
      },
    },
    testDesign('guide-plate'),
  );

// Section 6's box with a belt axis on its top front beam, its 5 kg shared between the front and the back
const beltAxis = (ws) => {
  const box = JSON.parse(fs.readFileSync(path.join(ws, 'projects/frame/assemblies/box.json'), 'utf8')),
    { supports, ...frame } = box.frame;
  write(ws, 'projects/frame/assemblies/belt.json', {
    ...box,
    title: 'Box frame with a belt axis',
    frame,
    guides: [
      { kind: 'rail', rail: 'rail-mgn12', carriage: 'MGN12H', on: 'x3.top', from: 40, length: 200, nut: 'drop-in' },
      { kind: 'belt', guide: 'g1', motor: { model: 'nema17', microsteps: 16, current: 1.2 }, accel: 10000 },
    ],
    loads: [
      { mass: 1, at: 'g1-carriage-1.top' },
      { mass: 2.5, at: 'x3.top@50%' },
      { mass: 2.5, at: 'x4.top@50%' },
    ],
  });
};

const CHECK = 'npx cad check frame/box',
  PASSES = /^ +\d+ pass, \d+ notes$/m; // nothing failing and nothing to warn of
const SET_TASK =
  'npx cad set frame/slide task.tool=g1-carriage-1.top "task.volume.x=[100,240]" "task.volume.y=[10,10]" "task.volume.z=[421.5,421.5]" task.accuracy=0.5 task.speed=100 task.accel=1000';

const FRAMES = [
  {
    run: 'npx cad rules check 2020-acme',
    first: fillProfile(),
    says: [["The walk's set passes", '1 of 1 rule sets pass']],
  },
  {
    run: 'npx cad rules draw 2020-acme',
    says: ['.preview/rules/2020-acme.svg'],
    // (the guide shows what a slip prints, a figure typed wrong, and the reader has the right one)
    also: [
      { run: 'npx cad rules draw 2020-acme', first: fillProfile() },
      { run: 'npx cad rules check 2020-acme', first: fillProfile(250) },
    ],
  },
  { run: 'npx cad new frame --title "A box frame"', first: fillProfile() },
  { run: 'npx cad frame frame/box' }, // (its output is shown whole)
  {
    run: CHECK,
    fails: true,
    says: [
      ['fails one check, `frame.tip`', /pass, \d+ notes, 1 fail$/m],
      ['pushed along y at the top with 20 N (a hand steadying it)', /✗ pushed along y at the top with 20 N/],
      [
        'over its front feet, z1.a and z2.a, lifting the back ones',
        /tips: over z1\.a and z2\.a.*lifting z3\.a and z4\.a/,
      ],
      ['about 8 N at the top tips it', /so 8\.\d+ N there tips it, lifting z3\.a/],
      ["only the frame's own 2.1 kg holds the box down", /its 69\.2 N holds it down/], // (the 5 kg, 49.03 N, and 2.06 kg)
    ],
    // (the first of the two ways to put it right, which the walk does not take, then taken back)
    also: [
      { run: 'npx cad set frame/box loads.0.mass=2.5', says: [['npx cad set frame/box loads.0.mass=2.5', '5 → 2.5']] },
      {
        run: 'npx cad add load frame/box --mass 2.5 --at x4.top@50%',
        says: [['npx cad add load frame/box --mass 2.5 --at x4.top@50%', 'loads.1']],
      },
      { run: CHECK, says: [['There are two ways to put it right', PASSES]] },
      { run: 'npx cad remove frame/box loads.1' },
      { run: 'npx cad set frame/box loads.0.mass=5' },
    ],
  },
  {
    run: CHECK,
    says: [
      ['passes with nothing failing and nothing to warn of', PASSES],
      ['every end is joined or capped | 24 ends', 'every beam end is joined or capped (24 ends)'],
      ['1.50 N·m/mrad bending, 0.30 twist', 'taken as 1.50 N·m/mrad in bending and 0.30 N·m/mrad in twist'],
      ['16 × M5x12 button, 10 mm into each tapped end', /M5x12 button chosen.* 10 mm into x1/],
      [
        '0.047 mm (0.035 rigid) against 0.833 mm',
        /x3\.top@50% sags 0\.046[5-9]\d* mm.*; 0\.034[5-9]\d* mm with the joins rigid.*against 0\.833 mm/,
      ],
      ["The check's 0.046 mm from the load alone", /of these, 0\.0459 and/],
      ['4.46 MPa against 205 MPa', '4.46 MPa against 205 MPa'],
      ['277.6 times from buckling', 'buckles first at 277.6 times its load'],
      [
        '0.308 mm against 0.996 mm, its height over 400',
        /sways it 0\.308 mm.*against 0\.996 mm, its height, 398\.5 mm, over 400/,
      ],
      ['Bolted to the bench: not checked', 'it is not checked for tipping over'],
      ['13.9 Hz; nothing here excites it', /lowest mode is 13\.9 Hz.*Nothing named excites it/],
      ['460.98 mm each, accept 0.95 mm', /each 460\.98 mm across.*up to 0\.95 mm/],
      ['the rings 424.26 mm each, accept 1.41 mm', /each 424\.26 mm across.*up to 1\.41 mm/],
      ['8 beams of 300 mm: cut them against one stop', /8 beams of 300 mm.*cut them against one stop/],
    ],
    // (the warning section 6 shows: the box standing free, its load over the middle, a belt on x3. The belt's motor has no
    // room by the post there, so other checks fail)
    also: [
      {
        run: 'npx cad check frame/belt',
        first: beltAxis,
        fails: true,
        says: [
          ['! pushed along x at the top with 20 N', /! g1-a: pushed along x at the top with 20 N .* tips only while/],
          'the brief push on g1-1 (10.6 N: g2: 1058 g pushed at 10000 mm/s²) acts',
          'its 85.1 N holds it down with 7700 N·mm (as drawn, with the load on g1-1 the way that tips it), so 19.3 N',
          'under the loads that last alone 30.2 N tips it, 1.51 times the push',
        ],
      },
    ],
  },
  {
    run: CHECK,
    says: [
      [
        'it racks 3.391 mm under a 20 N push at the top, against 0.95 mm',
        /! racked along x: 20 N .* sways it 3\.391 mm.*against 0\.95 mm/,
      ],
      [
        'one diagonal brace makes it 24 N/mm, four times what it is',
        /one diagonal brace in \S+ makes it 24\.3 N\/mm \(4\.1 times\)/,
      ],
      [
        'The cheapest that brings it under the limit is gussets at the corners of one bay, which bring it to 0.947 mm',
        /The cheapest that brings it under the limit: gussets at the corners of \S+, 0\.947 mm/,
      ],
    ],
  },
  {
    run: 'npx cad frame frame/box --size',
    says: [
      [
        'it keeps 2020-acme everywhere, 2.017 kg of beams',
        /^frame\/box: sized: 2\.017 kg[\s\S]*^z1.* \| 2020-acme \|[\s\S]*^x1.* \| 2020-acme \|[\s\S]*^y1.* \| 2020-acme \|/m,
      ],
      ['does not pass its 3.2 mm slot opening', "does not pass 1515-openbeam's 3.2 mm slot opening"],
      [
        "an M3 button head pulls through a 2020's 6 mm one",
        /an M3 button head.* pulls through 2020-acme's 6 mm slot opening/,
      ],
      ['at a margin of 17.8 times', /^x1.*\| 17\.8x$/m],
    ],
    also: [
      {
        run: 'npx cad frame frame/box --size --write',
        says: [['says so and writes nothing', 'nothing written: every beam already has the profile']],
      },
    ],
  },
  { run: 'npx cad add item frame/box --id plate --object plate --at x1.top@50%', first: drawPlate },
  {
    run: `${CHECK} --sweep`,
    fails: true,
    says: [
      ['carriage travels 204.2 mm', 'travel 204.2 mm'],
      ['the sweep finds nothing in its way', /sweep g1-1, 0 to 204\.2 mm in \d+ steps: nothing collides/],
      [
        'x3 sags 0.0494 mm under the rail, against the 0.016 mm',
        /✗ g1-a: x3 under guide g1.* sags 0\.0494 mm.*against 0\.016 mm/,
      ],
    ],
    // (the load taken off and put back, as section 9 builds the box with it)
    also: [
      { run: 'npx cad remove frame/box loads.0', says: [['`cad remove frame/box loads.0`', 'removed loads.0']] },
      { run: CHECK, says: [['and it checks clean', PASSES]] },
      { run: 'npx cad add load frame/box --mass 5 --at x3.top@50%' },
    ],
  },
  { run: 'npx cad list frame/box' },
  {
    run: 'npx cad order frame/box',
    says: [
      ["The box's build is 26 steps", /^ +26\. (?![\s\S]*^ +27\. )/m],
      ['then tighten each join to its torque (1.83 N m for these', 'to 1.83 N m at most'],
    ],
  },
  {
    run: 'npx cad kit frame/box',
    says: ['exports/frame/box-kit/', 'buy.csv', ["The box's build is 26 steps", 'the build in 26 steps']],
  },
  { run: 'npx cad measured frame/box frame.square.z1-z2-x1-x3=0.4 --source "tape, inside corners"' },
];

// The fixings the arm needs, from the guide's own table: [count, name]
const armFixings = () =>
  [...guideText('machines.md').matchAll(/^\| (\d+) \| (M\S+ [a-z ]+) \|/gm)].map((m) => [Number(m[1]), m[2]]);

const MACHINES = [
  { run: 'npm create rulecad my-arm -- --machine arm --sheet a5 --accuracy 0.3' },
  {
    run: 'npx cad check arm/arm',
    says: [
      ['`task.reach` says whether the pen can reach the whole sheet', 'reaches the whole sheet'],
      ['`task.speed` says the slowest the pen can go', 'at the slowest point'],
      ['It warns on purpose', /^ +! holder\.tool can be out by/m],
    ],
  },
  {
    run: 'npx cad list arm/arm',
    says: [
      ...armFixings().map(([n, name]) => [`| ${n} | ${name} |`, ` ${n} × ${name} `]),
      ['30.1 g of fixings', '30.1 g of fixings'],
    ],
  },
  {
    run: 'npx cad machine arm/arm',
    says: ['exports/arm/arm.machine.json'],
  },
  {
    run: 'npx cad plot arm/arm projects/arm/drawings/test.svg',
    says: ['.preview/arm/'],
    also: [
      { run: 'npx cad plot arm/arm --calibrate', says: [['npx cad plot arm/arm --calibrate', 'arm-calibration']] },
    ],
  },
  {
    run: 'node projects/arm/send.mjs exports/arm/arm-test.steps.json --machine exports/arm/arm.machine.json --dry-run',
    says: [['faster than the streamer takes (8000 steps/s)', /dry run: .*takes 8000/]],
  },
  {
    run: 'npx cad measured arm/arm arm.play_shoulder=0.03 arm.twist_shoulder=0.015',
    says: [['with the date and how it was measured', /arm\.play_shoulder: measured 0\.03/]],
  },
  { run: 'npx cad plot leg/stand', says: [['three cycles of its gait', /3 cycles of the gait/]] },
  {
    run: 'node projects/leg/send.mjs exports/leg/stand-gait.steps.json --machine exports/leg/stand.machine.json --dry-run',
  },
];
// The guide gives this check in a sentence, after the assembly it shows
const SLIDE = {
  run: 'npx cad check frame/slide',
  fails: true,
  says: [
    ['its true travel, 204.2 mm here', 'travel 204.2 mm'],
    ['32.1 mm from the end of its travel at worst', '32.1 mm to spare at the worst point'],
    [
      "sags 0.013 mm with the joins' springs",
      /✓ x3 at g1-carriage-1\.top sags 0\.012[5-9]\d* mm.*against 0\.5 mm, the task's accuracy/,
    ],
    ['(0.016 mm over 250 mm)', /against 0\.016 mm, the rail's own parallelism/],
    ['0.308 mm against 0.5 mm', /racked along y: .* sways it 0\.308 mm.*against 0\.5 mm/],
    [
      'about 8 N pushed at the top tips the box over its front feet',
      /✗ pushed along y .* over z1\.a and z2\.a.*so 8\.\d+ N there tips it/,
    ],
    [
      'its lowest mode, 24.1 Hz, is 2.4 times that, where 2 is wanted',
      /lowest mode is 24\.1 Hz.*2\.4 times over the moves' 10 Hz, where 2 is wanted/,
    ],
    [
      'the carriage can be out by 1.456 mm at worst against 0.5 mm',
      /can be out by 1\.456 mm at worst.*against 0\.5 mm/,
    ],
    ['is 1.083 mm', "g1-1's beam straightness, 1.083 mm"],
    ['`task.speed` warns that nothing drives the slide', /! nothing says how fast g1-1 can turn/],
  ],
};
MACHINES.push({ run: SET_TASK, also: [SLIDE] });

const PILOTS = [
  { run: 'npx cad coupons', says: ['projects/coupons', 'MEASURE.md'] },
  { run: 'npx cad export coupons/fixings-coupon', says: [['a 3MF to print', /fixings-coupon.*\.3mf/]] },
  {
    run: 'npx cad measured x1c.pilot_m3=2.9',
    says: [['the figure beside the best M3 pilot, written back', 'x1c.pilot_m3: measured 2.9 mm']],
  },
  { run: 'npx cad measured --export', says: [["a diff of the kit's rule sets", '+++ b/packages/rules/x1c.json']] },
];

const inFolder = (fn) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-'));
  try {
    fn(dir);
  } finally {
    remove(dir);
  }
};

test('the guides hold the commands and the words the replays hold them to', () => {
  for (const [name, steps] of [
    ['building-frames.md', FRAMES],
    ['machines.md', MACHINES],
    ['pilot-insert-nut.md', PILOTS],
  ])
    assert.deepEqual(stepProblems(guideText(name), steps), [], name);
  assert.ok(guideText('machines.md').includes(`\`${SLIDE.run}\``));
});

test('a path the guides show is found as Windows prints it', () => {
  assert.ok(holds('frame/box: the kit to build it from, in exports\\frame\\box-kit\\', 'exports/frame/box-kit/'));
  assert.ok(holds('.preview\\arm\\arm-test.html', '.preview/arm/'));
  assert.ok(!holds('exports\\frame\\box\\', 'exports/frame/box-kit/'));
});

test("the arm's fixings in the machines guide add up to the count under them", () => {
  const all = armFixings(),
    sum = (nuts) => all.filter(([, name]) => name.endsWith('nut') === nuts).reduce((t, [n]) => t + n, 0);
  assert.equal(all.length, 10);
  assert.ok(guideText('machines.md').includes(`That is ${sum(false)} screws and ${sum(true)} nuts`));
});

test("the pilot, insert and nut guide's M3 figures are the kit's", () => {
  const m3 = kitRules('m3').rules,
    x1c = kitRules('x1c').rules,
    said = guideText('pilot-insert-nut.md').replace(/\s+/g, ' ');
  const v = (k) => m3[k].value;
  assert.equal(x1c.pilot_m3.value, v('pilot'), 'the measured pilot is "also" the same');
  for (const phrase of [
    `A ${v('pilot')} mm hole ${v('pilot_depth')} mm deep or more`,
    `A ${v('insert_hole')} mm hole ${v('insert_depth')} mm deep, ${v('insert_wall')} mm of wall round it`,
    `${v('nut_flats')} mm across the flats and ${v('nut_height')} mm along the screw`,
  ])
    assert.ok(said.includes(phrase), `the guide says "${phrase}"`);
});

test('docs/guides/pilot-insert-nut.md runs as written', () =>
  inFolder((dir) => {
    // "In your workspace": the reader has one already
    const ran = replayGuide('pilot-insert-nut.md', dir, PILOTS, { workspace: 'my-designs' });
    assert.equal(ran, 4);
  }));

test('docs/guides/building-frames.md runs as written, and prints the figures it gives', SLOW, () =>
  inFolder((dir) => {
    replayGuide('building-frames.md', dir, FRAMES);
  }),
);

test('docs/guides/machines.md runs as written, and prints the figures it gives', SLOW, () =>
  inFolder((dir) => {
    replayGuide('machines.md', dir, MACHINES);
    // the one block not run says why
    const left = guideBlocks(guideText('machines.md')).filter((b) => b.noRun);
    assert.deepEqual(
      left.map((b) => b.commands[0]),
      ['npx cad machine leg/quadruped'],
    );
  }),
);
