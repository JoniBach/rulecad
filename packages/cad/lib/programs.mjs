// The programs cad starts that are not its own (git, gh, the file browser), found once each by cad itself.
//
// A program named without its folder is looked for by the system, and not only in PATH's folders: on Windows, Node
// looks first in the folder the program is started in, and on every system a PATH with an empty entry or "." in it
// looks in the current folder. cad starts git with the workspace as its folder, and the user's current folder is
// usually inside the workspace, and a workspace can come from anyone: a git.exe in one would run with the user's full
// rights, outside the design sandbox. So cad finds each program itself, by walking PATH: only entries that are full
// paths, none inside the workspace (npm puts the workspace's node_modules/.bin on PATH, and a stranger's package can put
// a "git" there), and on Windows only the kinds of file Windows starts without a shell (.com and .exe; a .bat or .cmd
// needs one, and cad never starts a program through a shell). The program is then started by the full path found.
import fs from '#fs';
import { env as ENV } from './env.mjs';
import path from '#path';
import { execFileSync } from '#child-process';
import { wsRoot } from './workspace.mjs';

// The real path of a folder or file (every link followed), or the path as it is where it is not there
const real = (p) => {
  try {
    return fs.realpathSync.native(p);
  } catch {
    return path.resolve(p);
  }
};

// Whether a path lies in a folder, or is it (on Windows and macOS, letters compared without their case)
const inside = (p, folder, platform) => {
  const fold = platform === 'linux' ? (s) => s : (s) => s.toLowerCase(),
    r = path.relative(fold(folder), fold(p));
  return r === '' || (!r.startsWith('..') && !path.isAbsolute(r));
};

// A file that can be run: on Windows, a file (its extension says it runs); elsewhere, a file with leave to run
function runnable(f, platform) {
  try {
    if (!fs.statSync(f).isFile()) return false;
    if (platform !== 'win32') fs.accessSync(f, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Where a program is, looked for in PATH's folders only: a full path, or null when it is in none of them. Entries that
 * are empty, relative ("." among them) or inside one of the folders in `avoid` (the workspace, unless told otherwise)
 * are passed over, and so is a program found by a link that leads back inside one. On Windows the name is tried with
 * each extension in PATHEXT that Windows starts without a shell (.com, .exe).
 * @param {string} name the program's name alone, as "git"
 * @param {{ env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, avoid?: string[] }} [options]
 * @returns {string | null}
 */
export function findProgram(name, { env = ENV, platform = process.platform, avoid = [wsRoot()] } = {}) {
  if (!/^[\w.-]+$/.test(name) || name.startsWith('.')) throw new Error(`not a program's name: ${name}`);
  const p = platform === 'win32' ? path.win32 : path.posix,
    // (Windows keeps its variables' names in any case: Path, PATH)
    get = (k) => (platform === 'win32' ? Object.entries(env).find(([n]) => n.toUpperCase() === k)?.[1] : env[k]),
    away = avoid.map(real);
  const exts =
    platform !== 'win32'
      ? ['']
      : path.win32.extname(name)
        ? ['']
        : (get('PATHEXT') || '.COM;.EXE')
            .split(';')
            .map((e) => e.trim().toLowerCase())
            .filter((e) => e === '.com' || e === '.exe');
  for (const entry of (get('PATH') || '').split(platform === 'win32' ? ';' : ':')) {
    const dir = entry.trim().replace(/^"(.*)"$/, '$1'); // (Windows allows a quoted entry)
    if (!dir || !p.isAbsolute(dir) || (platform === 'win32' && !/^([a-z]:[\\/]|\\\\)/i.test(dir))) continue;
    if (away.some((w) => inside(real(dir), w, platform))) continue;
    for (const ext of exts) {
      const f = p.join(dir, name + ext);
      if (runnable(f, platform) && !away.some((w) => inside(real(f), w, platform))) return f;
    }
  }
  return null;
}

const found = new Map();
/**
 * findProgram for the workspace, looked for once a run: a full path, or null. Once for each workspace a run works in:
 * a program found outside one workspace may be inside another open in the same process.
 * @param {string} name @returns {string | null}
 */
export function whereIs(name) {
  const key = `${wsRoot()}\n${name}`;
  if (!found.has(key)) found.set(key, findProgram(name));
  return found.get(key);
}

/**
 * The full path of a program cad starts, found once a run (findProgram), or an Error whose code is ENOENT, in plain
 * words, when it is not on PATH outside the workspace.
 * @param {string} name @param {string} what what the program is for, said when it is missing ("git, which keeps releases")
 * @returns {string}
 */
export function program(name, what = name) {
  const f = whereIs(name);
  if (f) return f;
  const e = /** @type {Error & { code: string }} */ (
    new Error(
      `${what} is not installed on this computer, or is not in any folder on its PATH. (cad looks for ${name} only in PATH's own folders, never in the workspace, so a program of that name in the workspace is not used.) Install it, or add its folder to PATH, then run the command again`,
    )
  );
  e.code = 'ENOENT';
  throw e;
}

/**
 * Run a program cad starts (program()) by its full path, never through a shell: execFileSync's own options.
 * @param {string} name @param {string[]} args @param {import('node:child_process').ExecFileSyncOptions} [options]
 * @param {string} [what] what the program is for, said when it is missing
 */
export const runProgram = (name, args, options = {}, what = name) =>
  execFileSync(program(name, what), args, { ...options, shell: false });
