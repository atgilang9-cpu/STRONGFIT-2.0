// Timer istirahat global. Memakai waktu absolut (endAt) sehingga tetap akurat
// walau tab di latar belakang. Berbunyi + getar + notifikasi saat selesai.
import { toast } from './ui.js';

const subs = new Set();
let st = { active: false, paused: false, endAt: 0, remaining: 0, total: 0, label: '' };
let iv = null;
let audioCtx = null;

export const getTimer = () => ({ ...st, remaining: st.paused ? st.remaining : Math.max(0, Math.ceil((st.endAt - Date.now()) / 1000)) });
export const subscribe = (fn) => { subs.add(fn); fn(getTimer()); return () => subs.delete(fn); };
const emit = () => { const s = getTimer(); subs.forEach((f) => f(s)); };

function loop() {
  clearInterval(iv);
  iv = setInterval(() => {
    if (!st.active || st.paused) return;
    if (Date.now() >= st.endAt) { finish(); return; }
    emit();
  }, 250);
}

export function startTimer(seconds, label = '') {
  if (!(seconds > 0)) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); // dibuat saat gestur pengguna
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  } catch { /* abaikan */ }
  st = { active: true, paused: false, endAt: Date.now() + seconds * 1000, remaining: seconds, total: seconds, label };
  loop(); emit();
}
export function pauseTimer() {
  if (!st.active || st.paused) return;
  st.remaining = Math.max(0, Math.ceil((st.endAt - Date.now()) / 1000));
  st.paused = true; emit();
}
export function resumeTimer() {
  if (!st.active || !st.paused) return;
  st.endAt = Date.now() + st.remaining * 1000; st.paused = false; emit();
}
export function addTime(sec) {
  if (!st.active) return;
  if (st.paused) st.remaining += sec; else st.endAt += sec * 1000;
  st.total += sec; emit();
}
export function skipTimer() { st = { ...st, active: false, paused: false }; clearInterval(iv); emit(); }

function beep() {
  try {
    if (!audioCtx) return;
    [0, 0.25, 0.5].forEach((d) => {
      const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.15;
      o.connect(g); g.connect(audioCtx.destination);
      o.start(audioCtx.currentTime + d); o.stop(audioCtx.currentTime + d + 0.15);
    });
  } catch { /* abaikan */ }
}

function finish() {
  const label = st.label;
  st = { ...st, active: false, paused: false, remaining: 0 };
  clearInterval(iv); emit();
  beep();
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* abaikan */ }
  toast(`Waktu istirahat selesai${label ? `: ${label}` : ''}. Lanjut set berikutnya!`, 'success', 6000);
  try { if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification('STRONGFIT', { body: 'Waktu istirahat selesai. Saatnya set berikutnya.' }); } catch { /* abaikan */ }
}
