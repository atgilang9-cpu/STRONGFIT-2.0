// Komponen & helper data yang dipakai beberapa halaman.
import { h, num } from './ui.js';
import { MUSCLES, MUSCLE_LABEL, weeklySetsPerMuscle, volumeStatus, loadFromPct, explainExercise } from './logic.js';

// ---- preferensi tampilan data contoh (disimpan di browser) ----
export function showDemo() { try { return localStorage.getItem('sf_show_demo') !== '0'; } catch { return true; } }
export function setShowDemo(v) { try { localStorage.setItem('sf_show_demo', v ? '1' : '0'); } catch { /* abaikan */ } }

/** Sesi selesai + set selesai dalam N hari terakhir (null = semua), memperhatikan toggle data contoh. */
export async function loadWindow(api, days) {
  const from = days ? new Date(Date.now() - days * 86400000).toISOString() : null;
  const [sessions, sets] = await Promise.all([api.listFinishedSessions(from), api.listCompletedSets(from)]);
  const on = showDemo();
  const keep = sessions.filter((s) => on || !s.is_demo);
  const ids = new Set(keep.map((s) => s.id));
  return { sessions: keep, sets: sets.filter((s) => ids.has(s.session_id)), hasDemo: sessions.some((s) => s.is_demo) };
}

export const badge = (text, cls = '') => h('span', { class: `badge ${cls}` }, text);
export const demoBadge = () => badge('DATA CONTOH', 'demo');
export const stat = (label, value, sub) => h('div', { class: 'stat' }, h('small', null, label), h('strong', null, value), sub ? h('span', { class: 'muted' }, sub) : null);

/** Panel volume mingguan: set langsung per otot dari daftar hari program. */
export function volumePanel(days, exMap, goalLabel) {
  const w = weeklySetsPerMuscle(days, exMap);
  const max = Math.max(24, ...Object.values(w));
  return h('div', { class: 'volpanel' },
    h('h3', null, 'Volume mingguan per otot'),
    h('p', { class: 'muted small' }, 'Set langsung (otot utama) per minggu. Panduan umum: sekitar 10-20 set per otot per minggu efektif untuk hipertrofi; kebutuhan sebenarnya bergantung pada pemulihan, pengalaman, dan tujuan', goalLabel ? ` (${goalLabel})` : '', '.'),
    MUSCLES.map((m) => {
      const st = volumeStatus(w[m]);
      return h('div', { class: 'volrow' },
        h('span', { class: 'vl' }, MUSCLE_LABEL[m]),
        h('div', { class: 'vbar' }, h('div', { class: `vfill ${st.level}`, style: { width: `${Math.min(100, (w[m] / max) * 100)}%` } })),
        h('span', { class: `vn ${st.level}` }, `${w[m]} set`, h('small', null, ` ${st.label}`)));
    }));
}

export function muscleChips(ex, exMap) {
  const e = typeof ex === 'string' ? exMap.get(ex) : ex;
  if (!e) return null;
  return h('div', { class: 'chips' },
    e.primary ? h('span', { class: 'chip main' }, MUSCLE_LABEL[e.primary]) : null,
    (e.secondary || []).map((m) => h('span', { class: 'chip' }, MUSCLE_LABEL[m])));
}

/** Teks target satu gerakan, mis. "3 set × 6-10 rep · RIR 3 · istirahat 150 dtk". */
export function targetText({ sets, target_sets, rep_min, rep_max, target_rir, rest_sec, pct_1rm }) {
  const s = target_sets ?? sets; // sesi aktif: 'sets' berisi array set, bukan jumlah target
  const reps = rep_min === rep_max ? `${rep_min}` : `${rep_min}-${rep_max}`;
  return [`${s} set × ${reps} rep`, target_rir != null ? `RIR ${target_rir}` : null, pct_1rm ? `${Math.round(pct_1rm * 100)}% 1RM` : null, `istirahat ${rest_sec} dtk`].filter(Boolean).join(' · ');
}

/** Chart.js dengan tema gelap. Pemanggil bertanggung jawab memanggil chart.destroy(). */
export function makeChart(canvas, config) {
  if (!window.Chart) return null;
  const C = window.Chart;
  C.defaults.color = '#9a9aa3';
  C.defaults.borderColor = '#26262b';
  C.defaults.font.family = getComputedStyle(document.body).fontFamily;
  return new C(canvas, config);
}
export const CHART = { green: '#39ff7a', green2: '#1fbf5a', blue: '#5aa9ff', amber: '#ffc14d', rose: '#ff6b8a', violet: '#a78bfa' };

/** Satu gerakan rekomendasi: target, beban dari 1RM, alasan, dan cara melakukan. rm = Map dari api.latestOneRM. */
export function recommendedExercise(e, ex, { rm, step = 2.5, experience = 'beginner' } = {}) {
  if (!ex) return null;
  const oneRm = rm?.get(e.exercise_id)?.value_kg;
  let load = null;
  if (e.pct_1rm) {
    const pct = Math.round(e.pct_1rm * 100);
    load = oneRm ? `${pct}% dari 1RM ${num(Number(oneRm))} kg ≈ ${num(loadFromPct(Number(oneRm), Number(e.pct_1rm), step).rounded)} kg` : `${pct}% 1RM (isi 1RM agar beban dihitung otomatis)`;
  }
  return h('li', { class: 'recex' },
    h('div', { class: 'row between wrap' }, h('strong', null, ex.name), muscleChips(ex)),
    h('div', { class: 'small' }, targetText(e)),
    load ? h('div', { class: 'small load' }, load) : null,
    h('p', { class: 'small muted' }, explainExercise(ex, { experience })),
    ex.cue ? h('details', null, h('summary', null, 'Cara melakukan'), h('p', { class: 'small' }, ex.cue)) : null);
}
