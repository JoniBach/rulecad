// cad's tests of a bought screw in a thread drawn to print for another size (issue #749): a thread drawn for a smaller
// screw is too narrow for this one, which would cut the plastic away to go in, so fasten.end fails and names the screw
// the thread is drawn for; and fasten.load gives no pass beside a fasten.end that failed, since a load shared out to
// a screw that nothing holds has nothing behind it. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { workspace, object } from './helpers.mjs';

// A base 24 mm tall with two holes 22 mm deep, drawn by v.fixings: a thread drawn to print (for a printed bolt or a
// bought screw) or a clearance hole, for the thread `size`; and a bracket 6 mm thick on top with clearance holes for
// the screw's own thread, `screw`. The joint's screws go through the bracket into the base, with a 2 kg load hung
// on the bracket so that fasten.load shares it out.
function joint(ws) {
  object(
    ws,
    'tm/base',
    {
      uses: ['x1c'],
      variables: {
        size: { value: 'M8', choice: ['M8', 'M10'], rule: 'The thread drawn' },
        kind: { value: 'thread', choice: ['thread', 'clearance'], rule: 'The hole drawn' },
        mate: { value: 'printed', choice: ['printed', 'bought'], rule: 'What the thread is drawn for' },
      },
    },
    `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) {
  const block = cuboid({ size: [40, 20, 24], center: [0, 0, 12] })
  const how = v.kind === 'thread' ? { kind: 'thread', mate: v.mate } : { kind: v.kind }
  return v.ops.subtract(block, ...[-12, 12].map((x) => v.fixings.hole(v.size, { ...how, depth: 22, at: [x, 0, 24] })))
}
`,
  );
  object(
    ws,
    'tm/bracket',
    {
      uses: ['x1c'],
      variables: { screw: { value: 'M8', choice: ['M8', 'M10'], rule: 'The screw it takes' } },
      anchors: { h1: { at: [-12, 0, 6], axis: [0, 0, 1] }, h2: { at: [12, 0, 6], axis: [0, 0, 1] } },
    },
    `import jscad from '@jscad/modeling'
const { cuboid } = jscad.primitives
export function main (v) { return v.ops.subtract(cuboid({ size: [40, 20, 6], center: [0, 0, 3] }), ...[-12, 12].map((x) => v.fixings.hole(v.screw, { depth: 6, at: [x, 0, 6] }))) }
`,
  );
  fs.writeFileSync(
    path.join(ws, 'projects/tm/project.json'),
    JSON.stringify({ name: 'tm', material: 'PLA', objects: ['base', 'bracket'] }),
  );
  const file = path.join(ws, 'projects/tm/assemblies/joint.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // (`printed`: the screws are printed bolts, as 'M8 hex printed', in place of bought cap screws)
  return (cad, { screw, size, kind = 'thread', mate = 'printed', printed = false }) => {
    fs.writeFileSync(
      file,
      JSON.stringify({
        title: 'A bracket on bought screws in a printed thread',
        kind: 'fit',
        gravity: [0, 0, 1],
        loads: [{ mass: 2, at: 'bracket.h2' }],
        items: [
          { id: 'base', object: 'base', set: { size, kind, mate } },
          { id: 'bracket', object: 'bracket', at: [0, 0, 24], set: { screw } },
        ],
        fits: [{ a: 'bracket', b: 'base', min: 0, max: 0.05, note: 'The bracket sits on the base' }],
        fasten: [
          {
            screw: printed ? `${screw} hex printed` : `${screw}x30 cap`,
            through: ['bracket'],
            into: 'base',
            at: ['bracket.h1', 'bracket.h2'],
          },
        ],
      }),
    );
    const f = cad.findings('check', 'tm/joint', '--json');
    return { end: f.filter((x) => x.code === 'fasten.end'), load: f.filter((x) => x.code === 'fasten.load') };
  };
}

test('fasten: a bought screw into a thread printed for a smaller screw fails fasten.end, naming the screw the thread is drawn for', () => {
  const { ws, cad, done } = workspace();
  try {
    const at = joint(ws);
    // An M10 cap screw into an M8 thread drawn to print (tips 7.112 mm across, for a printed bolt): the M10 screw's
    // own threads are drawn with tips 8.874 mm (printed bolt) and 9.074 mm (bought screw) across, so the M8 thread's
    // teeth stand 1.7 mm into its path. It passed before, worked as a thread at full strength.
    for (const mate of ['printed', 'bought']) {
      const { end } = at(cad, { screw: 'M10', size: 'M8', mate });
      assert.ok(end.length, mate);
      for (const e of end) {
        assert.equal(e.level, 'fail', `${mate}: ${e.text}`);
        assert.match(e.text, /a thread drawn to print whose tips are [\d.]+ mm across, narrower than the M10 screw/);
        assert.match(e.text, /would cut the plastic away/);
        assert.match(
          e.text,
          new RegExp(`drawn for an M8 screw \\(for ${mate === 'bought' ? 'a bought screw' : 'a printed bolt'}\\)`),
        );
        assert.match(e.text, /Use an M8 screw, or draw the thread for this one/);
        assert.match(e.text, /v\.fixings\.hole\('M10', \{ kind: 'thread', mate: 'bought' \}\)/);
      }
    }
  } finally {
    done();
  }
});

test('fasten: a bought screw into a thread printed for it still passes, drawn for a printed bolt or a bought screw', () => {
  const { ws, cad, done } = workspace();
  try {
    const at = joint(ws);
    for (const mate of ['printed', 'bought']) {
      const { end, load } = at(cad, { screw: 'M8', size: 'M8', mate });
      assert.ok(end.length, mate);
      for (const e of end) {
        assert.equal(e.level, 'pass', `${mate}: ${e.text}`);
        assert.match(e.text, /in a thread drawn to print/);
      }
      assert.ok(
        load.some((x) => x.level === 'pass' && x.values?.margin != null),
        `${mate}: ${JSON.stringify(load)}`,
      );
    }
  } finally {
    done();
  }
});

test('fasten: where fasten.end fails, fasten.load passes nothing beside it', () => {
  const { ws, cad, done } = workspace();
  try {
    const at = joint(ws);
    // the screw into a thread drawn for a smaller one, and into a clearance hole (nothing holds it): each end fails,
    // and the load is not shared out to screws that nothing holds
    for (const c of [
      { screw: 'M10', size: 'M8' },
      { screw: 'M8', size: 'M8', kind: 'clearance' },
    ]) {
      const { end, load } = at(cad, c);
      assert.ok(end.length && end.every((e) => e.level === 'fail'), `${JSON.stringify(c)}: ${JSON.stringify(end)}`);
      // (said, at info, rather than left out: the joint carries a load that is not shared out)
      assert.ok(load.length, JSON.stringify(c));
      assert.ok(!load.some((x) => x.level === 'pass'), `${JSON.stringify(c)}: ${JSON.stringify(load)}`);
      assert.ok(!load.some((x) => x.values?.margin != null), `${JSON.stringify(c)}: ${JSON.stringify(load)}`);
      for (const x of load) {
        assert.equal(x.level, 'info', x.text);
        assert.match(x.text, /not worked out/);
        assert.match(x.text, /fasten\.end/);
      }
    }
  } finally {
    done();
  }
});

test('fasten: a printed bolt into a thread printed for another size fails fasten.end, larger or smaller, and no load passes', () => {
  const { ws, cad, done } = workspace();
  try {
    const at = joint(ws);
    // An M8 printed bolt into an M10 thread drawn to print (tips 8.855 mm across, wider than the bolt's 8 mm): its
    // teeth reach nothing. It passed before (#710's fail was for bought screws only), with fasten.load at 58 times over
    {
      const { end, load } = at(cad, { screw: 'M8', size: 'M10', printed: true });
      assert.ok(end.length && end.every((e) => e.level === 'fail'), JSON.stringify(end));
      for (const e of end) {
        assert.match(e.text, /as wide as the M8 screw \(8 mm\) or wider: its teeth do not reach/);
        assert.match(e.text, /drawn for an M10 screw \(for a printed bolt\)/);
        assert.match(e.text, /v\.fixings\.hole\('M8', \{ kind: 'thread' \}\)/);
      }
      assert.ok(
        load.length && load.every((x) => x.level === 'info' && /not worked out/.test(x.text)),
        JSON.stringify(load),
      );
    }
    // An M10 printed bolt into an M8 thread drawn to print: too narrow, as for a bought screw
    {
      const { end } = at(cad, { screw: 'M10', size: 'M8', printed: true });
      assert.ok(end.length && end.every((e) => e.level === 'fail'), JSON.stringify(end));
      for (const e of end)
        assert.match(e.text, /narrower than the M10 screw[\s\S]*v\.fixings\.hole\('M10', \{ kind: 'thread' \}\)/);
    }
    // and an M8 printed bolt into the M8 thread drawn for it passes
    {
      const { end } = at(cad, { screw: 'M8', size: 'M8', printed: true });
      assert.ok(end.length && end.every((e) => e.level === 'pass'), JSON.stringify(end));
    }
  } finally {
    done();
  }
});
