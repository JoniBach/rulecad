// One shape of refusal across the kit (issue #482): @rulecad/frames throws through @rulecad/fea's refuse(), and
// @rulecad/fixings, which does not depend on @rulecad/fea, keeps a copy of it on its internal subpath. So does
// @rulecad/variables, which depends on nothing, and @rulecad/shapes throws through that one (issue #1002). They must
// give the same error: an Error with the words as its message and code, field, got and anything else as its own keys,
// so a program reads a refusal from any of them the same way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { refuse as feaRefuse } from '@rulecad/fea';
import { refuse as fixingsRefuse } from '@rulecad/fixings/internal';
import { refuse as variablesRefuse } from '@rulecad/variables';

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

test("fixings' refuse, variables' and fea's give the same error", () => {
  for (const [code, text, more] of [
    ['fixings.input', 'hole: depth is a number above 0, in mm (got -2)', { field: 'depth', got: -2 }],
    ['frames.name', 'profileModel: no profile "x"', { field: 'name', got: 'x', suggest: '2020-misumi-hfs5' }],
    ['fixings.fit', 'nutPocket: deeper than the part', { field: 'sizes' }],
  ]) {
    const a = caught(() => feaRefuse(code, text, more));
    for (const refuse of [fixingsRefuse, variablesRefuse]) {
      const b = caught(() => refuse(code, text, more));
      assert.deepEqual(shape(b), shape(a));
      assert.deepEqual([b.code, b.field, b.got], [code, more.field, more.got]);
    }
  }
});

// cad names the line of a design that is refused, which it reads from the error's stack. A stack keeps ten calls, so a
// helper that is not a design's own call takes no room in it
test("a refusal's stack starts at what refused, not in the helper", () => {
  for (const refuse of [feaRefuse, fixingsRefuse, variablesRefuse]) {
    const asked = () => refuse('fea.input', 'no', { field: 'x' });
    assert.match(caught(asked).stack.split('\n')[1], /at asked /);
  }
});
