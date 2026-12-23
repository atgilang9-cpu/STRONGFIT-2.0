// STRONGFIT 2.0 - titik masuk: inisialisasi Supabase, sesi login, router, dan kerangka aplikasi.
import { SUPABASE_URL, SUPABASE_ANON_KEY, isConfigured } from './config.js';
import * as api from './lib/api.js';
import { h, mount, icon, spinner, errorBox, toast, errMsg, confirmDialog, fmtDur } from './lib/ui.js';
import * as timer from './lib/timer.js';
import { renderAuth } from './pages/auth.js';

const app = document.getElementById('app');
const state = { user: null, profile: null, settings: null, exercises: [], exMap: new Map(), recovery: false };
let sb = null;
let navToken = 0;
let cleanups = [];

const NAV = [
  ['/dashboard', 'Dashboard', 'dashboard'],
  ['/programs', 'Program Latihan', 'program'],
  ['/workout', 'Workout', 'workout'],
  ['/1rm', '1RM Calculator', 'calc'],
  ['/progress', 'Progress', 'progress'],
  ['/history', 'Riwayat', 'history'],
  ['/settings', 'Profil & Pengaturan', 'user'],
];
const BOTTOM = ['/dashboard', '/programs', '/workout', '/1rm', '/progress'];
const SHORT = { '/programs': 'Program', '/1rm': '1RM', '/dashboard': 'Beranda', '/workout': 'Workout', '/progress': 'Progres' };
const LOADERS = {
  '/dashboard': () => import('./pages/dashboard.js'),
  '/programs': () => import('./pages/programs.js'),
  '/workout': () => import('./pages/workout.js'),
  '/1rm': () => import('./pages/onerm.js'),
  '/progress': () => import('./pages/progress.js'),
  '/history': () => import('./pages/history.js'),
  '/settings': () => import('./pages/settings.js'),
};

const ctx = {
  state,
  get sb() { return sb; },
  api,
  nav: (path) => { location.hash = `#${path}`; },
  onLeave: (fn) => cleanups.push(fn),
  async refreshUserData() { await loadUserData(); },
  route: () => route(),
};

