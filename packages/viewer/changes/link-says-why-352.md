---
title: a link the page cannot show says why, instead of leaving an empty page
bump: patch
---
### Fixed

- A link the page's checks let through but its drawing code could not read (from a newer or older cad, or edited by hand) left the title and buttons over an empty black stage, with nothing to report. The page now shows a message instead: "This page couldn't show the model in this link …", saying the link may come from another version of cad and where to report it, with the error to quote.
- Each part of the build page is made on its own: a part whose data the page can't read says so in its place, and the other parts still show.
- Dropping an STL file too big for a link onto the page still shows and checks the model; the copy-link button is hidden and the findings say why no link could be made.
- Upgrading: nothing to do. No printed size changes.
