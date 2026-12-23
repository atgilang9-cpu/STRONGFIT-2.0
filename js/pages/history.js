// Riwayat latihan: daftar sesi selesai, detail per set, hapus sesi.
import { h, mount, card, btn, confirmDialog, guard, empty, num, kg, fmtDate, fmtDateTime, errMsg } from '../lib/ui.js';
import { setVolume, e1rmOfSets } from '../lib/logic.js';
import { loadWindow, showDemo, setShowDemo, demoBadge, badge } from '../lib/components.js';
import { exportCard } from './exportCard.js';

const PAGE = 15;

export async function render(root, ctx) {
  const { api, state } = ctx;
  const { exMap } = state;
  let shown = PAGE;
  const win = await loadWindow(api, null);
  let sessions = win.sessions;
  let sets = win.sets;
  const holder = h('div', { class: 'stack' });

  function detail(s) {
    const mine = sets.filter((x) => x.session_id === s.id).sort((a, b) => new Date(a.performed_at) - new Date(b.performed_at));
    const order = [...new Set(mine.map((x) => x.exercise_id))];
    return h('div', { class: 'stack' },
      order.map((id) => {
        const ss = mine.filter((x) => x.exercise_id === id).sort((a, b) => a.set_number - b.set_number);
        const vol = ss.reduce((a, x) => a + setVolume(x), 0);
        const e1 = e1rmOfSets(ss.map((x) => ({ weight: Number(x.weight_kg), reps: x.reps })));
        return h('div', { class: 'daybox' },
          h('div', { class: 'row between wrap' }, h('strong', null, exMap.get(id)?.name || 'Gerakan'), h('small', { class: 'muted' }, vol ? `Volume ${num(Math.round(vol))} kg` : 'Berat badan', e1 ? ` · est. 1RM ${num(e1)} kg` : '')),
          h('ul', { class: 'plain' }, ss.map((x, i) => h('li', null, h('span', null, `Set ${i + 1}`), h('span', null, `${num(Number(x.weight_kg))} kg × ${x.reps}`, x.rir != null ? h('small', { class: 'muted' }, ` · RIR ${num(Number(x.rir))}`) : null)))));
      }),
      s.notes ? h('p', null, h('strong', null, 'Catatan: '), s.notes) : null,
      btn('Hapus sesi ini', async (e) => {
        if (!(await confirmDialog(`Hapus sesi "${s.name}" (${fmtDate(s.started_at)}) beserta semua setnya? Tindakan ini tidak dapat dibatalkan.`, { danger: true, okText: 'Hapus' }))) return;
        await guard(e.currentTarget, async () => { await api.deleteSession(s.id); sessions = sessions.filter((x) => x.id !== s.id); sets = sets.filter((x) => x.session_id !== s.id); draw(); });
      }, 'small danger'));
  }

  function draw() {
    mount(holder,
      win.hasDemo ? h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: showDemo(), onchange: async (e) => { setShowDemo(e.target.checked); const w = await loadWindow(api, null); sessions = w.sessions; sets = w.sets; draw(); } }), 'Tampilkan data contoh') : null,
      sessions.length ? [
        sessions.slice(0, shown).map((s) => {
          const mine = sets.filter((x) => x.session_id === s.id);
          const vol = mine.reduce((a, x) => a + setVolume(x), 0);
          const dur = s.finished_at ? Math.max(1, Math.round((new Date(s.finished_at) - new Date(s.started_at)) / 60000)) : null;
          const body = h('div', { hidden: true });
          const toggle = h('button', { type: 'button', class: 'btn small', 'aria-expanded': 'false', onclick: (e) => {
            const open = body.hidden;
            if (open) mount(body, detail(s));
            body.hidden = !open; e.currentTarget.textContent = open ? 'Sembunyikan' : 'Lihat detail'; e.currentTarget.setAttribute('aria-expanded', String(open));
          } }, 'Lihat detail');
          return card(null,
            h('div', { class: 'row between wrap' },
              h('div', null, h('h3', null, s.name, ' ', s.is_demo ? demoBadge() : null), h('p', { class: 'muted small' }, fmtDateTime(s.started_at), dur ? ` · ${dur} menit` : '', ` · ${mine.length} set · volume ${num(Math.round(vol))} kg`)),
              toggle), body);
        }),
        shown < sessions.length ? btn(`Muat lebih banyak (${sessions.length - shown} lagi)`, () => { shown += PAGE; draw(); }, 'block') : null,
      ] : empty('Belum ada riwayat', 'Sesi yang Anda selesaikan di menu Workout akan muncul di sini.', h('a', { class: 'btn primary', href: '#/workout' }, 'Mulai latihan')));
  }

  draw();
  mount(root, h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Riwayat'), h('p', { class: 'muted' }, `${sessions.length} sesi tercatat`))), exportCard(ctx), holder);
}
