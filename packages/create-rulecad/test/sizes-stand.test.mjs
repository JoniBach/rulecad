// create-rulecad's frame sizes: every box `--machine frame` offers stands on its feet under cad's side push (frame.tip),
// checked at each corner of the sizes each profile takes, with the frame solve alone (not a whole cad check).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FRAME_PROFILES, corners, refusal, tallest } from '../frame-sizes.mjs';

// cad's cache key (packages/cad/lib/cache-file.mjs) for every cad this starts: the tests' own, in the system's temporary
// folder, never the user's in ~/.config/rulecad (as scripts/test.mjs and packages/cad/test/helpers.mjs set it)
process.env.CAD_CACHE_KEY ||= path.join(os.tmpdir(), 'rulecad-test-key', 'cache-key');

const MACHINE = fileURLToPath(new URL('../machines/frame/', import.meta.url)),
  MODULES = fileURLToPath(new URL('../../../node_modules', import.meta.url)),
  LIB = (f) => pathToFileURL(fileURLToPath(new URL(`../../cad/lib/${f}`, import.meta.url))).href,
  LINK = pathToFileURL(fileURLToPath(new URL('../../model-link/model-link.mjs', import.meta.url))).href;

test('the standing bound refuses a box that would tip, by name, and offers the default', () => {
  assert.equal(refusal([300, 300, 350], '2020-misumi-hfs5'), null, 'the default is offered');
  // a 2020 box may be twice its narrower side less 120 mm tall: 200 mm sides stand to 280 mm
  assert.equal(tallest(FRAME_PROFILES['2020-misumi-hfs5'], 200), 280);
  assert.equal(refusal([200, 200, 280], '2020-misumi-hfs5'), null);
  // golden message: --size
  assert.match(
    refusal([200, 900, 281], '2020-misumi-hfs5'),
    /^--size 200x900x281 in 2020-misumi-hfs5 would tip over: 281 mm tall on a 200 mm side, a 20 N push at its top tips it over its feet \(cad check fails frame\.tip\)\. Its height may be at most twice the narrower side less 120 mm, here 280 mm; or make the narrower side at least 200\.5 mm$/,
  );
  // the review's boxes that tipped: 2020 50 x 50 x 600 (at 1.0 N empty), 3030 100 x 100 x 300 (13.5 N
  // with its load; asked for here at 290, the tallest offered)
  assert.match(refusal([50, 50, 600], '2020-misumi-hfs5'), /would tip over/);
  assert.match(refusal([100, 100, 290], '3030-misumi-hfs6'), /would tip over/);
  // every corner offered is offered
  for (const profile of Object.keys(FRAME_PROFILES))
    for (const c of corners(profile)) assert.equal(refusal(c, profile), null, `${profile} ${c.join(' x ')}`);
});

test('every corner of every size --machine frame offers stands under frame.push: no frame.tip fails', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'create-sizes-'));
  try {
    fs.cpSync(MACHINE, ws, { recursive: true });
    fs.writeFileSync(path.join(ws, 'package.json'), JSON.stringify({ type: 'module' }));
    fs.symlinkSync(MODULES, path.join(ws, 'node_modules'), 'junction');
    // each corner as the scaffolder writes it (frameSized in index.mjs): the template's box and its loads, sized
    const base = JSON.parse(fs.readFileSync(path.join(ws, 'projects/frame/assemblies/box.json'), 'utf8')),
      names = [];
    for (const [profile, p] of Object.entries(FRAME_PROFILES)) {
      const seen = new Set();
      for (const inside of corners(profile)) {
        if (seen.has(inside.join('x'))) continue;
        seen.add(inside.join('x'));
        const name = `${profile}-${inside.join('x')}`.replaceAll('.', '_');
        names.push({ name, profile, inside });
        fs.writeFileSync(
          path.join(ws, `projects/frame/assemblies/${name}.json`),
          JSON.stringify({ ...base, frame: { ...base.frame, inside, profile, join: p.join, feet: p.feet } }),
        );
      }
    }
    const out = JSON.parse(
      execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `
      const { buildAssembly } = await import(${JSON.stringify(LIB('assembly.mjs'))});
      const { frameTip } = await import(${JSON.stringify(LIB('framecheck.mjs'))});
      const { placeItems, jointValues, mul } = await import(${JSON.stringify(LINK)});
      const out = {};
      for (const name of ${JSON.stringify(names.map((x) => x.name))}) {
        const r = frameTip(await buildAssembly('frame/' + name), { placeItems, jointValues, mul });
        out[name] = { findings: r.findings, push: r.rack?.F, feet: r.tip.feet?.length };
      }
      console.log(JSON.stringify(out));
    `,
        ],
        { cwd: ws, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 8 * 60_000, killSignal: 'SIGKILL' },
      ),
    );
    for (const { name } of names) {
      const r = out[name];
      assert.equal(r.feet, 4, `${name}: stands on its four feet`);
      assert.equal(r.push, 20, `${name}: pushed with frame.push`);
      const tips = r.findings.filter((x) => x.code === 'frame.tip');
      assert.deepEqual(
        tips.filter((x) => x.level !== 'pass').map((x) => x.text),
        [],
        `${name}: stands`,
      );
      assert.equal(tips.length, 2, `${name}: pushed each way`);
    }
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});
