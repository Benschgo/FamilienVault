// Kleine Helfer für die Oberfläche: Escaping, Icons, Blätter (Sheets), Dialoge, Meldungen.

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const svg = (path, size = 24) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;

export const icon = {
  left: svg('<path d="m15 18-6-6 6-6"/>'),
  right: svg('<path d="m9 18 6-6-6-6"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 32),
  close: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  calendar: svg('<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>'),
  list: svg('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  pin: svg('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>', 18),
  repeat: svg('<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>', 18),
  bell: svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>', 18),
  note: svg('<path d="M4 5h16M4 10h16M4 15h10"/>', 18),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', 18),
  check: svg('<path d="M20 6 9 17l-5-5"/>', 20),
  share: svg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>', 20),
  copy: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>', 20),
  edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', 20),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>', 20),
  cake: svg('<path d="M4 21h16v-8H4zM4 16c2 1.3 4 1.3 6 0s4-1.3 6 0 3 1 4 0M12 13V9M12 6a1.5 1.5 0 0 0 1.5-1.5C13.5 3 12 2 12 2s-1.5 1-1.5 2.5A1.5 1.5 0 0 0 12 6z"/>', 18),
};

// --- Meldung unten (Toast) ---
let toastTimer;
export function toast(message) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// --- Blätter (Sheets) ---
const sheetStack = [];

export function openSheet(html, { onAction, onClose, full = false, label = 'Dialog' } = {}) {
  const layer = document.createElement('div');
  layer.className = 'sheet-layer';
  layer.innerHTML = `<div class="sheet-backdrop" data-sheet-close></div>
    <section class="sheet${full ? ' sheet-full' : ''}" role="dialog" aria-modal="true" aria-label="${esc(label)}">${html}</section>`;
  document.body.append(layer);
  document.body.classList.add('has-sheet');
  const entry = { layer, onClose };
  sheetStack.push(entry);
  requestAnimationFrame(() => layer.classList.add('open'));
  layer.addEventListener('click', (e) => {
    if (e.target.closest('[data-sheet-close]')) { closeSheet(entry); return; }
    const btn = e.target.closest('[data-act]');
    if (btn && onAction) onAction(btn.dataset.act, btn, entry);
  });
  const first = layer.querySelector('[autofocus]');
  if (first) setTimeout(() => first.focus(), 250);
  return entry;
}

export function closeSheet(entry = sheetStack[sheetStack.length - 1]) {
  if (!entry) return;
  const i = sheetStack.indexOf(entry);
  if (i >= 0) sheetStack.splice(i, 1);
  entry.layer.classList.remove('open');
  setTimeout(() => entry.layer.remove(), 220);
  if (entry.onClose) entry.onClose();
  if (!sheetStack.length) {
    document.body.classList.remove('has-sheet');
    document.dispatchEvent(new Event('fk:sheets-closed'));
  }
}

export function sheetOpen() {
  return sheetStack.length > 0;
}

/** Auswahl-Dialog mit großen Knöpfen. Gibt den Wert des gewählten Knopfs zurück (oder null). */
export function choose(title, text, options) {
  return new Promise((resolve) => {
    let done = false;
    const html = `<div class="sheet-body dialog">
      <h2>${esc(title)}</h2>
      ${text ? `<p class="muted">${esc(text)}</p>` : ''}
      <div class="dialog-buttons">
        ${options.map((o, i) => `<button class="btn ${o.kind || ''}" data-act="pick" data-i="${i}">${esc(o.label)}</button>`).join('')}
        <button class="btn ghost" data-sheet-close>Abbrechen</button>
      </div></div>`;
    openSheet(html, {
      label: title,
      onAction: (act, btn, entry) => {
        if (act !== 'pick') return;
        done = true;
        resolve(options[Number(btn.dataset.i)].value);
        closeSheet(entry);
      },
      onClose: () => { if (!done) resolve(null); },
    });
  });
}

export function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}
