// cad new --frame refuses, in one plain message, the frames the kit cannot build (#400): a size that is not numbers
// (it used to say "needs at least 2 entries"), an inside too small for a blind join's taps (it used to be made, and
// cad check failed every join), and a cube join, which --estimate takes. cad frame says the whole frame's size with its
// feet and end caps. (The generator's side: packages/frames/test/generator-limits.test.mjs.) The shared helpers are in
// ./helpers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace } from './helpers.mjs';

const box = ['--assembly', '--frame', 'box', '--profile', '2020-misumi-hfs5'];

test('cad new --frame refuses a size that is not numbers, an inside too small for its join and an unbuildable join', () => {
  const { cad, done } = workspace();
  try {
    cad.refused(
      /--inside is numbers in mm, the frame's width, depth and height/,
      'new',
      'f/a',
      ...box,
      '--inside',
      'abc',
    );
    cad.refused(
      /a blind join taps each end of a beam between two uprights 18\.5 mm deep for its M5 screw[^\n]*at least 37 mm/,
      'new',
      'f/b',
      ...box,
      '--inside',
      '5,5,5',
      '--join',
      'blind',
    );
    cad.refused(
      /a cube join .* cannot be built yet/,
      'new',
      'f/c',
      ...box,
      '--inside',
      '300,300,300',
      '--join',
      'cube',
    );
    cad('new', 'f/d', ...box, '--inside', '300,300,300', '--join', 'cube', '--estimate');
    assert.match(cad('frame', 'f/d'), /16 joins \(cube, taken by their estimate\)/);
    cad.refused(
      /--estimate says how the join is made: give the join's kind with it/,
      'new',
      'f/e',
      ...box,
      '--inside',
      '300,300,300',
      '--estimate',
    );
  } finally {
    done();
  }
});

test('cad frame gives the whole frame with its feet and end caps, and an outside request fits in it', () => {
  const { cad, done } = workspace();
  try {
    cad('new', 'f/in', ...box, '--inside', '300,300,350', '--feet', 'levelling');
    const inside = cad('frame', 'f/in');
    assert.match(inside, /outside 340 x 340 x 408\.5 mm/);
    assert.match(
      inside,
      /overall, its feet and end caps fitted: 344 x 344 x 452\.1 mm, standing 41\.6 mm below the beams/,
    );
    cad('new', 'f/out', ...box, '--outside', '340,340,408.5', '--feet', 'levelling');
    assert.match(cad('frame', 'f/out'), /overall, its feet and end caps fitted: 340 x 340 x 408\.5 mm/);
    // on end caps alone, it stands on those
    cad('new', 'f/caps', ...box, '--inside', '300,300,300');
    assert.match(cad('frame', 'f/caps'), /340 x 340 x 344 mm, standing 2 mm below the beams on its end caps/);
  } finally {
    done();
  }
});
