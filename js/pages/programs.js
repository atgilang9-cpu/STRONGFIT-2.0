// Program Latihan: daftar, pembuat otomatis / split / satu otot / manual, dan editor.
import { h, mount, card, btn, field, select, parseNum, toast, confirmDialog, guard, empty, num, errMsg, modal } from '../lib/ui.js';
import {
  MUSCLES, MUSCLE_LABEL, GOAL_LABEL, EXPERIENCE_LABEL, EQUIPMENT_LABEL, REST_PRESETS, PRESET_PCTS, DAY_TYPES, DAY_TYPE_LABEL,
  buildCustomProgram, buildDay, suggestDayTypes, explainExercise, schemeFor, exerciseKind, recommendIntensity, loadFromPct, estimateMinutes,
} from '../lib/logic.js';
import { volumePanel, badge, targetText, muscleChips, recommendedExercise } from '../lib/components.js';
import { oneRmSetup } from './oneRmSetup.js';

export async function render(root, ctx) {
  const { api, state } = ctx;
  const { exMap } = state;
  let rm = api.latestOneRM(await api.listOneRM());
  const EQ = { barbell: 'Barbel', dumbbell: 'Dumbbell', machine: 'Mesin', cable: 'Kabel', bodyweight: 'Berat badan' };
  const dl = h('datalist', { id: 'rest-presets' }, REST_PRESETS.map((r) => h('option', { value: r })));
  const dlp = h('datalist', { id: 'pct-presets' }, PRESET_PCTS.map((r) => h('option', { value: Math.round(r * 100) })));

  const show = (v) => (v.name === 'list' ? listView() : v.name === 'new' ? newView(v.mode || 'rec') : editView(v.id));

  // ---------------------------------------------------------------- daftar
  async function listView() {
    const programs = await api.listPrograms();
    const activeId = state.settings.active_program_id;
    mount(root,
      h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Program Latihan'), h('p', { class: 'muted' }, 'Pilih, buat, atau ubah program. Hanya satu program yang aktif.')),
        btn('Program baru', () => show({ name: 'new', mode: 'rec' }), 'primary')),
      programs.length ? programs.map((p) => card(null,
        h('div', { class: 'row between wrap' },
          h('div', null, h('h3', null, p.name, ' ', p.id === activeId ? badge('Aktif', 'up') : null),
            h('p', { class: 'muted small' }, `${p.split_type} · ${p.days_per_week} hari/minggu${p.goal ? ` · ${GOAL_LABEL[p.goal]}` : ''}${p.is_auto ? ' · dibuat otomatis' : ' · manual'}`)),
          h('div', { class: 'row gap wrap' },
            p.id !== activeId ? btn('Aktifkan', (e) => guard(e.currentTarget, async () => { state.settings = await api.saveSettings({ active_program_id: p.id }); toast('Program diaktifkan.', 'success'); await listView(); }), 'small primary') : null,
            btn('Lihat / ubah', () => show({ name: 'edit', id: p.id }), 'small'),
            btn('Hapus', async (e) => {
              if (!(await confirmDialog(`Hapus program "${p.name}"? Riwayat latihan yang sudah tercatat tidak ikut terhapus.`, { danger: true, okText: 'Hapus' }))) return;
              await guard(e.target, async () => { await api.deleteProgram(p.id); state.settings = await api.getSettings(); toast('Program dihapus.', 'success'); await listView(); });
            }, 'small danger')))))
        : empty('Belum ada program', 'Buat program otomatis dari profil Anda atau susun sendiri.', btn('Buat program', () => show({ name: 'new', mode: 'rec' }), 'primary')));
  }

  // ---------------------------------------------------------------- program baru
  const mainLifts = () => state.exercises.filter((e) => e.main_lift);
  const typeOptions = DAY_TYPES.map((d) => [d.key, d.label]);

  async function newView(mode) {
    rm = api.latestOneRM(await api.listOneRM());
    const hasRm = mainLifts().some((e) => rm.has(e.id));
    const modeBar = h('div', { class: 'choice2' },
      [['rec', 'Rekomendasi', 'Pilih jenis latihan tiap hari, aplikasi menyusun gerakan, set, repetisi, dan beban dari 1RM Anda.'],
        ['manual', 'Manual', 'Susun sendiri hari dan gerakannya. Tiap hari tetap bisa diisi rekomendasi dengan satu klik.']]
        .map(([k, t, d]) => h('button', { type: 'button', class: `rc ${k === mode ? 'on' : ''}`, onclick: () => newView(k) }, h('strong', null, t), h('small', null, d))));

    const openRm = async () => {
      await modal((close) => {
        const slot = h('div');
        oneRmSetup(ctx, { onDone: () => close(true), doneLabel: 'Selesai', allowSkip: false }).then((f) => mount(slot, f));
        return slot;
      }, { title: '1RM acuan' });
      newView(mode);
    };
    const rmCard = card('1. 1RM acuan',
      hasRm
        ? h('p', { class: 'muted' }, mainLifts().filter((e) => rm.has(e.id)).map((e) => `${e.name} ${num(Number(rm.get(e.id).value_kg))} kg`).join(' · '))
        : h('div', { class: 'notice' }, 'Anda belum mengisi 1RM. Tanpa 1RM, beban tidak bisa dihitung otomatis dari persentase. Isi dulu agar program menyesuaikan kekuatan Anda.'),
      btn(hasRm ? 'Ubah 1RM' : 'Isi 1RM sekarang', openRm, `small ${hasRm ? '' : 'primary'}`));

    const err = h('div', { class: 'form-error', role: 'alert' });
    let body;
    if (mode === 'manual') {
      const mname = h('input', { type: 'text', maxlength: 60, placeholder: 'mis. Program Saya' });
      const mdays = select([1, 2, 3, 4, 5, 6, 7].map((d) => [d, `${d} hari`]), 3);
      body = card('2. Program manual', h('div', { class: 'stack' }, field('Nama program', mname), field('Jumlah hari per minggu', mdays), err,
        btn('Buat program', async (e) => {
          const name = mname.value.trim();
          if (!name) { err.textContent = 'Nama program wajib diisi.'; return; }
          await guard(e.currentTarget, async () => {
            const n = Number(mdays.value);
            const created = await api.createProgram({ name, split_type: 'Manual', goal: state.profile.goal, days_per_week: n, is_auto: false, days: Array.from({ length: n }, (_, i) => ({ name: `Hari ${i + 1}`, exercises: [] })) });
            await show({ name: 'edit', id: created.id });
          });
        }, 'primary')));
      mount(root, head(), modeBar, rmCard, body);
      return;
    }

    const p = state.profile;
    const goal = select(Object.entries(GOAL_LABEL), p.goal);
    const exp = select(Object.entries(EXPERIENCE_LABEL), p.experience);
    const equip = select(Object.entries(EQUIPMENT_LABEL), p.equipment);
    const mins = h('input', { type: 'text', inputmode: 'numeric', value: p.session_minutes });
    const days = select([1, 2, 3, 4, 5, 6].map((d) => [d, `${d} hari per minggu`]), Math.min(6, Math.max(1, p.days_per_week || 3)));
    const rowsBox = h('div', { class: 'stack' });
    const out = h('div', { class: 'stack' });
    let picks = [];
    const defaults = () => { const n = Number(days.value); return n === 1 ? [{ type: 'fullbody', muscle: null }] : suggestDayTypes(n); };

    const drawRows = () => mount(rowsBox, picks.map((pk, i) => {
      const ts = select(typeOptions, pk.type, { 'aria-label': `Jenis latihan hari ${i + 1}`, onchange: (e) => { pk.type = e.target.value; if (pk.type === 'single' && !pk.muscle) pk.muscle = 'chest'; drawRows(); } });
      const ms = pk.type === 'single' ? select(MUSCLES.map((m) => [m, MUSCLE_LABEL[m]]), pk.muscle, { 'aria-label': `Otot hari ${i + 1}`, onchange: (e) => { pk.muscle = e.target.value; } }) : null;
      const info = DAY_TYPES.find((d) => d.key === pk.type);
      return h('div', { class: 'daybox' }, h('div', { class: 'row gap wrap' }, h('strong', null, `Hari ${i + 1}`), ts, ms), h('p', { class: 'muted small' }, `${info.muscles}. ${info.desc}`));
    }));
    const resetPicks = () => { picks = defaults(); drawRows(); mount(out); };
    days.addEventListener('change', resetPicks);
    resetPicks();

    const generate = () => {
      err.textContent = ''; mount(out);
      const minutes = parseNum(mins.value);
      if (minutes == null || minutes < 20 || minutes > 240) { err.textContent = 'Durasi sesi harus 20-240 menit.'; return; }
      try {
        const spec = buildCustomProgram({ dayTypes: picks, goal: goal.value, experience: exp.value, minutes, equipment: equip.value, exercises: state.exercises });
        showPreview(spec, exp.value);
      } catch (e) { err.textContent = e.message; }
    };

    function showPreview(spec, experience) {
      const nameIn = h('input', { type: 'text', value: spec.name, maxlength: 60 });
      const save = async (activate, btnEl) => {
        const name = nameIn.value.trim();
        if (!name) { toast('Nama program wajib diisi.', 'error'); return; }
        await guard(btnEl, async () => {
          const created = await api.createProgram({ ...spec, name });
          if (activate) state.settings = await api.saveSettings({ active_program_id: created.id });
          toast(activate ? 'Program disimpan dan diaktifkan.' : 'Program disimpan.', 'success');
          await show({ name: 'edit', id: created.id });
        });
      };
      const opts = { rm, step: Number(state.settings.rounding_kg), experience };
      mount(out,
        card('4. Rekomendasi untuk Anda',
          field('Nama program', nameIn),
          spec.notes?.length ? h('div', { class: 'notice' }, spec.notes.map((n) => h('p', null, n))) : null,
          h('div', { class: 'stack' }, spec.days.map((d) => h('div', { class: 'daybox' },
            h('div', { class: 'row between wrap' }, h('strong', null, d.name), h('small', { class: 'muted' }, `${d.exercises.length} gerakan · ±${estimateMinutes(d.exercises)} menit`)),
            h('ul', { class: 'plain recs' }, d.exercises.map((e) => recommendedExercise(e, exMap.get(e.exercise_id), opts)))))),
          h('div', { class: 'row gap wrap end top' }, btn('Simpan', (e) => save(false, e.currentTarget)), btn('Simpan & aktifkan', (e) => save(true, e.currentTarget), 'primary'))),
        card(null, volumePanel(spec.days, exMap, GOAL_LABEL[spec.goal])));
      out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    mount(root, head(), modeBar, rmCard,
      card('2. Data Anda', h('div', { class: 'grid2' }, field('Tujuan', goal), field('Pengalaman', exp)), h('div', { class: 'grid2' }, field('Alat', equip), field('Durasi per sesi (menit)', mins))),
      card('3. Jenis latihan tiap hari', field('Berapa hari per minggu?', days), h('p', { class: 'muted small' }, 'Aplikasi sudah menyarankan pembagian yang seimbang. Ubah jenis tiap hari sesuka Anda: Full Body, Upper, Lower, Push, Pull, Legs, atau fokus satu otot.'), rowsBox, err, btn('Lihat rekomendasi', generate, 'primary')),
      out);
  }
  const head = () => h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Program baru')), btn('Kembali', () => show({ name: 'list' }), 'ghost'));

  // ---------------------------------------------------------------- editor
  async function editView(id) {
    const prog = await api.getProgram(id);
    if (!prog) return listView();
    const isActive = state.settings.active_program_id === prog.id;
    const goalKey = prog.goal || state.profile.goal;
    const volBox = h('div');
    const redrawVol = () => mount(volBox, volumePanel(prog.days, exMap, GOAL_LABEL[goalKey]));
    redrawVol();

    const nameIn = h('input', { type: 'text', value: prog.name, maxlength: 60, 'aria-label': 'Nama program', onchange: async (e) => {
      const v = e.target.value.trim();
      if (!v) { e.target.value = prog.name; toast('Nama program wajib diisi.', 'error'); return; }
      try { await api.updateProgram(prog.id, { name: v }); prog.name = v; toast('Nama diperbarui.', 'success'); } catch (er) { toast(errMsg(er), 'error'); }
    } });

    function exRow(day, e) {
      const ex = exMap.get(e.exercise_id);
      const hint = h('div', { class: 'hint' });
      const refreshHint = () => {
        const bits = [];
        const oneRm = rm.get(e.exercise_id)?.value_kg;
        if (e.weight_kg != null) bits.push(`Beban tetap ${num(Number(e.weight_kg))} kg (menimpa % 1RM; kosongkan untuk kembali ke % 1RM)`);
        else if (e.pct_1rm && oneRm) { const l = loadFromPct(Number(oneRm), Number(e.pct_1rm), Number(state.settings.rounding_kg)); bits.push(`${Math.round(e.pct_1rm * 100)}% × 1RM ${num(Number(oneRm))} kg ≈ ${num(l.raw)} kg, dibulatkan ${num(l.rounded)} kg`); }
        else if (e.pct_1rm) bits.push('Isi 1RM gerakan ini di menu 1RM Calculator agar beban dihitung otomatis.');
        if (ex?.main_lift || e.pct_1rm) { const r = recommendIntensity({ goal: goalKey, experience: state.profile.experience, reps: e.rep_max }); bits.push(`Saran intensitas untuk ${e.rep_max} rep: ±${Math.round(r.pct * 100)}% 1RM (RIR ${r.rir})`); }
        hint.textContent = bits.join(' · ');
      };
      const commit = async (patch, revert) => {
        try { Object.assign(e, await api.updateProgramExercise(e.id, patch)); refreshHint(); redrawVol(); }
        catch (er) { toast(errMsg(er), 'error'); revert(); }
      };
      const numInput = (key, o) => {
        const disp = (v) => (v == null ? '' : String(o.scale ? Math.round(v * o.scale * 100) / 100 : v).replace('.', ','));
        const inp = h('input', { type: 'text', inputmode: o.int ? 'numeric' : 'decimal', class: 'sm-in', value: disp(e[key]), 'aria-label': o.label, list: o.list, onchange: async () => {
          const raw = inp.value.trim(); let v = null;
          const bad = (m) => { toast(m, 'error'); inp.value = disp(e[key]); };
          if (raw === '') { if (!o.nullable) return bad(`${o.label} wajib diisi.`); }
          else {
            v = parseNum(raw);
            if (v == null || v < o.min || v > o.max || (o.int && !Number.isInteger(v))) return bad(`${o.label}: isi angka ${o.min}-${o.max}${o.int ? ' (bulat)' : ''}.`);
            if (o.check && !o.check(v)) return bad('Repetisi minimum tidak boleh lebih besar dari maksimum.');
            if (o.scale) v = Math.round((v / o.scale) * 1000) / 1000;
          }
          await commit({ [key]: v }, () => { inp.value = disp(e[key]); });
        } });
        return h('label', { class: 'mini' }, h('span', null, o.label), inp);
      };
      refreshHint();
      return h('div', { class: 'exrow' },
        h('div', { class: 'row between wrap' },
          h('div', null, h('strong', null, ex?.name || 'Gerakan'), h('small', { class: 'muted' }, ` · ${EQ[ex?.equipment] || ''}`), muscleChips(ex, exMap), h('p', { class: 'small muted' }, explainExercise(ex, { experience: state.profile.experience }))),
          btn('Hapus', async () => { if (await confirmDialog(`Hapus "${ex?.name}" dari ${day.name}?`, { danger: true, okText: 'Hapus' })) { await api.deleteProgramExercise(e.id); await editView(prog.id); } }, 'small danger')),
        h('div', { class: 'fields6' },
          numInput('sets', { label: 'Set', min: 1, max: 12, int: true }),
          numInput('rep_min', { label: 'Rep min', min: 1, max: 50, int: true, check: (v) => v <= e.rep_max }),
          numInput('rep_max', { label: 'Rep maks', min: 1, max: 50, int: true, check: (v) => v >= e.rep_min }),
          numInput('pct_1rm', { label: '% 1RM', min: 30, max: 100, scale: 100, nullable: true, list: 'pct-presets' }),
          numInput('rest_sec', { label: 'Istirahat (dtk)', min: 15, max: 900, int: true, list: 'rest-presets' })),
        h('details', null, h('summary', null, 'Pengaturan lanjutan'),
          h('div', { class: 'fields6' },
            numInput('weight_kg', { label: 'Beban tetap (kg)', min: 0, max: 1000, nullable: true }),
            numInput('target_rir', { label: 'RIR target', min: 0, max: 5, nullable: true }))),
        ex?.cue ? h('details', null, h('summary', null, 'Instruksi teknik'), h('p', { class: 'small' }, ex.cue)) : null,
        hint);
    }

    // isi satu hari dengan gerakan rekomendasi sesuai jenis hari (Full Body, Push, Pull, dst.)
    function fillRow(day) {
      let type = 'pull', muscle = 'chest';
      const ts = select(typeOptions, type, { 'aria-label': 'Jenis hari', onchange: (e) => { type = e.target.value; drawM(); } });
      const mBox = h('span');
      const drawM = () => mount(mBox, type === 'single' ? select(MUSCLES.map((m) => [m, MUSCLE_LABEL[m]]), muscle, { 'aria-label': 'Otot', onchange: (e) => { muscle = e.target.value; } }) : null);
      drawM();
      return h('div', { class: 'fillrow' }, h('span', { class: 'small muted' }, 'Isi otomatis dengan rekomendasi:'), ts, mBox,
        btn('Isi gerakan', async (ev) => guard(ev.currentTarget, async () => {
          let spec;
          try { spec = buildDay({ type, muscle, goal: goalKey, experience: state.profile.experience, minutes: Number(state.profile.session_minutes) || 60, equipment: state.profile.equipment, exercises: state.exercises }); }
          catch (er) { toast(er.message, 'error'); return; }
          const have = new Set(day.exercises.map((x) => x.exercise_id));
          const add = spec.exercises.filter((x) => !have.has(x.exercise_id));
          if (!add.length) { toast('Semua gerakan rekomendasi sudah ada di hari ini.', 'info'); return; }
          let pos = day.exercises.length;
          for (const x of add) await api.addProgramExercise(day.id, x, pos++);
          toast(`${add.length} gerakan rekomendasi ditambahkan.`, 'success');
          await editView(prog.id);
        }), 'small'));
    }

    function dayCard(day) {
      const nameI = h('input', { type: 'text', value: day.name, maxlength: 40, class: 'day-name', 'aria-label': 'Nama hari', onchange: async (e) => {
        const v = e.target.value.trim();
        if (!v) { e.target.value = day.name; toast('Nama hari tidak boleh kosong.', 'error'); return; }
        try { await api.updateDay(day.id, { name: v }); day.name = v; } catch (er) { toast(errMsg(er), 'error'); }
      } });
      const mSel = h('select', { 'aria-label': 'Filter otot' }, h('option', { value: '' }, 'Semua otot'), MUSCLES.map((m) => h('option', { value: m }, MUSCLE_LABEL[m])));
      const exSel = h('select', { 'aria-label': 'Pilih gerakan' });
      const fill = () => { mount(exSel, state.exercises.filter((x) => !mSel.value || x.primary === mSel.value).map((x) => h('option', { value: x.id }, `${x.name} (${EQ[x.equipment]})`))); };
      mSel.addEventListener('change', fill); fill();
      return h('section', { class: 'card' },
        h('div', { class: 'row between wrap' }, nameI, h('div', { class: 'row gap' }, h('small', { class: 'muted' }, `±${estimateMinutes(day.exercises)} menit`),
          btn('Hapus hari', async () => { if (await confirmDialog(`Hapus hari "${day.name}" beserta gerakannya?`, { danger: true, okText: 'Hapus' })) { await api.deleteDay(day.id); await editView(prog.id); } }, 'small danger'))),
        day.exercises.length ? day.exercises.map((e) => exRow(day, e)) : h('p', { class: 'muted' }, 'Belum ada gerakan di hari ini.'),
        fillRow(day),
        h('div', { class: 'addrow' }, mSel, exSel, btn('Tambah gerakan', async (ev) => {
          const x = exMap.get(exSel.value);
          if (!x) { toast('Pilih gerakan terlebih dahulu.', 'error'); return; }
          await guard(ev.currentTarget, async () => {
            const s = schemeFor(goalKey, exerciseKind(x), state.profile.experience);
            const pct = x.main_lift && x.equipment === 'barbell' ? recommendIntensity({ goal: goalKey, experience: state.profile.experience, reps: s.repMax }).pct : null;
            await api.addProgramExercise(day.id, { exercise_id: x.id, sets: s.sets, rep_min: s.repMin, rep_max: s.repMax, target_rir: s.rir, rest_sec: s.rest, pct_1rm: pct }, day.exercises.length);
            await editView(prog.id);
          });
        }, 'small primary')));
    }

    mount(root, dl, dlp,
      h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Ubah program'), h('p', { class: 'muted' }, `${prog.split_type} · ${prog.days.length} hari${prog.goal ? ` · ${GOAL_LABEL[prog.goal]}` : ''}`)),
        h('div', { class: 'row gap wrap' }, isActive ? badge('Program aktif', 'up') : btn('Jadikan aktif', (e) => guard(e.currentTarget, async () => { state.settings = await api.saveSettings({ active_program_id: prog.id }); toast('Program diaktifkan.', 'success'); await editView(prog.id); }), 'primary'), btn('Kembali', () => listView(), 'ghost'))),
      card(null, field('Nama program', nameIn)),
      prog.days.map(dayCard),
      prog.days.length < 7 ? btn('Tambah hari', async (e) => guard(e.currentTarget, async () => { await api.addDay(prog.id, prog.days.length, `Hari ${prog.days.length + 1}`); await editView(prog.id); }), 'block') : null,
      card(null, volBox));
  }

  await show({ name: 'list' });
}
