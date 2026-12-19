import { $, DRAWER } from './common.mjs';

// ---------- the split ----------
// Phones: the model and the info pane share the screen (--split is the model's share). Drag the grip to change it, and
// double tap it for half and half; the share is remembered. The rules sheet opens in the pane, not over the model.
// By keyboard (issue #540): Tab reaches the grip, and gripKey says what a key does to it.

// The model's share of the screen after a key on the grip, from pct (15 to 85); null for a key it leaves to the page.
// Up or left gives the model less (the grip moves up in portrait, left in landscape), down or right more, by 5; Home
// and End go to the least and the most; Enter is half and half, as a double tap.
export function gripKey(key, pct) {
  const to = {
    ArrowUp: pct - 5,
    ArrowLeft: pct - 5,
    ArrowDown: pct + 5,
    ArrowRight: pct + 5,
    Home: 15,
    End: 85,
    Enter: 50,
  }[key];
  return to == null ? null : Math.min(85, Math.max(15, to));
}

export function split() {
  const grip = $('grip'),
    narrow = matchMedia(DRAWER),
    wide = matchMedia('(orientation: landscape)'),
    KEY = 'rulecad.split';
  let share = 50;
  const set = (pct) => {
    share = pct;
    document.body.style.setProperty('--split', `${pct}%`);
    grip.setAttribute('aria-valuenow', String(Math.round(pct)));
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
  // A separator the keyboard can move: its value is the model's share, in percent
  grip.tabIndex = 0;
  grip.setAttribute('aria-label', "The model's share of the screen: the arrow keys move it, Enter for half and half");
  grip.setAttribute('aria-valuemin', '15');
  grip.setAttribute('aria-valuemax', '85');
  grip.setAttribute('aria-valuenow', '50');
  // (the grip lies across the screen in portrait and runs down it in landscape)
  const orient = () => grip.setAttribute('aria-orientation', wide.matches ? 'vertical' : 'horizontal');
  wide.addEventListener('change', orient);
  orient();
  grip.addEventListener('keydown', (e) => {
    const to = gripKey(e.key, share);
    if (to == null) return;
    e.preventDefault();
    set(to);
  });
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
