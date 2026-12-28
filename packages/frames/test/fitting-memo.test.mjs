// fittingFE keeps the results it has worked out in memory, so a fitting sized at the same thickness twice is solved
// once. That memory was a map that never emptied, so an editor left open grew it with every fitting it was shown; it
// now holds the last few dozen and lets the oldest go. Its results were also kept under a version number written by
// hand (['bracket', 3, ...]), which a fix to the finite elements left as it was, so cad's kept results (.cache/fitting)
// read the old stresses; they are now kept under a hash of the code that works them out (fittingCode). Issue #419.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fittingFE, fittingCode, bracketModel } from '../frames.mjs';
import { load as loadFrames } from '@rulecad/frames';
// (every rule set these tests read, loaded first: the packages load their sets when asked, issue #509)
await loadFrames();

// A bar 3 × 1 × 1 mm held at one end and pushed down at the other, in cubes a third of a millimetre: quick to solve.
// `seen` counts the samples taken of the part, which a result read from memory takes none of.
function bar(key, seen) {
  return {
    key,
    box: { lo: [0, 0, 0], hi: [3, 1, 1] },
    inside: () => {
      seen.count++;
      return true;
    },
    held: ([x]) => x < 0.01,
    loaded: ([x]) => x > 2.99,
    near: () => false,
    force: [0, 0, -1],
    thin: 1,
    E: 2000,
    nu: 0.35,
  };
}

test('fittingFE remembers a few dozen results, not every one it has worked out', () => {
  const seen = { count: 0 },
    first = JSON.stringify(['memo test', 0]);
  fittingFE(bar(first, seen));
  assert.ok(seen.count > 0, 'the first bar is worked out');
  seen.count = 0;
  fittingFE(bar(first, seen));
  assert.equal(seen.count, 0, 'asked again at once, the first bar is read from memory');
  for (let i = 1; i <= 200; i++) fittingFE(bar(JSON.stringify(['memo test', i]), seen));
  seen.count = 0;
  fittingFE(bar(JSON.stringify(['memo test', 200]), seen));
  assert.equal(seen.count, 0, 'the last bar worked out is still remembered');
  fittingFE(bar(first, seen));
  assert.ok(seen.count > 0, 'two hundred bars later the first has been let go, and is worked out again');
});

test("a fitting's results are kept under a hash of the code that works them out, not a number written by hand", () => {
  assert.match(fittingCode, /^[0-9a-f]{12,}$/);
  const keys = [];
  bracketModel('2020-misumi-hfs5', {
    nut: 'drop-in',
    material: 'petg',
    cache: { get: () => undefined, set: (k) => keys.push(k) },
  });
  assert.ok(keys.length > 0, 'the bracket kept its results');
  for (const k of keys) assert.equal(JSON.parse(k)[1], fittingCode, k.slice(0, 40));
});
