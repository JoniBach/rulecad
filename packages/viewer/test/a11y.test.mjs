// The model page by keyboard and screen reader, and its text readable (issue #540). Two checks that need no browser:
// - every text colour in site/view.css, on the ground it is drawn on, is at least 4.5 to 1 (WCAG's level for text of
//   the page's 12 to 15 px), and the muted ink the model is drawn in (scene.mjs's INK) is the same as the page's;
// - the parts list, built in a small stand-in for the browser's document (no new dependency), gives every row a button
//   with the part's name, and every show toggle and download tick a name and its state, and keeps the keyboard's place
//   when a toggle redraws the list.
// The real page, in headless Chrome, is walked with Tab in test/viewer.browser.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

// Node has no `document`: the one read below is this file's stand-in, set on globalThis before the parts list is
// built. The lint (no-undef) is told so here, as test files are given Node's names, not a browser's.
/* global document -- this file's stand-in for the browser's, set on globalThis below */

const SITE = new URL('../site/', import.meta.url);

// ---------- colours ----------

// WCAG 2's contrast of two colours, #rgb or #rrggbb
const luminance = (hex) => {
  const h = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, (c) => c + c).slice(1) : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// Every rule of view.css that colours text: its selector, its text colour and the ground under it (its own background
// where it sets one, else the page's)
function textColours(css) {
  const vars = Object.fromEntries([...css.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{3,6})\b/gi)].map((m) => [m[1], m[2]]));
  const value = (v) => {
    const s = v.trim().replace(/\s*!important$/, '');
    const named = /^var\((--[\w-]+)\)$/.exec(s);
    return named ? vars[named[1]] : /^#[0-9a-f]{3,6}$/i.test(s) ? s : null;
  };
  const ground = vars['--ground'];
  const pairs = [];
  for (const [, selector, body] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const color = /(?:^|;)\s*color:\s*([^;]+)/.exec(body),
      back = /(?:^|;)\s*background(?:-color)?:\s*([^;]+)/.exec(body);
    if (!color) continue;
    const fg = value(color[1]),
      bg = (back && value(back[1])) || ground;
    if (fg) pairs.push({ selector: selector.trim(), fg, bg });
  }
  return { vars, pairs };
}

test('every text colour in view.css is at least 4.5 to 1 on its ground', () => {
  const { vars, pairs } = textColours(fs.readFileSync(new URL('view.css', SITE), 'utf8'));
  assert.ok(vars['--ground'] && vars['--ink-3'], 'view.css sets --ground and --ink-3');
  assert.ok(pairs.length > 20, `found the text colours (${pairs.length})`);
  assert.ok(
    pairs.some((p) => p.fg === vars['--ink-3']),
    'the muted ink colours text',
  );
  const low = pairs
    .map((p) => ({ ...p, ratio: contrast(p.fg, p.bg) }))
    .filter((p) => p.ratio < 4.5)
    .map((p) => `${p.selector}: ${p.fg} on ${p.bg} is ${p.ratio.toFixed(2)} to 1`);
  assert.deepEqual(low, [], 'text under 4.5 to 1');
  // (the selected row's own ground, and a hovered row's, are the darkest greys text sits on: muted text there too)
  for (const bg of ['#111', '#1a1a1a'])
    assert.ok(contrast(vars['--ink-3'], bg) >= 4.5, `--ink-3 on ${bg}: ${contrast(vars['--ink-3'], bg).toFixed(2)}`);
});

test('the check finds a muted colour under 4.5 to 1', () => {
  const { pairs } = textColours(':root { --ground: #000; --ink-3: #5c5c5c; } .note { color: var(--ink-3); }');
  assert.equal(pairs.length, 1);
  assert.ok(contrast(pairs[0].fg, pairs[0].bg) < 4.5, `${contrast(pairs[0].fg, pairs[0].bg)}`);
});

// The page's modules import the link format from site/model-link/, which scripts/build.mjs copies in: here they are
// given the package itself, so the test needs no build
register(
  `data:text/javascript,${encodeURIComponent(`
    export async function resolve(spec, ctx, next) {
      if (spec === './model-link/model-link.mjs' && ctx.parentURL?.startsWith(${JSON.stringify(SITE.href)}))
        return next('@rulecad/model-link', { ...ctx, parentURL: ${JSON.stringify(import.meta.url)} });
      return next(spec, ctx);
    }`)}`,
);

test("the model's muted ink is the page's", async () => {
  const { INK } = await import(new URL('scene.mjs', SITE));
  const { vars } = textColours(fs.readFileSync(new URL('view.css', SITE), 'utf8'));
  const hex = (n) => `#${n.toString(16).padStart(6, '0')}`,
    full = (c) => (c.length === 4 ? c.replace(/[0-9a-f]/gi, (d) => d + d) : c).toLowerCase();
  for (const k of [1, 2, 3]) assert.equal(hex(INK[k]), full(vars[`--ink-${k}`]), `INK[${k}] and --ink-${k}`);
});

