// seats. Input: { calls: [{ helper, args }], printer? }: calls of @rulecad/shapes' seat helpers (shaftBore, bearingSeat,
// plainBearing, pulleyBore) as a design makes them through v.shapes, and the project's printer as a rule set
// ({ name, rules }). Findings: cad's own for them (lib/designshapes.mjs): a seat.drawn (info) for each seat, with its
// rule and kind, then the estimate warning an object's check gives (lib/estimates.mjs: rules.estimate, warn), or
// rules.estimate at pass where nothing rests on an estimate.
import * as shapes from '@rulecad/shapes';
import { designShapes } from '../../../packages/cad/lib/designshapes.mjs';
import { estimatesFinding } from '../../../packages/cad/lib/estimates.mjs';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ calls, printer }) => {
  const ds = designShapes(shapes, { printer });
  for (const { helper, args } of calls) ds.shapes[helper](...args);
  const seats = ds.found(),
    est = estimatesFinding([{ entries: [], seats }], { ref: 'demo/part' });
  return [
    ...seats,
    est
      ? { level: est.level, code: est.code, text: est.text }
      : { level: 'pass', code: 'rules.estimate', text: 'nothing rests on an estimate' },
  ];
};
