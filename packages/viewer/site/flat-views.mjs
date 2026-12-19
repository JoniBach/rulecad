import { $, DRAWER } from './common.mjs';

// ---------- 2D views ----------
// A board's copper and its schematic, and a frame's cut-and-drill sheets (Beams: A, B ..), come in the link as SVG
// drawings ([[name, svg]]). They're shown as images (an
// <img> never runs anything inside an SVG), in tabs over the 3D view, with choices inside the Board tab. A link carries
// "Board: both sides" with each element's copper layer marked (data-pcb-layer): a view of each layer is made here (front,
// inner 1, inner 2 ..., back, as many as the board has), by a style inside the drawing hiding the others.
// Drag to pan, wheel or pinch to zoom, double-click to fit.
export function flatViews(model) {
  const list = (model.views || []).filter(
    (v) => Array.isArray(v) && typeof v[0] === 'string' && typeof v[1] === 'string',
  );
  if (!list.length) return;
  const stage = $('stage'),
    tabs = $('tabs'),
    subs = $('subtabs'),
    flat = $('flat'),
    img = flat.querySelector('img');
  const groups = [];
  for (const [name, svg] of list) {
    const [g, sub] = name.split(': ');
    let x = groups.find((y) => y.name === g);
    if (!x) groups.push((x = { name: g, items: [] }));
    x.items.push({ label: sub || g, svg, url: null });
  }
  // One view per copper layer the drawing has: front, the inner layers (a 4-layer board's planes) in order, back. Holes,
  // the outline and anything not on one layer show in every view
  for (const g of groups) {
    const svg = g.items[0].svg;
    if (g.items.length !== 1) continue;
    const found = new Set([...svg.matchAll(/data-pcb-layer="(top|bottom|inner\d+)"/g)].map((m) => m[1]));
    if (!found.has('top') || !found.has('bottom')) continue;
    const inner = [...found]
      .filter((l) => l.startsWith('inner'))
      .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)));
    const copper = ['top', ...inner, 'bottom'];
    const only = (keep) =>
      svg.replace(
        /<svg\b[^>]*>/,
        (open) =>
          `${open}<style>${copper
            .filter((l) => l !== keep)
            .map((l) => `[data-pcb-layer="${l}"]`)
            .join(',')}{display:none}</style>`,
      );
    g.items[0].label = copper.length > 2 ? `all ${copper.length} layers` : 'both sides';
    g.items.push(
      ...copper.map((l) => ({
        label: l === 'top' ? 'front' : l === 'bottom' ? 'back' : `inner ${l.slice(5)}`,
        svg: only(l),
        url: null,
      })),
    );
  }
  const at = { s: 1, x: 0, y: 0 },
    place = () => {
      img.style.transform = `translate(${at.x}px, ${at.y}px) scale(${at.s})`;
    };
  const fit = () => {
    const w = img.naturalWidth || 800,
      h = img.naturalHeight || 600,
      W = flat.clientWidth,
      H = flat.clientHeight;
    at.s = Math.min(W / w, H / h) * 0.94;
    at.x = (W - w * at.s) / 2;
    at.y = (H - h * at.s) / 2;
    place();
  };
  img.onload = fit;
  const button = (text, on, fn) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.classList.toggle('on', on);
    b.onclick = fn;
    return b;
  };
  let current = null;
  const open = (g, item) => {
    current = { g, item };
    stage.classList.toggle('flat', !!g);
    tabs.replaceChildren(
      button('3D', !g, () => open(null)),
      ...groups.map((x) => button(x.name, x === g, () => open(x, x.items[0]))),
    );
    views.classList.remove('open');
    pick.setAttribute('aria-expanded', 'false');
    pick.textContent = `${g ? g.name : '3D'} ▾`;
    subs.replaceChildren(
      ...(g && g.items.length > 1 ? g.items.map((i) => button(i.label, i === item, () => open(g, i))) : []),
    );
    subs.hidden = !(g && g.items.length > 1);
    flat.hidden = !g;
    $('jump').hidden = true;
    if (g) {
      item.url ||= URL.createObjectURL(new Blob([item.svg], { type: 'image/svg+xml' }));
      if (img.src !== item.url) img.src = item.url;
      else fit();
    }
  };
  // Pan and zoom: one pointer pans, two pinch; the wheel zooms about the pointer
  const pts = new Map();
  let pinch = null;
  const zoom = (k, cx, cy) => {
    const r = flat.getBoundingClientRect(),
      px = cx - r.left,
      py = cy - r.top;
    at.x = px - (px - at.x) * k;
    at.y = py - (py - at.y) * k;
    at.s *= k;
    place();
  };
  flat.addEventListener('pointerdown', (e) => {
    flat.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch = null;
  });
  flat.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    if (pts.size === 1) {
      at.x += e.clientX - p.x;
      at.y += e.clientY - p.y;
      place();
    } else if (pts.size === 2) {
      const [a, b] = [...pts.values()],
        other = a === p ? b : a,
        d = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (pinch) zoom(d / pinch, (e.clientX + other.x) / 2, (e.clientY + other.y) / 2);
      pinch = d;
    }
    p.x = e.clientX;
    p.y = e.clientY;
  });
  for (const end of ['pointerup', 'pointercancel'])
    flat.addEventListener(end, (e) => {
      pts.delete(e.pointerId);
      pinch = null;
    });
  flat.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    },
    { passive: false },
  );
  flat.addEventListener('dblclick', fit);
  new ResizeObserver(() => {
    if (current?.g) fit();
  }).observe(flat);
  // From the 3D model: pick the board (or its copper) and a button opens its flat view; pick a beam (labelled by its
  // mark: "mark A: ...") and a button opens its cut-and-drill sheet, a view of the Beams tab
  const board = groups.find((g) => /board/i.test(g.name)),
    beams = groups.find((g) => g.name === 'Beams'),
    jump = $('jump');
  let to = null;
  if (board || beams) {
    jump.onclick = () => {
      if (to) open(to.g, to.item);
    };
    addEventListener('cad:select', (e) => {
      const d = e.detail,
        mark = d && /^mark (\w+):/.exec(d.label ?? '')?.[1],
        sheet = mark && beams?.items.find((i) => i.label === mark);
      to = sheet
        ? { g: beams, item: sheet }
        : board && d && /pcb|copper/i.test(`${d.name} ${d.label}`)
          ? { g: board, item: board.items[0] }
          : null;
      jump.textContent = sheet ? `Sheet ${mark} ›` : 'Board view ›';
      jump.title = sheet ? `Mark ${mark}'s cut-and-drill sheet, to scale` : 'Show this board flat, from above';
      jump.hidden = !to || !!current?.g;
    });
  }
  // A phone, or more views than sit in a row: the picker button stands for the tabs
  const views = tabs.parentElement,
    pick = $('pick'),
    narrow = matchMedia(DRAWER);
  pick.onclick = () => pick.setAttribute('aria-expanded', String(views.classList.toggle('open')));
  const compact = () => {
    const on = narrow.matches || groups.length > 3;
    views.classList.toggle('compact', on);
    pick.hidden = !on;
  };
  const shut = () => {
    views.classList.remove('open');
    pick.setAttribute('aria-expanded', 'false');
  };
  addEventListener('pointerdown', (e) => {
    if (!views.contains(e.target)) shut();
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') shut();
  });
  narrow.addEventListener('change', compact);
  compact();
  tabs.hidden = false;
  open(null);
}
