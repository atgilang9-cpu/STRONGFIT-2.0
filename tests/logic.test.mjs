// Jalankan: node tests/logic.test.mjs
import assert from 'node:assert/strict';
import * as L from '../js/lib/logic.js';

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; console.log('  ok  ', name); } catch (e) { console.error('  GAGAL', name, '\n', e.message); process.exitCode = 1; } };

// ---- 1RM / beban ----
t('Epley: 60 kg x 10 = 80 kg', () => assert.equal(L.epley(60, 10), 80));
t('Epley: 100 kg x 5 = 116,67 kg', () => assert.equal(L.epley(100, 5), 116.67));
t('Epley: 1 repetisi = beban itu sendiri', () => assert.equal(L.epley(120, 1), 120));
t('Epley: input tidak valid -> null', () => { assert.equal(L.epley(0, 5), null); assert.equal(L.epley(50, 0), null); assert.equal(L.epley('abc', 5), null); });
t('Beban 1RM 60 x 70% = 42 (mentah), 42,5 (bulat 2,5)', () => {
  const r = L.loadFromPct(60, 0.7, 2.5);
  assert.equal(r.raw, 42); assert.equal(r.rounded, 42.5);
  assert.equal(L.loadFromPct(60, 0.7, 1).rounded, 42);
});
t('Pembulatan ke step 1,25 dan 5', () => { assert.equal(L.roundToStep(41, 1.25), 41.25); assert.equal(L.roundToStep(42, 5), 40); });
t('pctFromReps: 10 repetisi RIR 2 ~ 71%', () => assert.equal(Math.round(L.pctFromReps(10, 2) * 100), 71));
t('repsAtPct: 70% ~ 13 repetisi, 85% ~ 5', () => { assert.equal(L.repsAtPct(0.7), 13); assert.equal(L.repsAtPct(0.85), 5); });
t('Peringatan estimasi muncul dan lebih keras di >12 repetisi', () => {
  assert.match(L.epleyWarning(5), /estimasi/);
  assert.match(L.epleyWarning(15), /Akurasi turun tajam/);
});

// ---- rekomendasi intensitas ----
t('Rekomendasi pemula dibatasi 80%', () => assert.ok(L.recommendIntensity({ goal: 'strength', experience: 'beginner', reps: 3 }).pct <= 0.8));
t('Rekomendasi turun saat performa menurun', () => {
  const a = L.recommendIntensity({ reps: 8, experience: 'intermediate' }).pct;
  const b = L.recommendIntensity({ reps: 8, experience: 'intermediate', lastPerf: { status: 'declined' } }).pct;
  assert.ok(b < a);
});
t('Strength 5 repetisi menengah 75-85%', () => { const p = L.recommendIntensity({ goal: 'strength', experience: 'intermediate', reps: 5 }).pct; assert.ok(p >= 0.75 && p <= 0.85, p); });

// ---- split ----
t('Split auto: 2,3 -> full body; 4 -> UL; 5 -> campuran; 6 -> PPL x2', () => {
  assert.deepEqual(L.planSplit('auto', 2).days.map((d) => d.name), ['Full Body A', 'Full Body B']);
  assert.equal(L.planSplit('auto', 3).days.length, 3);
  assert.deepEqual(L.planSplit('auto', 4).days.map((d) => d.name), ['Upper Body 1', 'Lower Body 1', 'Upper Body 2', 'Lower Body 2']);
  assert.deepEqual(L.planSplit('auto', 5).days.map((d) => d.name), ['Push', 'Pull', 'Legs', 'Upper Body', 'Lower Body']);
  assert.deepEqual(L.planSplit('auto', 6).days.map((d) => d.name), ['Push 1', 'Pull 1', 'Legs 1', 'Push 2', 'Pull 2', 'Legs 2']);
});
t('Full body 5-6 hari ditolak; PPL 2 hari ditolak', () => {
  assert.throws(() => L.planSplit('fullbody', 5), /maksimal 4/);
  assert.throws(() => L.planSplit('ppl', 2), /minimal 3/);
  assert.throws(() => L.planSplit('auto', 7));
});

