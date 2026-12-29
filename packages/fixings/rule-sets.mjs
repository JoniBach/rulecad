// A package's catalogue of the kit's rule sets, loaded on first use (issue #509). @rulecad/fixings, @rulecad/frames
// and @rulecad/motors each read many rule sets of @rulecad/rules (fixings its threads, frames every profile, slot and
// slot nut, motors its motors and drivers). Imported all at once, they cost a page about 300 requests, or over a
// megabyte bundled, before it draws anything. So each package keeps an index of the sets it can read (its
// rule-index.mjs, written by scripts/rule-index.mjs), naming each set's module without importing it, and its calls
// read a set once it is loaded:
//
//   await frames.load(['slot-nut-6-misumi-m5-slide-in']);   // that nut, and every set it names: its slot, its thread
//   frames.slotNut('slot-nut-6-misumi-m5-slide-in');          // then the calls stay as they were, not async
//
// load() with nothing loads every set; a part's name ('slot_nut', 'thread') loads every set of that part. A call on a
// set that is not loaded yet is refused with the code rules.not-loaded, naming the load to make first.
//
// A set is only ever found as a key of the package's own index (Object.hasOwn): a name is never made into a path or
// an address, so load('../../x'), a file: or data: address, '__proto__' or the name of a set the package does not read
// is refused (rules.unknown) and nothing is fetched. Internal: the three packages import it as
// @rulecad/fixings/internal, and it may change in any release.

/**
 * One rule set's line of a package's index: its part, the thread it is for (a thread set), its variants' names (a
 * motor's), and its module, imported only when it is loaded.
 * @typedef {{ part: string | null, thread?: string, variants?: string[],
 *   load: () => Promise<{ default: RuleSet }> }} IndexEntry
 * @typedef {{ name: string, part?: string, rules: Record<string, any>, variants?: Record<string, any> }} RuleSet
 */

// A refusal in the kit's one shape (the same as util.mjs's refuse, which this module does not import: util.mjs hands
// this one on)
const refused = (code, text, field, got) => Object.assign(new Error(text), { code, field, got });
// (a word as a message shows it: cut short, so a long string handed in is not printed back whole; a value JSON cannot
// write, a BigInt or a list that holds itself, is named by its type, so the refusal is still the coded one)
const said = (x) => {
  let s;
  try {
    s = typeof x === 'string' ? JSON.stringify(x) : x === undefined ? 'nothing' : String(JSON.stringify(x) ?? x);
  } catch {
    s = Array.isArray(x) ? 'a list' : typeof x === 'bigint' ? `${x}n` : 'an object';
  }
  return s.length > 60 ? `${s.slice(0, 57)}...` : s;
};
const squash = (t) => String(t).toUpperCase().replace(/\s+/g, '');
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);

// Sets handed in already imported (adoptRuleSets), by name, and each catalogue's way to take them: a catalogue made
// later takes those handed in before it
const GIVEN = new Map(),
  TAKERS = [];

/**
 * Hands every package's catalogue rule sets that are imported already, for code that cannot wait for a load: each
 * catalogue whose index holds a set by that name, for that part, and has not loaded it yet holds it as loaded. A set
 * loaded already is kept, so a set handed in can never stand in for one a call has read; a name no index holds is
 * held by none. cad imports every set the three packages read and hands them in here, before any design runs.
 * Internal (@rulecad/fixings/internal).
 * @param {RuleSet[]} sets the sets, each its module's default export (import m3 from '@rulecad/rules/m3.mjs')
 */
export function adoptRuleSets(sets) {
  for (const s of sets) {
    if (!s || typeof s !== 'object' || typeof s.name !== 'string' || !s.rules || typeof s.rules !== 'object')
      throw refused('rules.unknown', `adoptRuleSets: ${said(s?.name ?? s)} is no rule set`, 'names', s?.name);
    if (!GIVEN.has(s.name)) GIVEN.set(s.name, s);
    for (const take of TAKERS) take(s);
  }
}

