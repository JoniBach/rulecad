// One shape of refusal across the kit (issue #482): @rulecad/frames throws through @rulecad/fea's refuse(), and
// @rulecad/fixings, which does not depend on @rulecad/fea, keeps a copy of it on its internal subpath. The two must give
// the same error: an Error with the words as its message and code, field, got and anything else as its own keys, so a
// program reads a refusal from fixings, frames, flexures or topopt the same way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { refuse as feaRefuse } from '@rulecad/fea';
import { refuse as fixingsRefuse } from '@rulecad/fixings/internal';

const caught = (f) => {
  try {
    f();
  } catch (e) {
    return e;
  }
  assert.fail('expected a refusal');
};
const shape = (e) => ({
  error: e instanceof Error,
  type: e.constructor.name,
  message: e.message,
  own: Object.fromEntries(Object.keys(e).map((k) => [k, e[k]])),
});

test("fixings' refuse and fea's give the same error", () => {
  for (const [code, text, more] of [
    ['fixings.input', 'hole: depth is a number above 0, in mm (got -2)', { field: 'depth', got: -2 }],
    ['frames.name', 'profileModel: no profile "x"', { field: 'name', got: 'x', suggest: '2020-misumi-hfs5' }],
    ['fixings.fit', 'nutPocket: deeper than the part', { field: 'sizes' }],
  ]) {
    const a = caught(() => feaRefuse(code, text, more)),
      b = caught(() => fixingsRefuse(code, text, more));
    assert.deepEqual(shape(b), shape(a));
    assert.deepEqual([b.code, b.field, b.got], [code, more.field, more.got]);
  }
});
