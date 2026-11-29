---
title: the copies of the published MATLAB codes leave the repository
bump: patch
---
### Changed

- `reference/top88.py` and `reference/top3d.py`, Python copies of Andreassen and others' top88.m and Liu and Tovar's top3d.m that the tests' reference numbers were worked out with, are gone from the repository: top88.m's authors reserve all rights to it, and top3d.m's terms were not checked. They were never in the npm package, so nothing you install changes. The tests keep the same numbers, and their comments and the README now cite the original codes and papers and say the numbers were worked out with copies kept outside the repository. To work them out again, run the original MATLAB codes, which each paper prints in full. The two files remain in the repository's git history; nothing a design builds, and no printed size, changes.
