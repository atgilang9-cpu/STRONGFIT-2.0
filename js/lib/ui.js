// Helper UI: pembuat DOM aman (tanpa innerHTML untuk data pengguna), toast, dialog, format angka.

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  let value;
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'value') value = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  append(el, kids);
  if (value !== undefined) el.value = value;
  return el;
}
function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
export const mount = (el, ...kids) => { clear(el); append(el, kids); return el; };

// ---- ikon (SVG statis, aman) ----
const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  program: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  workout: '<path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/>',
  calc: '<rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M8.5 7h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
  progress: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  skip: '<path d="M5 5l10 7-10 7zM19 5v14"/>',
  logout: '<path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/>',
};
export function icon(name, size = 20) {
  const s = document.createElement('span');
  s.className = 'ico';
  s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  return s;
}

// ---- format ----
const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
export const num = (n) => (n == null || Number.isNaN(n) ? '-' : nf.format(n));
export const kg = (n) => (n == null ? '-' : `${num(n)} kg`);
/** Terima "42,5" atau "42.5". Kosong/invalid -> null. */
export function parseNum(s) {
  if (s == null) return null;
  const t = String(s).trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
export const fmtDate = (d, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(d).toLocaleDateString('id-ID', opts);
export const fmtDateTime = (d) => new Date(d).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const fmtDur = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
export const pct = (n) => `${Math.round(n * 100)}%`;

// ---- toast ----
export function toast(msg, type = 'info', ms = 3500) {
  let box = document.getElementById('toasts');
  if (!box) { box = h('div', { id: 'toasts', 'aria-live': 'polite' }); document.body.append(box); }
  const t = h('div', { class: `toast ${type}`, role: type === 'error' ? 'alert' : 'status' }, msg);
  box.append(t);
  setTimeout(() => t.remove(), ms);
}

// ---- dialog ----
export function modal(build, { title } = {}) {
  return new Promise((resolve) => {
    const close = (v) => { overlay.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') close(undefined); };
    const body = h('div', { class: 'modal-body' });
    const overlay = h('div', { class: 'overlay', onclick: (e) => { if (e.target === overlay) close(undefined); } },
      h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, title ? h('h3', null, title) : null, body));
    append(body, [build(close)]);
    document.addEventListener('keydown', onKey);
    document.body.append(overlay);
    overlay.querySelector('input,select,button')?.focus();
  });
}
export function confirmDialog(message, { okText = 'Ya, lanjutkan', cancelText = 'Batal', danger = false, title = 'Konfirmasi' } = {}) {
  return modal((close) => h('div', null,
    h('p', null, message),
    h('div', { class: 'row end gap' },
      h('button', { class: 'btn ghost', onclick: () => close(false) }, cancelText),
      h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, onclick: () => close(true) }, okText))), { title }).then((v) => v === true);
}

// ---- komponen kecil ----
export const spinner = (text = 'Memuat...') => h('div', { class: 'loading', role: 'status' }, h('span', { class: 'spin' }), text);
export const errorBox = (msg, retry) => h('div', { class: 'errbox', role: 'alert' }, h('strong', null, 'Terjadi kesalahan'), h('p', null, msg), retry ? h('button', { class: 'btn', onclick: retry }, 'Coba lagi') : null);
export const empty = (title, text, action) => h('div', { class: 'empty' }, h('h3', null, title), text ? h('p', null, text) : null, action || null);
export const card = (title, ...kids) => h('section', { class: 'card' }, title ? h('h2', null, title) : null, ...kids);
export function btn(label, onclick, cls = '', attrs = {}) {
  return h('button', { type: 'button', class: `btn ${cls}`, onclick, ...attrs }, label);
}
export function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', { class: 'lbl' }, label), input, hint ? h('span', { class: 'hint' }, hint) : null);
}
export function select(options, value, attrs = {}) {
  return h('select', { ...attrs, value: value == null ? '' : String(value) }, options.map(([v, l]) => h('option', { value: String(v) }, l)));
}
/** Jalankan aksi async pada tombol: nonaktifkan, tampilkan error sebagai toast. */
export async function guard(button, fn) {
  if (button) button.disabled = true;
  try { return await fn(); } catch (e) { console.error(e); toast(errMsg(e), 'error', 6000); } finally { if (button) button.disabled = false; }
}
export function errMsg(e) {
  const m = e?.message || String(e);
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.';
  if (/JWT expired|invalid.*token/i.test(m)) return 'Sesi berakhir. Silakan masuk kembali.';
  if (/row-level security/i.test(m)) return 'Akses ditolak oleh kebijakan keamanan data (RLS).';
  return m;
}
export function debounce(fn, ms = 400) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
