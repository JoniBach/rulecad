// If the page's script can't run (a stale copy, a blocked request, a fault), say so instead of leaving a black page.
// A file of its own, not inline: the page's content policy runs no inline script.
addEventListener(
  'error',
  (e) => {
    const s = document.getElementById('status'),
      title = document.getElementById('title');
    if (s && !title?.textContent)
      s.textContent = `The page didn't load (${e.message || 'a file failed to load'}). Reload the page; if it still fails, the link may be damaged.`;
  },
  true,
);
