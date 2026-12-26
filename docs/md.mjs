// A small Markdown renderer for the packages' READMEs: headings, paragraphs, lists (nested by indent), fenced code,
// tables, block quotes, inline code, bold, italic, links and images. Enough for these READMEs, with no dependency.
// READMEs come from people's pull requests, so every attribute written here is fixed text or a name of a-z, 0-9 and
// hyphens: a link's address, escaped, is the one exception (test/docs-links.test.mjs holds it).
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// The address of a picture as the page's image() gives it: a file the build copied beside the page, named by a slug.
// Any other answer (null, or an address of any other form) leaves the picture as its words.
const IMAGE_SRC = /^img\/[a-z0-9]+(?:-[a-z0-9]+)*\.(?:svg|png|jpe?g|gif|webp)$/;
const pictureAt = (u, image) => {
  const src = image(u);
  return typeof src === 'string' && IMAGE_SRC.test(src) ? src : null;
};
const PICTURE = /!\[([^\]]*)\]\(([^)\s]+)\)/g;

// What a drawing may not hold. An SVG copied onto the site can be opened by its own address, and is then a page of the
// site: anything that could run a script, follow or load an address, or spell one in a way a pattern can't read
// (&#106; is a "j", and an entity declared in a <!DOCTYPE> can stand for anything) is refused.
const NOT_DRAWING = [
  [/<script\b/i, 'a script'],
  [/\son[a-z]+\s*=/i, 'an event handler (on…=)'],
  [
    /<(?:foreignObject|iframe|embed|object|handler|use|a|animate\w*|set)\b/i,
    'an element that can hold or reach a page',
  ],
  [/\bhref\s*=|javascript:|\bdata:/i, 'an address (href, javascript: or data:)'],
  [/url\(\s*['"]?(?!#)/i, 'an address in a style (url() that is not #name)'],
  [/@import/i, 'a style that loads another'],
  [/&#|<!(?!--)/, 'a character reference or a declaration (&#…; or <!DOCTYPE)'],
];

/**
 * The first lines of a command's output, as a page shows it: a last line of "…" only where lines were left out.
 * @param {string} text what the command printed
 * @param {number} most the most lines of it to show
 * @returns {string}
 */
export function firstLines(text, most) {
  const lines = text.split('\n');
  return lines.length > most ? [...lines.slice(0, most), '…'].join('\n') : text;
}

/**
 * Whether an SVG is a drawing and nothing more: what it holds that a drawing on the site may not, in words, or null.
 * @param {string} svg the file's text
 * @returns {string | null}
 */
export function notADrawing(svg) {
  const found = NOT_DRAWING.find(([re]) => re.test(svg));
  return found ? found[1] : null;
}

// A link may go to a web page (http, https), another page here (a relative path) or a heading (#): any other kind
// (javascript:, data:, file:) is shown as its words with no link, as a README is read from people's pull requests
const safeLink = (u) => {
  // (a browser skips control characters before a scheme, so "\u0001javascript:" is javascript: to it)
  if (/[\u0000-\u001f\u007f]/.test(u)) return false;
  const scheme = u.match(/^([a-z][a-z0-9+.-]*):/i);
  return !scheme || /^https?$/i.test(scheme[1]);
};

/**
 * A line of Markdown as HTML: inline code, bold, italic, links and pictures.
 * @param {string} text
 * @param {(url: string) => string} [link] the address a link's href is given
 * @param {(url: string) => string | null} [image] the address of a picture's copy beside the page (img/<slug>.svg),
 *   or null: a picture with no copy, or with an address of any other form, is shown as its words
 * @returns {string}
 */
export function inline(text, link = (u) => u, image = () => null) {
  const code = [],
    pictures = [];
  // (the two placeholders below are made of these characters, so the text itself can't hold them)
  let s = esc(text.replace(/[\u0000\u0001]/g, '')).replace(/`([^`]+)`/g, (_, c) => `\u0000${code.push(c) - 1}\u0000`);
  // A picture before links, as ![words](address) holds [words](address). Its words are its caption, beside it, not an
  // attribute: alt="" says the picture adds nothing the caption doesn't say
  s = s.replace(PICTURE, (_, words, u) => {
    const src = pictureAt(u.replace(/&amp;/g, '&'), image);
    if (!src) return words;
    return `\u0001${pictures.push(`<img src="${src}" alt="">${words ? ` <span class="muted">${words}</span>` : ''}`) - 1}\u0001`;
  });
  s = s
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => {
      const url = u.replace(/&amp;/g, '&');
      // (written back with & and quotes escaped, so that an entity such as &#58; can't spell a scheme in the href)
      return safeLink(url) ? `<a href="${esc(link(url)).replace(/"/g, '&quot;')}">${t}</a>` : t;
    })
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>');
  return s
    .replace(/\u0001(\d+)\u0001/g, (_, i) => pictures[i])
    .replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${code[i]}</code>`);
}

// A heading's anchor, as GitHub makes it (github-slugger): its words in lower case, spaces to hyphens, everything
// else dropped (a link counts as its words, and backticks, stars, quotes and arrows go), so that a #link written in a
// README works on GitHub and here alike. Only a-z, 0-9 and hyphens are kept: a README comes from people's pull
// requests, and its heading is written into an id attribute, so no character in it may end the attribute. (GitHub
// keeps letters outside a-z and underscores too; test/docs-anchors.test.mjs fails on a heading that has one.)
/** @param {string} text a heading as written in Markdown */
export const slug = (text) =>
  text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // (an HTML tag is not text on GitHub, and an entity such as &amp; is a symbol, so both go)
    .replace(/<\/?[a-z][^>]*>|&(#?[a-z0-9]+);/gi, '')
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/ /g, '-');

// Anchors unique within a page, as GitHub numbers repeats ("a", "a-1", "a-2"), never one of the ids the page already
// uses (taken: a demonstration's own elements, whose script would otherwise find a heading in their place). A heading
// of symbols alone, with no slug, is "section".
/**
 * @param {Iterable<string>} [taken] ids the page uses already
 * @returns {(text: string) => string}
 */
export function slugger(taken = []) {
  const seen = new Map([...taken].map((id) => [id, 0]));
  return (text) => {
    const base = slug(text) || 'section';
    let id = base;
    while (seen.has(id)) {
      const n = seen.get(base) + 1;
      seen.set(base, n);
      id = `${base}-${n}`;
    }
    seen.set(id, 0);
    return id;
  };
}

// A contents list of a page's h2 and h3 headings (as written: ## and ###), the h3s in a list inside their h2's item;
// none for a page of fewer than three, where a list is no help. headings is what markdown() collected.
/**
 * @param {{ depth: number, id: string, html: string }[]} headings
 * @param {{ min?: number }} [options]
 */
export function contents(headings, { min = 3 } = {}) {
  const shown = headings.filter((h) => h.depth === 2 || h.depth === 3);
  if (shown.length < min) return '';
  // (a heading's text may hold a link: a link can't sit inside the list's own link, so it is shown as its words)
  const item = (h) => `<a href="#${h.id}">${h.html.replace(/<\/?a\b[^>]*>/g, '')}</a>`;
  let html = '',
    open = false;
  for (const h of shown) {
    // (an h3 before any h2 is an item of the top list)
    if (h.depth === 3) html += `<li>${item(h)}</li>`;
    else {
      if (open) html += '</ul></li>';
      html += `<li>${item(h)}<ul>`;
      open = true;
    }
  }
  if (open) html += '</ul></li>';
  return `<nav class="contents" aria-label="Contents"><p>Contents</p><ul>${html.replace(/<ul><\/ul>/g, '')}</ul></nav>`;
}

// The contents list a README keeps for GitHub and npm (scripts/contents.mjs writes it) sits between these two lines;
// the page has its own, so the block is left off it. Only a contents list is: its title, blank lines and items that
// each link to a heading here. Anything else between the markers (a heading, a paragraph, a code block) would be on
// GitHub and not on the site, and a heading hidden so would number GitHub's anchors differently from the site's.
const CONTENTS = /^<!--\s*contents\s*-->\s*$/,
  CONTENTS_END = /^<!--\s*\/contents\s*-->\s*$/,
  CONTENTS_LINE = /^(\s*|\*\*Contents\*\*\s*|\s*- \[.*\]\(#[a-z0-9-]*\)\s*)$/;

// A code fence's language as an attribute: written only when it is a slug (a-z, 0-9, hyphens), never as escaped text,
// since a README is anyone's to write (```js" onclick="… is no language).
const langAttr = (lang) => (/^[a-z0-9-]+$/i.test(lang) ? ` data-lang="${lang.toLowerCase()}"` : '');

