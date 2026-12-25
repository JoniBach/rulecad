// Names that become parts of file paths: rule sets (rules/<name>.json, and the kit's), projects (projects/<name>/),
// objects (objects/<name>.js), layouts and problems. They are read from a workspace's own files (project.json's
// "printer", an object's "uses", cad.config.json) and from the command line, and a workspace can come from anyone, so a
// name is used only if it is plain: letters, digits, - and _, starting with a letter or digit. A name with a slash, a
// backslash or a dot could climb out of its folder (issue #342: "printer": "../../../A/B" made cad check copy a file
// to a new place outside the workspace), so it is refused, with the file and field it came from.

/** The characters a rule-set, project, object, layout or problem name may hold. */
export const PLAIN_NAME = /^[a-z0-9][a-z0-9_-]*$/i;

/** Whether `name` is a plain name (PLAIN_NAME), safe to join into a path. */
export const isPlainName = (name) => typeof name === 'string' && PLAIN_NAME.test(name);

/**
 * `name` if it is plain, else an error saying so: which kind of name it is (`what`, as "rule set name") and, where it
 * was read from a file, which file and field (`where`, as 'projects/p/project.json, its "printer"').
 * @param {unknown} name
 * @param {string} what
 * @param {string} [where]
 * @returns {string}
 */
export function plainName(name, what, where) {
  if (isPlainName(name)) return /** @type {string} */ (name);
  const shown = typeof name === 'string' ? `"${name}"` : String(name);
  throw new Error(
    `${where ? `${where}: ` : ''}the ${what} ${shown} is not a plain name. Use only letters, digits, - and _, starting with a letter or digit (no spaces, dots, slashes or backslashes), as x1c or keycap-2`,
  );
}

/**
 * `variant` as it is, or an error where it could name another folder. A variant's name (an object's or a problem's
 * "variants") may hold a space or a dot, but it goes into the names of the files cad writes
 * (exports/<project>/<object>@<version>-<variant>.3mf), so one with a slash, a backslash or two dots together is
 * refused before anything is built or written.
 * @param {string | undefined} variant
 * @returns {string | undefined}
 */
export function variantName(variant) {
  if (variant && (/[\\/]/.test(variant) || variant.includes('..')))
    throw new Error(
      `the variant name "${variant}" holds a slash, a backslash or two dots together, which a variant's name may not: it goes into the names of the files cad writes. Rename the variant in the file's "variants", as legend-f`,
    );
  return variant;
}

// Names Windows keeps for devices: a file called CON, or CON.json, is no file there
const WINDOWS_DEVICE = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;
/** The longest name plainFileName gives, in characters (a whole path on Windows is at most 260). */
export const MAX_FILE_NAME = 100;

/**
 * A plain name made from any text, for a file or folder the tool names after something it was given (a 3D model's
 * file name as a circuit board gives it, which can come from anyone): PLAIN_NAME's characters (letters, digits, - and
 * _), with a dot allowed inside as in "Resistor_SMD.3dshapes", starting with a letter or digit and not ending in a dot.
 * Every other character (a slash, a backslash, a colon, a space, a letter with an accent) becomes _, what comes before
 * the first letter or digit and the dots at the end are dropped, a name Windows keeps for a device (CON, NUL, COM1, as
 * the part before the first dot) gets a _ after it, and a name longer than MAX_FILE_NAME is cut. What is left is a
 * single name that climbs nowhere on any system; `fallback` (itself plain) where nothing is left.
 * @param {unknown} text @param {string} fallback
 * @returns {string}
 */
export function plainFileName(text, fallback) {
  let s = String(text)
    .replace(/[^a-z0-9._-]+/gi, '_')
    .replace(/^[^a-z0-9]+/i, '')
    .slice(0, MAX_FILE_NAME)
    .replace(/\.+$/, '');
  const dot = s.indexOf('.');
  if (WINDOWS_DEVICE.test(dot < 0 ? s : s.slice(0, dot))) s = dot < 0 ? `${s}_` : `${s.slice(0, dot)}_${s.slice(dot)}`;
  return s || fallback;
}

// An object named in another object's "uses": <project>/<object>, then optionally :<variant> and @<version or range>
const OBJECT_REF = /^([^/:@]+)\/([^/:@]+)(?::([^/@]+))?(?:@([^/]+))?$/;

/**
 * Whether an entry of "uses" naming another object (it holds a slash) has the form <project>/<object>, optionally
 * with :<variant> and @<version>, both names plain. A path to a file is not accepted there.
 * @param {unknown} ref
 */
export function isObjectRefName(ref) {
  const m = typeof ref === 'string' && OBJECT_REF.exec(ref);
  return !!m && isPlainName(m[1]) && isPlainName(m[2]);
}

/**
 * Whether `f` is a path to a file inside a workspace as the tool writes one down (a build's imports, a release's
 * list of what it read): relative, with forward slashes, never climbing out (..), never absolute or with a drive
 * letter, and never into a node_modules folder. Such lists can come from a workspace's own .cache/ or a release's tag,
 * which a cloned workspace brings, so a path that is not like this is never read.
 * @param {unknown} f
 * @returns {boolean}
 */
export const isWorkspacePath = (f) =>
  typeof f === 'string' &&
  f !== '' &&
  !f.startsWith('/') &&
  !/^[a-zA-Z]:|\\/.test(f) &&
  f.split('/').every((s) => s !== '' && s !== '.' && s !== '..' && s.toLowerCase() !== 'node_modules');
