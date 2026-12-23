// 1RM Calculator: input langsung / estimasi Epley, tabel beban per persentase, rekomendasi intensitas.
import { h, mount, card, btn, field, parseNum, toast, confirmDialog, guard, num, kg, fmtDate, errMsg, select } from '../lib/ui.js';
import { epley, epleyWarning, loadFromPct, repsAtPct, PRESET_PCTS, ROUNDING_OPTIONS, recommendIntensity, GOAL_LABEL } from '../lib/logic.js';
import { badge, demoBadge } from '../lib/components.js';

export async function render(root, ctx) {
  const { api, state } = ctx;
  const { profile, exMap } = state;
  let step = Number(state.settings.rounding_kg);
  let records = await api.listOneRM();
  let latest = api.latestOneRM(records);

  const mains = state.exercises.filter((e) => e.main_lift);
  const others = state.exercises.filter((e) => !e.main_lift);
  const exSel = h('select', { 'aria-label': 'Gerakan', onchange: () => { updateResult(); } },
    h('optgroup', { label: 'Angkatan utama' }, mains.map((e) => h('option', { value: e.id }, e.name))),
    h('optgroup', { label: 'Gerakan lain' }, others.map((e) => h('option', { value: e.id }, e.name))));
  exSel.value = mains[0]?.id || state.exercises[0]?.id;

  let mode = 'estimate';
  const wIn = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'mis. 60', 'aria-label': 'Beban', oninput: () => updateResult() });
  const rIn = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'mis. 8', 'aria-label': 'Repetisi', oninput: () => updateResult() });
  const dIn = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'mis. 100', 'aria-label': '1RM', oninput: () => updateResult() });
  const modeBar = h('div', { class: 'tabs' });
  const inputsBox = h('div', { class: 'stack' });
  const resultBox = h('div', { class: 'resultbox' });
  const tableBox = h('div');
  const recordsBox = h('div');
  const recBox = h('div');
  const customPct = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'mis. 72', 'aria-label': 'Persentase khusus', oninput: () => updateTable() });
  const repsTarget = h('input', { type: 'text', inputmode: 'numeric', value: profile.goal === 'strength' ? 5 : 10, 'aria-label': 'Target repetisi', oninput: () => updateTable() });
  const goalSel = select(Object.entries(GOAL_LABEL), profile.goal, { 'aria-label': 'Tujuan', onchange: () => updateTable() });
  const stepSel = select(ROUNDING_OPTIONS.map((s) => [s, `${String(s).replace('.', ',')} kg`]), step, { 'aria-label': 'Pembulatan beban', onchange: async (e) => {
    step = Number(e.target.value);
    try { state.settings = await api.saveSettings({ rounding_kg: step }); } catch (er) { toast(errMsg(er), 'error'); }
    updateTable();
  } });

  let current = null; // {value, method, w, r}

  function drawMode() {
    mount(modeBar, [['estimate', 'Estimasi dari beban × repetisi'], ['direct', 'Masukkan 1RM langsung']].map(([k, l]) => h('button', { type: 'button', class: `tab ${mode === k ? 'on' : ''}`, onclick: () => { mode = k; drawMode(); updateResult(); } }, l)));
    mount(inputsBox, mode === 'estimate'
      ? h('div', { class: 'grid2' }, field('Beban yang diangkat (kg)', wIn), field('Repetisi yang berhasil', rIn, 'Gunakan set submaksimal dengan teknik baik (idealnya 3-8 repetisi).'))
      : field('Hasil 1RM (kg)', dIn, 'Isi hanya bila Anda benar-benar sudah mengujinya dengan aman dan didampingi spotter.'));
  }

  function compute() {
    if (mode === 'direct') {
      const v = parseNum(dIn.value);
      if (dIn.value.trim() === '') return null;
      if (v == null || v < 1 || v > 1000) return { error: '1RM harus antara 1 dan 1000 kg.' };
      return { value: v, method: 'direct' };
    }
    const w = parseNum(wIn.value), r = parseNum(rIn.value);
    if (wIn.value.trim() === '' && rIn.value.trim() === '') return null;
    if (w == null || w <= 0 || w > 1000) return { error: 'Beban harus lebih dari 0 dan maksimal 1000 kg.' };
    if (r == null || !Number.isInteger(r) || r < 1) return { error: 'Repetisi harus bilangan bulat minimal 1.' };
    if (r > 20) return { error: 'Estimasi tidak dapat diandalkan di atas 20 repetisi. Gunakan set dengan repetisi lebih rendah.' };
    return { value: epley(w, r), method: 'estimated', w, r };
  }

  function updateResult() {
    current = compute();
    const ex = exMap.get(exSel.value);
    const saved = latest.get(exSel.value);
    if (!current) {
      mount(resultBox, h('p', { class: 'muted' }, saved ? `1RM tersimpan untuk ${ex.name}: ${kg(Number(saved.value_kg))} (${fmtDate(saved.recorded_at)}).` : 'Isi data di atas untuk melihat hasil.'));
    } else if (current.error) {
      mount(resultBox, h('div', { class: 'form-error', role: 'alert' }, current.error));
    } else {
      mount(resultBox,
        h('div', { class: 'big' }, num(current.value), h('small', null, ' kg'), ' ', badge(current.method === 'estimated' ? 'Estimasi Epley' : 'Hasil uji langsung')),
        current.method === 'estimated' ? h('p', { class: 'muted small' }, `Rumus: ${num(current.w)} × (1 + ${current.r} / 30) = ${num(current.value)} kg`) : null,
        current.method === 'estimated' ? h('div', { class: 'notice' }, epleyWarning(current.r)) : null,
        btn(`Simpan sebagai 1RM ${ex.name}`, (e) => guard(e.currentTarget, async () => {
          await api.saveOneRM({ exercise_id: ex.id, value_kg: current.value, method: current.method, source_weight: current.w, source_reps: current.r });
          records = await api.listOneRM(); latest = api.latestOneRM(records);
          toast(`1RM ${ex.name} tersimpan.`, 'success');
          drawRecords(); updateResult();
        }), 'primary'));
    }
    updateTable();
  }

  function baseValue() {
    if (current && !current.error) return current.value;
    const s = latest.get(exSel.value);
    return s ? Number(s.value_kg) : null;
  }

  function updateTable() {
    const base = baseValue();
    const ex = exMap.get(exSel.value);
    if (base == null) { mount(tableBox, h('p', { class: 'muted' }, 'Masukkan atau simpan 1RM terlebih dahulu untuk menghitung beban latihan.')); mount(recBox); return; }
    const cp = parseNum(customPct.value);
    const pcts = [...PRESET_PCTS];
    if (cp != null && cp >= 30 && cp <= 100 && !pcts.includes(cp / 100)) pcts.push(cp / 100);
    pcts.sort((a, b) => a - b);
    mount(tableBox,
      h('p', { class: 'muted small' }, `Dasar perhitungan: 1RM ${ex.name} = ${kg(base)}${current && !current.error ? ' (nilai yang sedang dihitung)' : ' (tersimpan)'}. Beban = 1RM × persentase.`),
      h('div', { class: 'tablewrap' }, h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, h('th', null, '% 1RM'), h('th', null, 'Beban'), h('th', null, `Dibulatkan (${String(step).replace('.', ',')} kg)`), h('th', null, 'Perkiraan repetisi'))),
        h('tbody', null, pcts.map((p) => { const l = loadFromPct(base, p, step); return h('tr', { class: cp != null && cp / 100 === p ? 'hl' : '' }, h('td', null, `${Math.round(p * 100)}%`), h('td', null, kg(l.raw)), h('td', null, h('strong', null, kg(l.rounded))), h('td', { class: 'muted' }, `≈ ${repsAtPct(p)}`)); })))),
      field('Persentase khusus (30-100)', customPct),
      h('p', { class: 'muted small' }, 'Perkiraan repetisi memakai Epley terbalik dan hanya gambaran kasar; kemampuan tiap orang berbeda.'));

    const reps = parseNum(repsTarget.value);
    if (reps == null || !Number.isInteger(reps) || reps < 1 || reps > 30) { mount(recBox, h('p', { class: 'muted' }, 'Isi target repetisi 1-30.')); return; }
    const rec = recommendIntensity({ goal: goalSel.value, experience: profile.experience, reps });
    const l = loadFromPct(base, rec.pct, step);
    mount(recBox,
      h('div', { class: 'big' }, `±${Math.round(rec.pct * 100)}%`, h('small', null, ` 1RM ≈ ${num(l.rounded)} kg · RIR ${rec.rir}`)),
      h('ul', { class: 'plain' }, rec.reasons.map((r) => h('li', null, r))),
      h('div', { class: 'notice' }, 'Persentase 1RM hanyalah titik awal. Sesuaikan dengan RIR/RPE, teknik, dan kondisi Anda hari itu; jangan memaksa beban bila repetisi target tidak tercapai dengan baik.'));
  }

  function drawRecords() {
    const first = new Set();
    mount(recordsBox, records.length
      ? h('div', { class: 'tablewrap' }, h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, h('th', null, 'Gerakan'), h('th', null, '1RM'), h('th', null, 'Metode'), h('th', null, 'Tanggal'), h('th'))),
        h('tbody', null, records.map((r) => {
          const isLatest = !first.has(r.exercise_id); first.add(r.exercise_id);
          return h('tr', null,
            h('td', null, exMap.get(r.exercise_id)?.name, ' ', isLatest ? badge('Terbaru', 'up') : null, r.is_demo ? demoBadge() : null),
            h('td', null, h('strong', null, kg(Number(r.value_kg)))),
            h('td', { class: 'muted' }, r.method === 'estimated' ? `Estimasi (${num(Number(r.source_weight))}×${r.source_reps})` : 'Langsung'),
            h('td', { class: 'muted' }, fmtDate(r.recorded_at)),
            h('td', null, btn('Hapus', async (e) => { if (await confirmDialog('Hapus catatan 1RM ini?', { danger: true, okText: 'Hapus' })) await guard(e.target, async () => { await api.deleteOneRM(r.id); records = await api.listOneRM(); latest = api.latestOneRM(records); drawRecords(); updateResult(); }); }, 'small danger')));
        }))))
      : h('p', { class: 'muted' }, 'Belum ada 1RM tersimpan.'));
  }

  drawMode(); drawRecords(); updateResult();
  mount(root,
    h('div', { class: 'page-head' }, h('div', null, h('h1', null, '1RM Calculator'), h('p', { class: 'muted' }, 'Tentukan beban latihan dari persentase 1RM. Pemula tidak perlu menguji 1RM maksimal.'))),
    card('Hitung / catat 1RM', field('Gerakan', exSel), modeBar, inputsBox, resultBox),
    card('Beban latihan dari % 1RM', h('div', { class: 'grid2' }, field('Pembulatan beban', stepSel, 'Sesuaikan dengan kelipatan piringan barbel atau mesin.')), tableBox),
    card('Rekomendasi intensitas', h('div', { class: 'grid2' }, field('Target repetisi', repsTarget), field('Tujuan', goalSel)), recBox),
    card('Riwayat 1RM', recordsBox));
}
