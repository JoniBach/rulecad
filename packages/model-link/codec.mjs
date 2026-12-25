// A model as a link and back (@rulecad/model-link): the token's packing (deflate-raw, then base64url), the location
// hash, a short link's Gist, and a step file cut down for a link. Every model packed or unpacked is read against the
// field table first (read.mjs). Runs in browsers and Node.
import { LIMITS, SPREAD } from './model.mjs';
import { pipe } from './zip.mjs';
import { inspect } from './read.mjs';
import { refuse } from './refuse.mjs';
/**
 * @typedef {import('./model-link.mjs').Triangle} Triangle
 * @typedef {import('./model-link.mjs').Model} Model
 */

/**
 * The version of the link's format that encode() writes, carried in every link so that a later reader knows how to
 * read it.
 */
export const VERSION = 1;
const b64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

// 1234567 -> '1,234,567' (the same in every browser and language setting, unlike toLocaleString)
const thousands = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');

/**
 * A model as a link token ('1.' + compressed data), for #m= in a URL. Checked first, as decode() checks it: a model the
 * page would turn away is refused here, when the link is made, not when someone opens it.
 * options.target says where the token will go: 'address' (the default), in the link itself, where a token longer than
 * a browser can open (LIMITS.address, 2,000,000 characters) is refused; or 'gist', a short link's Gist (#s=), which
 * holds any length, so the model's own limits (LIMITS.triangles and the rest) are the only ones.
 * @param {Model} model @param {{ target?: 'address' | 'gist' }} [options] @returns {Promise<string>} @throws an Error saying what is wrong with the model
 */
export async function encode(model, { target = 'address' } = {}) {
  if (target !== 'address' && target !== 'gist')
    throw new Error(`encode: target must be 'address' (a link) or 'gist' (a short link's Gist), not ${target}`);
  const found = inspect(model).findings,
    bad = found.find((f) => f.level === 'fail');
  if (bad) throw new Error(bad.text);
  // (a field the page doesn't read would be left out when the link is opened: the link would not be what was made)
  const extra = found.find((f) => f.level === 'warn');
  if (extra)
    throw new Error(
      `a link can't carry ${extra.values.path}: it is not one of a link's fields, so the page would leave it out (the fields are listed in @rulecad/model-link)`,
    );
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify(model)), new CompressionStream('deflate-raw'));
  const token = `${VERSION}.${b64(bytes)}`;
  // (a browser cuts or refuses an address this long, so the link would open nothing)
  if (target === 'address' && token.length > LIMITS.address)
    throw new Error(
      `this model's link would be ${thousands(token.length)} characters, longer than a browser can open (about ${thousands(LIMITS.address)}). Share it as a short link instead, its data kept in a GitHub Gist (cad link --short), which holds up to ${thousands(LIMITS.triangles)} triangles, or make the model lighter (fewer triangles)`,
    );
  return token;
}