// ---------- a stand-in for the browser's document ----------
// Just what parts-list.mjs uses: elements with children, classes, attributes, text, hidden, focus and click.

class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parent = null;
    this.attributes = new Map();
    this.dataset = {};
    this.className = '';
    this.hidden = false;
    this.title = '';
    this.listeners = {};
    this.text = '';
  }
  get classList() {
    const names = () => this.className.split(/\s+/).filter(Boolean);
    return {
      add: (...c) => {
        this.className = [...new Set([...names(), ...c])].join(' ');
      },
      remove: (...c) => {
        this.className = names()
          .filter((n) => !c.includes(n))
          .join(' ');
      },
      contains: (c) => names().includes(c),
      toggle: (c, on = !names().includes(c)) => {
        if (on) this.classList.add(c);
        else this.classList.remove(c);
        return on;
      },
    };
  }
  get textContent() {
    return this.text + this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('');
  }
  set textContent(t) {
    this.children = [];
    this.text = String(t);
  }
  set innerHTML(_) {
    throw new Error('innerHTML is never used for a part: its name comes from the link');
  }
  setAttribute(k, v) {
    this.attributes.set(k, String(v));
  }
  getAttribute(k) {
    return this.attributes.has(k) ? this.attributes.get(k) : null;
  }
  removeAttribute(k) {
    this.attributes.delete(k);
  }
  hasAttribute(k) {
    return this.attributes.has(k);
  }
  append(...nodes) {
    for (const n of nodes) {
      if (typeof n !== 'string') n.parent = this;
      this.children.push(n);
    }
  }
  replaceChildren(...nodes) {
    this.children = [];
    this.text = '';
    this.append(...nodes);
  }
  get elements() {
    return this.children.filter((c) => typeof c !== 'string');
  }
  descendants() {
    return this.elements.flatMap((c) => [c, ...c.descendants()]);
  }
  matches(selector) {
    return selector.split(',').some((s) => {
      s = s.trim();
      return s.startsWith('.') ? this.classList.contains(s.slice(1)) : this.tagName === s.toUpperCase();
    });
  }
  querySelectorAll(selector) {
    return this.descendants().filter((e) => e.matches(selector));
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  closest(selector) {
    for (let e = this; e; e = e.parent) if (e.matches(selector)) return e;
    return null;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ||= []).push(fn);
  }
  removeEventListener() {}
  get isConnected() {
    let e = this;
    while (e.parent) e = e.parent;
    return e === globalThis.document?.root;
  }
  focus() {
    globalThis.document.activeElement = this;
  }
  // a click from the keyboard (Enter or Space on a button or a checkbox): detail 0, as a browser sends
  click() {
    if (this.tagName === 'INPUT' && this.type === 'checkbox') this.checked = !this.checked;
    let stopped = false;
    const e = {
      detail: 0,
      target: this,
      stopPropagation() {
        stopped = true;
      },
      preventDefault() {},
    };
    for (let at = this; at && !stopped; at = at.parent) at.onclick?.(e);
  }
}
// What a screen reader announces as a control's name: its aria-label, or its text
const nameOf = (e) => e.getAttribute('aria-label') || e.textContent.trim();

function page() {
  const root = new Element('body'),
    byId = {};
  for (const id of ['picked', 'picked-foot', 'tree', 'status']) {
    byId[id] = new Element(id === 'tree' ? 'ul' : 'div');
    root.append(byId[id]);
  }
  globalThis.document = {
    root,
    activeElement: root,
    createElement: (tag) => new Element(tag),
    getElementById: (id) => byId[id] ?? null,
    elementFromPoint: () => null,
  };
  globalThis.addEventListener ??= () => {};
  globalThis.removeEventListener ??= () => {};
  globalThis.dispatchEvent ??= () => true;
  return byId;
}

// A model's parts as scene.mjs gives them: a keycap ×3 (a kind with copies), one case and a support
async function model() {
  const { Box3, Vector3 } = await import(new URL('three.min.js', SITE));
  const part = (name, role, label) => ({
    name,
    role,
    label,
    visible: true,
    style: 'auto',
    ticked: role !== 'reference',
    g: { boundingBox: new Box3(new Vector3(0, 0, 0), new Vector3(1, 1, 1)) },
  });
  return [
    part('case', 'part', 'case'),
    part('key-1.cap', 'part', 'keycap'),
    part('key-2.cap', 'part', 'keycap'),
    part('key-3.cap', 'part', 'keycap'),
    part('raft', 'support', '<img src=x onerror=alert(1)> raft'), // (a name from a link: text, never markup)
  ];
}

async function list() {
  const ids = page(),
    parts = await model();
  const { partsList } = await import(new URL('parts-list.mjs', SITE));
  const view = { selected: new Set() };
  let redrawn = 0;
  const made = partsList(parts, view, () => {
    redrawn++;
    made.renderTree();
  });
  made.renderTree();
  const rows = () => ids.tree.querySelectorAll('.line, .copy');
  return { ids, parts, view, made, rows, redrawn: () => redrawn };
}

