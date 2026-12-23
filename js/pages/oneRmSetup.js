// Langkah "1RM acuan": dipakai di onboarding dan di halaman Program.
// Pengguna mengisi beban dan repetisi terbaik tiap angkatan utama. Repetisi 1 dianggap 1RM langsung,
// repetisi lebih dari 1 diestimasi dengan rumus Epley. Setelah disimpan, tampil acuan intensitas & volume.
import { h, mount, btn, parseNum, toast, guard, num, errMsg } from '../lib/ui.js';
import { epley, epleyWarning, loadFromPct, intensityGuide, GOAL_LABEL, EXPERIENCE_LABEL } from '../lib/logic.js';

const LIFT_ORDER = ['squat', 'bench', 'deadlift', 'ohp', 'row'];

export function guideView(ctx, lifts, latest, { onDone, doneLabel }) {
  const { profile, settings } = ctx.state;
  const g = intensityGuide({ goal: profile.goal, experience: profile.experience });
  const step = Number(settings.rounding_kg);
  const have = lifts.filter((e) => latest.get(e.id));
  return h('div', { class: 'stack' },
    h('div', { class: 'notice' }, `Tujuan ${GOAL_LABEL[profile.goal]} · ${EXPERIENCE_LABEL[profile.experience]}. Persentase di bawah adalah titik awal; sisa repetisi (RIR) dan kondisi hari itu tetap jadi penentu.`),
    h('div', { class: 'tablewrap' }, h('table', { class: 'tbl' },
      h('thead', null, h('tr', null, h('th', null, 'Repetisi'), h('th', null, '% 1RM'), h('th', null, 'RIR'), have.map((e) => h('th', null, e.name)))),
      h('tbody', null, g.rows.map((r) => h('tr', null,
        h('td', null, r.reps), h('td', null, `${r.pct}%`), h('td', null, r.rir),
        have.map((e) => h('td', null, `${num(loadFromPct(Number(latest.get(e.id).value_kg), r.pct / 100, step).rounded)} kg`))))))),
    h('p', { class: 'muted small' }, `Volume: ${g.volume}`),
    h('div', { class: 'row end' }, btn(doneLabel, onDone, 'primary')));
}

export async function oneRmSetup(ctx, { onDone, doneLabel = 'Lanjut', allowSkip = true } = {}) {
  const { api, state } = ctx;
  const lifts = LIFT_ORDER.map((k) => state.exercises.find((e) => e.main_lift === k)).filter(Boolean);
  let latest = api.latestOneRM(await api.listOneRM());
  const box = h('div', { class: 'stack' });
  const err = h('div', { class: 'form-error', role: 'alert' });

  const rows = lifts.map((ex) => {
    const w = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'kg', 'aria-label': `Beban ${ex.name}` });
    const r = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'rep', 'aria-label': `Repetisi ${ex.name}` });
    const out = h('small', { class: 'muted' });
    const saved = latest.get(ex.id);
    const calc = () => {
      const wv = parseNum(w.value), rv = parseNum(r.value);
      if (w.value.trim() === '' && r.value.trim() === '') { out.textContent = saved ? `Tersimpan: ${num(Number(saved.value_kg))} kg` : ''; return null; }
      if (wv == null || wv <= 0 || wv > 1000) { out.textContent = 'Beban tidak valid (1-1000 kg).'; return { error: true }; }
      if (rv == null || !Number.isInteger(rv) || rv < 1 || rv > 20) { out.textContent = 'Repetisi: bilangan bulat 1-20.'; return { error: true }; }
      const val = epley(wv, rv);
      out.textContent = rv === 1 ? `1RM = ${num(val)} kg` : `Estimasi 1RM ≈ ${num(val)} kg`;
      return { ex, w: wv, r: rv, value: val };
    };
    w.addEventListener('input', calc); r.addEventListener('input', calc);
    calc();
    return { ex, calc, el: h('div', { class: 'onerm-row' }, h('strong', null, ex.name), h('div', { class: 'row gap' }, w, h('span', { class: 'muted' }, '×'), r), out) };
  });

  const form = () => mount(box,
    h('p', { class: 'muted' }, 'Isi beban dan jumlah repetisi terbaik yang pernah Anda angkat dengan teknik baik. Cukup isi gerakan yang Anda lakukan; yang lain boleh dikosongkan.'),
    h('div', { class: 'notice' }, 'Jika Anda sudah tahu 1RM, isi bebannya dan repetisi 1. ', epleyWarning(8)),
    rows.map((x) => x.el), err,
    h('div', { class: 'row between wrap' },
      allowSkip ? btn('Lewati, saya belum tahu', () => onDone?.(), 'ghost') : h('span'),
      btn('Simpan 1RM', (e) => guard(e.currentTarget, save), 'primary')));

  async function save() {
    err.textContent = '';
    const res = rows.map((x) => x.calc());
    if (res.some((x) => x?.error)) { err.textContent = 'Perbaiki isian yang tidak valid terlebih dahulu.'; return; }
    const todo = res.filter(Boolean);
    if (!todo.length) { err.textContent = 'Isi minimal satu gerakan, atau pilih "Lewati".'; return; }
    try {
      for (const t of todo) await api.saveOneRM({ exercise_id: t.ex.id, value_kg: t.value, method: t.r === 1 ? 'direct' : 'estimated', source_weight: t.w, source_reps: t.r });
      latest = api.latestOneRM(await api.listOneRM());
      toast('1RM tersimpan.', 'success');
      mount(box, guideView(ctx, lifts, latest, { onDone: () => onDone?.(), doneLabel }));
    } catch (e) { err.textContent = errMsg(e); }
  }

  form();
  return box;
}
