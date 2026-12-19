// ---------- the project view ----------
// The model as a project: its title and rules, its parts drawn (scene.mjs) and listed (parts-list.mjs), the view's
// controls, the panel, and the stage that turns, picks and draws. Motion, wires, slicing, the build page, the rules
// sheet and a machine's pen each come from their own module.
import { WebGLRenderer, PerspectiveCamera, LineSegments, WireframeGeometry, Raycaster, Vector2 } from './three.min.js';
import { $, DRAWER, status } from './common.mjs';
import { modelParts, INK, stageKey } from './scene.mjs';
import { partsList } from './parts-list.mjs';
import { slicing } from './slicing.mjs';
import { moving } from './motion.mjs';
import { wireLines } from './wires.mjs';
import { buildPage } from './build-page.mjs';
import { rulesSheet } from './rules-sheet.mjs';

export function show(model) {
  document.title = `${model.title || 'Model'} ${model.version || ''}`.trim();
  $('title').textContent = model.title || 'Model';
  $('meta').textContent = [model.version, model.material, model.set && `set ${model.set}`, model.src]
    .filter(Boolean)
    .join(' · ');
  $('note').textContent = model.orientation || '';
  $('about').hidden = !$('meta').textContent && !$('note').textContent;
  rulesSheet(model.sheet);
  $('rules').replaceChildren(
    ...(model.rules || []).map(([label, value, unit]) => {
      const li = document.createElement('li'),
        b = document.createElement('b');
      b.textContent = `${value}${unit && unit !== 'segments' ? ` ${unit}` : ''}`;
      li.append(`${label} `, b);
      return li;
    }),
  );

  // Parts: JSCAD's Z-up becomes three's Y-up; everything centred on the turning axis (scene.mjs)
  const { parts, box, mid, r, turn, tilt, scene, alts } = modelParts(model);
  const motion = model.motion && moving(model.motion, parts, mid, alts);
  if (model.wires?.length) wireLines(model.wires, turn, mid, motion); // faint, never parts: no check sees them

  // ---------- state ----------
  const view = {
    mode: 'solid',
    supports: true,
    references: true,
    explode: 0,
    spin: true,
    selected: new Set(),
    step: null,
  };
  const itemOf = (p) => p.name.split('.')[0]; // the assembly item a part belongs to
  const effective = (p) => {
    if (!p.visible || (p.role === 'support' && !view.supports) || (p.role === 'reference' && !view.references))
      return 'hidden';
    if (view.step && !view.step.shown.has(itemOf(p))) return 'hidden'; // an assembly step: only what's on by then
    return p.style !== 'auto'
      ? p.style
      : p.role === 'part' || (p.role === 'reference' && model.show === 'built')
        ? view.mode
        : 'faint'; // (show: built: references as the thing built)
  };
  const apply = () => {
    for (const p of parts) {
      const st = effective(p),
        sel = view.selected.has(p);
      p.mesh.visible = st === 'solid' || st === 'xray';
      p.faces.opacity = st === 'xray' ? (sel ? 0.6 : 0.18) : 1;
      p.faces.depthWrite = st !== 'xray'; // selected: lit up in any mode
      p.faces.color.setHex(sel ? 0x8a8a8a : 0x3a3a3a);
      p.creases.visible = st === 'solid' || st === 'xray' || st === 'faint';
      p.creaseInk.color.setHex(st === 'faint' && !sel ? INK[3] : INK[1]);
      if (st === 'wire' && !p.wire) {
        p.wire = new LineSegments(new WireframeGeometry(p.g), p.wireInk);
        p.node.add(p.wire);
      }
      if (p.wire) {
        p.wire.visible = st === 'wire';
        p.wireInk.color.setHex(sel ? INK[1] : INK[2]);
      }
    }
    // Explode: each kind of part lifts above the one below it; supports drop away underneath
    const kinds = [...new Set(parts.filter((p) => p.role !== 'support').map((p) => p.label))]
      .map((label) => ({
        label,
        y: Math.min(...parts.filter((p) => p.label === label).map((p) => p.g.boundingBox.min.y)),
      }))
      .sort((a, b) => a.y - b.y);
    const gap = (box.max.y - box.min.y) * 0.9 * view.explode;
    for (const p of parts)
      p.node.position.y = p.role === 'support' ? -gap : kinds.findIndex((x) => x.label === p.label) * gap;
    // A step shown: the new part held off along the way it goes on (JSCAD's z up is the page's y), and lit
    if (view.step)
      for (const p of parts)
        if (view.step.now.has(itemOf(p))) {
          const [x, y, z] = view.step.dir,
            far = r * 0.45;
          p.node.position.set(x * far, z * far, -y * far);
          p.faces.color.setHex(0x8a8a8a);
        }
    list.renderTree();
  };

  // ---------- the parts list (parts-list.mjs) ----------
  const list = partsList(parts, view, apply),
    { select, picked, instanceOf } = list;

  // ---------- controls ----------
  for (const b of $('mode').querySelectorAll('button'))
    b.onclick = () => {
      view.mode = b.dataset.mode;
      $('mode')
        .querySelectorAll('button')
        .forEach((x) => x.classList.toggle('on', x === b));
      apply();
    };
  $('explode').oninput = (e) => {
    view.explode = Number(e.target.value);
    apply();
  };
  $('spin').onchange = (e) => {
    view.spin = e.target.checked;
  };
  $('supports').onchange = (e) => {
    view.supports = e.target.checked;
    apply();
  };
  $('references').onchange = (e) => {
    view.references = e.target.checked;
    apply();
  };
  $('reset').onclick = () => {
    Object.assign(view, {
      mode: 'solid',
      supports: true,
      references: true,
      explode: 0,
      spin: true,
      selected: new Set(),
    });
    parts.forEach((p) => {
      p.visible = true;
      p.style = 'auto';
    });
    $('explode').value = 0;
    $('spin').checked = $('supports').checked = $('references').checked = true;
    $('mode')
      .querySelectorAll('button')
      .forEach((x) => x.classList.toggle('on', x.dataset.mode === 'solid'));
    view.step = null;
    document.querySelectorAll('ol.steps button.on').forEach((x) => x.classList.remove('on'));
    turn.rotation.y = 0;
    tilt.rotation.x = 0.45;
    zoom = 1;
    size();
    status('');
    motion?.reset();
    if ($('slice').checked) {
      $('slice').checked = false;
      $('slice').onchange();
    }
    apply();
  };
  $('supports').closest('label').hidden = !parts.some((p) => p.role === 'support');
  $('references').closest('label').hidden = !parts.some((p) => p.role === 'reference');
  // The panel: a side panel on wide screens; on phones a drawer, closed at first and closed by tapping the model
  // The panel: a side panel on wide screens; on phones it takes the info pane's place under the model (split, below)
  const narrow = matchMedia(DRAWER),
    foot = document.querySelector('footer');
  const panel = (open) => {
    $('panel').hidden = !open;
    foot.hidden = narrow.matches && open;
    if (open && narrow.matches) $('build').hidden = true; // one pane under the model at a time on a phone
    $('toggle').textContent = narrow.matches && open ? 'Info' : 'Parts';
    $('toggle').title = narrow.matches && open ? 'Show the title and downloads' : 'Show or hide the parts panel';
  };
  $('toggle').onclick = () => panel($('panel').hidden);
  $('close').onclick = () => panel(false);
  narrow.addEventListener('change', () => panel(!narrow.matches));
  panel(!narrow.matches);

  // ---------- drawing ----------
  const stage = $('stage'),
    renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.setClearColor(0x000000);
  stage.append(renderer.domElement);
  const slicer = slicing(model, parts, turn, mid, renderer, () => {
    view.explode = 0;
    $('explode').value = 0;
    apply();
  });
  const camera = new PerspectiveCamera(30, 1, r / 100, r * 30);
  let zoom = 1; // the camera's distance, as a share of the distance that fits the model (the + and - keys)
  const size = () => {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, 0, (zoom * (r * 1.15)) / Math.tan((Math.PI / 180) * 15) / Math.min(1, camera.aspect));
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(size).observe(stage);
  size();
  // By keyboard (issue #540): Tab reaches the model, the arrow keys turn and tilt it, plus and minus zoom (stageKey)
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    `The model, ${model.title || 'untitled'}: the arrow keys turn and tilt it, plus and minus zoom in and out`,
  );
  canvas.addEventListener('keydown', (e) => {
    const move = !e.altKey && !e.ctrlKey && !e.metaKey && stageKey(e.key);
    if (!move) return;
    e.preventDefault(); // (the arrows would scroll the page)
    turn.rotation.y += move.turn;
    tilt.rotation.x = Math.max(-1.4, Math.min(1.4, tilt.rotation.x + move.tilt));
    zoom = Math.max(0.3, Math.min(4, zoom * move.zoom));
    if (move.zoom !== 1) size();
  });
  if (model.build)
    buildPage(model, {
      apply,
      view,
      foot,
      narrow,
      panel,
      spin: (on) => {
        view.spin = on;
        $('spin').checked = on;
      },
    });
  // A machine: the tool mode and the playback (drawing.mjs) need @rulecad/robots, loaded only for a link that has one
  let machine = null;
  if (model.task && motion)
    import('./drawing.mjs')
      .then(({ drawing }) =>
        drawing(model, motion, {
          turn,
          tilt,
          camera,
          renderer,
          mid,
          spin: (on) => {
            view.spin = on;
            $('spin').checked = on;
          },
        }),
      )
      .then(
        (m) => {
          machine = m;
        },
        (e) => {
          $('toolsay').textContent = `Couldn't start the pen (${e.message})`;
          $('tool').hidden = false;
        },
      );

  // Drag turns and tilts; a click without a drag picks the part under the pointer
  let drag = null,
    last = performance.now();
  const ray = new Raycaster(),
    at = new Vector2();
  stage.addEventListener('pointerdown', (e) => {
    if (e.target !== renderer.domElement) return;
    if (machine?.press(e)) {
      stage.setPointerCapture(e.pointerId);
      drag = null;
      return;
    }
    drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (machine?.drag(e)) return;
    if (!drag) return;
    turn.rotation.y += (e.clientX - drag.x) * 0.01;
    tilt.rotation.x = Math.max(-1.4, Math.min(1.4, tilt.rotation.x + (e.clientY - drag.y) * 0.01));
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  stage.addEventListener('pointerup', (e) => {
    if (machine?.release(e)) return;
    if (drag && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 4) {
      const rect = renderer.domElement.getBoundingClientRect();
      at.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(at, camera);
      const hit = ray.intersectObjects(parts.filter((p) => effective(p) !== 'hidden').map((p) => p.mesh))[0];
      if (hit) {
        const p = hit.object.userData.part,
          id = instanceOf(p);
        select(parts.filter((q) => q.label === p.label && instanceOf(q) === id));
      }
    }
    drag = null;
  });
  renderer.setAnimationLoop((now) => {
    if (stage.classList.contains('flat')) {
      last = now;
      return;
    } // a 2D view is up: nothing to draw
    if (!drag && view.spin) turn.rotation.y += ((now - last) / 60000) * 2 * Math.PI;
    machine?.frame(now);
    last = now;
    scene.updateMatrixWorld();
    slicer.frame();
    renderer.render(scene, camera);
  });
  apply();
  return { picked };
}
