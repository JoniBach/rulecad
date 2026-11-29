---
title: the model page sets a content policy, and its fallback message is for any visitor
bump: patch
---
### Fixed

- The page now sets a content policy (a `Content-Security-Policy` in `index.html`): it loads only its own files, pictures it makes itself (`blob:` and `data:`), workers from its own files, and a short link's Gist from `api.github.com` and `gist.githubusercontent.com`; it runs no script or style written into the page, loads no plug-ins and sends no forms. A slip in showing a link's text could otherwise run whatever the link held; now there is a second line of defence. To keep to it, the page's styles moved from `index.html` into `site/view.css`, and its fallback error handler into `site/boot.js`.
- When the page's script fails to load, it said "send this line to Claude", which meant nothing to a visitor. It now says "Reload the page; if it still fails, the link may be damaged."
- A link whose fab file is not a board's zip is refused with a plain message, and no "Download for JLCPCB" button is shown (the check is in `@rulecad/model-link`).
- Upgrading: if you host `site/` yourself, copy the two new files, `view.css` and `boot.js`, with the rest, and serve `.css` files as `text/css`, as web hosts do. No printed size changes.