// options: link, to rewrite each link's address; shift, to set every heading that many levels deeper; ids, the ids the
// page uses already (or a slugger() to share between calls); headings, a list to fill with each heading's depth as
// written, its id and its text as HTML (for contents())
/**
 * @param {string} src
 * @param {{ link?: (u: string) => string, image?: (url: string) => string | null, shift?: number, ids?: Iterable<string> | ((text: string) => string),
 *   headings?: { depth: number, level: number, id: string, html: string, text: string }[] }} [options]
 */
export function markdown(src, { link, image = () => null, shift = 0, ids, headings } = {}) {
  const anchor = typeof ids === 'function' ? ids : slugger(ids);
  const lines = src.replace(/\r/g, '').split('\n'),
    out = [];
  let i = 0;
  const para = [];
  const flush = () => {
    const text = para.join(' '),
      // a picture alone in its paragraph is a figure, its words the caption under it
      only = [...text.matchAll(PICTURE)],
      figure = only.length === 1 && only[0][0] === text ? pictureAt(only[0][2], image) : null;
    if (figure)
      out.push(
        `<figure><div class="figure"><img src="${figure}" alt=""></div>${only[0][1] ? `<figcaption class="muted">${inline(only[0][1], link)}</figcaption>` : ''}</figure>`,
      );
    else if (para.length) out.push(`<p>${inline(text, link, image)}</p>`);
    para.length = 0;
  };
  while (i < lines.length) {
    const l = lines[i];
    if (CONTENTS.test(l)) {
      // (only a block that ends, and holds a contents list alone: any other hides nothing)
      let end = i + 1;
      while (end < lines.length && !CONTENTS_END.test(lines[end]) && CONTENTS_LINE.test(lines[end])) end++;
      if (end < lines.length && CONTENTS_END.test(lines[end])) {
        flush();
        i = end + 1;
        continue;
      }
    }
    // a line that is only a comment is for the tools that read the file (a README block's "not run in a browser"), not the page
    if (/^<!--.*-->\s*$/.test(l)) {
      flush();
      i++;
      continue;
    }
    if (/^```/.test(l)) {
      flush();
      const lang = l.slice(3).trim(),
        body = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]); i++) body.push(lines[i]);
      // (the fence's language is written into an attribute only as a slug: ```js" onclick="… is no language)
      out.push(`<pre${langAttr(lang)}><code>${esc(body.join('\n'))}</code></pre>`);
      i++;
      continue;
    }
    const h = l.match(/^(#{1,6})\s+(.*)/);
    if (h) {
      flush();
      const n = Math.min(h[1].length + shift, 6),
        text = h[2].replace(/\s+#+\s*$/, '').trim(),
        id = anchor(text),
        html = inline(text, link, image);
      headings?.push({ depth: h[1].length, level: n, id, html, text });
      // (the id is a-z, 0-9 and hyphens only: see slug())
      out.push(
        `<h${n} id="${id}">${html} <a class="anchor" href="#${id}" aria-label="Link to this section">#</a></h${n}>`,
      );
      i++;
      continue;
    }
    if (/^\|/.test(l)) {
      flush();
      const rows = [];
      for (; i < lines.length && /^\|/.test(lines[i]); i++)
        rows.push(
          lines[i]
            .replace(/^\||\|\s*$/g, '')
            .split(/(?<!\\)\|/)
            // a pipe in a cell is written \| so that it doesn't split the row; on the page it is a pipe, as on GitHub
            .map((c) => c.trim().replace(/\\\|/g, '|')),
        );
      const body = rows.filter((r) => !r.every((c) => /^:?-+:?$/.test(c)));
      out.push(
        `<div class="table"><table><thead><tr>${body[0].map((c) => `<th>${inline(c, link, image)}</th>`).join('')}</tr></thead><tbody>${body
          .slice(1)
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c, link, image)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`,
      );
      continue;
    }
    if (/^>\s?/.test(l)) {
      flush();
      const q = [];
      for (; i < lines.length && /^>\s?/.test(lines[i]); i++) q.push(lines[i].replace(/^>\s?/, ''));
      out.push(`<blockquote>${markdown(q.join('\n'), { link, image, shift, ids: anchor, headings })}</blockquote>`);
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      flush();
      const block = listLines(lines, i);
      i += block.length;
      out.push(list(block, link, image));
      continue;
    }
    if (!l.trim()) {
      flush();
      i++;
      continue;
    }
    para.push(l.trim());
    i++;
  }
  flush();
  return out.join('\n');
}

// A list block: items at the smallest indent; deeper lines belong to the item above (continuations or a nested list)
function list(block, link, image) {
  const indent = (s) => s.match(/^\s*/)[0].length,
    base = Math.min(...block.filter((s) => /^\s*([-*]|\d+\.)\s/.test(s)).map(indent));
  const ordered = /^\s*\d+\./.test(block[0]),
    items = [];
  for (const l of block) {
    if (indent(l) === base && /^\s*([-*]|\d+\.)\s/.test(l)) items.push([l.replace(/^\s*([-*]|\d+\.)\s+/, '')]);
    // (a line before the first item at the list's own indent, a deeper one, starts an item of its own)
    else if (!items.length) items.push([l.replace(/^\s*([-*]|\d+\.)\s+/, '').trim()]);
    else items.at(-1).push(l);
  }
  const tag = ordered ? 'ol' : 'ul';
  return `<${tag}>${items.map((lines) => `<li>${listItem(lines, indent, link, image)}</li>`).join('')}</${tag}>`;
}

// A list item's insides: its words, in paragraphs where blank lines part them, and any list nested in it (the words
// after a nested list, at the item's own indent, are a paragraph of the item again, as GitHub reads them)
function listItem([first, ...rest], indent, link, image) {
  const parts = [],
    words = [first];
  const flush = () => {
    const paragraphs = words
      .map((s) => s.trim())
      .join('\n')
      .split(/\n{2,}/)
      .map((p) => p.trim().replace(/\n/g, ' '))
      .filter(Boolean);
    words.length = 0;
    return paragraphs;
  };
  const paragraphs = [];
  for (let j = 0; j < rest.length;) {
    if (!/^\s*([-*]|\d+\.)\s/.test(rest[j])) {
      words.push(rest[j++]);
      continue;
    }
    // a nested list: its lines, to the first line of words that is not indented under its items
    const at = indent(rest[j]),
      nested = [],
      under = (s) => !s.trim() || indent(s) > at || (indent(s) === at && /^\s*([-*]|\d+\.)\s/.test(s));
    for (; j < rest.length && under(rest[j]); j++) nested.push(rest[j]);
    while (nested.length && !nested.at(-1).trim()) nested.pop();
    paragraphs.push(...flush());
    parts.push(...paragraphs.splice(0).map((p) => ({ p })), { list: nested });
  }
  paragraphs.push(...flush());
  parts.push(...paragraphs.map((p) => ({ p })));
  const loose = parts.filter((x) => x.p).length > 1;
  return parts
    .map((x) =>
      x.list ? list(x.list, link, image) : loose ? `<p>${inline(x.p, link, image)}</p>` : inline(x.p, link, image),
    )
    .join('');
}

// The lines of the list that starts at line i: its items and the lines indented under them. A blank line, and then a
// line indented under the item, is a paragraph of the same item, as GitHub reads it (a code block or a comment there
// is left to the reader of the page, as before)
function listLines(lines, i) {
  const block = [];
  for (; i < lines.length; i++) {
    if (/^\s*([-*]|\d+\.)\s+/.test(lines[i]) || (/^\s+\S/.test(lines[i]) && block.length)) block.push(lines[i]);
    else if (!lines[i].trim() && looseItem(lines, i)) block.push('');
    else break;
  }
  return block;
}

// Whether the blank line at i is inside a list item: the next line with words is indented under it, and is neither a
// fenced block nor a comment (which the reader above takes as its own)
function looseItem(lines, i) {
  let k = i;
  while (k < lines.length && !lines[k].trim()) k++;
  return k < lines.length && /^\s{2,}\S/.test(lines[k]) && !/^\s*(`{3,}|~{3,}|<!--)/.test(lines[k]);
}
