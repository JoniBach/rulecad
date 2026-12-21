// cad's checks of a screw's length into a slot nut, a planetary's phase and ratio, and a fit work out their numbers,
// then a verdict, then the sentence, which comes from a small named helper (issue #479, review finding
// cq-cad-assemblies-frames-5). Each helper is given the values in finding-values.cases.mjs and its words are held to
// finding-values.fixture.json, recorded from the expressions the helpers were cut out of, before they were, so that no
// message moved. (The checks' findings on the kit's example assemblies were compared whole, before and after.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './helpers.mjs';
import { CASES } from './finding-values.cases.mjs';
import { slotNoneSays } from '../lib/fasten.mjs';
import { planetPhaseSays, planetaryRatioSays, secondRingSays, fitSays } from '../lib/assembly.mjs';

const FIXTURE = JSON.parse(fs.readFileSync(new URL('./finding-values.fixture.json', import.meta.url), 'utf8'));
const DEG = Math.PI / 180;
const each = (name, says) => {
  assert.equal(CASES[name].length, FIXTURE[name].length, `${name}: the cases and the fixture`);
  CASES[name].forEach((c, i) => assert.equal(says(c), FIXTURE[name][i], `${name} ${i + 1}`));
};

test('fasten.length: where no screw into a slot nut is sold, the words are as they were', () => {
  each('slotNone', ([joint, slot, window]) => slotNoneSays(joint, slot, window));
});

test("planetary: a planet out of phase, the ratio and a second ring's turning, in the words they had", () => {
  each('phase', ([id, beta, count, S, R]) => planetPhaseSays(id, beta / DEG, count, S + R));
  each('ratio', planetaryRatioSays);
  each('second', secondRingSays);
});

test('fit: a gap or an overlap, in range or out, in the words it had', () => {
  each('fit', fitSays);
});
