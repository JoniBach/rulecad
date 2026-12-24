// The sentences of a build that cad and the model page both write (@rulecad/model-link), each written once here.
// `cad order` prints a step's fastenings and a link's build page shows them: while each kept a copy of the sentence,
// the page's fell behind (a printed bolt, turned by hand, read there as a steel screw done up to a torque: issue
// #589). cad's lib/order.mjs and the viewer's site/build-page.mjs both import this one, and test/fastener-text.test.mjs
// fails if either comes to write its own.

/**
 * How tight a fastening's screws are done up: the torque in N m, and where it comes from. `given`: the design names
 * it. `hand`: a printed bolt, turned by hand to that and no further. `load`: what the joint's load leaves the thread.
 * `thread`: half what the thread strips at. None of these: half what the seat under the head takes.
 * @typedef {{ torque: number, given?: boolean, hand?: boolean, load?: boolean, thread?: boolean }} Tighten
 */
/**
 * One fastening of a build step: the fit it makes, its screws by name and count, and the key that turns them.
 * @typedef {{ fit: string, fastener?: string, count?: number | string, key?: string, tighten?: Tighten | null }} Fastening
 */

// How tight, in words: a printed bolt first, since a torque given for one is a limit for the hand, not a setting
const howTight = (t) => {
  const to = `to ${t.torque} N m`;
  if (t.hand) return `${to} and no further (a printed bolt, turned by hand, not tightened)`;
  if (t.given) return to;
  if (t.load) return `${to} (what the joint's load leaves the thread)`;
  if (t.thread) return `${to} at most (half what the thread strips at)`;
  return `${to} at most (half what the seat takes)`;
};

/**
 * One fastening of a step as `cad order` and the build page say it: the fit, its screws by count and name, the key
 * that turns them and how tight ("lid to box (2 × M3 cap 12) with a 2.5 mm hex key, to 0.6 N m").
 * @param {Fastening} f the fastening
 * @returns {string} the sentence, with no full stop
 */
export const fastenerText = (f) => {
  const count = f.count != null ? `${f.count} × ` : '';
  const screws = f.fastener ? ` (${count}${f.fastener})` : '';
  const key = f.key ? ` with ${/^[aeiou8]/i.test(f.key) ? 'an' : 'a'} ${f.key}` : '';
  const tight = f.tighten ? `, ${howTight(f.tighten)}` : '';
  return `${f.fit}${screws}${key}${tight}`;
};
