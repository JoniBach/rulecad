# Code in @rulecad/pcb that follows someone else's

Most of `@rulecad/pcb` is rulecad's own work, under the MIT licence in [LICENSE](LICENSE). Two parts are not.

## `fixedTraces` in route-input.mjs

`fixedTraces`, in `route-input.mjs`, turns the tracks already drawn on a board into obstacles the autorouter keeps clear
of: each piece of track a box a track wide, each via a square. It follows the function `withFixedTraces` in tscircuit's
core (https://github.com/tscircuit/core), so that a board is routed around its drawn tracks in the same way there. That
code is under the MIT licence, whose notice follows. It asks only that the notice goes with any copy.

```
MIT License

Copyright (c) 2024 tscircuit Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## The Gerber and drill writer in vendor/

`vendor/circuit-json-to-gerber/` is tscircuit's Gerber and drill (Excellon) writer, `circuit-json-to-gerber` 0.0.113
(https://github.com/tscircuit/circuit-json-to-gerber), copied unchanged from the package published on npm:
[vendor/README.md](vendor/README.md) says which files, with their hashes. It is under the MIT licence; its notice,
which follows, is also beside it, in [vendor/circuit-json-to-gerber/LICENSE](vendor/circuit-json-to-gerber/LICENSE).

```
MIT License

Copyright (c) 2024 tscircuit Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## The packages pcb installs

pcb uses many of tscircuit's packages, installed from npm with their own licences; but for the writer above, they are
not copied into pcb. One
of them, `@tscircuit/copper-pour-solver`, is published without a licence field or file, though its repository
(https://github.com/tscircuit/copper-pour-solver) is under the MIT licence. The repository's test
`test/notices.test.mjs` lists every installed package's licence that is not one of the usual permissive ones, with the
reason it is accepted.
