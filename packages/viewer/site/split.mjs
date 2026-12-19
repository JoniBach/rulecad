import { $, DRAWER } from './common.mjs';

// ---------- the split ----------
// Phones: the model and the info pane share the screen (--split is the model's share). Drag the grip to change it, and
// double tap it for half and half; the share is remembered. The rules sheet opens in the pane, not over the model.
export function split() {
  const grip = $('grip'),
    narrow = matchMedia(DRAWER),
    wide = matchMedia('(orientation: landscape)'),
    KEY = 'rulecad.split';
  const set = (pct) => {
    document.body.style.setProperty('--split', `${pct}%`);
    try {
      localStorage.setItem(KEY, String(pct));
    } catch {
      // (storage is turned off in this browser: the split just isn't remembered)
    }
  };
  const saved = Number(
    (() => {
      try {
        return localStorage.getItem(KEY);
      } catch {
        return null;
      }
    })(),
  );
  if (saved >= 15 && saved <= 85) set(saved);
  let drag = false;
  grip.addEventListener('pointerdown', (e) => {
    drag = true;
    grip.classList.add('dragging');
    grip.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  grip.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const pct = wide.matches ? (e.clientX / innerWidth) * 100 : (e.clientY / innerHeight) * 100;
    set(Math.round(Math.min(85, Math.max(15, pct)) * 10) / 10);
  });
  for (const end of ['pointerup', 'pointercancel'])
    grip.addEventListener(end, () => {
      drag = false;
      grip.classList.remove('dragging');
    });
  let tap = 0,
    from = 0; // a double tap or click without a drag: half and half (touch screens rarely send dblclick)
  grip.addEventListener('pointerdown', (e) => {
    from = wide.matches ? e.clientX : e.clientY;
  });
  grip.addEventListener('pointerup', (e) => {
    if (Math.abs((wide.matches ? e.clientX : e.clientY) - from) > 6) {
      tap = 0;
      return;
    }
    if (performance.now() - tap < 350) {
      set(50);
      tap = 0;
    } else tap = performance.now();
  });
  const sheet = $('sheet'),
    home = sheet.parentElement;
  const place = () => {
    if (narrow.matches) document.body.append(sheet);
    else home.append(sheet);
  };
  narrow.addEventListener('change', place);
  place();
}