// ---- generator program (library tiruan) ----
const mk = (name, equipment, primary, { main = null, comp = false } = {}) => ({ id: name, name, equipment, primary, main_lift: main, is_compound: comp });
const lib = [
  mk('Bench Press', 'barbell', 'chest', { main: 'bench', comp: true }), mk('Dumbbell Bench Press', 'dumbbell', 'chest', { comp: true }), mk('Push-Up', 'bodyweight', 'chest', { comp: true }),
  mk('Incline Dumbbell Press', 'dumbbell', 'chest', { comp: true }), mk('Machine Chest Press', 'machine', 'chest', { comp: true }),
  mk('Overhead Press', 'barbell', 'shoulders', { main: 'ohp', comp: true }), mk('Dumbbell Shoulder Press', 'dumbbell', 'shoulders', { comp: true }), mk('Lateral Raise', 'dumbbell', 'shoulders'),
  mk('Triceps Pushdown', 'cable', 'triceps'), mk('Overhead Triceps Extension', 'dumbbell', 'triceps'),
  mk('Barbell Row', 'barbell', 'back', { main: 'row', comp: true }), mk('One-Arm Dumbbell Row', 'dumbbell', 'back', { comp: true }), mk('Lat Pulldown', 'machine', 'back', { comp: true }),
  mk('Pull-Up', 'bodyweight', 'back', { comp: true }), mk('Seated Cable Row', 'cable', 'back', { comp: true }), mk('Face Pull', 'cable', 'shoulders'), mk('Rear Delt Fly', 'dumbbell', 'shoulders'),
  mk('Dumbbell Curl', 'dumbbell', 'biceps'), mk('Barbell Curl', 'barbell', 'biceps'), mk('Hammer Curl', 'dumbbell', 'biceps'), mk('Cable Curl', 'cable', 'biceps'),
  mk('Back Squat', 'barbell', 'quadriceps', { main: 'squat', comp: true }), mk('Goblet Squat', 'dumbbell', 'quadriceps', { comp: true }), mk('Leg Press', 'machine', 'quadriceps', { comp: true }),
  mk('Bulgarian Split Squat', 'dumbbell', 'quadriceps', { comp: true }), mk('Walking Lunge', 'dumbbell', 'quadriceps', { comp: true }),
  mk('Romanian Deadlift', 'barbell', 'hamstrings', { comp: true }), mk('Dumbbell Romanian Deadlift', 'dumbbell', 'hamstrings', { comp: true }), mk('Leg Curl', 'machine', 'hamstrings'),
  mk('Hip Thrust', 'barbell', 'glutes', { comp: true }), mk('Glute Bridge', 'bodyweight', 'glutes', { comp: true }),
  mk('Standing Calf Raise', 'machine', 'calves'), mk('Seated Calf Raise', 'machine', 'calves'), mk('Bodyweight Calf Raise', 'bodyweight', 'calves'),
  mk('Cable Crunch', 'cable', 'abs'), mk('Crunch', 'bodyweight', 'abs'),
];
const exMap = new Map(lib.map((e) => [e.id, e]));

