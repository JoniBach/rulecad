// What a board's checks say, held as it was before checks() became a loop over BOARD_CHECKS (#487). Every board pcb's
// own tests gave checks() (as of 18 December 2026: the board's circuit JSON, its values, its matrix and a clone's
// source), with every finding it gave each, in order, level and words. Splitting the checks must change none of it: a
// finding moved, lost or reworded is a fault in the split, not a new expectation.
//
// KiCad's check is the one that differs by machine (CI has no KiCad): the findings were held without it, and the
// boards are checked here with KiCad's check given as not installed (boardContext's kicadDrc), on every machine.
//
// The cases are in check-order.fixtures.json.br (brotli-packed JSON, [{ input: [json, v, matrix, source], findings }]).
// When a change to a check, or to tscircuit's checks, is meant to change what they say, run this file once with
// RULECAD_CHECK_ORDER_WRITE=1 to write the new findings over the old, and say in the pull request which moved and why.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { checks, boardContext, BOARD_CHECKS } from '@rulecad/pcb';

const FIXTURES = new URL('./check-order.fixtures.json.br', import.meta.url);
const cases = JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(FIXTURES)).toString('utf8'));
const plain = (x) => JSON.parse(JSON.stringify(x));
const noKicad = { kicadDrc: async () => null };
// BOARD_CHECKS in order, as checks() runs them, with KiCad's check given as not installed
const run = async ([json, v, matrix, source]) => {
  const ctx = await boardContext(json, v, matrix, source, noKicad),
    out = [];
  for (const check of BOARD_CHECKS) out.push(...(await check(ctx)));
  return plain(out);
};

test(`the board checks' findings, in order, are as they were before they were split (${cases.length} boards)`, async () => {
  const now = [];
  for (const c of cases) now.push(await run(structuredClone(c.input)));
  if (process.env.RULECAD_CHECK_ORDER_WRITE) {
    const out = cases.map((c, i) => ({ input: c.input, findings: now[i] }));
    fs.writeFileSync(FIXTURES, zlib.brotliCompressSync(JSON.stringify(out)));
    return;
  }
  for (const [i, c] of cases.entries()) assert.deepEqual(now[i], c.findings, `board ${i} of the fixtures`);
});

test('checks() is BOARD_CHECKS run in order: the same findings, KiCad apart', async () => {
  // (the smallest board that is not a clone: KiCad, where it is installed, gives its own finding in its place)
  const small = cases
    .filter((c) => !c.input[3])
    .reduce((a, b) => (JSON.stringify(a.input).length <= JSON.stringify(b.input).length ? a : b));
  const kicadless = (list) => list.map((f) => (/^KiCad/.test(f.text) ? 'KiCad' : f));
  assert.deepEqual(
    kicadless(plain(await checks(...structuredClone(small.input)))),
    kicadless(await run(structuredClone(small.input))),
  );
});

test('the held boards reach the checks that say something on most boards', () => {
  const said = cases.flatMap((c) => c.findings.map((f) => f.text));
  for (const re of [
    /^tscircuit's design checks/,
    /design-rule errors/,
    /every connection is routed/,
    /^plane /,
    /^the source's own routing/,
    /^finish: /,
    /^tracks .* mm or wider/,
    /can't be made as drawn/,
    /vias \(rings/,
    /^every via's hole/,
    /^silkscreen/,
    /no size to drill/,
    /holes, smallest/,
    /^shaped board/,
    /castellated holes/,
    /JLCPCB's lowest price|priced by quote/,
    /^matrix: |^direct wiring/,
    /^KiCad isn't installed/,
    /^as the source has them/,
    /^same circuit as the source/,
  ])
    assert.ok(
      said.some((t) => re.test(t)),
      `no held board says ${re}`,
    );
});