// The model link's parts from a location hash: { token, gist, get }. A short link (#s=<id>) names a GitHub Gist
// holding the token.
/** @param {string} hash location.hash @returns {{ token: string | null, gist: string | null, get: string | null }} */
export function parseHash(hash) {
  const params = new URLSearchParams(String(hash).replace(/^#/, ''));
  return { token: params.get('m'), gist: params.get('s'), get: params.get('get') };
}

// Minutes until GitHub answers again, from the headers of an answer it refused: retry-after in seconds, or, once the
// hour's requests are used up, x-ratelimit-reset, a time in seconds since 1970. Null where it gives neither.
function minutesToWait(headers) {
  const number = (name) => (headers.get(name) ? Number(headers.get(name)) : NaN),
    after = number('retry-after'),
    reset = number('x-ratelimit-reset'),
    usedUp = !(number('x-ratelimit-remaining') > 0);
  const seconds = Number.isFinite(after) ? after : usedUp ? reset - Date.now() / 1000 : NaN;
  return Number.isFinite(seconds) ? Math.max(1, Math.ceil(seconds / 60)) : null;
}

// The token from a short link's Gist (GitHub's API allows this without signing in, about 60 times an hour).
/** A short link's token, from its GitHub Gist. @param {string} id @returns {Promise<string>} */
export async function fromGist(id) {
  if (!/^[0-9a-f]{20,40}$/i.test(String(id))) throw new Error("this short link's ID isn't a Gist ID");
  const r = await fetch(`https://api.github.com/gists/${id}`);
  if (r.status === 404) throw new Error('This short link points to a Gist that no longer exists.');
  if (r.status === 403 || r.status === 429) {
    const minutes = minutesToWait(r.headers),
      when = minutes === null ? 'later' : `in ${minutes === 1 ? 'a minute' : `${minutes} minutes`}`;
    refuse(
      'link.limit',
      `GitHub didn't send the model (${r.status}): it limits how many short links can be opened from one internet connection in an hour. Try again ${when}.`,
      { field: 'id', got: id, status: r.status, minutes },
    );
  }
  if (!r.ok) throw new Error(`GitHub didn't send the model (${r.status}). Try again in a minute.`);
  const f = (await r.json()).files?.['model.txt'];
  if (!f) throw new Error('This Gist holds no model.');
  return (f.truncated ? await (await fetch(f.raw_url)).text() : f.content).trim();
}

/**
 * A link token back to a model, checked: damaged, newer or oversized links are refused, with a message naming the field
 * (check() gives the same as findings). A field a link doesn't have is left out, not refused, so links made by a newer
 * cad still open: give options.warnings, a list, for a warning about each (findings, level 'warn').
 * @param {string} token @param {{ warnings?: any[] }} [options] @returns {Promise<Model>}
 */
export async function decode(token, { warnings } = {}) {
  const m = String(token || '').match(/^(\d+)\.([\w-]+)$/);
  if (!m) throw new Error("this isn't a model link");
  if (Number(m[1]) > VERSION) throw new Error(`this link needs a newer page (format ${m[1]})`);
  let model;
  try {
    model = JSON.parse(
      new TextDecoder().decode(await pipe(unb64(m[2]), new DecompressionStream('deflate-raw'), LIMITS.bytes)),
    );
  } catch (e) {
    if (e?.tooBig) throw e;
    throw new Error('This link is damaged: it may have been cut short when it was shared. Copy the whole link again.');
  }
  const { findings: found, unknown, model: made } = inspect(model),
    bad = found.find((f) => f.level === 'fail');
  if (bad) throw new Error(bad.text);
  // what the page doesn't read is left out, so nothing in the model it gets went unchecked
  for (const [, holder, key] of unknown) {
    if (Array.isArray(holder)) holder.length = Math.min(holder.length, key);
    else {
      delete holder[key];
      // (a placed-shapes link's own q, p, t or parts are not what spread() made in their place: those stay)
      if (holder === model && !(made !== model && SPREAD.includes(key))) delete made[key];
    }
  }
  for (const f of found) if (f.level === 'warn') warnings?.push(f);
  return made;
}

/**
 * A step file (rulecad.steps/1, from cad plot) as a link or a page carries it: what playback needs, in whole numbers.
 * A very long drawing's blocks and points are merged and thinned to stay small: motion only, the drawing itself is not moved.
 * @param {object} steps @param {{ maxBlocks?: number, maxPoints?: number }} [options] @returns {object} @throws an Error naming what's wrong
 */
export function compactSteps(steps, { maxBlocks = 4000, maxPoints = 8000 } = {}) {
  if (!steps || steps.format !== 'rulecad.steps/1' || !Array.isArray(steps.blocks) || !Array.isArray(steps.axes))
    throw new Error('this is not a step file (format rulecad.steps/1, from cad plot)');
  const names = steps.axes.map((a) => a.name),
    spu = steps.axes.map((a) => a.stepsPerUnit),
    n = names.length;
  if (
    !names.every((x) => typeof x === 'string') ||
    !spu.every((x) => x > 0) ||
    !Array.isArray(steps.start) ||
    steps.start.length !== n
  )
    throw new Error('this step file has no axes this page can read');
  const row = (b) =>
    b.type === 'pen'
      ? [b.state === 'down' ? 3 : 2, Math.round(b.dwell * 1000)]
      : [b.kind === 'draw' ? 1 : 0, Math.round(b.time * 1000), b.stroke ?? -1, ...b.steps.map(Math.round)];
  let b = steps.blocks.map(row);
  while (b.length > maxBlocks) {
    // neighbouring moves of one kind on one stroke merged, two at a time, until it's few enough
    const out = [];
    for (let i = 0; i < b.length; i++) {
      const x = b[i],
        y = b[i + 1];
      if (y && x[0] < 2 && y[0] === x[0] && y[2] === x[2]) {
        out.push([x[0], x[1] + y[1], x[2], ...x.slice(3).map((s, k) => s + y[3 + k])]);
        i++;
      } else out.push(x);
    }
    if (out.length === b.length) break; // only pen changes left
    b = out;
  }
  const drawn = (steps.drawn || []).map((d) => [d.stroke ?? -1, d.points, d.error]);
  let count = drawn.reduce((t, d) => t + d[1].length, 0),
    keep = 1;
  while (count / keep > maxPoints) keep++;
  return {
    ...(steps.drawing ? { name: String(steps.drawing).slice(0, LIMITS.text) } : {}),
    ...(steps.machine ? { machine: String(steps.machine).slice(0, LIMITS.text) } : {}),
    names,
    spu,
    start: steps.start,
    b,
    drawn: drawn.map(([stroke, points, error]) => {
      const at = points.map((_, i) => i).filter((i) => i === 0 || i === points.length - 1 || i % keep === 0);
      return [
        stroke,
        at.flatMap((i) => points[i].map((v) => Math.round(v * 100))),
        error ? at.map((i) => Math.round(error[i] * 1000)) : null,
      ];
    }),
  };
}
