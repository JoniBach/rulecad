// Asserts the tests share (issue #462): a figure near the one a hand sum gives, and the findings that carry a code.
// The packages' tests each kept a copy of these under a name of its own (near, within, close, coded); a test that
// compares figures or picks findings by code imports them from here, so that a tolerance means one thing everywhere.
// Tests read findings by their code and values first, and match only the key phrase of a finding's text: the code
// says what was found, the values what was measured, and the words stay free to be improved (CONTRIBUTING.md).
import assert from 'node:assert/strict';

/**
 * Asserts that `got` is within a share of `want`: |got - want| <= share × |want|. A share of 0.01 is one per cent.
 * `atLeast` puts a floor under the scale, so that a figure near nought is held to share × atLeast rather than to
 * nothing (a sum that should give 0 then passes within 1e-6 × 1 with `{ atLeast: 1 }`).
 * @param {number} got the figure the code gave
 * @param {number} want the figure the hand sum gives
 * @param {number} share the most it may be out, as a share of `want`
 * @param {string} [what] what the figure is, for the message on failure
 * @param {{ atLeast?: number }} [o]
 */
export function relClose(got, want, share, what = 'the figure', { atLeast = 0 } = {}) {
  const scale = Math.max(atLeast, Math.abs(want));
  const off = Math.abs(got - want);
  assert.ok(off <= share * scale, `${what}: ${got} is not within ${share * 100}% of ${want}`);
}

/**
 * Asserts that `got` is within `tol` of `want`, in the figure's own units: |got - want| <= tol.
 * @param {number} got the figure the code gave
 * @param {number} want the figure the hand sum gives
 * @param {number} tol the most it may be out, in the figure's units
 * @param {string} [what] what the figure is, for the message on failure
 */
export function absClose(got, want, tol, what = 'the figure') {
  assert.ok(Math.abs(got - want) <= tol, `${what}: ${got} is not within ±${tol} of ${want}`);
}

/**
 * The findings that carry a code, in the order given. Takes a list of findings, or anything that holds one as
 * `findings` (a model, a check's result).
 * @param {Array<{ code?: string }> | { findings: Array<{ code?: string }> }} findings
 * @param {string} code
 */
export function byCode(findings, code) {
  const list = Array.isArray(findings) ? findings : findings.findings;
  return list.filter((x) => x.code === code);
}

/**
 * The first finding that carries a code, or undefined when none does.
 * @param {Array<{ code?: string }> | { findings: Array<{ code?: string }> }} findings
 * @param {string} code
 */
export function firstByCode(findings, code) {
  return byCode(findings, code)[0];
}
