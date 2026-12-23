// Pengaturan awal: (1) profil, (2) 1RM acuan, lalu program awal dibuat otomatis.
import { h, mount, toast } from '../lib/ui.js';
import { profileForm } from './profileForm.js';
import { oneRmSetup } from './oneRmSetup.js';
import { buildAutoProgram, ymd } from '../lib/logic.js';

export function renderOnboarding(root, ctx) {
  const { api, state } = ctx;
  const shell = (...kids) => mount(root, h('div', { class: 'auth' }, h('div', { class: 'auth-card wide' },
    h('div', { class: 'logo' }, 'STRONG', h('span', null, 'FIT')), ...kids)));

  async function finish() {
    const p = state.profile;
    try {
      const spec = buildAutoProgram({ goal: p.goal, experience: p.experience, days: p.days_per_week, minutes: p.session_minutes, equipment: p.equipment, exercises: state.exercises });
      const created = await api.createProgram(spec);
      state.settings = await api.saveSettings({ active_program_id: created.id });
      toast('Program awal dibuat. Anda bisa membuat program lain di menu Program Latihan.', 'success', 5000);
    } catch (e) {
      console.warn(e);
      toast(`Profil tersimpan, tetapi program awal belum dibuat: ${e.message}`, 'info', 6000);
    }
    ctx.nav('/dashboard');
    ctx.route();
  }

  async function step2() {
    const form = await oneRmSetup(ctx, { onDone: finish, doneLabel: 'Lanjut ke aplikasi' });
    shell(
      h('p', { class: 'steps muted small' }, 'Langkah 2 dari 2'),
      h('h1', null, 'Masukkan 1RM Anda'),
      h('p', { class: 'muted' }, '1RM (beban maksimal untuk 1 repetisi) dipakai sebagai acuan: aplikasi menghitung beban latihan dari persentase 1RM sesuai tujuan Anda. Tidak tahu 1RM? Isi beban dan repetisi terbaik Anda, aplikasi yang menghitung estimasinya. Anda bisa melewatinya dan mengisinya nanti di menu 1RM Calculator.'),
      form);
  }

  const form = profileForm(state.profile, {
    submitLabel: 'Simpan & lanjut',
    onSubmit: async (payload) => {
      state.profile = await api.saveProfile({ ...payload, onboarded: true });
      try { await api.addBodyWeight(ymd(new Date()), payload.weight_kg, 'Berat awal'); } catch (e) { console.warn(e); }
      await step2();
    },
  });
  shell(
    h('p', { class: 'steps muted small' }, 'Langkah 1 dari 2'),
    h('h1', null, `Selamat datang${state.profile.name ? `, ${state.profile.name}` : ''}!`),
    h('p', { class: 'muted' }, 'Lengkapi profil agar program dan rekomendasi sesuai dengan Anda. Semua ini dapat diubah kapan saja di Profil & Pengaturan.'),
    form);
}
