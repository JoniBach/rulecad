# gap-mma-licence-evidence: is topopt's MMA a derivative of Svanberg's GPL code?

Progress: all files in scope finished (topopt.mjs:1005-1156, release-packaging F6, git history, Svanberg's MATLAB
1.5 zip, the 2007 notes, GCMMA-MMA-Python, NLopt mma.c, jdumas/mma, TopOpt_in_PETSc MMA.cc). Report complete.

Unit: settle release-packaging.md F6 ("topopt's MMA is a close translation of Svanberg's GPL-licensed MATLAB
mmasub/subsolv, published under MIT") on firm evidence. Reviewed at commit e71ed25 of JoniBach/rulecad.

## Verdict: likely derivative

`mma` and `subsolve` (packages/topopt/topopt.mjs:1009-1142, 134 lines, plus `gauss` 1144-1156) are a translation into
JavaScript of Krister Svanberg's MATLAB `mmasub.m` (Sept 2007/Aug 2008) and `subsolv.m` (Dec 2006). Those files are
GPL-3.0-or-later. rulecad ships the translation under MIT in 12 published versions of @rulecad/topopt (0.2.2 to 0.3.8),
and @rulecad/cad depends on it, with no licence note. Three things settle it. Matching constants would not, because
the published method description has all of them.

1. **The project says so itself.** PR #50, which added the code (commit 3676eb8, 28 Oct 2026), says: "Each step is a
   step of the method of moving asymptotes, a port of Svanberg's 2007 `mmasub` and `subsolv`, exported as `mma`." The
   JSDoc (topopt.mjs:1010) says "as his 2007 mmasub and subsolv", line 1054 says "(Svanberg's subsolv)", and the README
   (line 189) says "after Svanberg's 2007 code". The source was the code, not the paper.
2. **The original is GPL, and this is now confirmed at the source.** www.smoptit.se (Svanberg's company) says: "We
   have decided to make the Matlab code for MMA and GCMMA freely available under the GNU General Public License (GPLv3)."
   The download, GCMMA-MMA-code-1.5.zip, has COPYRIGHT ("Copyright (C) 2006-2009 Krister Svanberg ... GNU General Public
   License ... version 3 ... or (at your option) any later version"), and each .m file has a GPL-3 header.
3. **What it shares goes beyond the method.** The things the 2007 notes (mmagcmma.pdf, bundled in the same zip) give
   are the method: every constant, the parameter names, the starting point, the Newton system, the line search and the
   ε schedule. The JS shares a lot more with the MATLAB code than that:
   - 50 of its 73 identifiers (68%) are also in mmasub.m + subsolv.m. The independent MIT NLopt mma.c shares 2 of 73
     (3%), and jdumas's MIT C++ (from Aage's line of code) shares 18 (25%).
   - Of the shared names, 14 never appear in the notes. They are the MATLAB author's own working names: `zzz`, `steg`
     (Swedish for "step"), `resinew`, `diaglamyi`, `GG`, `gvec`, `plam`, `qlam`, `delx`, `dely`, `delz`, `dellam`,
     `diagx`, `diagy`.
   - Code-level choices the notes do not make are copied too:
     - the `pq = 0.001*(pp+qq) + raa0/span` way of writing p and q (the notes write 1.001·(∂f)⁺ + 0.001·(∂f)⁻ + 10⁻⁵/span);
     - the `-1.01*dx/x` step-ratio form;
     - `resinew = 2*residunorm` to start the line search;
     - the caps of 200 Newton steps and 50 halvings;
     - the (λ, z) reduced system of subsolv's `m < n` branch, with the same order of operations: plam, qlam, gvec, GG,
       delx, dely, delz, dellam, diagx, diagy, diaglamyi, then blam, Alam, solve, dx, dy, dxsi, deta, dmu, dzet, ds.

In most legal systems, translating a program into another language counts as an adaptation of it. Here the structure,
sequence, names and idioms all follow the original, and the authors call it a port. So "likely derivative" is the honest
answer. Two things weaken that, and the owner should know them:
- the algorithmic content is published and free to use;
- the expression left once that is filtered out is thin: about 130 lines, much of it forced by the maths.

Only a lawyer can make it certain. For a project whose stated aim is permissive public work, this risk is not worth
keeping.

## Strengths

- **The port is excellent numerically.** On Svanberg's own toy problem (mmatoyinit/mmatoymain: min Σx², two balls of
  radius 3, start (4,3,2)), rulecad's iterates match the MATLAB reference output (mmatoyresults.txt) to all four printed
  decimals at every one of iterations 1 to 5. Reproduced: `node scratch/gap-mma-licence-evidence/toy.mjs` →
  `1 2.3903 1.8057 0.9929 | 9.9599 -2.1517 0.2152 ... 5 2.0176 1.7798 1.2378 | 8.7702`, the same as the MATLAB file
  line for line.
- **The source is named openly.** JSDoc, an inline comment, the README and the PR body all name the source. Nothing
  was hidden. Only the licence note is missing.
- **It is well isolated and easy to replace.** One exported function, 148 lines with `gauss`, called from 4 places
  (topopt.mjs:1194-1197: stress-limited "lightest", robust "worst" mechanism with m = 4, mechanism with m = 1, vent with
  m = 2). The plain stiffest-layout path uses OC and never touches MMA. 10 of topopt's 55 tests exercise MMA modes and
  can referee a rewrite.
- **The shipped top88/top3d-style core is independent.** It uses none of top88's identifiers (nodenrs, edofMat, iK,
  jK, sK, Hs, xPhys, l1, l2, lmid, KE: 0 occurrences each in topopt.mjs). It is checked against the ports in
  reference/ by output, not by copied code.
