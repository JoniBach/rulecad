---
title: fea refuses bad tolerances, loose loaded pieces, zero cells and oversize layouts
bump: minor
---

### Changed

- `solve()` refuses a `tol` that is not a number above 0 and at most 0.1, and a `maxIter` that is not a whole number
  from 1, by name. At `tol: 1` or `tol: NaN` the iterative solvers used to stop before their first step and hand back
  every node at 0: a part infinitely stiff and free of stress. When a solve runs out of steps, the message now names
  the tolerance as a cause beside the supports.
- `analyse()` throws `fea.unheld` when a load acts on a piece not joined to anything held, naming the load and where
  it acts (the error carries `load` and `at`). A piece is loose when no cell stiffer than a millionth of solid joins it
  to a held node, or when it moved without limit. Before, unless over half the part was loose, it handed back a
  movement of billions of millimetres (or, for a light load on a stiff part, hundreds of metres) with no word. A loose piece carrying no load, such as a disc lying in a mechanism, is
  still solved as before.
- `grid()` refuses a cell side `h` that is not a number above 0, and `analyse()` a `penal` below 1, by name. Before,
  `h: 0` came out as "not held still", `h: -1` as a cell's stiffness below 0, and `penal: -3` made half-full cells
  8 times stiffer than solid ones.
- `nodeGrid()` (and `layout()` with a `grid`) refuses, at once, a grid whose nodes would make over two million
  candidate members within `reach`: they grow with the square of the nodes, and a fine pitch ran out of memory before
  the old cap of 20,000 nodes was reached. The message names the pitch and reach and gives a coarser pitch that fits.
  `nodeGrid(grid, { reach })` takes the reach for this. `groundStructure()` stops at the same two million.

### Added

- `analyse()` returns `adrift`: per load, the share of the part's solid nodes on pieces not joined to anything held,
  or that moved without limit (0 when it is all held).
- The README's mesh table gives 3D its own column (a cantilever too stiff by 36%, 13%, 4.3% and 1.7% at 1, 2, 4 and
  8 cells through), and `analyse`'s documentation describes `thin` and `adrift`.

Upgrading: calls with a tolerance above 0.1, a cell side of 0 or below, a penalty below 1, or a load on a piece floating
free now throw where they returned numbers; give the value the message asks for, or join the piece to the part. A
layout on a very fine grid is refused sooner, with a new message. No printed size moves.
