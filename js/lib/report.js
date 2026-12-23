// Logika murni (tanpa DOM) untuk ekspor CSV dan ringkasan laporan.
import { epley, setVolume, MUSCLES, MUSCLE_LABEL, ymd } from './logic.js';

export const RANGE_OPTIONS = [[7, '7 hari terakhir'], [30, '30 hari terakhir'], [90, '3 bulan terakhir'], [365, '1 tahun terakhir'], [0, 'Semua data']];

/** Angka dengan pemisah desimal pilihan; maksimal 2 desimal, tanpa nol di belakang. */
export function fmt(n, decimal = ',') {
  if (n == null || Number.isNaN(Number(n))) return '';
  const s = String(Math.round(Number(n) * 100) / 100);
  return decimal === ',' ? s.replace('.', ',') : s;
}

/** Sel CSV. Teks yang diawali = + - @ diberi tanda kutip agar tidak dijalankan sebagai rumus di Excel/Sheets. */
export function csvCell(v, { sep = ';', decimal = ',' } = {}) {
  if (v == null) return '';
  if (typeof v === 'number') return fmt(v, decimal);
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (s.includes('"') || s.includes(sep) || /[\r\n]/.test(s) || /^\s|\s$/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(headers, rows, opts = {}) {
  const sep = opts.sep || ';';
  return [headers, ...rows].map((r) => r.map((c) => csvCell(c, { ...opts, sep })).join(sep)).join('\r\n') + '\r\n';
}

const pad = (n) => String(n).padStart(2, '0');
const hhmm = (d) => `${pad(new Date(d).getHours())}:${pad(new Date(d).getMinutes())}`;

export const SET_HEADERS = ['Tanggal', 'Waktu', 'Sesi', 'Gerakan', 'Otot utama', 'Set ke', 'Beban (kg)', 'Repetisi', 'RIR', 'Volume (kg)', 'Estimasi 1RM (kg)', 'Data contoh'];

/** Satu baris per set selesai, urut waktu. */
export function setRows({ sessions, sets, exMap }) {
  const sMap = new Map(sessions.map((s) => [s.id, s]));
  return [...sets]
    .filter((x) => sMap.has(x.session_id))
    .sort((a, b) => new Date(a.performed_at) - new Date(b.performed_at) || a.set_number - b.set_number)
    .map((x) => {
      const s = sMap.get(x.session_id), ex = exMap.get(x.exercise_id);
      const w = Number(x.weight_kg), r = Number(x.reps);
      return [ymd(x.performed_at), hhmm(x.performed_at), s.name, ex?.name || 'Gerakan', MUSCLE_LABEL[ex?.primary] || '', x.set_number, w, r,
        x.rir == null ? null : Number(x.rir), setVolume(x) || 0, r >= 1 && r <= 12 && w > 0 ? epley(w, r) : null, s.is_demo ? 'Ya' : 'Tidak'];
    });
}

export const EXERCISE_HEADERS = ['Gerakan', 'Otot utama', 'Jumlah set', 'Volume total (kg)', 'Beban tertinggi (kg)', 'Estimasi 1RM terbaik (kg)'];

/** Ringkasan untuk laporan: total, per gerakan, per otot, berat badan, dan rincian sesi. */
export function summarize({ sessions, sets, exMap, bodyWeights = [], from = null, to = new Date() }) {
  const ids = new Set(sessions.map((s) => s.id));
  const mine = sets.filter((x) => ids.has(x.session_id));
  const perEx = new Map();
  const perMuscle = Object.fromEntries(MUSCLES.map((m) => [m, 0]));
  let totalVolume = 0;
  for (const x of mine) {
    const ex = exMap.get(x.exercise_id), vol = setVolume(x), w = Number(x.weight_kg), r = Number(x.reps);
    totalVolume += vol;
    if (ex?.primary in perMuscle) perMuscle[ex.primary]++;
    const e = perEx.get(x.exercise_id) || { name: ex?.name || 'Gerakan', muscle: MUSCLE_LABEL[ex?.primary] || '', sets: 0, volume: 0, topWeight: 0, bestE1rm: null };
    e.sets++; e.volume += vol;
    if (w > e.topWeight && r >= 1) e.topWeight = w;
    if (r >= 1 && r <= 12 && w > 0) { const v = epley(w, r); if (v && (e.bestE1rm == null || v > e.bestE1rm)) e.bestE1rm = v; }
    perEx.set(x.exercise_id, e);
  }
  const durations = sessions.filter((s) => s.finished_at).map((s) => (new Date(s.finished_at) - new Date(s.started_at)) / 60000).filter((d) => d > 0 && d < 600);
  const bw = [...bodyWeights].sort((a, b) => (a.recorded_at < b.recorded_at ? -1 : 1));
  const details = [...sessions].sort((a, b) => new Date(b.started_at) - new Date(a.started_at)).map((s) => {
    const ss = mine.filter((x) => x.session_id === s.id).sort((a, b) => new Date(a.performed_at) - new Date(b.performed_at));
    const order = [...new Set(ss.map((x) => x.exercise_id))];
    return {
      name: s.name, date: ymd(s.started_at), demo: !!s.is_demo, notes: s.notes || '',
      minutes: s.finished_at ? Math.max(1, Math.round((new Date(s.finished_at) - new Date(s.started_at)) / 60000)) : null,
      sets: ss.length, volume: ss.reduce((a, x) => a + setVolume(x), 0),
      exercises: order.map((id) => ({ name: exMap.get(id)?.name || 'Gerakan', sets: ss.filter((x) => x.exercise_id === id).map((x) => ({ weight: Number(x.weight_kg), reps: Number(x.reps) })) })),
    };
  });
  return {
    period: { from: from ? ymd(from) : (details.length ? details[details.length - 1].date : null), to: ymd(to) },
    sessionCount: sessions.length, setCount: mine.length, totalVolume: Math.round(totalVolume),
    activeDays: new Set(sessions.map((s) => ymd(s.started_at))).size,
    avgMinutes: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null,
    perExercise: [...perEx.values()].sort((a, b) => b.volume - a.volume || b.sets - a.sets),
    perMuscle: MUSCLES.map((m) => ({ muscle: MUSCLE_LABEL[m], sets: perMuscle[m] })).filter((x) => x.sets > 0),
    body: bw.length ? { count: bw.length, first: Number(bw[0].body_weight_kg), last: Number(bw[bw.length - 1].body_weight_kg), delta: Math.round((Number(bw[bw.length - 1].body_weight_kg) - Number(bw[0].body_weight_kg)) * 10) / 10, rows: bw } : null,
    details, hasDemo: sessions.some((s) => s.is_demo),
  };
}