t('Program otomatis semua hari terisi gerakan dan valid untuk 2-6 hari', () => {
  for (const goal of ['hypertrophy', 'strength', 'combination']) for (const experience of ['beginner', 'intermediate', 'advanced']) for (let d = 2; d <= 6; d++) {
    const p = L.buildAutoProgram({ goal, experience, days: d, minutes: 90, equipment: 'gym', exercises: lib });
    assert.equal(p.days.length, d);
    for (const day of p.days) {
      assert.ok(day.exercises.length >= 3, `${goal}/${experience}/${d}/${day.name}`);
      assert.equal(new Set(day.exercises.map((e) => e.exercise_id)).size, day.exercises.length, 'tidak ada gerakan ganda dalam satu hari');
      for (const e of day.exercises) { assert.ok(e.rep_max >= e.rep_min); assert.ok(e.sets >= 1 && e.sets <= 6); }
    }
  }
});
t('Peralatan terbatas hanya memakai dumbbell/berat badan', () => {
  const p = L.buildAutoProgram({ goal: 'hypertrophy', experience: 'beginner', days: 3, minutes: 90, equipment: 'limited', exercises: lib });
  for (const day of p.days) for (const e of day.exercises) assert.ok(['dumbbell', 'bodyweight'].includes(exMap.get(e.exercise_id).equipment), e.exercise_id);
});
t('Durasi sesi dipangkas sesuai waktu tersedia', () => {
  const long = L.buildAutoProgram({ goal: 'hypertrophy', experience: 'intermediate', days: 4, minutes: 120, exercises: lib });
  const short = L.buildAutoProgram({ goal: 'hypertrophy', experience: 'intermediate', days: 4, minutes: 45, exercises: lib });
  assert.ok(short.days[0].exercises.length < long.days[0].exercises.length);
  assert.ok(short.days[0].exercises.length >= 3);
});
t('Rentang repetisi sesuai tujuan: hipertrofi angkatan utama 6-10, kekuatan 3-6', () => {
  const h = L.buildAutoProgram({ goal: 'hypertrophy', experience: 'intermediate', days: 4, minutes: 120, exercises: lib });
  const s = L.buildAutoProgram({ goal: 'strength', experience: 'intermediate', days: 4, minutes: 120, exercises: lib });
  const bh = h.days[0].exercises.find((e) => e.exercise_id === 'Bench Press');
  const bs = s.days[0].exercises.find((e) => e.exercise_id === 'Bench Press');
  assert.deepEqual([bh.rep_min, bh.rep_max], [6, 10]);
  assert.deepEqual([bs.rep_min, bs.rep_max], [3, 6]);
  assert.ok(bs.rest_sec >= 180);
  assert.ok(bs.pct_1rm > bh.pct_1rm);
});
t('Volume mingguan: PPL 6 hari memberi >=10 set langsung ke dada, punggung, paha depan', () => {
  const p = L.buildAutoProgram({ goal: 'hypertrophy', experience: 'intermediate', days: 6, minutes: 120, exercises: lib });
  const w = L.weeklySetsPerMuscle(p.days, exMap);
  for (const m of ['chest', 'back', 'quadriceps', 'hamstrings']) assert.ok(w[m] >= 10, `${m}=${w[m]}`);
});
t('Setiap otot besar dilatih >=2x per minggu pada split 4,5,6 hari', () => {
  for (const d of [4, 5, 6]) {
    const p = L.buildAutoProgram({ goal: 'hypertrophy', experience: 'intermediate', days: d, minutes: 120, exercises: lib });
    for (const m of ['chest', 'back', 'quadriceps']) {
      const freq = p.days.filter((day) => day.exercises.some((e) => exMap.get(e.exercise_id).primary === m)).length;
      assert.ok(freq >= 2, `${d} hari: ${m} ${freq}x`);
    }
  }
});
t('Program satu otot: hari sebanyak diminta, semua gerakan otot itu', () => {
  const p = L.buildSingleMuscleProgram({ muscle: 'chest', goal: 'hypertrophy', experience: 'beginner', days: 3, exercises: lib });
  assert.equal(p.days.length, 3);
  for (const day of p.days) for (const e of day.exercises) assert.equal(exMap.get(e.exercise_id).primary, 'chest');
  assert.equal(L.buildSingleMuscleProgram({ muscle: 'chest', goal: 'hypertrophy', experience: 'beginner', days: 5, exercises: lib }).notes.length, 1);
  assert.throws(() => L.buildSingleMuscleProgram({ muscle: 'abs', goal: 'hypertrophy', experience: 'beginner', days: 2, equipment: 'limited', exercises: lib.filter((e) => e.primary !== 'abs') }));
});
t('Status volume', () => { assert.equal(L.volumeStatus(0).level, 'none'); assert.equal(L.volumeStatus(4).level, 'low'); assert.equal(L.volumeStatus(8).level, 'ok'); assert.equal(L.volumeStatus(12).level, 'good'); assert.equal(L.volumeStatus(25).level, 'high'); });

