// The checks every helper makes of the sizes it is given, before it draws anything: a size missing, or not a number,
// or a range turned back, is refused with the helper's name and the field's, rather than reaching JSCAD and failing
// there in its own words ("size values must be positive"), or drawing something that is not what was meant.

// a value as it was given: a word in quotes, so "2" does not read as the number 2
const given = (v) => (typeof v === 'string' ? JSON.stringify(v) : String(v));

/** Each of o's fields is a length above 0 mm, and finite; `what` names the helper in the message. */
export function sizes(what, o) {
  for (const [k, v] of Object.entries(o))
    if (!(Number.isFinite(v) && v > 0)) throw new Error(`${what}: ${k} is a size above 0 mm (got ${given(v)})`);
}

/** Each of o's fields is a finite length of 0 mm or more (a slope, a round, a clearance that may be none). */
export function atLeast0(what, o) {
  for (const [k, v] of Object.entries(o))
    if (!(Number.isFinite(v) && v >= 0)) throw new Error(`${what}: ${k} is 0 mm or more (got ${given(v)})`);
}

/** r is a range [from, to] of two numbers, from below to. */
export function range(what, k, r) {
  if (!Array.isArray(r) || r.length !== 2 || !r.every((v) => typeof v === 'number' && Number.isFinite(v)))
    throw new Error(`${what}: ${k} is a range, [from, to] in mm (got ${JSON.stringify(r)})`);
  if (!(r[0] < r[1]))
    throw new Error(`${what}: ${k} runs from ${r[0]} to ${r[1]}: it needs a length, the lower end first`);
}
