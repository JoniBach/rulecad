---
title: links out of the workspace are refused, for designs, rule sets, project files and targets
bump: patch
---
### Fixed

- A symbolic link inside a workspace that leads to a file or folder outside it is no longer followed. A workspace cloned from someone else could hold `rules/x.json`, a design's `.json` or `.js`, or a folder of a project, the whole project or the whole `rules/` folder that is a link to a private file of yours elsewhere, and a design or the tool read it as the workspace's own, so what was read could end up in a model link or an exported file. Before a design runs in the sandbox, its project and the workspace's `rules/` are looked through once a run; every JSON file of the workspace that rulecad reads (rule sets, projects, designs, assemblies, layouts; `cad rules draw` and `cad rules check`, and the lists of bought parts and plastics, too, which leave such a set out) is read only where it really is inside the workspace; and a target named in cad.config.json is checked by its real path, after `cad trust` too. Each refusal has the code `workspace.outside` and names the link.
- Upgrading: a workspace that links a rule set or a project's file in from elsewhere now stops with `workspace.outside`, `CAD_TRUST=1` or not: copy the file into the workspace, or put it in a package and install it (links in `node_modules` are left alone). A link that stays inside the workspace works as before. No printed size changes.