// ---- progressive overload ----
const sess = (date, w, reps, n = 3, rir = 2) => ({ date, sets: Array.from({ length: n }, () => ({ weight: w, reps, rir })) });
const tgt = { sets: 3, rep_min: 8, rep_max: 10 };
t('Tanpa riwayat -> start', () => assert.equal(L.suggestNext({ history: [], target: tgt }).action, 'start'));
t('Pemula: 3x10 @40 RIR2 -> naik ke 42,5', () => {
  const s = L.suggestNext({ history: [sess('2026-01-02', 40, 10)], target: tgt, experience: 'beginner', step: 2.5 });
  assert.equal(s.action, 'increase'); assert.equal(s.weight, 42.5);
});
t('Menengah butuh 2 sesi berturut-turut sebelum naik', () => {
  const one = L.suggestNext({ history: [sess('2026-01-09', 60, 10), sess('2026-01-02', 60, 9)], target: tgt, experience: 'intermediate' });
  assert.equal(one.action, 'hold');
  const two = L.suggestNext({ history: [sess('2026-01-09', 60, 10), sess('2026-01-02', 60, 10)], target: tgt, experience: 'intermediate' });
  assert.equal(two.action, 'increase'); assert.equal(two.weight, 62.5);
});
t('Gerakan tubuh bawah naik lebih besar (5%)', () => {
  const s = L.suggestNext({ history: [sess('a', 100, 10), sess('b', 100, 10)], target: tgt, experience: 'intermediate', isLower: true });
  assert.equal(s.weight, 105);
});
t('Target tercapai tapi RIR 0 -> tahan beban', () => {
  const s = L.suggestNext({ history: [sess('a', 40, 10, 3, 0)], target: tgt, experience: 'beginner' });
  assert.equal(s.action, 'hold'); assert.equal(s.weight, 40);
});
t('Repetisi belum mencapai batas atas -> tahan beban', () => {
  const s = L.suggestNext({ history: [sess('a', 40, 8)], target: tgt, experience: 'beginner' });
  assert.equal(s.action, 'hold');
});
t('Performa menurun (e1RM turun >5%) -> evaluasi + opsi deload, bukan naik', () => {
  const s = L.suggestNext({ history: [sess('c', 60, 6), sess('b', 62.5, 10), sess('a', 62.5, 10)], target: tgt, experience: 'intermediate' });
  assert.equal(s.action, 'review'); assert.ok(s.weight < 62.5); assert.match(s.text, /pemulihan/);
});
t('Set pemanasan ringan tidak dianggap set kerja', () => {
  const h = [{ date: 'a', sets: [{ weight: 20, reps: 10, rir: 5 }, { weight: 40, reps: 10, rir: 2 }, { weight: 40, reps: 10, rir: 2 }, { weight: 40, reps: 10, rir: 2 }] }];
  const s = L.suggestNext({ history: h, target: tgt, experience: 'beginner' });
  assert.equal(s.action, 'increase'); assert.equal(s.weight, 42.5);
});

// ---- agregasi ----
t('Volume set = beban x repetisi; hanya set selesai', () => {
  assert.equal(L.setVolume({ completed: true, weight_kg: 42.5, reps: 8 }), 340);
  assert.equal(L.setVolume({ completed: false, weight_kg: 42.5, reps: 8 }), 0);
  assert.equal(L.setVolume({ completed: true, weight_kg: 0, reps: 10 }), 0);
});
t('Contoh prompt: 40x10 + 40x10 + 42,5x8 = 1140 kg', () => {
  const sets = [[40, 10], [40, 10], [42.5, 8]].map(([w, r]) => ({ completed: true, weight_kg: w, reps: r }));
  assert.equal(sets.reduce((s, x) => s + L.setVolume(x), 0), 1140);
});
t('Minggu dimulai Senin', () => {
  assert.equal(L.ymd(L.startOfWeek(new Date(2026, 11, 13))), '2026-12-07'); // Minggu 13 Des -> Senin 7 Des
  assert.equal(L.ymd(L.startOfWeek(new Date(2026, 11, 14))), '2026-12-14');
});
t('exerciseSeries per sesi + e1RM', () => {
  const sets = [
    { exercise_id: 'x', session_id: 's1', completed: true, weight_kg: 40, reps: 10, performed_at: '2026-01-01T10:00:00Z' },
    { exercise_id: 'x', session_id: 's1', completed: true, weight_kg: 42.5, reps: 8, performed_at: '2026-01-01T10:05:00Z' },
    { exercise_id: 'x', session_id: 's2', completed: true, weight_kg: 45, reps: 8, performed_at: '2026-01-08T10:00:00Z' },
    { exercise_id: 'y', session_id: 's2', completed: true, weight_kg: 99, reps: 8, performed_at: '2026-01-08T10:00:00Z' },
  ];
  const s = L.exerciseSeries(sets, 'x');
  assert.equal(s.length, 2); assert.equal(s[0].maxWeight, 42.5); assert.equal(s[0].volume, 740); assert.equal(s[1].e1rm, 57);
});
t('Set per otot per minggu menghitung otot utama saja', () => {
  const m = new Map([['b', { primary: 'chest' }], ['r', { primary: 'back' }]]);
  const w = L.setsPerMuscleByWeek([
    { exercise_id: 'b', completed: true, performed_at: '2026-12-14T10:00:00' }, { exercise_id: 'b', completed: true, performed_at: '2026-12-15T10:00:00' },
    { exercise_id: 'r', completed: true, performed_at: '2026-12-15T10:00:00' }, { exercise_id: 'r', completed: false, performed_at: '2026-12-15T10:00:00' },
  ], m);
  const wk = w.get('2026-12-14'); assert.equal(wk.chest, 2); assert.equal(wk.back, 1);
});

