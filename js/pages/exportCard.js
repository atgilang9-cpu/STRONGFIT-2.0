// Kartu "Ekspor laporan": unduh CSV (detail set & ringkasan per gerakan) dan laporan PDF (lewat dialog cetak browser).
import { h, card, btn, field, select, toast, guard, errMsg, num, fmtDate } from '../lib/ui.js';
import { loadWindow, showDemo, demoBadge } from '../lib/components.js';
import { GOAL_LABEL, EXPERIENCE_LABEL, ymd } from '../lib/logic.js';
import { RANGE_OPTIONS, SET_HEADERS, EXERCISE_HEADERS, setRows, summarize, toCsv, fmt } from '../lib/report.js';

function download(filename, text) {
  const blob = new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' }); // BOM agar Excel membaca UTF-8
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename, style: { display: 'none' } });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function exportCard(ctx, { days = 30 } = {}) {
  const { api, state } = ctx;
  const range = select(RANGE_OPTIONS.map(([v, l]) => [v, l]), days, { 'aria-label': 'Rentang waktu' });
  const sepSel = select([[';', 'Titik koma (disarankan untuk Excel Indonesia)'], [',', 'Koma (Google Sheets / Excel bahasa Inggris)']], ';', { 'aria-label': 'Pemisah CSV' });

  async function collect() {
    const d = Number(range.value) || null;
    const win = await loadWindow(api, d);
    const from = d ? new Date(Date.now() - d * 86400000) : null;
    let bw = [];
    try { bw = (await api.listBodyWeight()).filter((x) => (showDemo() || !x.is_demo) && (!from || new Date(x.recorded_at) >= new Date(ymd(from)))); } catch (e) { console.warn(e); }
    return { win, from, summary: summarize({ sessions: win.sessions, sets: win.sets, exMap: state.exMap, bodyWeights: bw, from }) };
  }
  const empty = (s) => { if (!s.sessionCount) { toast('Tidak ada sesi latihan pada rentang ini.', 'info'); return true; } return false; };
  const stamp = () => ymd(new Date());

  const csvSets = (e) => guard(e.currentTarget, async () => {
    const { win, summary } = await collect(); if (empty(summary)) return;
    const o = { sep: sepSel.value, decimal: sepSel.value === ';' ? ',' : '.' };
    download(`strongfit-detail-set-${stamp()}.csv`, toCsv(SET_HEADERS, setRows({ sessions: win.sessions, sets: win.sets, exMap: state.exMap }), o));
    toast('CSV detail set diunduh.', 'success');
  });
  const csvEx = (e) => guard(e.currentTarget, async () => {
    const { summary } = await collect(); if (empty(summary)) return;
    const o = { sep: sepSel.value, decimal: sepSel.value === ';' ? ',' : '.' };
    download(`strongfit-ringkasan-gerakan-${stamp()}.csv`, toCsv(EXERCISE_HEADERS, summary.perExercise.map((x) => [x.name, x.muscle, x.sets, Math.round(x.volume), x.topWeight || null, x.bestE1rm]), o));
    toast('CSV ringkasan per gerakan diunduh.', 'success');
  });
  const pdf = (e) => guard(e.currentTarget, async () => {
    const { summary } = await collect(); if (empty(summary)) return;
    printReport(buildReport(summary, state));
  });

  return card('Ekspor laporan',
    h('p', { class: 'muted small' }, 'Unduh data latihan Anda sebagai CSV (untuk Excel / Google Sheets) atau simpan laporan sebagai PDF. Data contoh hanya disertakan bila toggle data contoh aktif.'),
    h('div', { class: 'grid2' }, field('Rentang waktu', range), field('Pemisah CSV', sepSel)),
    h('div', { class: 'row gap wrap' }, btn('Unduh CSV (detail set)', csvSets), btn('Unduh CSV (ringkasan gerakan)', csvEx), btn('Simpan laporan PDF', pdf, 'primary')),
    h('p', { class: 'muted small' }, 'PDF: dialog cetak akan terbuka. Pilih "Simpan sebagai PDF" (Safari/Chrome) sebagai tujuan.'));
}

