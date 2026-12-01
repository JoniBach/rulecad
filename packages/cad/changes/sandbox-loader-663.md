---
title: a design can no longer reach Node's own modules through the CommonJS loader (security)
bump: patch
---

### Fixed

- Security: a CommonJS file in a design's project (a `.cjs` file, or a `.js` file Node reads as CommonJS) could load
  Node's own modules past the sandbox's import hook, through `module.constructor._load` or `require.cache`, on every
  Node: it could read every file of the workspace and, before Node 25, send what it read over the network. A design
  added to your workspace from elsewhere could have read your other designs and sent them away when you ran
  `cad check`. Now:
  - No CommonJS file of a design's project is loaded in the sandbox, on any Node. Such a design stops with `designs
    can't load …: it is a CommonJS file (require and module.exports), and a design's files are ES modules (import and
    export)`. A copy of an allowed package kept in the project's own `node_modules` is held the same way.
  - The sandbox's runner shuts the CommonJS loader to Node's own modules before the design loads: a request from a
    file of the design's project, or from code with no file (`eval`, `new Function`, a callback queued onto the
    loader), is refused whatever parent module it names; the tool's own packages still load what they need.
    `module.register` and `module.registerHooks` are taken away, so no import hook can be added past the sandbox's.
  - Node's own modules that reach the network, other programs or workers (`net`, `http`, `https`, `http2`, `tls`,
    `dns`, `dgram`, `tty`, `child_process`, `worker_threads`, `vm`, `inspector` and the rest outside a short list of
    quiet ones such as `fs`, `path`, `url` and `crypto`) are now refused to every caller in the sandbox, the tool's own
    code included, by the import hook and by the CommonJS loader: a design can take the CommonJS loader from an
    allowed package's own CommonJS code, hand it to a package's function as a callback or compile code under a tool
    file's name, and could then load any of them. What it can still load that way reads only what the permission model
    lets the sandbox read. The hook and the loader's lock also no longer read with `String.prototype.startsWith` and
    the like, which a design can change for everyone where the hook runs in its own thread (Node 22.15 on): changing
    them let a design import `node:net` past the hook.
  - `process.loadEnvFile`, `process.execve`, `process.kill` and `process.openStdin` are taken away too.
  - The design's `process.stdout`, `process.stderr`, `process.stdin` and `console` are plain streams: before Node 25
    the real ones are sockets, whose class could connect anywhere. The runner reads its request and writes its reply
    by file descriptor. What a design prints still comes out as before.
- The sandbox may now read, of the workspace, only the design's own project, the workspace's `package.json` and the
  design's own cache folders: another project's files are out of its reach under Node's permission model too.
- Before Node 25 a plain design, with no CommonJS anywhere, could reach the network through Node's own web client:
  touching `Headers`, `FormData`, `WebSocket` and the like loads it, and it leaves an agent on `globalThis` that
  connects anywhere. The runner now holds that agent's place before the design loads, with one that refuses, and
  takes those classes away.
- Node's permission model follows a link wherever it leads, so a link in a design's project could hand it a file of
  another project or of yours elsewhere (one in the project's `node_modules` was not even looked at). Now a link
  anywhere in the project that leads anywhere the sandbox does not read stops the design before it runs, with
  `workspace.outside` and the link's name; a cache folder that holds a link is not read (each kept stage is made
  afresh), and the workspace's `package.json` is not read where it is a link.
- Before Node 25, cad's note once a run now reads `designs are kept off the network on Node 24 by rulecad alone, not
  by Node itself: use Node 25 or above for designs you did not write`: no way round the tests know of reaches the
  network, but Node's permission model covers it only from Node 25.
- The README's Sandbox table says the new truth for each Node, and `test/sandbox-loader.test.mjs` tries each way
  round on the Node it runs on.

Upgrading: a design whose project holds a CommonJS helper file must rewrite it with `import` and `export` (a `.mjs`
file, or a `.js` file in a workspace whose `package.json` says `"type": "module"`, as every workspace `npm create
rulecad` makes does). Nothing else changes; no printed size moves.
