// Widths that are not numbers are refused, not joined onto the positions as text, and what keyboard-layout-editor.com
// draws beside the keys is not read as keys (issue #547, the review's finding foundations-18).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keys, width, depth, fromKLE } from '@rulecad/keyboard-layout';
import { codes } from '@rulecad/keyboard-layout/codes';

const any = (x) => /** @type {any} */ (x);

test('a key width that is not a number above 0 is refused, naming the key', () => {
  for (const u of ['1.5', 0, -1, NaN, Infinity]) {
    for (const k of [['Tab', u], { label: 'Tab', u }]) {
      const layout = any({ rows: [[k, 'Q']] });
      assert.throws(() => keys(layout), /width of key "Tab" is a number above 0/, `keys, ${u}`);
      assert.throws(() => width(layout), /width of key "Tab" is a number above 0/, `width, ${u}`);
    }
  }
  assert.throws(() => keys(any({ rows: [['Q', { gap: '0.5' }, 'W']] })), /a gap is a number.*got "0.5"/);
});

test('what is not a layout is refused by name, and a layout of no rows has no keys and no width', () => {
  for (const f of [keys, width, depth])
    for (const wrong of [undefined, null, {}, { rows: 'Q' }])
      assert.throws(() => f(any(wrong)), /a layout is \{ rows/, `${f.name}, ${JSON.stringify(wrong)}`);
  assert.throws(() => keys(any({ rows: [null] })), /a row is a list of keys/);
  assert.throws(() => keys(any({ rows: [[3]] })), /a key is a label/);
  assert.deepEqual([keys({ rows: [] }), width({ rows: [] }), depth({ rows: [] })], [[], 0, 0]);
});

test('fromKLE leaves out decals and ghosted keys, keeps their space, and says so', () => {
  const { layout, notes } = fromKLE([
    [{ d: true, w: 3 }, 'My keyboard'],
    ['Q', { d: true, w: 0.5 }, 'logo', 'W', { x: 0.25, d: true }, 'note'],
    [{ g: true }, 'A', 'S', { g: false }, 'D'],
  ]);
  assert.deepEqual(layout.rows, [
    ['Q', { gap: 0.5 }, 'W'],
    [{ gap: 2 }, 'D'],
  ]);
  assert.equal(notes.length, 2);
  assert.match(notes[0], /decals left out.*: 3$/);
  assert.match(notes[1], /ghosted keys left out.*: 2$/);
  // a decal drawn over a key moves nothing
  assert.deepEqual(fromKLE([['Q', { x: -1, d: true }, 'over', 'W']]).layout.rows, [['Q', 'W']]);
});

test('fromKLE reads raw data whose legends look like its settings, and refuses a width that is text', () => {
  assert.deepEqual(fromKLE('["x, y: z",{w:1.5},"say \\"a, b: c\\""],["Q"]').layout.rows, [
    ['x, y: z', ['say "a, b: c"', 1.5]],
    ['Q'],
  ]);
  assert.throws(() => fromKLE('[{w:"1.5"},"Tab"],["Q"]'), /width of key "Tab"/);
});

test('each refusal carries a code the package lists, the field refused and what it got', () => {
  const refused = (code, field, got) => (e) => {
    assert.ok(codes[code], `${code} is listed`);
    assert.deepEqual([e.code, e.field, e.got], [code, field, got]);
    return true;
  };
  const of = (k) => () => keys(any({ rows: [[k]] }));
  assert.throws(of(['Tab', '1.5']), refused('layout.input', 'u', '1.5'));
  assert.throws(of({ gap: '1' }), refused('layout.input', 'gap', '1'));
  assert.throws(of(3), refused('layout.input', 'key', 3));
  assert.throws(() => keys(any({ rows: [3] })), refused('layout.input', 'row', 3));
  assert.throws(() => keys(any({})), refused('layout.input', 'rows', undefined));
  assert.throws(() => fromKLE(any({})), refused('layout.kle', 'kle', any({})));
  assert.throws(() => fromKLE('hello'), refused('layout.kle', 'kle', 'hello'));
});
