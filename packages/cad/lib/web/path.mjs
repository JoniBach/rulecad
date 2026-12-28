// Paths in a browser, where '#path' leads (package.json "imports"; Node's own node:path everywhere else). A page has
// no disc: the files a workspace in memory holds are named by POSIX paths (/ between folders), and these are Node's
// POSIX path functions, written again here, that the core uses. The folder a relative path is resolved from is /.
// test/browser-stand-ins.test.mjs holds each to Node's own node:path/posix.

const SLASH = '/';
const assertPath = (p, name = 'path') => {
  if (typeof p !== 'string')
    throw Object.assign(new TypeError(`The "${name}" argument must be of type string. Received ${typeof p}`), {
      code: 'ERR_INVALID_ARG_TYPE',
    });
};

// The steps of a path, with . and .. worked out: a .. above the top is kept where the path is relative, else dropped
function steps(p, keepAbove) {
  const out = [];
  for (const s of p.split(SLASH)) {
    if (!s || s === '.') continue;
    if (s !== '..') out.push(s);
    else if (out.length && out[out.length - 1] !== '..') out.pop();
    else if (keepAbove) out.push('..');
  }
  return out;
}

/** @param {string} p @returns {string} */
export function normalize(p) {
  assertPath(p);
  if (p === '') return '.';
  const abs = p.startsWith(SLASH),
    trailing = p.endsWith(SLASH);
  let s = steps(p, !abs).join(SLASH);
  if (!s && !abs) s = '.';
  if (s && trailing) s += SLASH;
  return abs ? SLASH + s : s;
}

/** @param {...string} parts @returns {string} */
export function join(...parts) {
  for (const p of parts) assertPath(p);
  const joined = parts.filter((p) => p !== '').join(SLASH);
  return joined ? normalize(joined) : '.';
}

/** @param {...string} parts @returns {string} */
export function resolve(...parts) {
  let r = '';
  for (let i = parts.length - 1; i >= -1 && !r.startsWith(SLASH); i--) {
    const s = i >= 0 ? parts[i] : SLASH;
    assertPath(s);
    if (s) r = r ? `${s}/${r}` : s;
  }
  return SLASH + steps(r, false).join(SLASH);
}

/** @param {string} p @returns {boolean} */
export function isAbsolute(p) {
  assertPath(p);
  return p.startsWith(SLASH);
}

/** @param {string} from @param {string} to @returns {string} */
export function relative(from, to) {
  assertPath(from, 'from');
  assertPath(to, 'to');
  const a = steps(resolve(from), false),
    b = steps(resolve(to), false);
  let same = 0;
  while (same < a.length && same < b.length && a[same] === b[same]) same++;
  return [...Array(a.length - same).fill('..'), ...b.slice(same)].join(SLASH);
}

/** @param {string} p @returns {string} */
export function dirname(p) {
  assertPath(p);
  if (p.length === 0) return '.';
  const hasRoot = p[0] === SLASH;
  let end = -1,
    matchedSlash = true;
  for (let i = p.length - 1; i >= 1; --i) {
    if (p[i] === SLASH) {
      if (!matchedSlash) {
        end = i;
        break;
      }
    } else matchedSlash = false;
  }
  if (end === -1) return hasRoot ? SLASH : '.';
  if (hasRoot && end === 1) return '//';
  return p.slice(0, end);
}

/** @param {string} p @param {string} [suffix] @returns {string} */
export function basename(p, suffix) {
  assertPath(p);
  let start = 0,
    end = -1,
    matchedSlash = true;
  if (suffix !== undefined && suffix.length > 0 && suffix.length <= p.length) {
    if (suffix === p) return '';
    let extIdx = suffix.length - 1,
      firstNonSlashEnd = -1;
    for (let i = p.length - 1; i >= 0; --i) {
      if (p[i] === SLASH) {
        if (!matchedSlash) {
          start = i + 1;
          break;
        }
        continue;
      }
      if (firstNonSlashEnd === -1) {
        matchedSlash = false;
        firstNonSlashEnd = i + 1;
      }
      if (extIdx >= 0) {
        if (p[i] === suffix[extIdx]) {
          if (--extIdx === -1) end = i;
        } else {
          extIdx = -1;
          end = firstNonSlashEnd;
        }
      }
    }
    if (start === end) end = firstNonSlashEnd;
    else if (end === -1) end = p.length;
    return p.slice(start, end);
  }
  for (let i = p.length - 1; i >= 0; --i) {
    if (p[i] === SLASH) {
      if (!matchedSlash) {
        start = i + 1;
        break;
      }
    } else if (end === -1) {
      matchedSlash = false;
      end = i + 1;
    }
  }
  return end === -1 ? '' : p.slice(start, end);
}

/** @param {string} p @returns {string} */
export function extname(p) {
  assertPath(p);
  let startDot = -1,
    startPart = 0,
    end = -1,
    matchedSlash = true,
    preDotState = 0;
  for (let i = p.length - 1; i >= 0; --i) {
    if (p[i] === SLASH) {
      if (!matchedSlash) {
        startPart = i + 1;
        break;
      }
      continue;
    }
    if (end === -1) {
      matchedSlash = false;
      end = i + 1;
    }
    if (p[i] === '.') {
      if (startDot === -1) startDot = i;
      else if (preDotState !== 1) preDotState = 1;
    } else if (startDot !== -1) preDotState = -1;
  }
  const bare = preDotState === 1 && startDot === end - 1 && startDot === startPart + 1; // (..)
  if (startDot === -1 || end === -1 || preDotState === 0 || bare) return '';
  return p.slice(startDot, end);
}

/**
 * A path's root, folder and name, as Node's parse gives them (ext and name as extname reads them: for a name of dots
 * alone, as `..`, Node's parse differs).
 * @param {string} p @returns {{ root: string, dir: string, base: string, ext: string, name: string }}
 */
export function parse(p) {
  assertPath(p);
  const root = p.startsWith(SLASH) ? SLASH : '',
    base = basename(p),
    ext = extname(p),
    bare = p.replace(/(.)\/+$/, '$1');
  const dir = bare.includes(SLASH) ? (base ? dirname(bare) : root) : '';
  return { root, dir, base, ext, name: base.slice(0, base.length - ext.length) };
}

/** @param {{ root?: string, dir?: string, base?: string, name?: string, ext?: string }} o @returns {string} */
export function format(o) {
  const dir = o.dir || o.root || '',
    base = o.base || `${o.name || ''}${o.ext || ''}`;
  return !dir ? base : dir === o.root ? `${dir}${base}` : `${dir}${SLASH}${base}`;
}

/** @param {string} p @returns {string} */
export const toNamespacedPath = (p) => p;

export const sep = SLASH;
export const delimiter = ':';

const posix = { normalize, join, resolve, isAbsolute, relative, dirname, basename, extname, parse, format };
Object.assign(posix, { sep, delimiter, toNamespacedPath, posix });
export { posix };
export default posix;