- **An earlier licence fix holds.** Every tarball has its LICENSE (release-packaging F11).

## Findings

### G1 (high, read + reproduced) topopt's `mma`/`subsolve` is a translation of Svanberg's GPL-3.0 MATLAB code, shipped as MIT

- **Where:**
  - packages/topopt/topopt.mjs:1009-1142;
  - packages/topopt/package.json:17 (`"license": "MIT"`);
  - packages/topopt/LICENSE (MIT, "Copyright (c) 2026 JoniBach and contributors");
  - README.md:189.
- **Evidence:** see the Verdict above. Repro:
  - `curl -sL https://www.smoptit.se/ | sed 's/<[^>]*>/ /g'` → the GPLv3 statement.
  - `curl -sLO https://www.smoptit.se/GCMMA-MMA-code-1.5.zip`, then unzip → COPYRIGHT and the GPL-3 headers in
    mmasub.m and subsolv.m.
  - `node /tmp/rulecad-review/scratch/gap-mma-licence-evidence/scripts/ids.mjs topopt.mjs:1009:1142 svanberg.m
    nlopt_mma.c jdumas_MMASolver.cpp` → 50/73, 2/73 and 18/73 shared identifiers.
  - `gh pr view 50 --repo JoniBach/rulecad --json body` → "a port of Svanberg's 2007 `mmasub` and `subsolv`".
- **Published exposure:** the 12 versions of @rulecad/topopt from 0.2.2 to 0.3.8 have it
  (`npm view @rulecad/topopt versions`; `npm pack @rulecad/topopt@0.2.2` → topopt.mjs contains asyincr and subsolve,
  license MIT). Every @rulecad/cad since 0.7.3 depends on it.
- **Statement-by-statement map (JS line → MATLAB):**
  - 1026 constants → mmasub.m lines 4-10: `raa0 = 0.00001; move = 0.5; albefa = 0.1; asyinit = 0.5; asyincr = 1.2;
    asydecr = 0.7`;
  - 1031 → `low = xval - asyinit*(xmax-xmin)`;
  - 1033 `zzz` → `zzz = (xval-xold1).*(xold1-xold2); factor(find(zzz>0)) = asyincr`;
  - 1034-1035 → the lowmin/lowmax/uppmin/uppmax clamps (asymin 0.01, asymax 10);
  - 1037-1038 → `zzz1/zzz2/alfa/beta`;
  - 1039-1041 → `xmamieps`, `pq0 = 0.001*(p0+q0) + raa0*xmamiinv`, `p0 = p0.*ux2`;
  - 1045/1048 → `b = P*uxinv + Q*xlinv - fval`;
  - 1049 → the caller's `xold2 = xold1; xold1 = xval` (mmatoymain.m);
  - 1056-1059 → subsolv's start (`x = 0.5*(alfa+beta)`, `xsi = max(een./(x-alfa), een)`, `mu = max(eem, 0.5*c)`);
  - 1080/1082 → `while epsi > epsimin` / `while residumax > 0.9*epsi & ittt < 200`;
  - 1084-1100 → the plam ... diaglamyi block;
  - 1102-1110 → the `if m < n` branch: blam, Alam, `AA = [Alam a; a' -zet/z]`;
  - 1112-1123 → dx, dy, dxsi, deta, dmu, ds, dzet;
  - 1125-1129 → `stepxx = -1.01*dxx./xx`, `stepalfa`, `stepbeta`, `steg = 1/stminv`;
  - 1129-1136 → `resinew = 2*residunorm; while resinew > residunorm & itto < 50 ... steg = steg/2`.