// ---- rekomendasi per hari ----
const base = { goal: 'hypertrophy', experience: 'beginner', minutes: 90, equipment: 'gym', exercises: lib };
t('buildDay pull: gerakan tarik, tanpa gerakan dada', () => {
  const d = L.buildDay({ ...base, type: 'pull' });
  assert.ok(d.exercises.length >= 3);
  for (const e of d.exercises) assert.notEqual(exMap.get(e.exercise_id).primary, 'chest');
});
t('buildDay: pemula dibatasi jumlah gerakan per hari, lanjutan boleh lebih banyak', () => {
  const b = L.buildDay({ ...base, type: 'fullbody', experience: 'beginner' });
  assert.ok(b.exercises.length <= L.MAX_EXERCISES.beginner);
  assert.ok(L.MAX_EXERCISES.advanced > L.MAX_EXERCISES.beginner);
});
t('buildDay single: butuh otot; hasil hanya otot itu', () => {
  assert.throws(() => L.buildDay({ ...base, type: 'single' }), /otot/i);
  const d = L.buildDay({ ...base, type: 'single', muscle: 'back' });
  for (const e of d.exercises) assert.equal(exMap.get(e.exercise_id).primary, 'back');
});
t('buildDay: alat terbatas tidak memakai barbel/mesin', () => {
  const d = L.buildDay({ ...base, type: 'push', equipment: 'limited' });
  for (const e of d.exercises) assert.ok(['dumbbell', 'bodyweight'].includes(exMap.get(e.exercise_id).equipment));
});
t('buildCustomProgram: nama hari unik bila jenis sama; variasi Full Body', () => {
  const p = L.buildCustomProgram({ dayTypes: [{ type: 'fullbody' }, { type: 'fullbody' }, { type: 'pull' }], goal: 'hypertrophy', experience: 'intermediate', minutes: 90, equipment: 'gym', exercises: lib });
  assert.deepEqual(p.days.map((d) => d.name), ['Full Body 1', 'Full Body 2', 'Pull']);
  assert.notDeepEqual(p.days[0].exercises.map((e) => e.exercise_id), p.days[1].exercises.map((e) => e.exercise_id));
});
t('buildCustomProgram: catatan bila otot besar tidak terlatih', () => {
  const p = L.buildCustomProgram({ dayTypes: [{ type: 'pull' }, { type: 'pull' }], goal: 'hypertrophy', experience: 'beginner', minutes: 90, equipment: 'gym', exercises: lib });
  assert.ok(p.notes.some((n) => /Belum ada latihan untuk/.test(n)));
});
t('suggestDayTypes: 3 hari = Full Body, 4 = Upper/Lower, 6 = PPL x2', () => {
  assert.deepEqual(L.suggestDayTypes(3).map((x) => x.type), ['fullbody', 'fullbody', 'fullbody']);
  assert.deepEqual(L.suggestDayTypes(4).map((x) => x.type), ['upper', 'lower', 'upper', 'lower']);
  assert.deepEqual(L.suggestDayTypes(6).map((x) => x.type), ['push', 'pull', 'legs', 'push', 'pull', 'legs']);
});
t('explainExercise: ada penjelasan untuk gerakan utama, majemuk, dan isolasi', () => {
  for (const e of lib.slice(0, 6)) assert.ok(L.explainExercise(e, { experience: 'beginner' }).length > 20);
  assert.match(L.explainExercise(lib.find((e) => e.main_lift)), /1RM/);
});
t('intensityGuide: pemula tidak melebihi 80%, kekuatan memakai repetisi lebih rendah', () => {
  const g = L.intensityGuide({ goal: 'strength', experience: 'beginner' });
  assert.ok(g.rows.every((r) => r.pct <= 80));
  assert.ok(g.rows[0].reps < L.intensityGuide({ goal: 'hypertrophy', experience: 'beginner' }).rows[0].reps + 1);
});

