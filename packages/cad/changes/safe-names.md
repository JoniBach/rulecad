---
title: names read from a workspace's files can no longer reach outside it
bump: patch
---
### Fixed

- A rule set named in a workspace's own files can no longer make the tool read or write outside the workspace. The first time a design uses one of the kit's rule sets, the tool copies it into the workspace's `rules/` folder, and it joined the name into both paths unchecked: `"printer": "../../../A/B"` in a cloned workspace's `project.json` made `cad check` copy a file from the workspace to a new place two folders above it, often your home folder. Rule-set, project, object, layout, problem and assembly names are now plain names (letters, digits, `-` and `_`, starting with a letter or digit), and one that is not is refused with the file and field it came from, as `projects/p/project.json: the "printer" field "../x" is not a plain name`. The same holds for `printer` in `cad.config.json`, for the rule sets in an object's `"uses"`, and for the names given on the command line.
- In an object's `"uses"`, another object must be named `<project>/<object>`, optionally with `:<variant>` and `@<version>`; a path to a file there is refused. The project and object schemas say the same, so an editor marks such a name as you type it.
- Upgrading: nothing to do for the kit's own rule sets and for names made with `cad new`. A workspace whose rule set, project, object, layout or problem name holds a space, a dot or a slash now stops with a message asking for a plain name: rename the file and the names that point at it. A folder under `projects/` whose name is not plain is no longer listed as a project. No printed size changes.
