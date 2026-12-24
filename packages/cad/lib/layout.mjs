// Layout files: projects/<project>/layouts/<name>.json, in the format @rulecad/keyboard-layout describes and reads.
import path from 'node:path';
import { host, readJson } from './host.mjs';
import { wsRoot, paths } from './workspace.mjs';
import { plainName } from './names.mjs';

/**
 * The file a layout is kept in: projects/<project>/layouts/<name>.json, or <name>.json in dir; the name must be
 * plain.
 */
export const layoutPath = (project, name, dir) =>
  path.join(dir || path.join(paths.project(project), 'layouts'), `${plainName(name, 'layout name')}.json`); // (a name from a design's file: never ../)
/**
 * Whether the project (or dir) has the layout of that name.
 */
export const hasLayout = (project, name, dir) => host.exists(layoutPath(project, name, dir));
/**
 * A layout file read, in the format @rulecad/keyboard-layout describes.
 */
export function readLayout(project, name, dir) {
  const f = layoutPath(project, name, dir);
  if (!host.exists(f)) throw new Error(`no layout "${name}" (${path.relative(wsRoot(), f)})`);
  return readJson(f);
}

export { keys, width, depth, project } from '@rulecad/keyboard-layout';