test('every row of the parts list is a button named for its part', async () => {
  const { ids, rows } = await list();
  // the keycap kind opened, so its copies are drawn too
  const keycap = rows().find((r) => r.textContent.includes('keycap'));
  keycap.querySelector('.name').click();
  assert.equal(rows().length, 3 + 3, 'three kinds and the keycap kind opened to its three copies');
  for (const row of rows()) {
    const button = row.elements.find((e) => e.tagName === 'BUTTON' && e.classList.contains('name'));
    assert.ok(button, `the row "${row.textContent}" has a button for the part`);
    assert.ok(nameOf(button), 'the button has a name');
  }
  const names = rows().map((r) => nameOf(r.querySelector('.name')));
  for (const want of ['case', 'keycap', 'key-1', 'key-2', 'key-3', '<img src=x onerror=alert(1)> raft'])
    assert.ok(
      names.some((n) => n.includes(want)),
      `a row is named for ${want}: ${names.join(' | ')}`,
    );
  // a kind with copies says whether it is open; a single part whether it is picked
  const kind = rows().find((r) => nameOf(r.querySelector('.name')).includes('keycap'));
  assert.equal(kind.querySelector('.name').getAttribute('aria-expanded'), 'true');
  const single = rows()
    .find((r) => nameOf(r.querySelector('.name')).includes('case'))
    .querySelector('.name');
  assert.equal(single.getAttribute('aria-pressed'), 'false');
  single.click();
  const after = rows()
    .find((r) => nameOf(r.querySelector('.name')).includes('case'))
    .querySelector('.name');
  assert.equal(after.getAttribute('aria-pressed'), 'true', 'Enter on a part picks it');
  assert.match(ids.status.textContent, /case/);
});

test('the show and download toggles say whose they are and their state', async () => {
  const { rows } = await list();
  for (const row of rows()) {
    const part = nameOf(row.querySelector('.name')),
      eye = row.querySelector('.eye'),
      tick = row.querySelector('.tick');
    assert.ok(eye.getAttribute('aria-label')?.includes(part), `the eye of ${part} is named for it`);
    assert.match(eye.getAttribute('aria-pressed') ?? '', /^(true|false)$/, `the eye of ${part} says if it is shown`);
    assert.ok(tick.getAttribute('aria-label')?.includes(part), `the tick of ${part} is named for it`);
    assert.ok(row.querySelector('.style').getAttribute('aria-label')?.includes(part), `the style of ${part}`);
  }
});

test('a toggle used by keyboard flips, and the keyboard stays on it as the list redraws', async () => {
  const { rows, parts } = await list();
  const caseRow = () => rows().find((r) => nameOf(r.querySelector('.name')).includes('case'));
  const eye = caseRow().querySelector('.eye');
  assert.equal(eye.getAttribute('aria-pressed'), 'true');
  eye.focus();
  eye.click();
  assert.equal(parts[0].visible, false, 'Enter on the eye hides the part');
  const now = caseRow().querySelector('.eye');
  assert.equal(now.getAttribute('aria-pressed'), 'false');
  assert.equal(document.activeElement, now, 'the keyboard is on the same toggle after the list redraws');

  const tick = caseRow().querySelector('.tick');
  tick.focus();
  tick.click();
  assert.equal(parts[0].ticked, false, 'Space on the tick takes the part out of the download');
  assert.equal(document.activeElement, caseRow().querySelector('.tick'));

  const kind = () =>
    rows()
      .find((r) => nameOf(r.querySelector('.name')).includes('keycap'))
      .querySelector('.name');
  kind().focus();
  kind().click();
  assert.equal(kind().getAttribute('aria-expanded'), 'true');
  assert.equal(document.activeElement, kind(), 'the keyboard stays on a kind it opens');
});

test('the canvas turns, tilts and zooms by keys, and the grip moves by keys', async () => {
  const { stageKey } = await import(new URL('scene.mjs', SITE));
  assert.ok(stageKey('ArrowLeft').turn < 0 && stageKey('ArrowRight').turn > 0);
  assert.ok(stageKey('ArrowUp').tilt < 0 && stageKey('ArrowDown').tilt > 0);
  assert.ok(stageKey('+').zoom < 1 && stageKey('=').zoom < 1 && stageKey('-').zoom > 1);
  assert.equal(stageKey('a'), null, 'other keys are left to the page');
  const { gripKey } = await import(new URL('split.mjs', SITE));
  assert.equal(gripKey('ArrowUp', 50), 45);
  assert.equal(gripKey('ArrowLeft', 50), 45);
  assert.equal(gripKey('ArrowDown', 50), 55);
  assert.equal(gripKey('ArrowRight', 84), 85, 'never past 85%');
  assert.equal(gripKey('Home', 50), 15);
  assert.equal(gripKey('End', 50), 85);
  assert.equal(gripKey('Enter', 30), 50, 'Enter: half and half, as a double tap');
  assert.equal(gripKey('x', 30), null);
});
