# Security

rulecad runs other people's design files in a sandbox, and its model page opens links from anyone. If you find a way
round either, or any other way rulecad could harm the person using it, please tell us privately first, so that it can
be put right before others learn how to use it.

## How to report a problem

Use GitHub's private form: [Report a vulnerability](https://github.com/JoniBach/rulecad/security/advisories/new)
(on the repository's **Security** tab). Only you and the maintainers see what you write there.

Please do not open a public issue, pull request or discussion about it, and do not share it elsewhere until a fix is
out or we have agreed with you that it can be told.

Say what you found and how to make it happen: the package and version, your system and Node version, the steps or a
small design, link or file that shows it, and what it lets someone do. A rough report is better than none.

## What happens next

- You get a reply **within 7 days**, saying whether we can make it happen and what we plan to do.
- We keep you told as the fix goes on, and agree with you when the problem can be made public.
- Once a fix is published, the advisory is published with it, crediting you if you would like that.

Fixes go into the newest version of each package on npm. Older versions are not patched: upgrade to get a fix.

## What this covers

- **The design sandbox:** a design run by `cad` that gets past what the sandbox allows it, such as writing or deleting
  files, starting programs, reading files outside its workspace, reaching the network or reading your environment
  (see Sandbox in [How designs run](packages/cad/docs/running-designs.md#sandbox)).
- **What a design may import:** only the files of its own project, JSCAD, and the kit's own packages that use none of
  Node's modules, by the names [the Sandbox section lists](packages/cad/docs/running-designs.md#sandbox). Please
  report a design that imports anything else and is not refused: a package from outside the kit (no setting allows
  one), one of Node's own modules, or a module of the kit that is not on the list. Report as well a package on the
  list that hands a design a file, a program, a thread or the network.
- **The trust list:** a workspace that turns the sandbox off, runs its own code or runs a board design without `cad
  trust` having been run in it, or that gets more than what was trusted (see [Trust, asked once](packages/cad/docs/running-designs.md#trust-asked-once)).
- **Model links and the viewer page:** a model link, or a file dropped on the model page
  ([`@rulecad/viewer`](packages/viewer), and [the hosted page](https://jonibach.github.io/rulecad/)), that runs code
  in the page, reads or sends anything it should not, or makes the page show something other than the model.
- **Live view servers:** the pages `cad` serves while it works (such as `cad optimise --watch`, and the page it
  serves for a few seconds to take a picture, as `cad preview` does), if they can be reached from another machine, or
  used by another web site to read files or run commands.
- **Files cad reads:** a rule file, layout, model link, mesh or other file read as data that makes `cad` or a package
  run code, write outside where it should, or read files it was not asked to. rulecad never runs code from a link, a
  rule file or a layout.
- **Files cad writes:** a `cad` command that writes, replaces or removes anything outside the workspace through a link
  in it. What cad makes and keeps goes only inside the workspace: `exports/` and `.preview/` (prints, kits, sheets,
  pictures, reports), `.cache/` and `.versions/`, and the designs it makes or adds to in `projects/`, `rules/` and
  `models/` (new objects, projects and assemblies, plates, layouts, cloned boards, measured rule sets, the coupons); a
  link in any of them is refused, or for `.cache/` passed over, and nothing is written or removed through it.
- **Kept results:** a workspace whose `.cache/` folder came with it (an archive, a copy, a shared folder, a repository
  with `.cache/` committed) that changes what `cad check`, `build`, `export` or `release` report or write. `cad` reads
  back only what it kept itself, for you, on your machine: each kept file is vouched for with a key of your own kept
  outside every workspace (`~/.config/rulecad/cache-key`, or the file `CAD_CACHE_KEY` names), and one from anywhere else
  is ignored and worked out again (see Speed in the cad README). Someone who has your key file can vouch for files as
  you: keep it as you keep your trust list.
- **Programs cad starts:** a `cad` command that starts a program lying in the workspace, by its name (git, `gh`, the
  file browser) or through the git settings and hooks in the workspace's `.git` folder (see [Programs cad starts](packages/cad/docs/running-designs.md#programs-cad-starts)). The one exception is below.
- **Publishing:** anything that would let someone publish a package under rulecad's name, or change one, without the
  maintainers.

## Out of scope

- **Trusted workspaces run code by design.** A design is a program. Once you have run `cad trust` in a workspace
  (which is what lets its `"sandbox": false`, its own targets and its board designs take effect), set `CAD_TRUST=1`
  yourself, or called `build` with `{ trusted: true }`, its designs run with your rights. That they can then do
  anything you can is not a fault: run only designs you trust. A workspace that gets any of this without `cad trust`
  having been run in it is a fault: please report it.
- **`cad release` runs git as you would.** A release commits, tags and pushes as `git commit`, `git tag` and `git push`
  do by hand, so the repository's own hooks, filters, signing and push settings run. In a workspace that came from
  someone else with its `.git` folder, look at its `.git/config` and `.git/hooks` first, or start its git afresh (move
  `.git` aside, then `git init`). Every other git command `cad` runs starts none of them.
- What the cad reference already says the sandbox does not shut ([Sandbox](packages/cad/docs/running-designs.md#sandbox)), such as the network before Node 25, unless you find a
  way through that it does not describe.
- Faults in Node, JSCAD, a browser or another project rulecad uses: please report those to that project (tell us too
  if rulecad makes one worse).
- A design that prints badly or a figure in a rule set that is wrong: those are ordinary issues, and welcome as such.
