// cad rules <design> lists the design's own variables and the rules it reads, not every rule of every set it uses:
// the rules its values rest on, those its code reads (v.x1c.layer) and those they rest on in turn, with a line that
// says how many are left out and that --all lists them (issue #428: the soap tray listed all of x1c). --json keeps
// every entry, each saying whether the design reads it. The shared helpers are in ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, object } from './helpers.mjs';

test('cad rules <design> lists what the design reads, says how to see the rest, and --all and --json give every rule', () => {
  const { ws, cad, done } = workspace();
  try {
    object(
      ws,
      'demo/tray',
      {
        uses: ['x1c'],
        variables: {
          w: { value: 20, unit: 'mm', rule: 'Its width' },
          wall: { value: 'x1c.wall_min * 2', unit: 'mm', rule: 'Twice the thinnest wall' },
        },
      },
      `import jscad from '@jscad/modeling'
export function main (v) { return jscad.primitives.cuboid({ size: [v.w, v.w, v.x1c.layer * 10], center: [0, 0, v.x1c.layer * 5] }) }
`,
    );
    const out = cad('rules', 'demo/tray'),
      names = out
        .split('\n')
        .map((l) => l.split(/\s+/)[0])
        .filter((n) => /^[a-z]/.test(n));
    // its variables, the rule its value rests on and the one that rests on (x1c.wall_min = line * 2), and the rule its code read
    assert.deepEqual(names.sort(), ['w', 'wall', 'x1c.layer', 'x1c.line', 'x1c.wall_min'].sort(), out);
    assert.doesNotMatch(out, /^x1c\.bed /m, 'a rule it does not read is left out');
    assert.match(out, /\(\d+ more rules of x1c that tray doesn't read: npx cad rules demo\/tray --all lists every one/);
    assert.match(cad('rules', 'demo/tray', '--all'), /^x1c\.bed /m);
    const json = cad.json('rules', 'demo/tray', '--json').variables,
      at = (n) => json.find((v) => v.name === n);
    assert.equal(at('x1c.line').read, true);
    assert.equal(at('x1c.bed').read, false, 'every entry, each saying whether it is read');
  } finally {
    done();
  }
});