/**
 * A package's catalogue of rule sets, over its generated index.
 * @typedef {{ load: Function, loadWords: (words: string[]) => Promise<string[]>,
 *   finds: (word: string) => boolean }} Followed
 * @param {{ pkg: string, index: Record<string, IndexEntry>, preloaded?: RuleSet[], follows?: Followed[] }} o
 *   pkg: the package's short name, as its calls are written in a message (frames: frames.load([...])); index: its
 *   rule-index.mjs; preloaded: sets the package imports anyway (every call needs them), held as loaded from the start;
 *   follows: the catalogues of packages it calls, which load what the sets loaded here name (a profile's bore taps to
 *   M5: fixings loads m5)
 * @returns {{ SETS: Record<string, RuleSet>, load: (names?: string | string[]) => Promise<string[]>,
 *   isLoaded: (name: string) => boolean, has: (name: string) => boolean, names: (part?: string) => string[],
 *   entry: (name: string) => IndexEntry | undefined, every: (part: string, call: string) => RuleSet[],
 *   need: (names: string[], call: string) => void,
 *   peek: (name: string) => RuleSet | undefined, finds: (word: string) => boolean,
 *   loadWords: (words: string[]) => Promise<string[]>, refuseUnloaded: (name: string, call?: string) => never }}
 *   SETS: the sets by name: a loaded one, a refusal (rules.not-loaded) for one not loaded yet, undefined for a name
 *   the index does not hold; listing them all (Object.values) is refused until every one is loaded. load: loads the
 *   sets named (a part's name for all of that part; nothing for all) and every set they name, here and in the
 *   packages followed; resolves to the names loaded here. every: the sets of a part, refused unless all are loaded
 */
