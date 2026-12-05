---
title: The pages cad serves to take a picture answer only to this computer, as the live views do
bump: patch
---
### Fixed

- To make a picture (`cad preview`, and the drawings `cad measure`, `cad match` and others make as PNG), cad serves a
  page from a small web server on this computer for the few seconds Chrome takes to open it. That server answered
  whatever name a request gave it, so a web page open in your browser could in principle have read the part while its
  picture was taken, by pointing a name of its own at this computer (the same fault the live views had). Both picture
  servers now answer only to this computer's own names and addresses (`127.0.0.1`, `localhost`), refuse another site's
  page that posts to them, and may not be shown in another page's frame. A request by any other name is told so
  (status 421) and gets none of the part.
- A request to the part's picture server for an address that cannot be read (`//`) ended the command with Node's own
  `TypeError: Invalid URL`, so a page that reached the server could stop a picture being made. It is answered "not
  found" now.
- Once a picture was made, the command waited for every connection still open on that server, and one that had asked
  nothing (a web page can open one without asking for anything, under any name) or had stopped half-way through
  asking was never closed. The command could print its picture and then not end, for as long as the other side kept
  the connection. Every connection is now closed when the picture is made, as the live views do when they stop.

For someone upgrading: nothing to change. Pictures come out as before, and no printed size moves.
