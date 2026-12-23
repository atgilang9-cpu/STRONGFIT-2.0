// Progress: grafik interaktif (beban, repetisi, estimasi 1RM, volume, set per otot, frekuensi, berat badan).
import { h, mount, card, btn, field, parseNum, toast, confirmDialog, guard, empty, num, kg, fmtDate, errMsg } from '../lib/ui.js';
import { RANGE_DAYS, RANGE_LABEL, BUCKET_MODE, bucketKey, setVolume, exerciseSeries, setsPerMuscleByWeek, MUSCLES, MUSCLE_LABEL, ymd } from '../lib/logic.js';
import { loadWindow, showDemo, setShowDemo, makeChart, CHART, demoBadge } from '../lib/components.js';

function bucketKeys(days, mode) {
  const keys = []; const seen = new Set();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = bucketKey(d, mode);
    if (!seen.has(k)) { seen.add(k); keys.push(k); }
  }
  return keys;
}
function labelOf(key, mode) {
  if (mode === 'month') { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('id-ID', { month: 'short', year: '2-digit' }); }
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

export async function render(root, ctx) {
  const { api, state } = ctx;
  const { exMap } = state;
  let range = 'month';
  let metric = 'weight';
  let exId = null;
  let charts = [];
  ctx.onLeave(() => { charts.forEach((c) => c.destroy()); charts = []; });

  const controls = h('div');
  const content = h('div', { class: 'stack' });

  const chartCard = (title, sub, config, note) => {
    const canvas = h('canvas', { role: 'img', 'aria-label': title });
    const box = h('div', { class: 'chartbox' }, canvas);
    const c = window.Chart ? makeChart(canvas, config) : null;
    if (c) charts.push(c);
    return card(title, sub ? h('p', { class: 'muted small' }, sub) : null, window.Chart ? box : h('p', { class: 'muted' }, 'Library grafik (Chart.js) gagal dimuat dari CDN. Periksa koneksi internet lalu muat ulang.'), note ? h('p', { class: 'muted small' }, note) : null);
  };
  const baseOpts = (extra = {}) => ({ responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false } }, ...extra });

  function drawControls(hasDemo) {
    mount(controls, card(null,
      h('div', { class: 'row between wrap' },
        h('div', { class: 'tabs' }, Object.entries(RANGE_LABEL).map(([k, l]) => h('button', { type: 'button', class: `tab ${range === k ? 'on' : ''}`, onclick: () => { range = k; draw(); } }, l))),
        hasDemo ? h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: showDemo(), onchange: (e) => { setShowDemo(e.target.checked); draw(); } }), 'Tampilkan data contoh') : null)));
  }

  async function draw() {
    charts.forEach((c) => c.destroy()); charts = [];
    mount(content, h('div', { class: 'loading' }, h('span', { class: 'spin' }), 'Memuat grafik...'));
    const days = RANGE_DAYS[range];
    const mode = BUCKET_MODE[range];
    const [win, bwAll] = await Promise.all([loadWindow(api, days), api.listBodyWeight()]);
    drawControls(win.hasDemo);
    const cutoff = ymd(new Date(Date.now() - days * 86400000));
    const bw = bwAll.filter((r) => (showDemo() || !r.is_demo) && r.recorded_at >= cutoff);
    const { sets, sessions } = win;

    const blocks = [];
    if (!sets.length) {
      blocks.push(empty('Belum ada data latihan pada rentang ini', 'Selesaikan sesi latihan di menu Workout, atau pilih rentang waktu yang lebih panjang. Untuk mencoba tampilan, Anda dapat memuat data contoh di Profil & Pengaturan.', h('a', { class: 'btn primary', href: '#/workout' }, 'Mulai latihan')));
    } else {
      // ---- grafik per gerakan
      const ids = [...new Set(sets.map((s) => s.exercise_id))].sort((a, b) => ((exMap.get(b)?.main_lift ? 1 : 0) - (exMap.get(a)?.main_lift ? 1 : 0)) || (exMap.get(a)?.name || '').localeCompare(exMap.get(b)?.name || ''));
      if (!ids.includes(exId)) exId = ids[0];
      const series = exerciseSeries(sets, exId);
      const exSel = h('select', { 'aria-label': 'Gerakan', value: exId, onchange: (e) => { exId = e.target.value; draw(); } }, ids.map((i) => h('option', { value: i }, exMap.get(i)?.name || 'Gerakan')));
      const M = { weight: ['Beban tertinggi per sesi (kg)', (s) => s.maxWeight, CHART.green], reps: ['Rata-rata repetisi per set', (s) => s.avgReps, CHART.blue], e1rm: ['Estimasi 1RM (Epley, kg)', (s) => s.e1rm, CHART.amber] }[metric];
      const metricTabs = h('div', { class: 'tabs' }, [['weight', 'Beban'], ['reps', 'Repetisi'], ['e1rm', 'Estimasi 1RM']].map(([k, l]) => h('button', { type: 'button', class: `tab ${metric === k ? 'on' : ''}`, onclick: () => { metric = k; draw(); } }, l)));
      blocks.push(h('div', null,
        card('Perkembangan per gerakan', h('div', { class: 'row gap wrap' }, field('Gerakan', exSel)), metricTabs),
        chartCard(M[0], `${series.length} sesi pada rentang ini`, {
          type: 'line',
          data: { labels: series.map((s) => fmtDate(s.date, { day: 'numeric', month: 'short' })), datasets: [{ label: M[0], data: series.map(M[1]), borderColor: M[2], backgroundColor: `${M[2]}33`, pointBackgroundColor: M[2], tension: 0.25, fill: true, spanGaps: true }] },
          options: baseOpts({ scales: { y: { beginAtZero: false, grace: '10%' } } }),
        }, metric === 'e1rm' ? 'Estimasi dihitung dari set 1-12 repetisi; hanya perkiraan, bukan hasil uji 1RM.' : null)));

      // ---- volume per bucket
      const keys = bucketKeys(days, mode);
      const vol = Object.fromEntries(keys.map((k) => [k, 0]));
      for (const s of sets) { const k = bucketKey(s.performed_at, mode); if (k in vol) vol[k] += setVolume(s); }
      const total = sets.reduce((a, s) => a + setVolume(s), 0);
      blocks.push(chartCard('Total volume latihan', `Volume = beban × repetisi × set. Total pada rentang ini: ${num(Math.round(total))} kg.`, {
        type: 'bar', data: { labels: keys.map((k) => labelOf(k, mode)), datasets: [{ label: 'Volume (kg)', data: keys.map((k) => Math.round(vol[k])), backgroundColor: CHART.green2, borderRadius: 4 }] },
        options: baseOpts({ scales: { y: { beginAtZero: true } } }),
      }));

      // ---- volume per gerakan (tabel)
      const per = new Map();
      for (const s of sets) {
        const o = per.get(s.exercise_id) || { sets: 0, reps: 0, vol: 0, maxW: 0 };
        o.sets++; o.reps += Number(s.reps) || 0; o.vol += setVolume(s); o.maxW = Math.max(o.maxW, Number(s.weight_kg) || 0); per.set(s.exercise_id, o);
      }
      blocks.push(card('Volume per gerakan', h('p', { class: 'muted small' }, 'Volume tiap gerakan dibaca terpisah: 1 kg-repetisi pada squat tidak setara dengan pada curl. Gerakan berat badan (beban 0) tidak dihitung volumenya; lihat jumlah repetisinya.'),
        h('div', { class: 'tablewrap' }, h('table', { class: 'tbl' },
          h('thead', null, h('tr', null, h('th', null, 'Gerakan'), h('th', null, 'Set'), h('th', null, 'Total rep'), h('th', null, 'Beban maks'), h('th', null, 'Volume (kg)'))),
          h('tbody', null, [...per.entries()].sort((a, b) => b[1].vol - a[1].vol).map(([id, o]) => h('tr', null, h('td', null, exMap.get(id)?.name), h('td', null, o.sets), h('td', null, o.reps), h('td', null, o.maxW ? kg(o.maxW) : 'berat badan'), h('td', null, o.vol ? h('strong', null, num(Math.round(o.vol))) : '-'))))))));

      // ---- set per otot per minggu
      const byWeek = setsPerMuscleByWeek(sets, exMap);
      const weekKeys = bucketKeys(days, 'week');
      const avg = MUSCLES.map((m) => Math.round((weekKeys.reduce((a, k) => a + (byWeek.get(k)?.[m] || 0), 0) / weekKeys.length) * 10) / 10);
      const cur = byWeek.get(bucketKey(new Date(), 'week'));
      blocks.push(chartCard('Set per kelompok otot per minggu', 'Set langsung (otot utama gerakan). Panduan umum untuk hipertrofi: sekitar 10-20 set per otot per minggu.', {
        type: 'bar',
        data: { labels: MUSCLES.map((m) => MUSCLE_LABEL[m]), datasets: [
          { label: `Rata-rata per minggu (${weekKeys.length} minggu)`, data: avg, backgroundColor: CHART.green2, borderRadius: 4 },
          { label: 'Minggu ini', data: MUSCLES.map((m) => cur?.[m] || 0), backgroundColor: CHART.blue, borderRadius: 4 }] },
        options: baseOpts({ plugins: { legend: { display: true } }, scales: { y: { beginAtZero: true } } }),
      }));

      // ---- frekuensi
      const freq = Object.fromEntries(keys.map((k) => [k, 0]));
      for (const s of sessions) { const k = bucketKey(s.started_at, mode); if (k in freq) freq[k]++; }
      blocks.push(chartCard('Frekuensi latihan', `${sessions.length} sesi pada rentang ini${mode === 'week' ? ' (jumlah sesi per minggu)' : mode === 'month' ? ' (jumlah sesi per bulan)' : ''}.`, {
        type: 'bar', data: { labels: keys.map((k) => labelOf(k, mode)), datasets: [{ label: 'Sesi', data: keys.map((k) => freq[k]), backgroundColor: CHART.violet, borderRadius: 4 }] },
        options: baseOpts({ scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }),
      }));
    }

    // ---- berat badan (selalu tampil agar bisa diisi)
    const date = h('input', { type: 'date', value: ymd(new Date()), max: ymd(new Date()), 'aria-label': 'Tanggal' });
    const wt = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'kg', 'aria-label': 'Berat badan' });
    blocks.push(h('div', null,
      bw.length ? chartCard('Perkembangan berat badan', null, {
        type: 'line', data: { labels: bw.map((r) => fmtDate(r.recorded_at, { day: 'numeric', month: 'short' })), datasets: [{ label: 'Berat badan (kg)', data: bw.map((r) => Number(r.body_weight_kg)), borderColor: CHART.rose, backgroundColor: `${CHART.rose}33`, tension: 0.25, fill: true, pointBackgroundColor: CHART.rose }] },
        options: baseOpts({ scales: { y: { beginAtZero: false, grace: '5%' } } }),
      }) : null,
      card('Catat berat badan', h('div', { class: 'addrow' }, date, wt, btn('Simpan', (e) => {
        const v = parseNum(wt.value);
        if (v == null || v < 20 || v > 400) return toast('Berat badan harus antara 20 dan 400 kg.', 'error');
        if (!date.value) return toast('Pilih tanggal.', 'error');
        return guard(e.currentTarget, async () => { await api.addBodyWeight(date.value, v); toast('Berat badan dicatat.', 'success'); await draw(); });
      }, 'primary')),
      bw.length ? h('ul', { class: 'plain' }, [...bw].reverse().slice(0, 6).map((r) => h('li', null, h('span', null, fmtDate(r.recorded_at), r.is_demo ? demoBadge() : null), h('span', null, h('strong', null, kg(Number(r.body_weight_kg))), ' ', btn('×', async (ev) => { if (await confirmDialog('Hapus catatan berat badan ini?', { danger: true, okText: 'Hapus' })) await guard(ev.currentTarget, async () => { await api.deleteBodyWeight(r.id); await draw(); }); }, 'small ghost danger', { 'aria-label': 'Hapus catatan' }))))) : null)));

    mount(content, blocks);
  }

  mount(root, h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Progress'), h('p', { class: 'muted' }, 'Grafik dihitung dari set yang benar-benar Anda catat.')), h('a', { class: 'btn', href: '#/history' }, 'Ekspor laporan (CSV / PDF)')), controls, content);
  await draw();
}
