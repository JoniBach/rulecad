// The modules a package ships: its package.json "files" entries that name .mjs files, a pattern (*.mjs) read against
// the package's folder, less the entries npm leaves out ("!test.mjs"). Dot-files are never a package's modules.
import fs from 'node:fs';
import path from 'node:path';

const toRegex = (glob) => new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')}$`);

/** @param {string} dir the package's folder @returns {string[]} module paths relative to it, sorted */
export function shippedModules(dir) {
  const { files = [] } = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const out = new Set(),
    drop = files.filter((f) => f.startsWith('!')).map((f) => toRegex(f.slice(1)));
  for (const f of files.filter((f) => !f.startsWith('!') && f.endsWith('.mjs'))) {
    if (!f.includes('*')) {
      out.add(f);
      continue;
    }
    const sub = path.posix.dirname(f),
      re = toRegex(path.posix.basename(f)),
      at = path.join(dir, sub);
    if (fs.existsSync(at))
      for (const n of fs.readdirSync(at))
        if (re.test(n) && !n.startsWith('.')) out.add(sub === '.' ? n : `${sub}/${n}`);
  }
  return [...out].filter((f) => !drop.some((re) => re.test(f))).sort();
}

// npm's own rules for what a package holds, for files that may no longer be there (a file a pull request deleted still
// changed what the package ships): what npm always leaves out, what it always takes, and the "files" list read as npm
// reads it. A pattern is read from the package's folder (*.mjs takes the modules beside package.json, not those in
// test/), and one that names a folder takes everything in it; a pattern left out with "!" and no slash in it
// (!test.mjs) leaves that name out in every folder. test/shipped.test.mjs holds this to `npm pack` for every package.
const NEVER = [
  /(^|\/)(node_modules|\.git|\.svn|\.hg|CVS)(\/|$)/,
  /(^|\/)(\.npmrc|\.DS_Store|npm-debug\.log|\.gitignore|\.npmignore)$/,
  /(^|\/)\._[^/]*$/,
  /(^|\/)\.[^/]*\.swp$/,
  /\.orig$/,
  /^(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/,
];
const ALWAYS = /^(package\.json|(readme|license|licence)(\.[^/]*)?)$/i;
/** @param {string} pattern a "files" entry, without its "!" @param {boolean} anywhere a slash-free one in any folder */
const fileRegex = (pattern, anywhere) => {
  const p = pattern.replace(/^\.\//, '').replace(/\/+$/, '');
  const body = p
    .replace(/^\//, '')
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*\/?|\*|\?/g, (m) => (m.startsWith('**') ? '(?:.*/)?' : m === '*' ? '[^/]*' : '[^/]'));
  return new RegExp(`^${anywhere && !p.replace(/^\//, '').includes('/') ? '(?:.*/)?' : ''}${body}(?:/.*)?$`);
};

/**
 * Whether npm would pack a file into the package, read from its package.json alone (the file need not exist).
 * @param {{ files?: string[], main?: string, bin?: string | Record<string, string> }} json the package's package.json
 * @returns {(file: string) => boolean} file: its path from the package's folder, with / between folders
 */
export function shippedMatcher(json) {
  const norm = (f) => String(f).replace(/^\.\//, '');
  const named = new Set(
    [json.main, ...(typeof json.bin === 'string' ? [json.bin] : Object.values(json.bin ?? {}))]
      .filter(Boolean)
      .map(norm),
  );
  const files = json.files;
  const take = files ? files.filter((f) => !f.startsWith('!')).map((f) => fileRegex(f, false)) : null,
    drop = (files ?? []).filter((f) => f.startsWith('!')).map((f) => fileRegex(f.slice(1), true));
  return (file) => {
    const f = norm(file.replace(/\\/g, '/'));
    if (NEVER.some((re) => re.test(f))) return false;
    if (ALWAYS.test(f) || named.has(f)) return true;
    if (take && !take.some((re) => re.test(f))) return false;
    return !drop.some((re) => re.test(f));
  };
}
