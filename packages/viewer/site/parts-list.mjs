// The parts panel's list (project.mjs): each kind of part, opening to its copies, each with a download tick, an eye and a
// style, and the toggles you can paint by dragging. parts and view are the project's; apply() redraws the model (and
// this list with it). Gives renderTree(), select(list), picked() (the parts ticked, and a name for them) and
// instanceOf(part).
import { Vector3, Box3 } from './three.min.js';
import { thingOf } from './model-link/model-link.mjs';
import { $, status, el } from './common.mjs';
import { STYLES } from './scene.mjs';

export function partsList(parts, view, apply) {
  // ---------- the parts list: kinds (keycap ×9), each opening to its copies (key-1-1), each copy all its parts ----------
  const instanceOf = (p) => {
    const bits = p.name.split('.');
    return bits.length > 2 ? bits.slice(0, -1).join('.') : bits[0];
  }; // key-1-1.switch.stem -> key-1-1.switch
  const groups = [];
  for (const p of parts) {
    let g = groups.find((x) => x.label === p.label);
    if (!g) groups.push((g = { label: p.label, role: p.role, copies: [], open: false }));
    const id = instanceOf(p);
    let c = g.copies.find((x) => x.id === id);
    if (!c) g.copies.push((c = { id, parts: [] }));
    c.parts.push(p);
  }
  const all = (g) => g.copies.flatMap((c) => c.parts);
  const styleOf = (list) => {
    const s = new Set(list.map((p) => p.style));
    return s.size === 1 ? [...s][0] : 'mixed';
  };
  const button = (cls, text, title, fn) => {
    const b = el('button', cls, text);
    b.title = title;
    b.onclick = (e) => {
      e.stopPropagation();
      fn();
    };
    return b;
  };
  function controls(list) {
    const shown = list.some((p) => p.visible),
      ticked = list.filter((p) => p.ticked).length;
    const box = Object.assign(el('input', 'tick'), {
      type: 'checkbox',
      checked: ticked === list.length,
      indeterminate: ticked > 0 && ticked < list.length,
      title: 'In the download: click, or drag up or down over several',
    });
    box.flag = 'ticked';
    box.parts = list; // painted by a drag (below), which handles mouse and touch alike
    box.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (!e.detail) setFlag('ticked', list, ticked < list.length);
    }; // detail 0: the keyboard
    const eye = button(
      `eye${shown ? '' : ' off'}`,
      shown ? '●' : '○',
      shown ? 'Shown: click to hide, or drag over several' : 'Hidden: click to show, or drag over several',
      () => {},
    );
    eye.flag = 'visible';
    eye.parts = list;
    eye.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (!e.detail) setFlag('visible', list, !shown);
    };

    return [
      box,
      eye,
      button('style', styleOf(list), 'Style: auto, solid, wire, x-ray or faint', () => {
        const next = STYLES[(STYLES.indexOf(styleOf(list)) + 1) % STYLES.length] || 'auto';
        list.forEach((p) => {
          p.style = next;
        });
        apply();
      }),
    ];
  }
  const isSelected = (list) => list.length && list.every((p) => view.selected.has(p));
  function renderTree() {
    const n = parts.filter((p) => p.ticked).length,
      printed = parts.filter((p) => p.role !== 'reference').length;
    $('picked').textContent = $('picked-foot').textContent = !n
      ? 'Download: nothing ticked'
      : n === printed && parts.every((p) => p.ticked || p.role === 'reference')
        ? `Download: every printed part (${n})`
        : `Download: ${n} of ${parts.length} parts`;
    $('tree').replaceChildren(
      ...groups.map((g) => {
        const li = el('li', 'group'),
          line = el('div', 'line'),
          single = g.copies.length === 1;
        const tail = el('span', 'tail');
        tail.append(
          el(
            'span',
            'role',
            `${g.role !== 'part' ? g.role : ''}${single ? '' : `${g.role !== 'part' ? ' ' : ''}×${g.copies.length}`}`,
          ),
          ...controls(all(g)),
        );
        line.append(el('span', 'caret', single ? '' : g.open ? '▾' : '▸'), el('span', 'name', g.label), tail);
        if (single && isSelected(all(g))) line.classList.add('selected');
        line.onclick = () => {
          if (single) select(all(g));
          else {
            g.open = !g.open;
            renderTree();
          }
        };
        li.append(line);
        if (!single) {
          const ul = el('ul', 'copies');
          ul.hidden = !g.open;
          for (const c of g.copies) {
            const row = el('li', `copy${isSelected(c.parts) ? ' selected' : ''}`),
              t = el('span', 'tail');
            t.append(...controls(c.parts));
            row.append(el('span', 'caret'), el('span', 'name', c.id.split('.')[0]), t);
            row.title = c.parts.map((p) => p.name).join(', ');
            row.onclick = () => select(c.parts);
            ul.append(row);
          }
          li.append(ul);
        }
        return li;
      }),
    );
  }
  // Select a copy (all its parts): it lights up in the model and in the list, and its size shows below
  function select(list) {
    const same = isSelected(list) && list.length === view.selected.size;
    view.selected = new Set(same ? [] : list);
    if (view.selected.size) {
      const g = groups.find((x) => all(x).includes(list[0]));
      g.open = true;
      const b = new Box3();
      list.forEach((p) => b.union(p.g.boundingBox));
      const sz = b.getSize(new Vector3());
      status(
        `${instanceOf(list[0]).split('.')[0]}: ${list[0].label}${list[0].role !== 'part' ? ` (${list[0].role})` : ''}, ${sz.x.toFixed(1)} × ${sz.z.toFixed(1)} × ${sz.y.toFixed(1)} mm`,
      );
    } else status('');
    // Tell the 2D views what's picked: a board offers its flat view
    dispatchEvent(
      new CustomEvent('cad:select', {
        detail: view.selected.size ? { name: list[0].name, label: list[0].label } : null,
      }),
    );
    apply();
  }

  // ---------- toggles you can paint ----------
  // Like Blender's toggles: press a download tick or a visibility eye and it flips; keep the button down and drag up or
  // down, and every toggle of the same kind passed over takes that state (ticked or not, shown or hidden), whatever it
  // was. Rows re-render as toggles change, so the drag finds the toggle under the pointer rather than holding one.
  function setFlag(flag, list, on) {
    if (!list.some((p) => p[flag] !== on)) return;
    list.forEach((p) => {
      p[flag] = on;
    });
    if (flag === 'visible') apply();
    else renderTree(); // apply redraws the list too
  }
  const toggleAt = (x, y) => {
    const t = document.elementFromPoint(x, y)?.closest('.tick, .eye');
    return t?.parts ? t : null;
  };
  let painting = null; // { flag, on } while a drag is on
  $('tree').addEventListener('pointerdown', (e) => {
    const t = e.target.closest('.tick, .eye');
    if (!t?.parts || e.button > 0) return;
    e.preventDefault();
    painting = { flag: t.flag, on: !t.parts.every((p) => p[t.flag]) };
    setFlag(painting.flag, t.parts, painting.on);
    addEventListener('click', swallow, true); // the click that ends a drag lands on whatever row is there now: not a select
  });
  const swallow = (e) => {
    e.stopPropagation();
    e.preventDefault();
  };
  addEventListener('pointermove', (e) => {
    if (!painting) return;
    const t = toggleAt(e.clientX, e.clientY);
    if (t && t.flag === painting.flag) setFlag(painting.flag, t.parts, painting.on);
  });
  for (const end of ['pointerup', 'pointercancel'])
    addEventListener(end, () => {
      painting = null;
      setTimeout(() => removeEventListener('click', swallow, true));
    });
  // The parts ticked, and a name for them: everything (no name), one copy (cap-2-4), one kind (keycap), or a count
  const picked = () => {
    const on = parts.filter((p) => p.ticked);
    if (on.length === parts.filter((p) => p.role !== 'reference').length && on.every((p) => p.role !== 'reference'))
      return {};
    const things = new Set(on.map((p) => thingOf(p.name))),
      kinds = new Set(on.map((p) => p.label));
    const one = things.size === 1 && [...things][0]; // a single object's parts are all one thing: name them
    const name = one
      ? one.split('.')[0]
      : things.has('')
        ? on.map((p) => p.label).join('-')
        : kinds.size === 1
          ? [...kinds][0]
          : `${things.size}-things`;
    return { keep: new Set(on.map((p) => p.k)), name };
  };
  return { renderTree, select, picked, instanceOf };
}
