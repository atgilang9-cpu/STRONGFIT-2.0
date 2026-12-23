// Dashboard: ringkasan minggu ini, jadwal berikutnya, rekomendasi, dan progres.
import { h, mount, card, btn, num, kg, fmtDate, empty } from '../lib/ui.js';
import { MUSCLES, MUSCLE_LABEL, startOfWeek, setVolume, exerciseSeries, suggestNext, GOAL_LABEL, EXPERIENCE_LABEL, estimateMinutes } from '../lib/logic.js';
import { loadWindow, showDemo, badge, demoBadge, targetText } from '../lib/components.js';

const LOWER = ['quadriceps', 'hamstrings', 'glutes'];

export async function render(root, ctx) {
  const { api, state } = ctx;
  const { profile, settings, exMap } = state;
  const [win, program, active, bw] = await Promise.all([
    loadWindow(api, 30),
    settings.active_program_id ? api.getProgram(settings.active_program_id) : null,
    api.getActiveSession(),
    api.listBodyWeight(),
  ]);

  // ---- minggu ini
  const weekStart = startOfWeek(new Date());
  const weekSessions = win.sessions.filter((s) => new Date(s.started_at) >= weekStart);
  const weekIds = new Set(weekSessions.map((s) => s.id));
  const weekSets = win.sets.filter((s) => weekIds.has(s.session_id));
  const weekVolume = weekSets.reduce((s, x) => s + setVolume(x), 0);
  const target = program?.days_per_week || profile.days_per_week || 3;
  const muscleSets = Object.fromEntries(MUSCLES.map((m) => [m, 0]));
  for (const s of weekSets) { const p = exMap.get(s.exercise_id)?.primary; if (p) muscleSets[p]++; }

  // ---- hari berikutnya
  let nextDay = null;
  if (program?.days.length) {
    const last = await api.lastFinishedForProgram(program.id);
    const idx = last ? program.days.findIndex((d) => d.id === last.program_day_id) : -1;
    nextDay = program.days[(idx + 1) % program.days.length];
  }

  // ---- rekomendasi progressive overload untuk gerakan di hari berikutnya
  const recs = [];
  if (nextDay) {
    const items = nextDay.exercises.slice(0, 4);
    const hist = await Promise.all(items.map((e) => api.exerciseHistory(e.exercise_id, { limit: 4 })));
    items.forEach((e, i) => {
      const ex = exMap.get(e.exercise_id);
      const s = suggestNext({ history: hist[i], target: e, experience: profile.experience, step: Number(settings.rounding_kg), isLower: LOWER.includes(ex?.primary) });
      recs.push({ ex, e, s });
    });
  }

  // ---- ringkasan progres 30 hari
  const progress = [];
  const mainIds = [...new Set(win.sets.map((s) => s.exercise_id))].filter((id) => exMap.get(id)?.main_lift);
  for (const id of mainIds) {
    const ser = exerciseSeries(win.sets, id).filter((x) => x.e1rm);
    if (ser.length) progress.push({ name: exMap.get(id).name, first: ser[0].e1rm, last: ser[ser.length - 1].e1rm, n: ser.length });
  }
  const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const bwRecent = bw.filter((r) => (showDemo() || !r.is_demo) && r.recorded_at >= cutoff);

  const pct = Math.min(100, Math.round((weekSessions.length / target) * 100));
  mount(root,
    h('div', { class: 'page-head' }, h('div', null, h('h1', null, `Halo${profile.name ? `, ${profile.name.split(' ')[0]}` : ''}`), h('p', { class: 'muted' }, `${GOAL_LABEL[profile.goal]} · ${EXPERIENCE_LABEL[profile.experience]}`))),
    win.hasDemo ? h('div', { class: 'notice' }, demoBadge(), ' Data contoh sedang dimuat untuk demonstrasi. ', h('a', { href: '#/settings' }, 'Hapus di Profil & Pengaturan.')) : null,
    active ? h('div', { class: 'card accent' }, h('h2', null, 'Sesi latihan sedang berjalan'), h('p', null, active.name, ` · dimulai ${fmtDate(active.started_at, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}`), h('a', { class: 'btn primary', href: '#/workout' }, 'Lanjutkan sesi')) : null,
    h('div', { class: 'grid3' },
      card('Latihan minggu ini', h('div', { class: 'big' }, `${weekSessions.length}`, h('small', null, ` / ${target} sesi`)), h('div', { class: 'meter' }, h('div', { style: { width: `${pct}%` } }))),
      card('Total volume minggu ini', h('div', { class: 'big' }, num(Math.round(weekVolume)), h('small', null, ' kg')), h('p', { class: 'muted small' }, `${weekSets.length} set selesai · beban × repetisi × set`)),
      card('Program aktif', program ? h('div', null, h('strong', null, program.name), h('p', { class: 'muted small' }, `${program.split_type} · ${program.days.length} hari`), h('a', { href: '#/programs' }, 'Kelola program')) : h('div', null, h('p', { class: 'muted' }, 'Belum ada program aktif.'), h('a', { class: 'btn primary small', href: '#/programs' }, 'Pilih / buat program')))),
    h('div', { class: 'grid2 top' },
      card('Jadwal latihan berikutnya', nextDay
        ? h('div', null, h('h3', null, nextDay.name), h('ul', { class: 'plain' }, nextDay.exercises.map((e) => h('li', null, h('span', null, exMap.get(e.exercise_id)?.name || 'Gerakan'), h('small', { class: 'muted' }, targetText(e))))),
          h('p', { class: 'muted small' }, `Perkiraan ${estimateMinutes(nextDay.exercises)} menit`), h('a', { class: 'btn primary', href: '#/workout' }, active ? 'Lanjutkan sesi' : 'Mulai latihan'))
        : empty('Belum ada jadwal', 'Buat atau aktifkan program latihan terlebih dahulu.', h('a', { class: 'btn primary', href: '#/programs' }, 'Ke Program Latihan'))),
      card('Kelompok otot minggu ini', h('div', { class: 'chips big' }, MUSCLES.map((m) => h('span', { class: `chip ${muscleSets[m] ? 'main' : ''}` }, MUSCLE_LABEL[m], muscleSets[m] ? ` · ${muscleSets[m]} set` : ''))),
        weekSets.length ? null : h('p', { class: 'muted small' }, 'Belum ada set selesai minggu ini.'))),
    card('Rekomendasi latihan berikutnya',
      recs.length ? h('div', { class: 'stack' }, recs.map(({ ex, e, s }) => h('div', { class: `rec ${s.action}` },
        h('div', { class: 'row between' }, h('strong', null, ex?.name), s.weight ? badge(`${num(s.weight)} kg`, s.action === 'increase' ? 'up' : s.action === 'review' ? 'warn' : '') : badge('Mulai ringan')),
        h('p', { class: 'muted small' }, s.text))), h('p', { class: 'muted small' }, 'Saran hanya panduan: beban tidak pernah berubah otomatis. Anda dapat menerapkannya saat sesi latihan.'))
        : h('p', { class: 'muted' }, 'Rekomendasi muncul setelah ada program aktif dan riwayat latihan.')),
    card('Ringkasan progres (30 hari)',
      progress.length || bwRecent.length ? h('div', { class: 'stack' },
        progress.map((p) => h('div', { class: 'row between' }, h('span', null, p.name, h('small', { class: 'muted' }, ` · estimasi 1RM, ${p.n} sesi`)), h('strong', null, p.n > 1 ? `${kg(p.first)} → ${kg(p.last)}` : kg(p.last), p.n > 1 ? h('small', { class: p.last >= p.first ? 'pos' : 'neg' }, ` (${p.last >= p.first ? '+' : ''}${num(Math.round((p.last - p.first) * 10) / 10)})`) : null))),
        bwRecent.length ? h('div', { class: 'row between' }, h('span', null, 'Berat badan'), h('strong', null, kg(Number(bwRecent[bwRecent.length - 1].body_weight_kg)), bwRecent.length > 1 ? h('small', { class: 'muted' }, ` dari ${kg(Number(bwRecent[0].body_weight_kg))}`) : null)) : null,
        h('a', { href: '#/progress' }, 'Lihat grafik lengkap'))
        : h('p', { class: 'muted' }, 'Selesaikan beberapa sesi latihan untuk melihat progres di sini.')));
}
