// One name, two designs: an assembly and an object of the same project under one name (projects/home/assemblies/box.json
// beside projects/home/objects/box.json). cad finds a name as an assembly first, so the object was hidden: `cad values
// home/box` said it "doesn't work on an assembly", and a check of home/box checked the assembly (issue #428, where
// EXAMPLES chapter 3 made such a pair in the workspace npm create rulecad makes). So a name that is both is refused,
// naming both files, by every command given it (lib/cad-command.mjs), and cad new and the edits of an assembly (lib/edit.mjs)
// refuse to make or change one.
import path from 'node:path';
import { CadError } from './errors.mjs';
import { host } from './host.mjs';
import { wsRoot, paths } from './workspace.mjs';
import { isPlainName } from './names.mjs';

// The files under a name in a project: { assembly, object } (each a list of paths from the workspace, empty where none)
function filesOf(project, name) {
  const dir = paths.project(project),
    there = (f) => (host.exists(f) ? [path.relative(wsRoot(), f).split(path.sep).join('/')] : []);
  return {
    assembly: there(path.join(dir, 'assemblies', `${name}.json`)),
    object: ['json', 'js'].flatMap((ext) => there(path.join(dir, 'objects', `${name}.${ext}`))),
  };
}

/**
 * The refusal of a design name that is both an assembly and an object of its project, or null where it is one or
 * neither. `ref` is project/name, as the command line gives it: anything after the name (:variant, @version, .variable)
 * is left out, and what is not two plain names (a path to a file) is no clash.
 * @param {string} ref @returns {CadError | null}
 */
export function nameClash(ref) {
  const [project, rest, more] = String(ref ?? '').split('/');
  const name = String(rest ?? '').split(/[:@.]/)[0];
  if (more !== undefined || !isPlainName(project) || !isPlainName(name)) return null;
  const f = filesOf(project, name);
  if (!f.assembly.length || !f.object.length) return null;
  return new CadError(
    'name.clash',
    `${project}/${name} is the name of an assembly (${f.assembly[0]}) and of an object (${f.object.join(' and ')}) in the same project, so cad can't tell which one you mean: rename one of them (an object's files and the "name" in its .json, with the items and "uses" that name it; an assembly's file)`,
    { file: f.assembly[0] },
  );
}

/**
 * The refusal of a new design whose name the project already gives the other kind of design: an assembly where there
 * is an object of that name, or an object where there is an assembly. Null where the name is free of the other kind.
 * @param {string} project @param {string} name @param {'assembly' | 'object'} making what is to be made
 * @returns {CadError | null}
 */
export function newNameClash(project, name, making) {
  if (!isPlainName(project) || !isPlainName(name)) return null;
  const f = filesOf(project, name),
    other = making === 'assembly' ? f.object : f.assembly;
  if (!other.length) return null;
  const at = `projects/${project}`,
    made =
      making === 'assembly'
        ? `an assembly made as ${at}/assemblies/${name}.json would hide it`
        : `an object made as ${at}/objects/${name}.json and ${name}.js would be hidden by it`;
  return new CadError(
    'name.clash',
    `${project}/${name} is already the name of ${making === 'assembly' ? 'an object' : 'an assembly'} (${other.join(' and ')}): ${made}, as cad reads a name as an assembly first. Give the new ${making} another name`,
    { file: other[0] },
  );
}
