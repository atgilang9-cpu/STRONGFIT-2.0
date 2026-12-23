// Stopwatch per gerakan dalam satu sesi latihan. Waktu dihitung dari timestamp (akurat saat tab di latar belakang)
// dan disimpan di localStorage agar tetap berjalan setelah halaman dimuat ulang.
const key = (sid) => `sf_extimer_${sid}`;
const mem = new Map();

function load(sid) {
  if (mem.has(sid)) return mem.get(sid);
  let st = { items: {} };
  try { const raw = localStorage.getItem(key(sid)); if (raw) st = JSON.parse(raw); } catch { /* abaikan */ }
  if (!st || typeof st.items !== 'object') st = { items: {} };
  mem.set(sid, st);
  return st;
}
const save = (sid) => { try { localStorage.setItem(key(sid), JSON.stringify(mem.get(sid))); } catch { /* abaikan */ } };

/** Detik yang sudah berjalan untuk satu gerakan. */
export function elapsedSec(sid, id, now = Date.now()) {
  const it = load(sid).items[id];
  if (!it) return 0;
  return Math.max(0, Math.floor(((it.acc || 0) + (it.startedAt ? now - it.startedAt : 0)) / 1000));
}
export const isRunning = (sid, id) => !!load(sid).items[id]?.startedAt;
export const hasStarted = (sid, id) => { const it = load(sid).items[id]; return !!it && (it.acc > 0 || !!it.startedAt); };

/** Hentikan gerakan (waktu tersimpan). */
export function stop(sid, id, now = Date.now()) {
  const it = load(sid).items[id];
  if (it?.startedAt) { it.acc = (it.acc || 0) + (now - it.startedAt); it.startedAt = null; save(sid); }
}
/** Mulai / lanjutkan gerakan; gerakan lain yang sedang berjalan otomatis dihentikan. */
export function start(sid, id, now = Date.now()) {
  const st = load(sid);
  for (const other of Object.keys(st.items)) if (other !== id) stop(sid, other, now);
  const it = st.items[id] || (st.items[id] = { acc: 0, startedAt: null });
  if (!it.startedAt) it.startedAt = now;
  save(sid);
}
export function clear(sid) { mem.delete(sid); try { localStorage.removeItem(key(sid)); } catch { /* abaikan */ } }
