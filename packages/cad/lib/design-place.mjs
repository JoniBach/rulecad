// Where a design file belongs, read from its path alone (issue #792). A design is <projects>/<project>/objects/<name>.js
// and its .json beside it; its project is the folder <projects>/<project>, the one folder of a workspace the sandbox
// lets it read and import (sandbox.mjs). Taking "the folder two above the .js file" without looking at what the two
// folders are gave a design file put directly in projects/<name>/ the whole projects/ folder as its project, so it
// imported any other project's files. Every place that works out a design's project goes through designProject
// (workspace.mjs), which calls this with the workspace's own projects folders; host.mjs calls it for its copy of one.
// No file is read here, and no link followed: a link on the way is the sandbox's to refuse (sandbox.mjs linkOnWay).
import path from 'node:path';

/**
 * The project of a design file, by its path: `{ project, name, dir }` (dir the project's folder) where the file is
 * `<projects>/<project>/objects/<name>.js` (or `.json`) and `isProjects(<projects>)` holds, else null.
 * @param {string} file the design's .js or .json, by the path it is named by (made absolute here)
 * @param {(folder: string) => boolean} isProjects whether a folder, absolute and normalised, is a projects folder a
 *   design may be in
 * @param {typeof path} [p] the path functions to read it with (path.win32 reads a Windows path anywhere)
 * @returns {{ project: string, name: string, dir: string } | null}
 */
export function designPlace(file, isProjects, p = path) {
  const at = p.resolve(String(file)),
    ext = p.extname(at),
    name = p.basename(at, ext),
    objects = p.dirname(at),
    dir = p.dirname(objects),
    projects = p.dirname(dir);
  if (!['.js', '.json'].includes(ext) || !name || p.basename(objects) !== 'objects') return null;
  if (dir === objects || projects === dir || !p.basename(dir) || !isProjects(projects)) return null;
  return { project: p.basename(dir), name, dir };
}
