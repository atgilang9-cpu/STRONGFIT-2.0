// Workout: pilih hari program, catat tiap set, timer istirahat, saran progressive overload.
import { h, mount, card, btn, field, parseNum, toast, confirmDialog, guard, empty, num, kg, fmtDur, errMsg, fmtDate } from '../lib/ui.js';
import {
  MUSCLES, MUSCLE_LABEL, REST_PRESETS, loadFromPct, schemeFor, exerciseKind, suggestNext, setVolume, estimateMinutes, recommendIntensity, explainExercise,
} from '../lib/logic.js';
import * as timer from '../lib/timer.js';
import * as ext from '../lib/exTimer.js';
import { badge, targetText, muscleChips } from '../lib/components.js';

const LOWER = ['quadriceps', 'hamstrings', 'glutes'];
const dnum = (v) => (v == null ? '' : String(v).replace('.', ','));

export async function render(root, ctx) {
  const { api, state } = ctx;
  const { exMap, profile, settings } = state;
  const step = Number(settings.rounding_kg);
  let active = await api.getActiveSession();
  let summary = null;
  let selectedProgramId = settings.active_program_id;
  const histCache = new Map();
  const dl = h('datalist', { id: 'rest-presets' }, REST_PRESETS.map((r) => h('option', { value: r })));

  const view = () => (active ? activeView() : pickView());

  // =================================================================== pilih latihan
  async function pickView() {
    const programs = await api.listPrograms();
    if (!selectedProgramId || !programs.some((p) => p.id === selectedProgramId)) selectedProgramId = programs[0]?.id || null;
    const program = selectedProgramId ? await api.getProgram(selectedProgramId) : null;
    let nextId = null;
    if (program?.days.length) {
      const last = await api.lastFinishedForProgram(program.id);
      const idx = last ? program.days.findIndex((d) => d.id === last.program_day_id) : -1;
      nextId = program.days[(idx + 1) % program.days.length].id;
    }
    const progSel = h('select', { 'aria-label': 'Program', value: selectedProgramId || '', onchange: (e) => { selectedProgramId = e.target.value; pickView(); } },
      programs.map((p) => h('option', { value: p.id }, p.name)));
    mount(root, dl,
      h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Workout'), h('p', { class: 'muted' }, 'Mulai sesi, catat setiap set, dan ikuti timer istirahat.'))),
      summary ? summaryCard(summary) : null,
      programs.length ? card('Mulai dari program', programs.length > 1 ? field('Program', progSel) : h('p', { class: 'muted' }, program?.name),
        h('div', { class: 'stack' }, (program?.days || []).map((d) => h('div', { class: `daybox ${d.id === nextId ? 'next' : ''}` },
          h('div', { class: 'row between wrap' },
            h('div', null, h('strong', null, d.name), ' ', d.id === nextId ? badge('Berikutnya', 'up') : null,
              h('p', { class: 'muted small' }, d.exercises.length ? `${d.exercises.map((e) => exMap.get(e.exercise_id)?.name).join(', ')} · ±${estimateMinutes(d.exercises)} menit` : 'Belum ada gerakan')),
            btn('Mulai', (e) => startFromDay(program, d, e.currentTarget), `small ${d.id === nextId ? 'primary' : ''}`, d.exercises.length ? {} : { disabled: true }))))))
        : empty('Belum ada program', 'Anda tetap bisa berlatih tanpa program.', h('a', { class: 'btn', href: '#/programs' }, 'Buat program')),
      card('Latihan bebas', h('p', { class: 'muted' }, 'Mulai sesi kosong lalu tambahkan gerakan sesuka Anda.'), btn('Mulai latihan bebas', (e) => guard(e.currentTarget, async () => { await api.startSession({ name: 'Latihan bebas' }); active = await api.getActiveSession(); summary = null; await view(); }))));
  }

  async function startFromDay(program, day, button) {
    await guard(button, async () => {
      const rms = api.latestOneRM(await api.listOneRM());
      const items = [];
      for (const e of day.exercises) {
        const hist = await api.exerciseHistory(e.exercise_id, { limit: 1 });
        let w = null;
        if (e.weight_kg != null) w = Number(e.weight_kg);
        else if (e.pct_1rm && rms.get(e.exercise_id)) w = loadFromPct(Number(rms.get(e.exercise_id).value_kg), Number(e.pct_1rm), step).rounded;
        else if (hist[0]) w = Math.max(...hist[0].sets.map((s) => s.weight));
        items.push({ ...e, sets: e.sets, plannedWeight: w });
      }
      await api.startSession({ name: day.name, program_id: program.id, program_day_id: day.id, items });
      active = await api.getActiveSession(); summary = null;
      await view();
    });
  }

  // =================================================================== sesi aktif
  async function history(exId) {
    if (!histCache.has(exId)) histCache.set(exId, await api.exerciseHistory(exId, { excludeSessionId: active.id, limit: 4 }));
    return histCache.get(exId);
  }

  async function activeView() {
    await Promise.all(active.exercises.map((we) => history(we.exercise_id)));
    const start = new Date(active.started_at).getTime();
    const elapsed = h('strong', null, fmtDur((Date.now() - start) / 1000));
    const timerRows = new Map(); // id gerakan -> fungsi pembaruan tampilan stopwatch
    const refreshTimers = () => timerRows.forEach((fn) => fn());
    const iv = setInterval(() => { elapsed.textContent = fmtDur((Date.now() - start) / 1000); refreshTimers(); }, 1000);
    ctx.onLeave(() => clearInterval(iv));
    const progress = h('span', null);
    const updateProgress = () => { const all = active.exercises.flatMap((e) => e.sets); progress.textContent = `${all.filter((s) => s.completed).length}/${all.length} set`; };
    const list = h('div', { class: 'stack' });
    const redrawAll = () => { timerRows.clear(); mount(list, active.exercises.map(exCard)); updateProgress(); };

    function exCard(we) {
      const ex = exMap.get(we.exercise_id);
      const hist = histCache.get(we.exercise_id) || [];
      const sug = suggestNext({ history: hist, target: { sets: we.target_sets, rep_min: we.rep_min, rep_max: we.rep_max }, experience: profile.experience, step, isLower: LOWER.includes(ex?.primary) });
      const last = hist[0];
      const redraw = () => { timerRows.delete(we.id); el.replaceWith(exCard(we)); updateProgress(); };

      const applySuggestion = async (btnEl) => guard(btnEl, async () => {
        for (const s of we.sets.filter((x) => !x.completed)) Object.assign(s, await api.updateSet(s.id, { weight_kg: sug.weight }));
        if (sug.action === 'increase' && active.program_day_id) {
          const pe = await api.findProgramExercise(active.program_day_id, we.exercise_id);
          if (pe) await api.updateProgramExercise(pe.id, { weight_kg: sug.weight });
        }
        toast(`Beban set yang belum dikerjakan diubah ke ${num(sug.weight)} kg.`, 'success'); redraw();
      });

      const setRow = (s, idx) => {
        const done = s.completed;
        const mk = (key, val, ph, label, mode) => h('input', { type: 'text', inputmode: mode, value: dnum(val), placeholder: ph, disabled: done, class: 'set-in', 'aria-label': `${label} set ${idx + 1}`, onchange: async (e) => {
          const v = parseNum(e.target.value);
          const okVal = e.target.value.trim() === '' || (v != null && v >= 0 && (key === 'weight_kg' ? v <= 1000 : key === 'reps' ? Number.isInteger(v) && v <= 200 : v <= 10));
          e.target.classList.toggle('invalid', !okVal);
          if (!okVal) return toast(`${label} tidak valid.`, 'error');
          try { Object.assign(s, await api.updateSet(s.id, { [key]: e.target.value.trim() === '' ? null : v })); } catch (er) { toast(errMsg(er), 'error'); }
        } });
        const w = mk('weight_kg', s.weight_kg, 'kg', 'Beban', 'decimal');
        const r = mk('reps', s.reps, `${we.rep_min}-${we.rep_max}`, 'Repetisi', 'numeric');
        const rir = mk('rir', s.rir, we.target_rir != null ? String(we.target_rir) : 'RIR', 'RIR', 'decimal');
        return h('div', { class: `setrow ${done ? 'done' : ''}` },
          h('span', { class: 'sn' }, idx + 1), w, r, rir,
          h('button', { type: 'button', class: `btn small ${done ? '' : 'primary'}`, 'aria-label': done ? `Ubah set ${idx + 1}` : `Selesaikan set ${idx + 1}`, onclick: async (e) => {
            const btnEl = e.currentTarget;
            if (done) { await guard(btnEl, async () => { Object.assign(s, await api.updateSet(s.id, { completed: false })); redraw(); }); return; }
            const wv = parseNum(w.value), rv = parseNum(r.value), rirv = parseNum(rir.value);
            if (wv == null || wv < 0 || wv > 1000) return toast('Isi beban (kg) yang valid. Gunakan 0 untuk berat badan.', 'error');
            if (rv == null || !Number.isInteger(rv) || rv < 1 || rv > 200) return toast('Isi jumlah repetisi (bilangan bulat, minimal 1).', 'error');
            if (rirv != null && (rirv < 0 || rirv > 10)) return toast('RIR harus antara 0 dan 10.', 'error');
            await guard(btnEl, async () => {
              Object.assign(s, await api.updateSet(s.id, { weight_kg: wv, reps: rv, rir: rirv, completed: true }));
              startIfNeeded();
              redraw(); timer.startTimer(we.rest_sec, ex?.name || '');
            });
          } }, done ? 'Ubah' : 'Selesai'),
          h('button', { type: 'button', class: 'iconbtn danger', 'aria-label': `Hapus set ${idx + 1}`, onclick: async () => {
            if (done && !(await confirmDialog('Hapus set yang sudah selesai ini?', { danger: true, okText: 'Hapus' }))) return;
            try { await api.deleteSet(s.id); we.sets = we.sets.filter((x) => x.id !== s.id); redraw(); } catch (er) { toast(errMsg(er), 'error'); }
          } }, '×'));
      };

      const restIn = h('input', { type: 'text', inputmode: 'numeric', list: 'rest-presets', value: we.rest_sec, class: 'sm-in', 'aria-label': 'Waktu istirahat (detik)', onchange: async (e) => {
        const v = parseNum(e.target.value);
        if (v == null || !Number.isInteger(v) || v < 15 || v > 900) { e.target.value = we.rest_sec; return toast('Istirahat: isi 15-900 detik.', 'error'); }
        try { Object.assign(we, await api.updateSessionExercise(we.id, { rest_sec: v })); } catch (er) { toast(errMsg(er), 'error'); }
      } });

      // ---- stopwatch gerakan: mulai saat "Mulai gerakan" ditekan (atau saat set pertama diselesaikan)
      const clock = h('span', { class: 'clock', 'aria-label': 'Waktu gerakan' }, '0:00');
      const tBtn = h('button', { type: 'button', class: 'btn small' }, '');
      const tRow = h('div', { class: 'extimer', role: 'timer' }, clock, tBtn);
      const nextCard = () => { const i = active.exercises.findIndex((x) => x.id === we.id); return active.exercises[i + 1] || null; };
      const paintTimer = () => {
        const running = ext.isRunning(active.id, we.id), started = ext.hasStarted(active.id, we.id);
        clock.textContent = fmtDur(ext.elapsedSec(active.id, we.id));
        tRow.classList.toggle('running', running);
        el.classList.toggle('current', running);
        tBtn.textContent = running ? 'Selesai gerakan' : started ? 'Lanjutkan gerakan' : 'Mulai gerakan';
        tBtn.classList.toggle('primary', !running);
      };
      tBtn.onclick = () => {
        if (ext.isRunning(active.id, we.id)) {
          ext.stop(active.id, we.id);
          const nx = nextCard();
          if (nx) toast(`Gerakan selesai (${fmtDur(ext.elapsedSec(active.id, we.id))}). Berikutnya: ${exMap.get(nx.exercise_id)?.name || 'gerakan berikutnya'}.`, 'success', 4500);
        } else {
          ext.start(active.id, we.id);
          if (timer.getTimer().active) timer.skipTimer();
        }
        refreshTimers();
      };
      timerRows.set(we.id, paintTimer);
      const startIfNeeded = () => { if (!ext.isRunning(active.id, we.id)) { ext.start(active.id, we.id); refreshTimers(); } };

      const el = h('section', { class: 'card exercise' },
        h('div', { class: 'row between wrap' },
          h('div', null, h('h3', null, ex?.name || 'Gerakan'), muscleChips(ex, exMap), h('p', { class: 'muted small' }, targetText(we)), h('p', { class: 'small muted' }, explainExercise(ex, { experience: profile.experience }))),
          h('div', { class: 'row gap' }, btn('Hapus gerakan', async () => {
            if (we.sets.some((s) => s.completed) && !(await confirmDialog('Gerakan ini punya set yang sudah selesai. Hapus tetap?', { danger: true, okText: 'Hapus' }))) return;
            try { await api.removeSessionExercise(we.id); active.exercises = active.exercises.filter((x) => x.id !== we.id); el.remove(); timerRows.delete(we.id); updateProgress(); } catch (er) { toast(errMsg(er), 'error'); }
          }, 'small ghost'))),
        tRow,
        last ? h('p', { class: 'small muted' }, `Terakhir (${fmtDate(last.date, { day: 'numeric', month: 'short' })}): `, last.sets.map((s) => `${num(s.weight)}×${s.reps}`).join(', ')) : h('p', { class: 'small muted' }, 'Belum ada riwayat gerakan ini.'),
        h('div', { class: `suggest ${sug.action}` }, h('p', { class: 'small' }, sug.text),
          sug.weight && ['increase', 'review'].includes(sug.action) && we.sets.some((s) => !s.completed) ? btn(`Terapkan ${num(sug.weight)} kg`, (e) => applySuggestion(e.currentTarget), 'small') : null),
        h('div', { class: 'sethead' }, h('span', null, 'Set'), h('span', null, 'Beban (kg)'), h('span', null, 'Repetisi'), h('span', null, 'RIR'), h('span'), h('span')),
        we.sets.map(setRow),
        h('div', { class: 'row between wrap top' },
          h('div', { class: 'row gap' }, btn('+ Tambah set', async (e) => guard(e.currentTarget, async () => {
            const lastSet = we.sets[we.sets.length - 1];
            const s = await api.addSet(we, (lastSet?.set_number || 0) + 1, lastSet?.weight_kg ?? null);
            we.sets.push(s); redraw();
          }), 'small'), btn('Timer istirahat', () => timer.startTimer(we.rest_sec, ex?.name || ''), 'small ghost')),
          h('label', { class: 'mini inline' }, h('span', null, 'Istirahat (dtk)'), restIn)),
        ex?.cue ? h('details', null, h('summary', null, 'Instruksi teknik'), h('p', { class: 'small' }, ex.cue)) : null);
      paintTimer();
      return el;
    }

    // tambah gerakan
    const mSel = h('select', { 'aria-label': 'Filter otot' }, h('option', { value: '' }, 'Semua otot'), MUSCLES.map((m) => h('option', { value: m }, MUSCLE_LABEL[m])));
    const exSel = h('select', { 'aria-label': 'Pilih gerakan' });
    const fill = () => mount(exSel, state.exercises.filter((x) => !mSel.value || x.primary === mSel.value).map((x) => h('option', { value: x.id }, x.name)));
    mSel.addEventListener('change', fill); fill();
    const addEx = card('Tambah gerakan', h('div', { class: 'addrow' }, mSel, exSel, btn('Tambah', async (e) => {
      const x = exMap.get(exSel.value);
      if (!x) return toast('Pilih gerakan terlebih dahulu.', 'error');
      await guard(e.currentTarget, async () => {
        const sc = schemeFor(profile.goal, exerciseKind(x), profile.experience);
        const hist = await api.exerciseHistory(x.id, { limit: 1 });
        const w = hist[0] ? Math.max(...hist[0].sets.map((s) => s.weight)) : null;
        const pct = x.main_lift && x.equipment === 'barbell' ? recommendIntensity({ goal: profile.goal, experience: profile.experience, reps: sc.repMax }).pct : null;
        const we = await api.addSessionExercise(active.id, { exercise_id: x.id, sets: sc.sets, rep_min: sc.repMin, rep_max: sc.repMax, rest_sec: sc.rest, target_rir: sc.rir, pct_1rm: pct, plannedWeight: w }, active.exercises.length);
        active.exercises.push(we); await history(x.id); redrawAll();
      });
    }, 'primary')));

    const notes = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'Catatan pribadi (kondisi tubuh, tidur, teknik, dll.)', onchange: async (e) => { try { await api.updateSessionNotes(active.id, e.target.value.trim() || null); active.notes = e.target.value.trim() || null; } catch (er) { toast(errMsg(er), 'error'); } } });
    notes.value = active.notes || '';

    const discard = async () => { await api.deleteSession(active.id); ext.clear(active.id); timer.skipTimer(); active = null; summary = null; await view(); };
    const finish = async (btnEl) => {
      const all = active.exercises.flatMap((e) => e.sets);
      const done = all.filter((s) => s.completed);
      if (!done.length) {
        if (await confirmDialog('Belum ada set yang diselesaikan. Hapus sesi ini?', { danger: true, okText: 'Hapus sesi' })) await guard(btnEl, discard);
        return;
      }
      const pending = all.length - done.length;
      if (!(await confirmDialog(`Selesaikan sesi ini?${pending ? ` ${pending} set yang belum diselesaikan akan dibuang.` : ''}`, { okText: 'Selesaikan' }))) return;
      await guard(btnEl, async () => {
        const sum = buildSummary();
        await api.finishSession(active.id, notes.value.trim() || null);
        ext.clear(active.id); timer.skipTimer(); summary = sum; active = null; histCache.clear();
        toast('Latihan tersimpan. Kerja bagus!', 'success');
        await view();
      });
    };
    function buildSummary() {
      const exs = active.exercises.map((we) => {
        const d = we.sets.filter((s) => s.completed);
        const top = d.reduce((b, s) => (Number(s.weight_kg) > Number(b?.weight_kg ?? -1) ? s : b), null);
        return { name: exMap.get(we.exercise_id)?.name, time: ext.elapsedSec(active.id, we.id), sets: d.length, top: top ? `${num(Number(top.weight_kg))} kg × ${top.reps}` : '-', volume: d.reduce((a, s) => a + setVolume(s), 0) };
      }).filter((x) => x.sets > 0);
      return { name: active.name, duration: Math.round((Date.now() - new Date(active.started_at).getTime()) / 60000), exercises: exs, volume: exs.reduce((a, x) => a + x.volume, 0), sets: exs.reduce((a, x) => a + x.sets, 0) };
    }

    redrawAll();
    mount(root, dl,
      h('div', { class: 'page-head sticky' },
        h('div', null, h('h1', null, active.name), h('p', { class: 'muted' }, 'Durasi ', elapsed, ' · ', progress)),
        h('div', { class: 'row gap wrap' },
          btn('Batalkan sesi', async (e) => { if (await confirmDialog('Batalkan dan hapus sesi ini? Semua set yang sudah dicatat akan hilang.', { danger: true, okText: 'Hapus sesi' })) await guard(e.currentTarget, discard); }, 'ghost danger'),
          btn('Selesaikan', (e) => finish(e.currentTarget), 'primary'))),
      active.exercises.length ? null : h('p', { class: 'muted' }, 'Belum ada gerakan. Tambahkan di bawah.'),
      list, addEx, card('Catatan sesi', notes));
  }

  function summaryCard(s) {
    return h('section', { class: 'card accent' },
      h('h2', null, 'Sesi selesai'),
      h('div', { class: 'grid3' }, h('div', { class: 'stat' }, h('small', null, 'Durasi'), h('strong', null, `${s.duration} menit`)), h('div', { class: 'stat' }, h('small', null, 'Set selesai'), h('strong', null, s.sets)), h('div', { class: 'stat' }, h('small', null, 'Volume'), h('strong', null, `${num(Math.round(s.volume))} kg`))),
      h('ul', { class: 'plain' }, s.exercises.map((x) => h('li', null, h('span', null, x.name), h('small', { class: 'muted' }, `${x.sets} set · terberat ${x.top}${x.time ? ` · ${fmtDur(x.time)}` : ''}`)))),
      h('div', { class: 'row gap' }, h('a', { class: 'btn', href: '#/progress' }, 'Lihat progres'), h('a', { class: 'btn ghost', href: '#/history' }, 'Riwayat')));
  }

  await view();
}