export function ruleCatalogue({ pkg, index, preloaded = [], follows = [] }) {
  const loaded = Object.create(null),
    pending = new Map(),
    parts = new Map(),
    threads = new Map();
  for (const [name, e] of Object.entries(index)) {
    const part = e.part ?? '';
    if (!parts.has(part)) parts.set(part, []);
    parts.get(part).push(name);
    if (typeof e.thread === 'string' && !threads.has(squash(e.thread))) threads.set(squash(e.thread), name);
  }
  // (a set handed in is held only where the index holds it, for the same part, and only if none is loaded yet)
  const take = (s) => {
    if (has(index, s?.name) && !has(loaded, s.name) && (index[s.name].part ?? null) === (s.part ?? null))
      loaded[s.name] = s;
  };
  for (const s of preloaded) take(s);
  for (const s of GIVEN.values()) take(s);
  TAKERS.push(take);

  const loadCall = (names) => `await ${pkg}.load(${JSON.stringify(names)})`;
  const refuseUnloaded = (name, call) => {
    throw refused(
      'rules.not-loaded',
      `${call ? `${call}: ` : ''}the rule set ${name} is not loaded yet: @rulecad/${pkg} loads its rule sets ` +
        `when asked, so a page fetches only those it uses. Run ${loadCall([name])} first (or await ${pkg}.load() ` +
        'for every set)',
      'name',
      name,
    );
  };
  // A word a set's figure holds that names a set of this index: its name, or the thread a thread set is for (M5)
  const resolve = (word) => (has(index, word) ? word : (threads.get(squash(word)) ?? null));
  // The words a set's figures hold that may name another set: each string value, and each name in a list of them
  // ("slot-6-misumi, closed")
  const wordsOf = (set) =>
    Object.values(set?.rules ?? {}).flatMap((r) =>
      typeof r?.value === 'string'
        ? r.value
            .split(',')
            .map((w) => w.trim())
            .filter(Boolean)
        : [],
    );

  const one = (name) => {
    if (loaded[name]) return Promise.resolve(loaded[name]);
    if (!pending.has(name))
      pending.set(
        name,
        Promise.resolve()
          .then(() => index[name].load())
          .then(
            (m) => {
              const set = m?.default;
              if (!set || typeof set !== 'object' || set.name !== name)
                throw refused(
                  'rules.damaged',
                  `@rulecad/${pkg}: the module for the rule set ${name} holds ${set?.name ?? 'no rule set'}: ` +
                    'reinstall @rulecad/rules',
                  'name',
                  name,
                );
              // (a set handed in while this one was fetched is kept: the two are one file's)
              if (!has(loaded, name)) loaded[name] = set;
              pending.delete(name);
              return loaded[name];
            },
            (e) => {
              pending.delete(name);
              throw e;
            },
          ),
      );
    return pending.get(name);
  };

  // The names asked for, each a set of the index or a part of it; anything else is refused, before anything is fetched
  const asked = (names) => {
    const list = typeof names === 'string' ? [names] : names;
    if (!Array.isArray(list))
      throw refused(
        'rules.unknown',
        `${pkg}.load: give rule sets' names as a list (${loadCall(['m3'])}), or nothing for every set, ` +
          `not ${said(names)}`,
        'names',
        names,
      );
    // (each set once: a part named many times is expanded once)
    const out = new Set(),
      partsDone = new Set();
    for (const n of list) {
      if (has(index, n)) out.add(n);
      else if (typeof n === 'string' && parts.has(n) && n !== '') {
        if (!partsDone.has(n)) for (const p of parts.get(n)) out.add(p);
        partsDone.add(n);
      } else
        throw refused(
          'rules.unknown',
          `${pkg}.load: @rulecad/${pkg} reads no rule set named ${said(n)}. Name one of its sets as @rulecad/rules ` +
            `names it (${Object.keys(index).slice(0, 3).join(', ')}, ...), or a part (${[...parts.keys()]
              .filter(Boolean)
              .slice(0, 3)
              .join(', ')}, ...) for every set of it. A rule set of your own is handed to the call that reads it ` +
            '({ sets }), not loaded',
          'names',
          n,
        );
    }
    return [...out];
  };

  /** @param {string | string[]} [names] */
  async function load(names) {
    const all = names === undefined,
      start = all ? Object.keys(index) : asked(names),
      seen = new Set(),
      words = new Set();
    let todo = start;
    while (todo.length) {
      // (each name once, however often it was asked for or named: a list of the same name many times is one load)
      const fresh = [...new Set(todo)].filter((n) => !seen.has(n));
      for (const n of fresh) seen.add(n);
      const got = await Promise.all(fresh.map(one));
      todo = [];
      for (const [i, set] of got.entries()) {
        words.add(fresh[i]);
        for (const w of wordsOf(set)) {
          words.add(w);
          const n = resolve(w);
          if (n && !seen.has(n)) todo.push(n);
        }
      }
    }
    for (const f of follows) {
      if (all) await f.load();
      else {
        const theirs = [...words].filter((w) => f.finds(w));
        if (theirs.length) await f.loadWords(theirs);
      }
    }
    return [...seen].sort();
  }

  const SETS = new Proxy(loaded, {
    get(target, k) {
      if (typeof k !== 'string') return undefined;
      if (Object.hasOwn(target, k)) return target[k];
      if (has(index, k)) refuseUnloaded(k);
      return undefined;
    },
    has: (target, k) => has(index, k) || Object.hasOwn(target, k),
    ownKeys(target) {
      const missing = Object.keys(index).find((n) => !Object.hasOwn(target, n));
      if (missing)
        throw refused(
          'rules.not-loaded',
          `@rulecad/${pkg} was asked for every rule set it reads, and not all are loaded yet (${missing} is not): ` +
            `run await ${pkg}.load() first`,
          'name',
          missing,
        );
      // (in the index's order, whatever order the sets came in)
      return Object.keys(index);
    },
    set: () => false,
    deleteProperty: () => false,
    defineProperty: () => false,
  });

  return {
    SETS,
    load,
    // (a catalogue followed is handed every word another's sets hold, and loads the sets it finds among them)
    loadWords: (words) => load([...new Set(words.map(resolve).filter(Boolean))]),
    isLoaded: (name) => has(loaded, name),
    has: (name) => has(index, name),
    names: (part) => (part === undefined ? Object.keys(index) : [...(parts.get(part) ?? [])]),
    entry: (name) => (has(index, name) ? index[name] : undefined),
    every(part, call) {
      const names = parts.get(part) ?? [],
        missing = names.filter((n) => !has(loaded, n));
      if (missing.length)
        throw refused(
          'rules.not-loaded',
          `${call}: this looks through every ${part.replace(/_/g, ' ')} set @rulecad/${pkg} reads, and ${
            missing.length === names.length ? 'none is' : `${missing.length} of ${names.length} are not`
          } loaded yet. Run ${loadCall([part])} first (or await ${pkg}.load() for every set)`,
          'name',
          part,
        );
      return names.map((n) => loaded[n]);
    },
    // (for a call that tries several sets in turn, M10 down to M3: every one it may try is refused at once, by name)
    need(names, call) {
      const missing = [...new Set(names)].filter((n) => has(index, n) && !has(loaded, n));
      if (missing.length)
        throw refused(
          'rules.not-loaded',
          `${call}: this tries each of the rule sets ${missing.join(', ')} in turn, and ${
            missing.length === 1 ? 'it is' : 'they are'
          } not loaded yet. Run ${loadCall(missing)} first (or await ${pkg}.load() for every set)`,
          'name',
          missing,
        );
    },
    peek: (name) => (has(loaded, name) ? loaded[name] : undefined),
    finds: (word) => resolve(word) != null,
    refuseUnloaded,
  };
}

/**
 * Throws again a refusal for a rule set not loaded yet (rules.not-loaded), for a catch that turns other refusals into
 * a finding or a fallback: a set not loaded is no fault of the design's, and a check that said it failed, or a search
 * that went on without it, would mislead.
 * @param {unknown} e the error caught
 */
export const rethrowUnloaded = (e) => {
  if (/** @type {any} */ (e)?.code === 'rules.not-loaded') throw e;
};
