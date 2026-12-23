// Profil & Pengaturan: profil latihan, pembulatan beban, istirahat bawaan, akun, data contoh, dasar ilmiah.
import { h, mount, card, btn, field, select, toast, confirmDialog, guard, errMsg } from '../lib/ui.js';
import { ROUNDING_OPTIONS, REST_PRESETS } from '../lib/logic.js';
import { profileForm } from './profileForm.js';
import { REFERENCES } from '../data/references.js';
import { demoBadge } from '../lib/components.js';

export async function render(root, ctx) {
  const { api, state, sb } = ctx;
  let demo = await api.hasDemo();

  const profileCard = card('Profil & tujuan latihan',
    h('p', { class: 'muted small' }, 'Perubahan di sini tidak mengubah program yang sudah ada. Untuk membuat program baru sesuai pengaturan ini, buka menu Program Latihan.'),
    profileForm(state.profile, { showName: true, submitLabel: 'Simpan profil', onSubmit: async (payload) => {
      state.profile = await api.saveProfile(payload);
      toast('Profil disimpan.', 'success');
    } }));

  const step = select(ROUNDING_OPTIONS.map((s) => [s, `${String(s).replace('.', ',')} kg`]), Number(state.settings.rounding_kg));
  const rest = h('input', { type: 'text', inputmode: 'numeric', list: 'rest-defaults', value: state.settings.default_rest_sec });
  const prefCard = card('Pengaturan latihan',
    h('datalist', { id: 'rest-defaults' }, REST_PRESETS.map((r) => h('option', { value: r }))),
    h('div', { class: 'grid2' },
      field('Pembulatan beban', step, 'Sesuaikan dengan kelipatan piringan barbel atau mesin gym.'),
      field('Istirahat bawaan (detik)', rest, 'Dipakai sebagai acuan; tiap gerakan bisa diatur sendiri.')),
    h('div', { class: 'row end' }, btn('Simpan pengaturan', (e) => {
      const r = Number(String(rest.value).trim());
      if (!Number.isInteger(r) || r < 15 || r > 900) return toast('Istirahat bawaan harus 15-900 detik.', 'error');
      return guard(e.currentTarget, async () => { state.settings = await api.saveSettings({ rounding_kg: Number(step.value), default_rest_sec: r }); toast('Pengaturan disimpan.', 'success'); });
    }, 'primary')));

  const p1 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8 });
  const p2 = h('input', { type: 'password', autocomplete: 'new-password' });
  const accountCard = card('Akun',
    h('p', null, 'Email: ', h('strong', null, state.user.email)),
    h('div', { class: 'grid2' }, field('Password baru', p1, 'Minimal 8 karakter'), field('Ulangi password baru', p2)),
    h('div', { class: 'row between wrap' },
      btn('Ubah password', (e) => {
        if (p1.value.length < 8) return toast('Password minimal 8 karakter.', 'error');
        if (p1.value !== p2.value) return toast('Konfirmasi password tidak sama.', 'error');
        return guard(e.currentTarget, async () => { const { error } = await sb.auth.updateUser({ password: p1.value }); if (error) throw error; p1.value = ''; p2.value = ''; toast('Password diperbarui.', 'success'); });
      }),
      btn('Keluar', async () => { if (await confirmDialog('Keluar dari akun STRONGFIT?', { okText: 'Keluar' })) { const { error } = await sb.auth.signOut(); if (error) toast(errMsg(error), 'error'); } }, 'danger')));

  const demoBox = h('div');
  const drawDemo = () => mount(demoBox, demo
    ? [h('p', null, demoBadge(), ' Data contoh sedang aktif (8 minggu sesi, 1RM, dan berat badan). Data ini ditandai khusus dan terpisah dari data asli Anda.'),
      btn('Hapus semua data contoh', async (e) => { if (await confirmDialog('Hapus seluruh data contoh? Data latihan asli Anda tidak terpengaruh.', { danger: true, okText: 'Hapus data contoh' })) await guard(e.currentTarget, async () => { await api.clearDemo(); demo = false; toast('Data contoh dihapus.', 'success'); drawDemo(); }); }, 'danger')]
    : [h('p', { class: 'muted' }, 'Muat data contoh untuk mencoba grafik dan rekomendasi tanpa harus berlatih dulu. Data ditandai "DATA CONTOH" dan bisa dihapus sekali klik.'),
      btn('Muat data contoh', (e) => guard(e.currentTarget, async () => { const n = await api.seedDemo(state.exercises); demo = true; toast(`${n} sesi contoh dimuat.`, 'success'); drawDemo(); }))]);
  drawDemo();

  const refCard = card('Dasar ilmiah',
    h('p', { class: 'muted small' }, 'Rekomendasi aplikasi bersifat panduan umum, bukan aturan kaku dan bukan nasihat medis. Respons tiap orang berbeda; konsultasikan dengan tenaga kesehatan bila memiliki kondisi medis atau cedera.'),
    h('ol', { class: 'refs' }, REFERENCES.map((r) => h('li', null,
      `${r.authors} (${r.year}). ${r.title}. `, h('em', null, r.source), '. ',
      r.doi ? h('a', { href: `https://doi.org/${r.doi}`, target: '_blank', rel: 'noopener noreferrer' }, `doi:${r.doi}`) : null,
      h('div', { class: 'muted small' }, `Dipakai untuk: ${r.usedFor}`)))));

  mount(root,
    h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Profil & Pengaturan'))),
    profileCard, prefCard, accountCard, card('Data contoh', demoBox), refCard,
    h('p', { class: 'muted small center' }, 'STRONGFIT 2.0'));
}
