// Einladungs-Link, QR-Code und Farbauswahl.
import qrcode from 'qrcode-generator';
import { formatCode, COLORS } from '../shared/constants.js';
import { esc, openSheet, closeSheet, toast, icon } from './ui.js';

export function inviteLink(code) {
  return `${location.origin}${location.pathname}#g=${code}`;
}

export function qrSvg(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}

export async function copyLink(code) {
  try {
    await navigator.clipboard.writeText(inviteLink(code));
    toast('Link kopiert');
  } catch {
    prompt('Link zum Kopieren:', inviteLink(code));
  }
}

export async function shareLink(code, groupName) {
  const url = inviteLink(code);
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Familienkalender', text: `Unser Familienkalender${groupName ? ` (${groupName})` : ''} – einfach den Link öffnen:`, url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  copyLink(code);
}

export function shareBlock(code) {
  return `<div class="share-block">
    <div class="qr" aria-label="QR-Code mit dem Einladungs-Link">${qrSvg(inviteLink(code))}</div>
    <p class="code-line">Code: <b>${formatCode(code)}</b></p>
    <div class="btn-row">
      <button class="btn primary" data-act="share-link">${icon.share}Link teilen</button>
      <button class="btn" data-act="copy-link">${icon.copy}Link kopieren</button>
    </div>
  </div>`;
}

export function showQr(code) {
  openSheet(`<div class="sheet-body center">
    <h2>Mit der Handykamera scannen</h2>
    <div class="qr big">${qrSvg(inviteLink(code))}</div>
    <p class="code-line">Code: <b>${formatCode(code)}</b></p>
    <button class="btn primary wide" data-sheet-close>Fertig</button>
  </div>`, { label: 'QR-Code' });
}

/** Feld „Eigene Farbe“: öffnet die Farbauswahl des Handys für jede beliebige Farbe. */
export function customSwatch(current) {
  const on = Boolean(current) && !COLORS.includes(current);
  return `<label class="swatch custom${on ? ' on' : ''}" style="--c:${on ? current : 'transparent'}" title="Eigene Farbe">
    <input type="color" data-custom-color value="${on ? current.toLowerCase() : '#84cc16'}" aria-label="Eigene Farbe wählen"><span aria-hidden="true">+</span></label>`;
}

/** Ruft onPick auf, sobald im Bereich root eine eigene Farbe gewählt wurde. */
export function onCustomColor(root, onPick) {
  root.addEventListener('input', (e) => {
    if (!e.target.matches('[data-custom-color]')) return;
    const label = e.target.closest('.swatch');
    label.style.setProperty('--c', e.target.value);
    label.classList.add('on');
  });
  root.addEventListener('change', (e) => {
    if (e.target.matches('[data-custom-color]')) onPick(e.target.value.toUpperCase());
  });
}

/** Farbe auswählen. Gibt die Farbe zurück oder null bei Abbruch. */
export function pickColor(title, current) {
  return new Promise((resolve) => {
    let done = false;
    const entry = openSheet(`<div class="sheet-body">
      <h2>${esc(title)}</h2>
      <div class="swatches big">${COLORS.map((c) => `<button class="swatch${c === current ? ' on' : ''}" data-act="pick" data-v="${c}" style="--c:${c}" aria-label="Farbe ${c}" aria-pressed="${c === current}"></button>`).join('')}${customSwatch(current)}</div>
      <button class="btn ghost wide" data-sheet-close>Abbrechen</button>
    </div>`, {
      label: title,
      onAction: (act, btn, entry) => {
        if (act !== 'pick') return;
        done = true;
        resolve(btn.dataset.v);
        closeSheet(entry);
      },
      onClose: () => { if (!done) resolve(null); },
    });
    onCustomColor(entry.layer, (c) => {
      done = true;
      resolve(c);
      closeSheet(entry);
    });
  });
}
