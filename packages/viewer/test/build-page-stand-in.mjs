// The model page's build page made without a browser, for the tests that read what it writes and what it reads of a
// link: a small stand-in for the browser's document (just what site/build-page.mjs uses, no new dependency), and
// buildPage() itself, loaded with the link format from the package rather than from site/model-link/, which
// scripts/build.mjs copies in (so the tests need no build).
//   const { box, buildPage } = await standIn();
//   buildPage({ build }, HOOKS);
//   box.querySelectorAll('span.fix');
import { register } from 'node:module';

const SITE = new URL('../site/', import.meta.url);

register(
  `data:text/javascript,${encodeURIComponent(`
    export async function resolve(spec, ctx, next) {
      if (spec === './model-link/model-link.mjs' && ctx.parentURL?.startsWith(${JSON.stringify(SITE.href)}))
        return next('@rulecad/model-link', { ...ctx, parentURL: ${JSON.stringify(import.meta.url)} });
      return next(spec, ctx);
    }`)}`,
);

// An element: its tag, class, attributes and children (text is a child that is a string)
class Element {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.attributes = {};
    this.className = '';
    this.hidden = false;
  }
  get classList() {
    const names = () => this.className.split(/\s+/).filter(Boolean);
    const set = (list) => {
      this.className = list.join(' ');
    };
    return {
      contains: (c) => names().includes(c),
      remove: (c) => set(names().filter((n) => n !== c)),
      toggle: (c, on = !names().includes(c)) =>
        set(on ? [...new Set([...names(), c])] : names().filter((n) => n !== c)),
    };
  }
  get textContent() {
    return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('');
  }
  set textContent(t) {
    this.children = [String(t)];
  }
  set innerHTML(_) {
    throw new Error('the build page never writes markup: all of it is the link’s data, written as text');
  }
  setAttribute(k, v) {
    if (k === 'class') this.className = String(v);
    this.attributes[k] = String(v);
  }
  append(...nodes) {
    this.children.push(...nodes.map((n) => (n instanceof Element ? n : String(n))));
  }
  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }
  descendants() {
    return this.children.filter((c) => c instanceof Element).flatMap((c) => [c, ...c.descendants()]);
  }
  // one step of a selector: a tag, a class or both (ol.steps)
  is(step) {
    const [tag, ...classes] = step.split('.');
    return (!tag || this.tagName === tag.toUpperCase()) && classes.every((c) => this.classList.contains(c));
  }
  // 'span.fix', or one inside another ('ol.steps button'), as the build page asks
  querySelectorAll(selector) {
    const steps = selector.trim().split(/\s+/);
    let found = [this];
    for (const step of steps) found = [...new Set(found.flatMap((e) => e.descendants().filter((d) => d.is(step))))];
    return found;
  }
}

// What buildPage is handed beside the model: the page's view and what a step's button calls, none of it drawn here
export const HOOKS = () => ({
  view: { step: null },
  apply() {},
  spin() {},
  panel() {},
  foot: { hidden: false },
  narrow: { matches: false },
});

/**
 * A fresh page (the build pane, its button and the parts panel) and the page's buildPage.
 * @returns {Promise<{ box: Element, button: Element, buildPage: Function }>}
 */
export async function standIn() {
  const byId = { build: new Element('aside'), buildbtn: new Element('button'), panel: new Element('aside') };
  globalThis.document = {
    createElement: (tag) => new Element(tag),
    createElementNS: (_, tag) => new Element(tag),
    getElementById: (id) => byId[id] ?? null,
  };
  const { buildPage } = await import(new URL('build-page.mjs', SITE));
  return { box: byId.build, button: byId.buildbtn, buildPage };
}
