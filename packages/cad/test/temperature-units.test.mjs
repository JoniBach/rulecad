// cad's own working figures write a temperature's unit as the rule sets do, degC (issue #550). The frame's heat check
// kept the air a frame is built in and its margin under a plastic's softening point in "°C", and the motor check its
// room likewise, beside rule sets that say degC: code comparing units as text saw two units where there is one. The
// words of a finding still say °C, as people write it; this is the unit each figure carries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FRAME_HEAT } from '../lib/frameheat.mjs';
import { MOTOR_CHECK } from '../lib/motors.mjs';
import { CAD } from './helpers.mjs';

test("a temperature among cad's working figures is in degC, as the rule sets write it", () => {
  const units = JSON.parse(fs.readFileSync(new URL('../rules/vocabulary.json', CAD), 'utf8')).units;
  for (const [name, figure] of [
    ['FRAME_HEAT.built', FRAME_HEAT.built],
    ['FRAME_HEAT.margin', FRAME_HEAT.margin],
    ['MOTOR_CHECK.room', MOTOR_CHECK.room],
  ]) {
    assert.equal(figure.unit, 'degC', name);
    assert.ok(units.includes(figure.unit), `${name}: its unit is one of the vocabulary's`);
  }
});

test("no module of cad's gives a figure the unit °C", () => {
  const lib = new URL('lib/', CAD);
  const found = fs
    .readdirSync(lib)
    .filter((f) => f.endsWith('.mjs'))
    .flatMap((f) =>
      fs
        .readFileSync(new URL(f, lib), 'utf8')
        .split('\n')
        .map((line, i) => (/\bunit:\s*['"`]°C['"`]/.test(line) ? `lib/${f}:${i + 1}` : null))
        .filter(Boolean),
    );
  assert.deepEqual(found, [], 'write degC');
});