// ------------------------------------------------------------------ boot
async function boot() {
  if (!isConfigured()) return renderSetup();
  let createClient;
  try {
    ({ createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'));
  } catch (e) {
    return mount(app, errorBox('Gagal memuat library Supabase dari CDN. Periksa koneksi internet lalu muat ulang halaman.', () => location.reload()));
  }
  sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  sb.auth.onAuthStateChange((event, session) => {
    const prev = state.user?.id;
    state.user = session?.user ?? null;
    if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') return;
    if (event === 'PASSWORD_RECOVERY') { state.recovery = true; location.hash = '#/reset'; }
    else if (event === 'SIGNED_IN' && prev === state.user?.id) return;
    if (event === 'SIGNED_OUT') { state.profile = null; state.settings = null; state.recovery = false; timer.skipTimer(); location.hash = '#/login'; }
    setTimeout(route, 0); // jangan memanggil API Supabase di dalam callback ini
  });
  const { data } = await sb.auth.getSession();
  state.user = data.session?.user ?? null;
  window.addEventListener('hashchange', route);
  await route();
}

async function loadUserData() {
  api.initApi(sb, state.user.id);
  state.profile = await api.getProfile(state.user.user_metadata?.name || '');
  state.settings = await api.getSettings();
  state.exercises = await api.listExercises();
  state.exMap = api.exerciseMap(state.exercises);
}

// ------------------------------------------------------------------ router
async function route() {
  const token = ++navToken;
  cleanups.forEach((f) => { try { f(); } catch { /* abaikan */ } });
  cleanups = [];
  const path = (location.hash.replace(/^#/, '') || '/').split('?')[0];

  if (!state.user) { shellEl = null; return renderAuth(app, ['/register', '/forgot'].includes(path) ? path.slice(1) : 'login', ctx); }
  if (state.recovery || path === '/reset') { shellEl = null; return renderAuth(app, 'reset', ctx); }

  if (!state.profile) {
    mount(app, h('div', { style: { minHeight: '100vh' } }, spinner('Menyiapkan akun Anda...')));
    try { await loadUserData(); } catch (e) {
      console.error(e);
      return mount(app, errorBox(`${errMsg(e)} Pastikan schema.sql sudah dijalankan di Supabase.`, () => route()));
    }
    if (token !== navToken) return;
  }
  if (!state.profile.onboarded) {
    shellEl = null;
    const { renderOnboarding } = await import('./pages/onboarding.js');
    return renderOnboarding(app, ctx);
  }

  const key = LOADERS[path] ? path : '/dashboard';
  if (path !== key) { history.replaceState(null, '', `#${key}`); }
  const page = ensureShell();
  markActive(key);
  mount(page, spinner());
  try {
    const mod = await LOADERS[key]();
    if (token !== navToken) return;
    const holder = h('div', { class: 'page-inner' });
    await mod.render(holder, ctx);
    if (token !== navToken) return;
    mount(page, holder);
    window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    if (token === navToken) mount(page, errorBox(errMsg(e), () => route()));
  }
}

// ------------------------------------------------------------------ kerangka aplikasi
let shellEl = null;
function ensureShell() {
  if (shellEl && document.body.contains(shellEl)) return shellEl.querySelector('#page');
  const links = (items, cls) => items.map(([p, label, ic]) => h('a', { href: `#${p}`, class: cls, 'data-path': p, 'aria-label': label }, icon(ic, 20), h('span', null, label)));
  const side = h('aside', { class: 'side' },
    h('div', { class: 'logo' }, 'STRONG', h('span', null, 'FIT'), h('small', null, '2.0')),
    h('nav', { 'aria-label': 'Menu utama' }, links(NAV, 'navlink')),
    h('div', { class: 'side-foot' },
      h('div', { class: 'who' }, h('strong', null, state.profile.name || 'Pengguna'), h('small', null, state.user.email)),
      h('button', { class: 'btn ghost small', onclick: logout }, icon('logout', 16), 'Keluar')));
  const top = h('header', { class: 'topbar' }, h('div', { class: 'logo sm' }, 'STRONG', h('span', null, 'FIT')),
    h('div', { class: 'row gap' }, h('a', { href: '#/history', class: 'iconbtn', 'aria-label': 'Riwayat' }, icon('history')), h('a', { href: '#/settings', class: 'iconbtn', 'aria-label': 'Profil dan pengaturan' }, icon('user'))));
  const bottom = h('nav', { class: 'bottom', 'aria-label': 'Menu utama' },
    BOTTOM.map((p) => { const it = NAV.find((n) => n[0] === p); return h('a', { href: `#${p}`, class: 'bnav', 'data-path': p }, icon(it[2], 22), h('span', null, SHORT[p])); }));
  const bar = h('div', { class: 'timerbar hidden', id: 'timerbar', role: 'timer' });
  shellEl = h('div', { class: 'shell' }, side, h('main', null, top, h('div', { id: 'page' })), bar, bottom);
  mount(app, shellEl);
  timer.subscribe((s) => renderTimerBar(bar, s));
  return shellEl.querySelector('#page');
}
function markActive(path) {
  document.querySelectorAll('[data-path]').forEach((a) => a.classList.toggle('active', a.dataset.path === path));
}
function renderTimerBar(bar, s) {
  if (!s.active) { bar.classList.add('hidden'); return; }
  bar.classList.remove('hidden');
  const pctDone = s.total ? Math.max(0, Math.min(100, ((s.total - s.remaining) / s.total) * 100)) : 0;
  mount(bar,
    h('div', { class: 'tb-prog', style: { width: `${pctDone}%` } }),
    h('div', { class: 'tb-main' },
      h('div', null, h('small', null, s.paused ? 'Istirahat (jeda)' : 'Istirahat'), h('div', { class: 'tb-time' }, fmtDur(s.remaining)), s.label ? h('small', { class: 'muted' }, s.label) : null),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn small', onclick: () => timer.addTime(15) }, '+15d'),
        h('button', { class: 'btn small', 'aria-label': s.paused ? 'Lanjutkan' : 'Jeda', onclick: () => (s.paused ? timer.resumeTimer() : timer.pauseTimer()) }, icon(s.paused ? 'play' : 'pause', 16), s.paused ? 'Lanjut' : 'Jeda'),
        h('button', { class: 'btn small primary', onclick: () => timer.skipTimer() }, icon('skip', 16), 'Lewati'))));
}
async function logout() {
  if (!(await confirmDialog('Keluar dari akun STRONGFIT?', { okText: 'Keluar' }))) return;
  const { error } = await sb.auth.signOut();
  if (error) toast(errMsg(error), 'error');
}

// ------------------------------------------------------------------ layar konfigurasi
function renderSetup() {
  mount(app, h('div', { class: 'auth' }, h('div', { class: 'auth-card wide' },
    h('div', { class: 'logo' }, 'STRONG', h('span', null, 'FIT')),
    h('h1', null, 'Konfigurasi Supabase belum diisi'),
    h('p', { class: 'muted' }, 'Aplikasi ini memerlukan proyek Supabase sendiri untuk login dan penyimpanan data. Belum ada koneksi yang dibuat.'),
    h('ol', { class: 'steps' },
      h('li', null, 'Buat proyek di supabase.com, lalu buka SQL Editor dan jalankan seluruh isi ', h('code', null, 'supabase/schema.sql'), '.'),
      h('li', null, 'Buka Project Settings > API, salin ', h('em', null, 'Project URL'), ' dan kunci ', h('em', null, 'anon / publishable'), '.'),
      h('li', null, 'Tempel keduanya di ', h('code', null, 'js/config.js'), ', simpan, lalu muat ulang halaman ini.'),
      h('li', null, 'Di Authentication > URL Configuration, tambahkan alamat situs ini ke Site URL dan Redirect URLs agar email konfirmasi/reset password berfungsi.')),
    h('p', { class: 'muted' }, 'Panduan lengkap ada di README.md.'))));
}

boot().catch((e) => { console.error(e); mount(app, errorBox(errMsg(e), () => location.reload())); });
