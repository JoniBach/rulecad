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
