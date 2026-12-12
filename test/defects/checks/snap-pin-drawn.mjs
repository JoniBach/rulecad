// snap-pin-drawn. Input: { calls: [{ via: 'flexures' | 'fixings', pin }], material? }: snap pins a design draws itself
// with v.flexures.snapPin or v.fixings.snapPin, each given snapPin's plain figures, and the project's plastic (PLA
// unless said). Findings: cad check's for them (packages/cad/lib/drawn-pins.mjs): pin.strain, pass or fail, for each
// pin drawn (alike ones once), as lib/fixings.mjs records them with the build.
import * as flexures from '@rulecad/flexures';
import { fixingsFor } from '@rulecad/fixings';
import { designFixings } from '../../../packages/cad/lib/fixings.mjs';
import { drawnPins } from '../../../packages/cad/lib/drawn-pins.mjs';

/** @param {any} input @returns {import('../checks.mjs').Finding[]} */
export const check = ({ calls, material }) => {
  const df = designFixings({}, flexures);
  for (const { via, pin } of calls) (via === 'fixings' ? df.fixings : df.flexures).snapPin(pin);
  return drawnPins(df.pins(), { F: fixingsFor({}), ...(material ? { material } : {}) });
};
