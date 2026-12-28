// If the page's script can't run (a stale copy, a blocked request, a fault), say so instead of leaving a black page,
// or a page drawn by half. The script says when it has finished starting: view.mjs marks the page (data-ready on its
// root element) once it has run to its end and the frame after that is drawn. Any error it reports before then is
// said on the status line, whatever the page shows by then. (Until issue #657 the message was held back once the
// title was set, so a script that failed after setting it left a half-drawn page and no word of what went wrong.)
// What counts: an error nothing caught, a promise's failure nothing took, and a script or a style sheet that did not
// load. A picture that fails (a drawing from the link) is the link's fault, not the page failing to start.
// A file of its own, not inline: the page's content policy runs no inline script.
(() => {
  const failed = (why) => {
    if (document.documentElement.hasAttribute('data-ready')) return; // (the page is up: what fails now, it says itself)
    const s = document.getElementById('status');
    if (s)
      s.textContent = `The page didn't load (${why || 'a file failed to load'}). Reload the page; if it still fails, the link may be damaged.`;
  };
  addEventListener(
    'error',
    (e) => {
      const from = e.target;
      if (from === window || /^(SCRIPT|LINK)$/.test(from?.tagName)) failed(e.message);
    },
    true,
  );
  addEventListener('unhandledrejection', (e) => failed(e.reason?.message ?? String(e.reason ?? '')));
})();
