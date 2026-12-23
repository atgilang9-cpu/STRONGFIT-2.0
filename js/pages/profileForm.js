// Form profil dan pengaturan latihan: dipakai di onboarding dan halaman Profil.
import { h, field, parseNum, select } from '../lib/ui.js';
import { GOAL_LABEL, GOAL_DESC, EXPERIENCE_LABEL, EQUIPMENT_LABEL, SEX_LABEL } from '../lib/logic.js';

function radioCards(name, options, value) {
  let current = value;
  const el = h('div', { class: 'radio-cards', role: 'radiogroup' });
  const paint = () => el.querySelectorAll('.rc').forEach((n) => { const on = n.dataset.v === current; n.classList.toggle('on', on); n.setAttribute('aria-checked', String(on)); });
  for (const [v, title, desc] of options) {
    el.append(h('button', { type: 'button', class: 'rc', role: 'radio', 'data-v': v, onclick: () => { current = v; paint(); } },
      h('strong', null, title), desc ? h('small', null, desc) : null));
  }
  paint();
  return { el, get: () => current };
}

export function profileForm(p, { submitLabel, onSubmit, showName = false }) {
  const name = h('input', { type: 'text', value: p.name || '', maxlength: 60, autocomplete: 'name' });
  const age = h('input', { type: 'text', inputmode: 'numeric', value: p.age ?? '', placeholder: 'mis. 25' });
  const sex = select([['', 'Tidak ingin menyebutkan'], ...Object.entries(SEX_LABEL)], p.sex || '');
  const height = h('input', { type: 'text', inputmode: 'decimal', value: p.height_cm ?? '', placeholder: 'cm' });
  const weight = h('input', { type: 'text', inputmode: 'decimal', value: p.weight_kg ?? '', placeholder: 'kg' });
  const exp = radioCards('exp', Object.entries(EXPERIENCE_LABEL).map(([v, l]) => [v, l, { beginner: '< 1 tahun rutin berlatih', intermediate: '1-3 tahun', advanced: '> 3 tahun' }[v]]), p.experience || 'beginner');
  const goal = radioCards('goal', Object.entries(GOAL_LABEL).map(([v, l]) => [v, l, GOAL_DESC[v]]), p.goal || 'hypertrophy');
  const days = select([2, 3, 4, 5, 6].map((d) => [d, `${d} hari per minggu`]), p.days_per_week || 3);
  const minutes = h('input', { type: 'text', inputmode: 'numeric', value: p.session_minutes ?? 60, placeholder: 'menit' });
  const equip = radioCards('equip', Object.entries(EQUIPMENT_LABEL).map(([v, l]) => [v, l]), p.equipment || 'gym');
  const err = h('div', { class: 'form-error', role: 'alert' });
  const submit = h('button', { class: 'btn primary', type: 'submit' }, submitLabel);

  const form = h('form', { class: 'stack', novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    const a = parseNum(age.value), ht = parseNum(height.value), wt = parseNum(weight.value), mn = parseNum(minutes.value);
    const problems = [];
    if (showName && name.value.trim().length < 2) problems.push('Nama minimal 2 karakter.');
    if (a == null || !Number.isInteger(a) || a < 13 || a > 100) problems.push('Usia harus bilangan bulat 13-100 tahun.');
    if (ht == null || ht < 100 || ht > 250) problems.push('Tinggi badan harus antara 100 dan 250 cm.');
    if (wt == null || wt < 30 || wt > 300) problems.push('Berat badan harus antara 30 dan 300 kg.');
    if (mn == null || !Number.isInteger(mn) || mn < 20 || mn > 240) problems.push('Durasi latihan harus 20-240 menit.');
    if (problems.length) { err.textContent = problems.join(' '); err.scrollIntoView({ block: 'nearest' }); return; }
    submit.disabled = true;
    try {
      await onSubmit({
        ...(showName ? { name: name.value.trim() } : {}),
        age: a, sex: sex.value || null, height_cm: ht, weight_kg: wt,
        experience: exp.get(), goal: goal.get(), days_per_week: Number(days.value), session_minutes: mn, equipment: equip.get(),
      });
    } catch (ex) { err.textContent = ex.message || 'Gagal menyimpan.'; } finally { submit.disabled = false; }
  } },
    showName ? field('Nama', name) : null,
    h('div', { class: 'grid2' }, field('Usia (tahun)', age), field('Jenis kelamin (opsional)', sex)),
    h('div', { class: 'grid2' }, field('Tinggi badan (cm)', height), field('Berat badan (kg)', weight)),
    h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Pengalaman latihan'), exp.el),
    h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Tujuan latihan'), goal.el),
    h('div', { class: 'grid2' }, field('Hari latihan per minggu', days), field('Durasi tersedia per sesi (menit)', minutes)),
    h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Ketersediaan alat'), equip.el),
    err, h('div', { class: 'row end' }, submit));
  return form;
}