- **What differs (the JS author's own work):**
  - loops instead of MATLAB vectors;
  - a `residual` closure instead of three copies of the residual block;
  - its own `gauss` instead of `\`;
  - the `m ≥ n` branch dropped;
  - a per-step `stepMove`;
  - `a0/a/c/d` fixed inside instead of passed in.
- **Impact:**
  - A company or another open project that takes @rulecad/topopt or @rulecad/cad under MIT may be redistributing
    GPL-3 derived code without knowing.
  - The planned browser IDE would bundle it.
  - It contradicts the owner's own principle of permissive public work, and the claim "MIT" in any advertisement.
- **Recommendation:** replace it before advertising (remedy B below is the cheapest sound option). Until then, add a
  "Third-party code" note to topopt's README and LICENSE: the MMA routines are adapted from GCMMA-MMA-code (Svanberg,
  GPL-3.0). Then `npm deprecate` 0.2.2 to 0.3.8 with a message pointing to the fixed version.
- **Effort:** S to M. **Confidence:** read, with the numbers reproduced.

### G2 (medium, read) The obvious MIT "drop-ins" are not clean either

- **jdumas/mma** is MIT on GitHub (`gh api repos/jdumas/mma/license` → MIT). But its README says "based on an original
  code by Niels Aage", and Aage's MMA.cc in topopt/TopOpt_in_PETSc carries "GNU Lesser General Public License ... version
  2.1". Swapping it in replaces a GPL question with an LGPL one.
- **nlopt-js** is MIT on npm (0.1.1, 912 KB unpacked). But NLopt's own COPYING says the compiled library "is governed
  by the terms of the LGPL" unless built without the luksan code. nlopt-js would also break the "small packages depend
  on nothing" rule, and its MMA is a driver that calls your function. The augmented-Lagrangian loop at
  topopt.mjs:1232-1273 needs a stepper.
- **NLopt's src/algs/mma/mma.c** file is MIT ("Copyright (c) 2007-2014 Massachusetts Institute of Technology") and
  truly independent: written from Svanberg's 2002 SIAM paper, it uses σ/ρ, a dual solved by an inner optimiser, and
  NaN-inactive constraints; 2 of 73 identifiers in common. It is a different algorithm (CCSA), though: results would
  not match the pinned MMA test values, and the stress tests would need re-tuning.
- **Impact:** a hasty fix could make things worse while looking settled.
- **Recommendation:** if porting, port only NLopt's mma.c (keep its MIT notice). Better, write the dual subsolver
  fresh (G1's remedy B).
- **Effort:** S. **Confidence:** read.

### G3 (medium, read) topopt/reference/top88.py is a line-by-line port of top88.m, whose header reserves all rights, in the MIT repository with no note

- **Where:** packages/topopt/reference/top88.py:1 ("A line-by-line port of Andreassen et al. (2011) top88.m"), and
  test.mjs:6.
- **Evidence:** the DTU download of top88.m (topopt.mek.dtu.dk) ends with "The code is intended for educational
  purposes ... Disclaimer: The authors reserves all rights but do not guaranty that the code is free from errors."
  top88.py is not in the npm tarball (`npm pack --dry-run` → CHANGELOG.md LICENSE README.md package.json topopt.d.mts
  topopt.mjs). It is in the public GitHub repository, whose root licence is MIT.
- **top3d.py** ("A port of Liu and Tovar (2014)'s top3d.m"): the original's terms were not checked (top3d.app gave no
  licence text). Suspected to be similar.
- **Impact:** low legal exposure, since it is a test fixture, it is educational code, and the practice is common. But
  it is a second unmarked port in an MIT tree.
- **Recommendation:** add a header to each reference port stating the original, its terms, and "not covered by this
  repository's MIT licence"; or regenerate the reference numbers and keep the ports out of the tree.
- **Effort:** S. **Confidence:** read.

### G4 (low, read) Third-party provenance has no home and no check

- No NOTICE or THIRD-PARTY file anywhere in the repository. Ported code is credited only in comments: topopt's MMA,
  pcb/circuit.mjs:969 ("Ported from tscircuit core's withFixedTraces (MIT licence"; its MIT notice is not reproduced,
  release-packaging F11), and the reference ports.
- Dependency licence scanners will not catch ported code.
- `git grep -i "port of|ported from|translated from"` over packages finds these 4 cases and no others. So the problem
  is small today, but there is no rule to keep it that way as more libraries are added.
- **Recommendation:**
  - a short rule in CONTRIBUTING/AGENTS.md: "code translated from another program carries that program's licence;
    write from papers, record the source in the file header";
  - a THIRD-PARTY.md per package that has any;
  - a test that greps for "port"/"ported" and requires an entry.
- **Effort:** S. **Confidence:** read.

### G5 (low, read) The earlier finding leaned on its weakest evidence

- release-packaging F6 cited raa0, albefa, asyinit 0.5, asyincr 1.2, asydecr 0.7, c = 1000, d = 1 and the `0.001` term
  as the proof. All of these are in Svanberg's published 2007 notes. The extracted text says "The number 0.5 in (3.11)
  is the default value of the parameter asyinit . The number 0.7 in (3.13) is the default value of the parameter
  asydecr . The number 1.2 ... asyincr"; it says the same of albefa and move, gives c_i = 1000, d_i = 1, a_0 = 1, and the
  0.01/10 asymptote bounds. The notes also give subsolv's starting point (x = (α+β)/2, ξ = max{1, 1/(x−α)},
  μ = max{1, c/2}), the 0.9ε/0.1ε schedule, the 0.01 fraction-to-boundary and the halving line search.
- A clean reimplementation from the notes would therefore share every constant and most parameter names. What settles
  the question is G1's evidence: the PR's own words, the 14 code-only names, and the code idioms.
- **Recommendation:** cite this evidence, not the constants, when the finding is acted on or discussed with Svanberg.
- **Effort:** S. **Confidence:** read.

## Remedies and what each costs (measured where possible)

**A. Relicense topopt (or an `mma` sub-package) as GPL-3.0-or-later.**
- Cost: an hour of editing, but large knock-on costs:
  - @rulecad/cad depends on topopt, so every cad user is taking GPL code;
  - the browser IDE bundle would become GPL;
  - it contradicts the owner's "permissive, accessible" principle.
- A narrower variant: move MMA into an optional GPL package that topopt loads only for the stress, mechanism and vent
  modes. That keeps the core MIT, but those 4 headline modes would be GPL.
- Not recommended.

**B. Write a fresh MMA from the 1987 paper and the 2007 notes, using the dual method for the subproblem** (the 1987
paper's approach; topopt's m is 0 to 4 against thousands of cells).
- Structurally it has nothing in common with subsolv's primal-dual loop:
  - a closed-form x_j(λ) = (L√P + U√Q)/(√P + √Q), clamped to [α, β];
  - y_i = max(0, (λ_i − c_i)/d_i);
  - a small projected Newton ascent over λ ≥ 0.
- Measured: a 45-line sketch written for this review from the method, not the code
  (scratch/gap-mma-licence-evidence/dualmma.mjs, compared by compare.mjs):
  - on Svanberg's toy problem it gives the same iterates as rulecad and the MATLAB table to 4 decimals at iterations 1
    to 5 and at 30 (2.0175 1.7800 1.2375);
  - on a 20,000-variable, 2-constraint problem (big.mjs, 40 steps) it ran in 3.3 s against rulecad's 8.5 s, satisfied
    both constraints to 1e-14, and reached f0 0.122963 against 0.123422.
- Cost: S to M, about a day for the owner's agent:
  - write it;
  - keep `mma`'s signature and `stepMove`;
  - run the 10 MMA-dependent tests and the L-bracket and inverter references, and re-pin any value that moves within
    tolerance.
- Credibility caveat: the agent that writes it should work from the papers with the old file out of context; this
  reviewer had read the MATLAB. Record the sources and the method in the header. The different structure is the
  visible evidence of independence.
- Recommended.

**C. Port NLopt's MIT mma.c (CCSA, 2002 paper).**
- Licence: clean; keep MIT's copyright notice in a THIRD-PARTY note.
- Cost: M:
  - about 460 lines of C to adapt into a stepper;
  - an inner dual optimiser to supply;
  - a different algorithm, so the stress, mechanism and vent results and their tests would need re-tuning.
- Workable, but more work than B for no gain.

**D. Ask Svanberg (mmainfo@smoptit.se, per the README: "License questions ... handled via ... Svanberg matematisk
optimering och IT AB") for permission to use the translation under MIT.**
- Cost: an email. The outcome is uncertain and it is a commercial company. Worth doing as a courtesy whatever is chosen,
  since his README asks users to say what they use it for.

**In every case:**
- add a line to topopt's CHANGELOG;
- `npm deprecate @rulecad/topopt@">=0.2.2 <next"` with a pointer;
- note the change in cad's next release.

Git history and the 12 old tarballs stay as they are, and that is acceptable once they are deprecated and marked.

## References checked

- Svanberg, GCMMA-MMA-code-1.5.zip from www.smoptit.se, downloaded 27 Nov 2026: mmasub.m (169 lines), subsolv.m (231),
  COPYRIGHT, COPYING (GPL-3), README, mmatoyresults.txt, mmagcmma.pdf. Text extracted with a small zlib script:
  scripts/pdftext.mjs.
- Svanberg (2007), "MMA and GCMMA - two methods for nonlinear optimization" (the notes): sections 3 (approximations,
  parameters), 5.3 to 5.5 (Newton direction, line search, the complete primal-dual algorithm), 6 (the toy example).
- arjendeetman/GCMMA-MMA-Python src/mmapy/mma.py (GPL-3.0-or-later; its README: "The original MATLAB code was taken
  from http://www.smoptit.se/ under the GNU General Public License").
- stevengj/nlopt src/algs/mma/mma.c and README (MIT; "as described in Svanberg ... SIAM J. Optim. 12 (2) 2002"), and
  COPYING (the combined library is LGPL by default).
- jdumas/mma src/mma/MMASolver.cpp (MIT), its README (based on Aage's code); topopt/TopOpt_in_PETSc MMA.cc (LGPL-2.1).
- top88.m from DTU (header terms).
- Git: `git log -S asyincr`, `-S subsolve`, `-S xold2` → 3676eb8 (PR #50) and 4eb297f; `git log -L1009,1056` → 3676eb8
  and 7b78e24 (the second only moved the lines).

## Coverage

- **Read fully:**
  - topopt.mjs:1005-1160;
  - mmasub.m and subsolv.m (constants, structure, the lines cited);
  - mma.py mmasub and subsolv;
  - NLopt mma.c (lines 1-300) and its README and COPYING;
  - jdumas MMASolver.cpp (header and constants);
  - the PR #50 body;
  - release-packaging F6, F11 and its verify note;
  - topopt.md's MMA notes;
  - topopt test.mjs:236-250.
- **Skimmed:** the 2007 notes (searched by section and constant, not read end to end); NLopt mma.c after line 300;
  topopt README credits; reference/top88.py and top3d.py headers.
- **Not covered:**
  - top3d.m's original terms (not obtainable);
  - a legal opinion;
  - whether the 10 MMA-dependent topopt tests pass with the dual sketch (not wired in, since tracked files are
    read-only);
  - GCMMA (not used by rulecad).
- **Experiments:** about 30 commands and scripts: fetches, identifier counts, the toy run, the dual sketch, the
  20,000-variable timing.

REPORT COMPLETE
