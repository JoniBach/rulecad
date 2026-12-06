// Each printed foot under a checked frame is judged at the load the frame puts on it (#378): the largest downward
// reaction at the beam's end it stands under, over the frame's load cases, named in its fitting.margin. Before, every
// foot was judged at END_DEFAULTS.load, 250 N, whatever the frame carried, so a box carrying 400 kg passed feet the
// kit's own model fails at their real load. Where no frame is solved, the margin says its load is the default, not the
// frame's. (The bearing areas behind the feet's stresses: frames' foot-bearing-area test.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { workspace, CAD } from './helpers.mjs';

test("a box carrying four 100 kg loads fails its printed levelling feet at the frame's reaction, about 987 N each; a foot with no frame is judged at the default and says so", () => {
  const { ws, done } = workspace();
  try {
    const at = (f) => path.join(ws, 'projects/frame', f);
    fs.mkdirSync(at('assemblies'), { recursive: true });
    fs.writeFileSync(at('project.json'), JSON.stringify({ name: 'frame', material: 'PLA', objects: [] }));
    // the review's case: the default box on printed levelling feet, four 100 kg loads on the bottom ring beside the
    // uprights. Each foot carries (400 + 2.5 kg of frame) x 9.81 / 4 = 987 N
    fs.writeFileSync(
      at('assemblies/heavy.json'),
      JSON.stringify({
        title: 'heavy',
        kind: 'fit',
        frame: { kind: 'box', inside: [300, 300, 350], profile: '2020-misumi-hfs5', join: 'blind', feet: 'levelling' },
        loads: ['x1.top@3%', 'x1.top@97%', 'x2.top@3%', 'x2.top@97%'].map((a) => ({ mass: 100, at: a })),
      }),
    );
    // the same on castor plates: a plate is sized from the load it is drawn for, so it says to give the frame's
    fs.writeFileSync(
      at('assemblies/cart.json'),
      JSON.stringify({
        ...JSON.parse(fs.readFileSync(at('assemblies/heavy.json'), 'utf8')),
        title: 'cart',
        frame: {
          kind: 'box',
          inside: [300, 300, 350],
          profile: '2020-misumi-hfs5',
          join: 'blind',
          feet: { kind: 'castor', holes: [100, 40], thread: 'M6' },
        },
      }),
    );
    // a foot on its own, no frame to solve: at the default, said to be one; and one given its own load
    fs.writeFileSync(
      at('assemblies/alone.json'),
      JSON.stringify({
        title: 'alone',
        kind: 'fit',
        items: [
          { id: 'pad', fitting: { kind: 'foot', profile: '2020-misumi-hfs5' } },
          { id: 'held', fitting: { kind: 'foot', profile: '2020-misumi-hfs5', load: 600 }, at: [100, 0, 0] },
        ],
      }),
    );
    const r = JSON.parse(
      execFileSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `
      const { buildAssembly, checkAssembly } = await import(${JSON.stringify(new URL('lib/assembly.mjs', CAD).href)});
      const out = {};
      for (const n of ['heavy', 'cart', 'alone']) {
        const f = checkAssembly(await buildAssembly('frame/' + n));
        out[n] = f.filter((x) => x.code === 'fitting.margin').map((x) => ({ level: x.level, text: x.text, values: x.values, refs: x.refs }));
      }
      console.log(JSON.stringify(out));
    `,
        ],
        { cwd: ws, encoding: 'utf8', env: { ...process.env, CAD_TRUSTED: path.join(ws, '.trusted.json') } },
      ),
    );
    const feet = r.heavy;
    assert.deepEqual(feet.map((x) => x.refs.item).sort(), ['foot-z1', 'foot-z2', 'foot-z3', 'foot-z4']);
    for (const x of feet) {
      assert.ok(Math.abs(x.values.load - 987) <= 0.03 * 987, `about 987 N: ${x.text}`);
      assert.notEqual(x.level, 'pass', x.text);
      assert.ok(x.values.margin < 2, x.text);
      assert.equal(x.refs.support, `${x.refs.item.slice(5)}.a`);
      // (with frame.rack's 20 N push at the top, the far side's share of its turning on each foot: #641)
      assert.match(
        x.text,
        /\(the frame's largest reaction at z\d\.a, with frame\.rack's push at the top, 20 N along [xy], from frame\.push, an estimate\)/,
      );
      assert.match(x.text, /short of the 2× asked/);
    }
    assert.equal(r.cart.length, 4);
    for (const x of r.cart) {
      assert.ok(Math.abs(x.values.load - 987) <= 0.05 * 987, `about 987 N: ${x.text}`);
      assert.match(x.text, /the plate was drawn for 250 N: give its fitting "load": \d{3,4} to size it for this\)/);
      assert.ok(x.values.margin < 8.49 / 3, `the 250 N plate's 8.49 times, at about four times the load: ${x.text}`);
    }
    const [pad, held] = ['pad', 'held'].map((id) => r.alone.find((x) => x.refs.item === id));
    assert.equal(pad.values.load, 250);
    assert.match(
      pad.text,
      /250 N down the beam onto the floor \(the default 250 N for one foot, not the frame's load: no frame is solved here\)/,
    );
    assert.equal(held.values.load, 600);
    assert.match(held.text, /600 N down the beam onto the floor \(its fitting's load\)/);
  } finally {
    done();
  }
});