// ---- laporan / CSV ----
import * as R from '../js/lib/report.js';
t('csvCell: kutip, pemisah, baris baru, dan proteksi rumus', () => {
  assert.equal(R.csvCell('a;b', { sep: ';' }), '"a;b"');
  assert.equal(R.csvCell('a,b', { sep: ';' }), 'a,b');
  assert.equal(R.csvCell('kata "x"', { sep: ',' }), '"kata ""x"""');
  assert.equal(R.csvCell('baris1\nbaris2'), '"baris1\nbaris2"');
  assert.equal(R.csvCell('=HYPERLINK("x")', { sep: ',' }), `"'=HYPERLINK(""x"")"`);
  assert.equal(R.csvCell('-5 kg'), "'-5 kg");
  assert.equal(R.csvCell(42.5, { decimal: ',' }), '42,5');
  assert.equal(R.csvCell(42.5, { decimal: '.' }), '42.5');
  assert.equal(R.csvCell(-3, { decimal: '.' }), '-3');     // angka negatif bukan rumus
  assert.equal(R.csvCell(null), '');
});
t('toCsv: header + baris, CRLF, pemisah titik koma', () => {
  assert.equal(R.toCsv(['A', 'B'], [[1, 'x;y'], [2.5, null]], { sep: ';', decimal: ',' }), 'A;B\r\n1;"x;y"\r\n2,5;\r\n');
});
const mkSets = () => {
  const sessions = [{ id: 's1', name: 'Hari Push', started_at: '2026-12-10T08:00:00', finished_at: '2026-12-10T08:50:00', is_demo: false, notes: 'ok' }];
  const sets = [
    { id: 'a', session_id: 's1', exercise_id: lib[0].id, set_number: 1, weight_kg: 60, reps: 10, rir: 2, completed: true, performed_at: '2026-12-10T08:10:00' },
    { id: 'b', session_id: 's1', exercise_id: lib[0].id, set_number: 2, weight_kg: 62.5, reps: 8, rir: null, completed: true, performed_at: '2026-12-10T08:15:00' },
  ];
  return { sessions, sets };
};
t('setRows: satu baris per set, volume dan estimasi 1RM benar', () => {
  const { sessions, sets } = mkSets();
  const rows = R.setRows({ sessions, sets, exMap });
  assert.equal(rows.length, 2);
  assert.equal(rows[0][0], '2026-12-10'); assert.equal(rows[0][2], 'Hari Push');
  assert.equal(rows[0][9], 600);            // 60 x 10
  assert.equal(rows[0][10], 80);            // Epley 60 x 10
  assert.equal(rows[1][8], null);           // RIR kosong
  assert.equal(rows[0].length, R.SET_HEADERS.length);
});
t('summarize: total, per gerakan, durasi, berat badan', () => {
  const { sessions, sets } = mkSets();
  const sm = R.summarize({ sessions, sets, exMap, bodyWeights: [{ recorded_at: '2026-12-01', body_weight_kg: 70 }, { recorded_at: '2026-12-15', body_weight_kg: 71.5 }], from: new Date('2026-12-01'), to: new Date('2026-12-16') });
  assert.equal(sm.sessionCount, 1); assert.equal(sm.setCount, 2);
  assert.equal(sm.totalVolume, 60 * 10 + 62.5 * 8);
  assert.equal(sm.avgMinutes, 50);
  assert.equal(sm.perExercise[0].topWeight, 62.5);
  assert.equal(sm.body.delta, 1.5);
  assert.equal(sm.details[0].exercises[0].sets.length, 2);
});
t('summarize: set dari sesi yang tidak termasuk diabaikan', () => {
  const { sessions, sets } = mkSets();
  const sm = R.summarize({ sessions, sets: [...sets, { ...sets[0], id: 'z', session_id: 'lain' }], exMap });
  assert.equal(sm.setCount, 2);
});

console.log(`\n${passed} tes lulus${process.exitCode ? ' (ADA YANG GAGAL)' : ''}`);
