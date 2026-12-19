// ---------- the link's fields, in one table ----------
// Every field a link may hold is described once, in LINK (fields.mjs; and PLACED, for the placed-shapes form): its kind,
// its limits, the shape of its entries and whether it may be missing. readNode() (read.mjs) reads a link against the
// table and gives the first thing wrong in each field, with where it is (values.path, such as 'motion.joints[3].dofs'),
// so encode(), decode() and check() all say the same. A field the table doesn't have is not refused, since links made
// by a newer cad must still open here: it is named in a warning and left out of the model decode() gives, so nothing
// the page reads went unchecked. test/schema.test.mjs holds the header comment's field list and the Model typedef to this table.
//
// A node: { is, ...options }. Kinds:
//   text (a string of at most LIMITS.text characters, or max), num (a finite number: min, above, max), int (a whole
//   number: min, max), one (one of values), list (of: the entries' node; length, least, most), tuple (items, by place:
//   opt() marks one that may be missing; rest: the node for entries after them, else extras are unknown), obj (fields:
//   a name ending in ? may be missing or null; open: other fields are plain data, else unknown), map (any names, each
//   value of: of), any (the first of nodes that fits), all (every one of nodes), data (plain data: text, numbers,
//   booleans, null, lists and objects of those, nested at most 8 deep).
// Options on any node: test(value, cx) for what the kinds can't say (one field against another), returning '' or
// what's wrong ({ at: the path below this node, why, says? }, or a string); why, the words when the node doesn't fit;
// says, the message for anything wrong at or under it, with {path} where the path goes.
// This module holds the node kinds and the nodes the table's parts share.
import { SLOTS, SLOT_PROBLEM } from './model.mjs';

export const S = {
  text: (o) => ({ is: 'text', ...o }),
  num: (o) => ({ is: 'num', ...o }),
  int: (o) => ({ is: 'int', ...o }),
  one: (values, o) => ({ is: 'one', values, ...o }),
  list: (of, o) => ({ is: 'list', of, ...o }),
  tuple: (items, o) => ({ is: 'tuple', items, ...o }),
  obj: (fields, o) => ({ is: 'obj', fields, ...o }),
  map: (of, o) => ({ is: 'map', of, ...o }),
  any: (nodes, o) => ({ is: 'any', nodes, ...o }),
  all: (nodes, o) => ({ is: 'all', nodes, ...o }),
  data: (o) => ({ is: 'data', ...o }),
};
export const numbers = (n) => `${n} number${n === 1 ? '' : 's'}`;
export const opt = (node) => ({ ...node, optional: true });
export const INT = 2 ** 31;
export const nums = (length, why) => S.list(S.num(), { length, why });
export const xyz = nums(3, 'must be three numbers: x, y and z');
export const frame12 = nums(12, 'must be 12 numbers: a 3 × 4 transform, by rows');
export const whole = S.int({ min: -INT + 1, max: INT - 1 });
export const slotNode = S.int({ min: 1, max: SLOTS, says: `${SLOT_PROBLEM} (at {path})` });
export const MODEL_GONE = 'no model in the link';
