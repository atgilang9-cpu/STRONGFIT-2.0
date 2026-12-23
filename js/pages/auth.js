// Registrasi, login, lupa password, dan reset password (Supabase Auth).
import { h, mount, field, guard, toast } from '../lib/ui.js';

const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

function authMsg(error) {
  const m = error?.message || '';
  if (/invalid login credentials/i.test(m)) return 'Email atau password salah.';
  if (/email not confirmed/i.test(m)) return 'Email belum dikonfirmasi. Periksa kotak masuk (dan folder spam) Anda.';
  if (/already registered|already been registered/i.test(m)) return 'Email ini sudah terdaftar. Silakan masuk.';
  if (/rate limit|too many/i.test(m)) return 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.';
  if (/password.*(short|least|weak)/i.test(m)) return 'Password terlalu lemah atau terlalu pendek.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.';
  return m || 'Terjadi kesalahan. Coba lagi.';
}

export function renderAuth(root, mode, ctx) {
  const sb = ctx.sb;
  const err = h('div', { class: 'form-error', role: 'alert' });
  const info = h('div', { class: 'form-info', role: 'status' });
  const showErr = (m) => { err.textContent = m || ''; };
  const wrap = (title, sub, form, links) => mount(root, h('div', { class: 'auth' }, h('div', { class: 'auth-card' },
    h('div', { class: 'logo' }, 'STRONG', h('span', null, 'FIT')),
    h('h1', null, title), h('p', { class: 'muted' }, sub), form, err, info, h('div', { class: 'auth-links' }, links))));
  const a = (href, text) => h('a', { href }, text);
  const inp = (type, name, extra = {}) => h('input', { type, name, required: true, autocomplete: extra.autocomplete, minlength: extra.minlength, placeholder: extra.placeholder });

  if (mode === 'login') {
    const email = inp('email', 'email', { autocomplete: 'email', placeholder: 'nama@email.com' });
    const pass = inp('password', 'password', { autocomplete: 'current-password' });
    const submit = h('button', { class: 'btn primary block', type: 'submit' }, 'Masuk');
    const form = h('form', { novalidate: true, onsubmit: (e) => {
      e.preventDefault(); showErr('');
      if (!emailOk(email.value.trim())) return showErr('Masukkan alamat email yang valid.');
      if (!pass.value) return showErr('Masukkan password.');
      guard(submit, async () => {
        const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: pass.value });
        if (error) showErr(authMsg(error));
      });
    } }, field('Email', email), field('Password', pass), submit);
    return wrap('Masuk', 'Lanjutkan latihan Anda.', form, [a('#/forgot', 'Lupa password?'), h('span', null, ' · '), a('#/register', 'Buat akun baru')]);
  }

  if (mode === 'register') {
    const name = inp('text', 'name', { autocomplete: 'name', placeholder: 'Nama Anda' });
    const email = inp('email', 'email', { autocomplete: 'email', placeholder: 'nama@email.com' });
    const pass = inp('password', 'password', { autocomplete: 'new-password', minlength: 8 });
    const pass2 = inp('password', 'password2', { autocomplete: 'new-password' });
    const submit = h('button', { class: 'btn primary block', type: 'submit' }, 'Daftar');
    const form = h('form', { novalidate: true, onsubmit: (e) => {
      e.preventDefault(); showErr(''); info.textContent = '';
      if (name.value.trim().length < 2) return showErr('Nama minimal 2 karakter.');
      if (!emailOk(email.value.trim())) return showErr('Masukkan alamat email yang valid.');
      if (pass.value.length < 8) return showErr('Password minimal 8 karakter.');
      if (pass.value !== pass2.value) return showErr('Konfirmasi password tidak sama.');
      guard(submit, async () => {
        const { data, error } = await sb.auth.signUp({
          email: email.value.trim(), password: pass.value,
          options: { data: { name: name.value.trim() }, emailRedirectTo: `${location.origin}${location.pathname}` },
        });
        if (error) return showErr(authMsg(error));
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return showErr('Email ini sudah terdaftar. Silakan masuk.');
        if (!data.session) info.textContent = 'Akun dibuat. Kami mengirim email konfirmasi; klik tautan di dalamnya lalu masuk.';
      });
    } }, field('Nama', name), field('Email', email), field('Password', pass, 'Minimal 8 karakter'), field('Ulangi password', pass2), submit);
    return wrap('Buat akun', 'Data latihan Anda tersimpan terpisah dan aman di akun Anda.', form, [h('span', null, 'Sudah punya akun? '), a('#/login', 'Masuk')]);
  }

  if (mode === 'forgot') {
    const email = inp('email', 'email', { autocomplete: 'email', placeholder: 'nama@email.com' });
    const submit = h('button', { class: 'btn primary block', type: 'submit' }, 'Kirim tautan reset');
    const form = h('form', { novalidate: true, onsubmit: (e) => {
      e.preventDefault(); showErr(''); info.textContent = '';
      if (!emailOk(email.value.trim())) return showErr('Masukkan alamat email yang valid.');
      guard(submit, async () => {
        const { error } = await sb.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: `${location.origin}${location.pathname}` });
        if (error && !/not found/i.test(error.message)) return showErr(authMsg(error));
        info.textContent = 'Jika email terdaftar, tautan untuk mengatur ulang password sudah dikirim. Periksa kotak masuk Anda.';
      });
    } }, field('Email akun', email), submit);
    return wrap('Lupa password', 'Masukkan email akun Anda untuk menerima tautan reset.', form, [a('#/login', 'Kembali ke halaman masuk')]);
  }

  // reset
  const pass = inp('password', 'password', { autocomplete: 'new-password', minlength: 8 });
  const pass2 = inp('password', 'password2', { autocomplete: 'new-password' });
  const submit = h('button', { class: 'btn primary block', type: 'submit' }, 'Simpan password baru');
  const form = h('form', { novalidate: true, onsubmit: (e) => {
    e.preventDefault(); showErr('');
    if (pass.value.length < 8) return showErr('Password minimal 8 karakter.');
    if (pass.value !== pass2.value) return showErr('Konfirmasi password tidak sama.');
    guard(submit, async () => {
      const { error } = await sb.auth.updateUser({ password: pass.value });
      if (error) return showErr(authMsg(error));
      ctx.state.recovery = false;
      toast('Password berhasil diperbarui.', 'success');
      ctx.nav('/dashboard');
    });
  } }, field('Password baru', pass, 'Minimal 8 karakter'), field('Ulangi password baru', pass2), submit);
  wrap('Atur password baru', 'Buat password baru untuk akun Anda.', form, []);
}
