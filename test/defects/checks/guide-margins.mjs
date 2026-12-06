// guide-margins. Input: { guide: 'rod' | 'rail', load: { force, moment }, duty? } for rodMargin() of a rod carriage
// on a 2020-misumi-hfs5 (lm8uu) or carriageMargin() of an MGN12H on a 300 mm rail-mgn12, of @rulecad/frames (#403). A
// JSON null in the load stands for a NaN (a mass left out, times g). Findings: guide.load (fail, where the load is
// refused), else guide.margin (the margin's level, text "margin <m>") and the margin's own guide.life finding.
import { rodCarriageModel, rodMargin, railModel, carriageMargin } from '@rulecad/frames';

const nan = (v) => (Array.isArray(v) ? v.map((x) => (x === null ? NaN : x)) : v);

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ guide, load, duty }) => {
  const L = load && { force: nan(load.force), moment: nan(load.moment) },
    o = duty != null ? { duty } : {};
  let r;
  try {
    r =
      guide === 'rod'
        ? rodMargin(rodCarriageModel('2020-misumi-hfs5', {}), L, o)
        : carriageMargin(railModel('rail-mgn12', { length: 300, variant: 'MGN12H' }), L, o);
  } catch (e) {
    return [{ level: 'fail', code: 'guide.load', text: String(e.message) }];
  }
  return [
    { level: r.level, code: 'guide.margin', text: `margin ${r.margin}` },
    ...r.findings.map(({ level, code, text }) => ({ level, code, text })),
  ];
};