// ---------------------------------------------------------------- laporan PDF (tata letak cetak)
const table = (head, rows) => h('table', { class: 'rp-table' }, h('thead', null, h('tr', null, head.map((x) => h('th', null, x)))), h('tbody', null, rows.map((r) => h('tr', null, r.map((c) => h('td', null, c))))));

export function buildReport(s, state) {
  const p = state.profile;
  const setsText = (sets) => sets.map((x) => `${fmt(x.weight)} × ${x.reps}`).join(', ');
  return h('div', { id: 'print-report' },
    h('h1', null, 'Laporan Latihan StrongFit'),
    h('p', { class: 'rp-meta' }, `${p.name ? `${p.name} · ` : ''}Periode ${s.period.from ? fmtDate(s.period.from) : '-'} sampai ${fmtDate(s.period.to)} · Dibuat ${fmtDate(new Date())}`),
    h('p', { class: 'rp-meta' }, `Tujuan: ${GOAL_LABEL[p.goal] || '-'} · Pengalaman: ${EXPERIENCE_LABEL[p.experience] || '-'}`),
    s.hasDemo ? h('p', { class: 'rp-warn' }, 'Perhatian: laporan ini memuat DATA CONTOH, bukan data latihan asli.') : null,
    h('h2', null, 'Ringkasan'),
    table(['Sesi', 'Hari latihan', 'Total set', 'Total volume (kg)', 'Rata-rata durasi'],
      [[s.sessionCount, s.activeDays, s.setCount, num(s.totalVolume), s.avgMinutes ? `${s.avgMinutes} menit` : '-']]),
    s.perExercise.length ? [h('h2', null, 'Per gerakan'),
      table(['Gerakan', 'Otot utama', 'Set', 'Volume (kg)', 'Beban tertinggi (kg)', 'Estimasi 1RM (kg)'],
        s.perExercise.map((x) => [x.name, x.muscle, x.sets, num(Math.round(x.volume)), x.topWeight ? fmt(x.topWeight) : '-', x.bestE1rm ? fmt(x.bestE1rm) : '-']))] : null,
    s.perMuscle.length ? [h('h2', null, 'Set per otot (total periode)'), table(['Otot', 'Set'], s.perMuscle.map((x) => [x.muscle, x.sets]))] : null,
    s.body ? [h('h2', null, 'Berat badan'),
      h('p', null, `${s.body.count} pencatatan: ${fmt(s.body.first)} kg → ${fmt(s.body.last)} kg (${s.body.delta > 0 ? '+' : ''}${fmt(s.body.delta)} kg)`)] : null,
    h('h2', null, 'Rincian sesi'),
    s.details.map((d) => h('div', { class: 'rp-session' },
      h('strong', null, `${fmtDate(d.date)} · ${d.name}${d.demo ? ' (DATA CONTOH)' : ''}`),
      h('span', { class: 'rp-meta' }, ` ${d.minutes ? `${d.minutes} menit · ` : ''}${d.sets} set · volume ${num(Math.round(d.volume))} kg`),
      d.exercises.length ? h('ul', null, d.exercises.map((x) => h('li', null, `${x.name}: ${setsText(x.sets)}`))) : null,
      d.notes ? h('p', { class: 'rp-meta' }, `Catatan: ${d.notes}`) : null)),
    h('p', { class: 'rp-foot' }, 'Estimasi 1RM memakai rumus Epley dan hanyalah perkiraan. Laporan ini bersifat informasi umum dan bukan nasihat medis.'));
}

export function printReport(el) {
  document.getElementById('print-report')?.remove();
  document.body.append(el);
  const old = document.title;
  document.title = `Laporan StrongFit ${ymd(new Date())}`;
  const cleanup = () => { el.remove(); document.title = old; window.removeEventListener('afterprint', cleanup); };
  window.addEventListener('afterprint', cleanup);
  try { window.print(); } catch (e) { cleanup(); toast(`Tidak bisa membuka dialog cetak: ${errMsg(e)}`, 'error'); }
}
