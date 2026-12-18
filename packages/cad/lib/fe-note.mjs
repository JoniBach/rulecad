// The finite-element (FE) solver's own warning, said as a finding (issue #518). @rulecad/fea pads a grid with an odd
// side so that multigrid stays quick, but a grid whose sides halve only once or twice (50 cells halves to 25, which
// can't be halved) still ends in a large grid solved directly, which can take seconds to minutes. fea says so in its
// result's `warning`; a check that runs FE on a part (a printed clip, a link, a motor's mount) hands it on here, as a
// note, so a slow check has a reason beside it.

/**
 * Says the FE solver's warning as an info finding, code fea.slow; nothing where there is none.
 * @param {Function} f the findings' sink: f(level, text, short, extra)
 * @param {string} what what was solved, as the finding names it ("j1: clip c1")
 * @param {string | undefined} warning the solver's warning (fea's analyse().warning)
 * @param {string} [fix] what sets the cells, where a person can: 'the support's "cell"'
 * @param {object} [refs] the finding's refs
 */
export function slowSolve(f, what, warning, fix, refs) {
  if (!warning) return;
  f(
    'info',
    `${what}: the finite-element (FE) solve took the slow way: ${warning}. The cells along each side are the part's size over the cell size${fix ? `, set by ${fix}` : ''}`,
    null,
    { code: 'fea.slow', ...(refs ? { refs } : {}), values: { warning } },
  );
}
