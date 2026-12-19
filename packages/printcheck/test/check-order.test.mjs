// What printcheck says, held as it was before check() became a loop over PRINT_CHECKS (#487). Every model and printer
// printcheck's own tests gave check() (as of 18 December 2026), with every finding it gave each, in order: level,
// words, code, values and place, or the refusal it threw. Splitting the checks must change none of it: a finding moved,
// lost or reworded is a fault in the split, not a new expectation.
//
// The cases are in check-order.fixtures.json.br (brotli-packed JSON, [{ input: [polys, printer, options], findings }
// or { input, error }]). When a change to a check is meant to change what it says, run this file once with
// RULECAD_CHECK_ORDER_WRITE=1 to write the new findings over the old, and say in the pull request which moved and why.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { check } from '@rulecad/printcheck';

const FIXTURES = new URL('./check-order.fixtures.json.br', import.meta.url);
const cases = JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(FIXTURES)).toString('utf8'));
// (as stored: through JSON, so a finding's code left undefined is no key at all, as in the file)
const plain = (x) => JSON.parse(JSON.stringify(x));
const run = (input) => {
  try {
    return { findings: plain(check(...structuredClone(input))) };
  } catch (e) {
    return { error: String(e.message) };
  }
};
const held = (c) => (c.error !== undefined ? { error: c.error } : { findings: c.findings });

test(`printcheck's findings, in order, are as they were before its checks were split (${cases.length} models)`, () => {
  const now = cases.map((c) => run(c.input));
  if (process.env.RULECAD_CHECK_ORDER_WRITE) {
    const out = cases.map((c, i) => ({ input: c.input, ...now[i] }));
    fs.writeFileSync(FIXTURES, zlib.brotliCompressSync(JSON.stringify(out)));
    return;
  }
  for (const [i, c] of cases.entries()) assert.deepEqual(now[i], held(c), `model ${i} of the fixtures`);
});

test('the held models reach every finding code the checks give', () => {
  const codes = new Set(cases.flatMap((c) => (c.findings || []).map((f) => f.code)));
  for (const code of [
    'print.bed',
    'print.inside-out',
    'print.off-bed',
    'print.base',
    'print.overhang',
    'print.breakaway',
    'print.bed-near',
    'print.bridge',
    'print.mid-air',
    'print.ledge',
    'print.pieces',
    'print.island',
    'print.unsliced',
    'print.overhang.sliced',
    'print.islands',
    'print.closed',
    'print.empty',
  ])
    assert.ok(codes.has(code), `no held model gives ${code}`);
  assert.ok(
    cases.some((c) => c.error),
    'no held refusal',
  );
});
