// STRONGFIT 2.0 - logika inti (murni, tanpa DOM/jaringan sehingga bisa diuji dengan Node).
// Semua beban dalam kilogram. Persentase 1RM dinyatakan sebagai pecahan (0.7 = 70%).

export const MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'abs'];
export const MUSCLE_LABEL = {
  chest: 'Dada', back: 'Punggung', shoulders: 'Bahu', biceps: 'Bisep', triceps: 'Trisep',
  quadriceps: 'Paha depan', hamstrings: 'Paha belakang', glutes: 'Glute', calves: 'Betis', abs: 'Perut',
};
export const GOAL_LABEL = { hypertrophy: 'Hypertrophy', strength: 'Strength', combination: 'Combination' };
export const GOAL_DESC = {
  hypertrophy: 'Meningkatkan massa dan ukuran otot',
  strength: 'Meningkatkan kekuatan',
  combination: 'Meningkatkan massa otot sekaligus kekuatan',
};
export const EXPERIENCE_LABEL = { beginner: 'Pemula', intermediate: 'Menengah', advanced: 'Lanjutan' };
export const EQUIPMENT_LABEL = { gym: 'Gym lengkap', limited: 'Peralatan terbatas (dumbbell / berat badan)' };
export const SEX_LABEL = { male: 'Laki-laki', female: 'Perempuan', other: 'Lainnya' };
export const SPLIT_LABEL = {
  auto: 'Otomatis (sesuai jumlah hari)', fullbody: 'Full Body', ulsplit: 'Upper / Lower', ppl: 'Push / Pull / Legs',
  single: 'Satu kelompok otot', manual: 'Manual',
};
export const PRESET_PCTS = [0.5, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9];
export const ROUNDING_OPTIONS = [0.5, 1, 1.25, 2, 2.5, 5];
export const REST_PRESETS = [60, 90, 120, 180];

const r2 = (n) => Math.round(n * 100) / 100;
const fmtNum = (n) => String(Math.round(n * 100) / 100).replace('.', ','); // teks tampilan memakai koma desimal
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

// ---------------------------------------------------------------------
// 1RM, beban, intensitas
// ---------------------------------------------------------------------

/** Estimasi 1RM rumus Epley: beban x (1 + repetisi/30). 1 repetisi = beban itu sendiri. */
export function epley(weight, reps) {
  const w = Number(weight), r = Number(reps);
  if (!(w > 0) || !(r >= 1)) return null;
  if (r === 1) return r2(w);
  return r2(w * (1 + r / 30));
}

/** Peringatan akurasi estimasi 1RM berdasarkan jumlah repetisi. */
export function epleyWarning(reps) {
  const base = 'Ini hanya estimasi dan tidak selalu sama dengan hasil uji 1RM maksimal sebenarnya. Pemula tidak perlu menguji 1RM maksimal; cukup gunakan estimasi dari set submaksimal dengan teknik baik.';
  if (reps > 12) return `Akurasi turun tajam di atas 12 repetisi. ${base}`;
  if (reps > 10) return `Akurasi mulai menurun di atas 10 repetisi; gunakan set 3-8 repetisi bila memungkinkan. ${base}`;
  return base;
}

/** Bulatkan beban ke kelipatan step terdekat (mis. 2,5 kg). */
export function roundToStep(kg, step = 2.5) {
  if (!(step > 0)) return r2(kg);
  return r2(Math.round(kg / step) * step);
}

/** Beban = 1RM x persentase. Mengembalikan nilai mentah dan yang sudah dibulatkan. */
export function loadFromPct(oneRm, pct, step = 2.5) {
  const raw = r2(oneRm * pct);
  return { raw, rounded: roundToStep(raw, step) };
}

/** Persentase 1RM yang setara dengan (repetisi + RIR) menurut Epley terbalik. */
export function pctFromReps(reps, rir = 0) {
  return 1 / (1 + (reps + rir) / 30);
}

/** Perkiraan repetisi maksimal pada persentase tertentu (Epley terbalik). */
export function repsAtPct(pct) {
  return Math.max(1, Math.round(30 * (1 / pct - 1)));
}

export function nearestPreset(pct) {
  return PRESET_PCTS.reduce((best, p) => (Math.abs(p - pct) < Math.abs(best - pct) ? p : best), PRESET_PCTS[0]);
}

/**
 * Rekomendasi intensitas (% 1RM) dari tujuan, pengalaman, repetisi target, dan performa sebelumnya.
 * Ini titik awal, bukan aturan kaku: RIR/RPE dan kemampuan aktual tetap menjadi penentu.
 * lastPerf: { status: 'declined' | 'easy' | 'ok' } (opsional)
 */
export function recommendIntensity({ goal = 'hypertrophy', experience = 'beginner', reps = 10, lastPerf = null } = {}) {
  let rir = experience === 'beginner' ? 3 : experience === 'intermediate' ? 2 : 1;
  if (goal === 'strength') rir = Math.max(rir, experience === 'advanced' ? 1 : 2);
  const reasons = [`Target ${reps} repetisi dengan sisa ${rir} repetisi (RIR ${rir}).`];
  let pct = pctFromReps(reps, rir);
  if (experience === 'beginner' && pct > 0.8) { pct = 0.8; reasons.push('Pemula dibatasi maksimal 80% agar fokus pada teknik.'); }
  if (lastPerf?.status === 'declined') { pct -= 0.05; reasons.push('Performa sesi sebelumnya menurun: intensitas diturunkan 5%.'); }
  if (lastPerf?.status === 'easy') { pct += 0.025; reasons.push('Sesi sebelumnya terasa terlalu mudah: intensitas dinaikkan sedikit.'); }
  pct = Math.min(0.92, Math.max(0.5, pct));
  return { pct: Math.round(pct * 100) / 100, preset: nearestPreset(pct), rir, reasons };
}

// ---------------------------------------------------------------------
// Skema repetisi / set / istirahat
// ---------------------------------------------------------------------

/** kind: 'main' (angkatan utama berbarbel), 'compound', 'isolation'. */
export function schemeFor(goal, kind, experience) {
  const t = {
    hypertrophy: { main: [6, 10, 150], compound: [8, 12, 120], isolation: [10, 15, 75] },
    strength: { main: [3, 6, 180], compound: [6, 8, 120], isolation: [8, 12, 90] },
    combination: { main: [4, 8, 150], compound: [8, 12, 120], isolation: [10, 15, 75] },
  }[goal] || { main: [6, 10, 150], compound: [8, 12, 120], isolation: [10, 15, 75] };
  const [repMin, repMax, rest] = t[kind];
  let rir = experience === 'beginner' ? 3 : experience === 'intermediate' ? 2 : 1;
  if (kind === 'main') rir = experience === 'beginner' ? 3 : 2;
  let sets = 3;
  if (kind === 'main' && (experience === 'advanced' || (experience === 'intermediate' && goal === 'strength'))) sets = 4;
  if (kind === 'isolation' && experience === 'beginner') sets = 2;
  return { repMin, repMax, rest, rir, sets };
}

export function exerciseKind(ex) {
  if (ex.main_lift) return 'main';
  return ex.is_compound ? 'compound' : 'isolation';
}

/** Perkiraan durasi sesi (menit): 5 menit pemanasan + (40 dtk kerja + istirahat) per set. */
export function estimateMinutes(exercises) {
  const secs = exercises.reduce((s, e) => s + e.sets * (40 + (e.rest_sec || 90)), 0);
  return Math.round(5 + secs / 60);
}

// ---------------------------------------------------------------------
// Pembagian latihan (split)
// ---------------------------------------------------------------------

const DAY_NAMES = {
  push: 'Push', pull: 'Pull', legs: 'Legs', upper: 'Upper Body', lower: 'Lower Body',
  fullA: 'Full Body A', fullB: 'Full Body B', fullC: 'Full Body C',
};

// Setiap slot = daftar kandidat gerakan (urut prioritas). Kandidat pertama yang sesuai alat dipakai.
export const DAY_TEMPLATES = {
  push: [['Bench Press', 'Dumbbell Bench Press', 'Push-Up'], ['Overhead Press', 'Dumbbell Shoulder Press'], ['Incline Dumbbell Press', 'Machine Chest Press', 'Push-Up'], ['Lateral Raise'], ['Triceps Pushdown', 'Overhead Triceps Extension', 'Skull Crusher']],
  pull: [['Barbell Row', 'One-Arm Dumbbell Row'], ['Lat Pulldown', 'Pull-Up', 'One-Arm Dumbbell Row'], ['Seated Cable Row', 'One-Arm Dumbbell Row'], ['Face Pull', 'Rear Delt Fly'], ['Barbell Curl', 'Dumbbell Curl'], ['Hammer Curl', 'Cable Curl']],
  legs: [['Back Squat', 'Goblet Squat'], ['Romanian Deadlift', 'Dumbbell Romanian Deadlift'], ['Leg Press', 'Bulgarian Split Squat'], ['Leg Curl', 'Glute Bridge'], ['Hip Thrust', 'Glute Bridge'], ['Standing Calf Raise', 'Bodyweight Calf Raise']],
  upper: [['Bench Press', 'Dumbbell Bench Press', 'Push-Up'], ['Barbell Row', 'One-Arm Dumbbell Row'], ['Overhead Press', 'Dumbbell Shoulder Press'], ['Lat Pulldown', 'Pull-Up'], ['Lateral Raise'], ['Dumbbell Curl', 'Barbell Curl'], ['Triceps Pushdown', 'Overhead Triceps Extension']],
  lower: [['Back Squat', 'Goblet Squat'], ['Romanian Deadlift', 'Dumbbell Romanian Deadlift'], ['Leg Press', 'Bulgarian Split Squat'], ['Leg Curl', 'Glute Bridge'], ['Standing Calf Raise', 'Bodyweight Calf Raise'], ['Cable Crunch', 'Crunch']],
  fullA: [['Back Squat', 'Goblet Squat'], ['Bench Press', 'Dumbbell Bench Press', 'Push-Up'], ['Barbell Row', 'One-Arm Dumbbell Row'], ['Romanian Deadlift', 'Dumbbell Romanian Deadlift'], ['Lateral Raise'], ['Triceps Pushdown', 'Overhead Triceps Extension'], ['Cable Crunch', 'Crunch']],
  fullB: [['Leg Press', 'Bulgarian Split Squat'], ['Incline Dumbbell Press', 'Machine Chest Press', 'Push-Up'], ['Lat Pulldown', 'Pull-Up', 'One-Arm Dumbbell Row'], ['Hip Thrust', 'Glute Bridge'], ['Overhead Press', 'Dumbbell Shoulder Press'], ['Dumbbell Curl', 'Barbell Curl'], ['Standing Calf Raise', 'Bodyweight Calf Raise']],
  fullC: [['Bulgarian Split Squat', 'Walking Lunge'], ['Dumbbell Bench Press', 'Push-Up'], ['Seated Cable Row', 'One-Arm Dumbbell Row'], ['Leg Curl', 'Glute Bridge'], ['Face Pull', 'Rear Delt Fly'], ['Hammer Curl', 'Cable Curl'], ['Seated Calf Raise', 'Bodyweight Calf Raise']],
};

/** Menentukan urutan hari. Melempar Error berisi pesan Indonesia bila kombinasi tidak masuk akal. */
export function planSplit(splitType, days) {
  const d = Number(days);
  if (!(d >= 2 && d <= 6)) throw new Error('Jumlah hari latihan harus 2 sampai 6.');
  const notes = [];
  let type = splitType;
  if (type === 'auto') type = d <= 3 ? 'fullbody' : d === 4 ? 'ulsplit' : 'mixed5';
  if (d === 6 && splitType === 'auto') type = 'ppl';
  let keys;
  if (type === 'fullbody') {
    if (d > 4) throw new Error('Full Body maksimal 4 hari per minggu agar pemulihan cukup. Pilih Upper/Lower atau Push/Pull/Legs.');
    keys = ['fullA', 'fullB', 'fullC', 'fullA'].slice(0, d);
    if (d === 4) notes.push('Full Body 4 hari: hari ke-4 mengulang Full Body A. Pastikan ada hari istirahat di antara sesi.');
  } else if (type === 'ulsplit') {
    keys = Array.from({ length: d }, (_, i) => (i % 2 === 0 ? 'upper' : 'lower'));
    if (d % 2 === 1) notes.push('Jumlah hari ganjil pada Upper/Lower membuat satu bagian tubuh dilatih lebih sering di minggu tertentu; polanya bergantian tiap minggu.');
  } else if (type === 'ppl') {
    if (d < 3) throw new Error('Push/Pull/Legs memerlukan minimal 3 hari per minggu.');
    keys = ({ 3: ['push', 'pull', 'legs'], 4: ['push', 'pull', 'legs', 'upper'], 5: ['push', 'pull', 'legs', 'upper', 'lower'], 6: ['push', 'pull', 'legs', 'push', 'pull', 'legs'] })[d];
    if (d === 3) notes.push('PPL 3 hari melatih tiap otot hanya 1x per minggu. Bukti tentang frekuensi masih beragam (bila volume mingguan sama, selisihnya kecil), tetapi 2x per minggu membuat volume lebih mudah dibagi rata antar sesi.');
  } else if (type === 'mixed5') {
    keys = ['push', 'pull', 'legs', 'upper', 'lower'];
  } else {
    throw new Error('Jenis split tidak dikenal.');
  }
  const seen = {};
  const named = keys.map((k) => {
    seen[k] = (seen[k] || 0) + 1;
    const total = keys.filter((x) => x === k).length;
    return { key: k, name: total > 1 ? `${DAY_NAMES[k]} ${seen[k]}` : DAY_NAMES[k] };
  });
  const label = { fullbody: 'Full Body', ulsplit: 'Upper / Lower', ppl: 'Push / Pull / Legs', mixed5: 'Push / Pull / Legs + Upper / Lower' }[type];
  return { type: label, days: named, notes };
}

const allowedEquipment = (equipment) => (equipment === 'limited' ? ['dumbbell', 'bodyweight'] : ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight']);

function entryFor(ex, { goal, experience }) {
  const kind = exerciseKind(ex);
  const s = schemeFor(goal, kind, experience);
  let pct = null;
  if (ex.main_lift && ex.equipment === 'barbell') {
    pct = recommendIntensity({ goal, experience, reps: s.repMax }).pct;
  }
  return { exercise_id: ex.id, sets: s.sets, rep_min: s.repMin, rep_max: s.repMax, target_rir: s.rir, rest_sec: s.rest, pct_1rm: pct, weight_kg: null, note: null };
}

function trimToMinutes(entries, minutes) {
  const list = [...entries];
  while (list.length > 3 && estimateMinutes(list) > minutes) list.pop();
  return list;
}

/** Program otomatis dari profil. exercises = library (dengan field primary). */
export function buildAutoProgram({ goal, experience, days, minutes = 60, equipment = 'gym', splitType = 'auto', exercises }) {
  const plan = planSplit(splitType, days);
  const allowed = allowedEquipment(equipment);
  const byName = new Map(exercises.map((e) => [e.name.toLowerCase(), e]));
  const outDays = plan.days.map((day, i) => {
    const used = new Set();
    const picked = [];
    for (const slot of DAY_TEMPLATES[day.key]) {
      const ex = slot.map((n) => byName.get(n.toLowerCase())).find((e) => e && allowed.includes(e.equipment) && !used.has(e.id));
      if (ex) { used.add(ex.id); picked.push(ex); }
    }
    const entries = trimToMinutes(picked.map((ex) => entryFor(ex, { goal, experience })), minutes);
    return { day_index: i, name: day.name, focus: day.key, exercises: entries };
  });
  return { name: `Program ${plan.type} ${days}x`, split_type: plan.type, goal, days_per_week: Number(days), is_auto: true, single_muscle: null, days: outDays, notes: plan.notes };
}

/** Program fokus satu kelompok otot. */
export function buildSingleMuscleProgram({ muscle, goal, experience, days, minutes = 60, equipment = 'gym', exercises }) {
  const d = Number(days);
  if (!MUSCLES.includes(muscle)) throw new Error('Pilih kelompok otot.');
  if (!(d >= 2 && d <= 6)) throw new Error('Jumlah hari latihan harus 2 sampai 6.');
  const allowed = allowedEquipment(equipment);
  const pool = exercises
    .filter((e) => e.primary === muscle && allowed.includes(e.equipment))
    .sort((a, b) => ((b.main_lift ? 2 : 0) + (b.is_compound ? 1 : 0)) - ((a.main_lift ? 2 : 0) + (a.is_compound ? 1 : 0)));
  if (!pool.length) throw new Error('Tidak ada gerakan untuk otot ini dengan alat yang tersedia.');
  const notes = [];
  if (d > 3) notes.push('Melatih otot yang sama lebih dari 3 hari per minggu membatasi waktu pemulihan. Pertimbangkan 2-3 hari.');
  const perDay = Math.min(pool.length, goal === 'strength' ? 4 : 5);
  const outDays = Array.from({ length: d }, (_, i) => {
    const picked = [];
    for (let j = 0; j < perDay; j++) picked.push(pool[(i + j) % pool.length]);
    const uniq = [...new Map(picked.map((e) => [e.id, e])).values()];
    const entries = trimToMinutes(uniq.map((ex) => entryFor(ex, { goal, experience })), minutes);
    return { day_index: i, name: `${MUSCLE_LABEL[muscle]} ${i + 1}`, focus: muscle, exercises: entries };
  });
  return { name: `Fokus ${MUSCLE_LABEL[muscle]} ${d}x`, split_type: `Fokus ${MUSCLE_LABEL[muscle]}`, goal, days_per_week: d, is_auto: true, single_muscle: muscle, days: outDays, notes };
}

// ---------------------------------------------------------------------
// Rekomendasi per hari: pilih jenis hari -> gerakan + penjelasan
// ---------------------------------------------------------------------

export const DAY_TYPES = [
  { key: 'fullbody', label: 'Full Body', muscles: 'Seluruh tubuh', desc: 'Melatih seluruh tubuh dalam satu sesi. Cocok untuk 2-4 hari per minggu dan untuk pemula karena tiap otot sering mendapat stimulus.' },
  { key: 'upper', label: 'Upper (tubuh atas)', muscles: 'Dada, punggung, bahu, lengan', desc: 'Dada, punggung, bahu, dan lengan. Dipasangkan dengan hari Lower agar tiap bagian pulih saat bagian lain dilatih.' },
  { key: 'lower', label: 'Lower (tubuh bawah)', muscles: 'Paha, glute, betis, perut', desc: 'Paha depan, paha belakang, glute, betis, dan perut. Dipasangkan dengan hari Upper.' },
  { key: 'push', label: 'Push (dorong)', muscles: 'Dada, bahu, trisep', desc: 'Gerakan mendorong: dada, bahu, dan trisep. Otot-otot ini bekerja bersama, jadi dilatih dalam satu hari.' },
  { key: 'pull', label: 'Pull (tarik)', muscles: 'Punggung, bahu belakang, bisep', desc: 'Gerakan menarik: punggung, bahu belakang, dan bisep. Seimbangkan dengan hari Push agar postur dan bahu tetap sehat.' },
  { key: 'legs', label: 'Legs (kaki)', muscles: 'Paha, glute, betis', desc: 'Paha depan, paha belakang, glute, dan betis. Kaki adalah kelompok otot terbesar, jadi beri waktu pemulihan cukup.' },
  { key: 'single', label: 'Fokus satu otot', muscles: 'Pilih satu otot', desc: 'Satu kelompok otot saja. Cocok sebagai latihan tambahan untuk bagian yang ingin diprioritaskan.' },
];
export const DAY_TYPE_LABEL = Object.fromEntries(DAY_TYPES.map((d) => [d.key, d.label]));
const TEMPLATE_OF = { upper: ['upper'], lower: ['lower'], push: ['push'], pull: ['pull'], legs: ['legs'], fullbody: ['fullA', 'fullB', 'fullC'] };
const KEY_TO_TYPE = { push: 'push', pull: 'pull', legs: 'legs', upper: 'upper', lower: 'lower', fullA: 'fullbody', fullB: 'fullbody', fullC: 'fullbody' };
export const MAX_EXERCISES = { beginner: 5, intermediate: 6, advanced: 8 };

/** Saran jenis hari untuk N hari per minggu (mengikuti split otomatis). */
export function suggestDayTypes(days) {
  const plan = planSplit('auto', days);
  return plan.days.map((d) => ({ type: KEY_TO_TYPE[d.key], muscle: null }));
}

/** Penjelasan singkat mengapa sebuah gerakan direkomendasikan. */
export function explainExercise(ex, { experience = 'beginner' } = {}) {
  if (!ex) return '';
  const main = MUSCLE_LABEL[ex.primary] || 'otot target';
  const sec = (ex.secondary || []).map((m) => MUSCLE_LABEL[m]).filter(Boolean);
  const kind = exerciseKind(ex);
  const helper = sec.length ? ` Otot pendukung: ${sec.join(', ')}.` : '';
  if (kind === 'main') return `Gerakan utama untuk ${main.toLowerCase()}. Angkatan majemuk berbarbel ini paling banyak memberi beban, jadi bebannya dihitung dari 1RM Anda.${helper}`;
  if (kind === 'compound') return `Gerakan majemuk untuk ${main.toLowerCase()}: melibatkan beberapa sendi sehingga efisien.${helper}${experience === 'beginner' ? ' Fokus pada teknik sebelum menambah beban.' : ''}`;
  return `Gerakan isolasi untuk ${main.toLowerCase()}: menambah volume pada satu otot setelah gerakan majemuk.${helper}`;
}

/** Bangun satu hari dari jenisnya. variant dipakai untuk memutar gerakan bila jenis yang sama muncul lebih dari sekali. */
export function buildDay({ type, muscle = null, variant = 0, goal, experience, minutes = 60, equipment = 'gym', exercises }) {
  const allowed = allowedEquipment(equipment);
  const cap = MAX_EXERCISES[experience] || 6;
  let picked = [];
  let name = (DAY_TYPE_LABEL[type] || '').split(' (')[0];
  if (type === 'single') {
    if (!MUSCLES.includes(muscle)) throw new Error('Pilih kelompok otot untuk hari "Fokus satu otot".');
    const pool = exercises
      .filter((e) => e.primary === muscle && allowed.includes(e.equipment))
      .sort((a, b) => ((b.main_lift ? 2 : 0) + (b.is_compound ? 1 : 0)) - ((a.main_lift ? 2 : 0) + (a.is_compound ? 1 : 0)));
    if (!pool.length) throw new Error(`Tidak ada gerakan ${MUSCLE_LABEL[muscle].toLowerCase()} untuk alat yang tersedia.`);
    const n = Math.min(pool.length, goal === 'strength' ? 4 : 5);
    for (let j = 0; j < n; j++) picked.push(pool[(variant + j) % pool.length]);
    picked = [...new Map(picked.map((e) => [e.id, e])).values()];
    name = `Fokus ${MUSCLE_LABEL[muscle]}`;
  } else {
    const keys = TEMPLATE_OF[type];
    if (!keys) throw new Error('Jenis hari tidak dikenal.');
    const tpl = DAY_TEMPLATES[keys[variant % keys.length]];
    const byName = new Map(exercises.map((e) => [e.name.toLowerCase(), e]));
    const used = new Set();
    for (const slot of tpl) {
      const ex = slot.map((n) => byName.get(n.toLowerCase())).find((e) => e && allowed.includes(e.equipment) && !used.has(e.id));
      if (ex) { used.add(ex.id); picked.push(ex); }
    }
  }
  const entries = trimToMinutes(picked.slice(0, cap).map((ex) => entryFor(ex, { goal, experience })), minutes);
  return { name, focus: type === 'single' ? muscle : type, exercises: entries };
}

/** Catatan keseimbangan mingguan: otot besar yang belum dilatih atau terlalu sering dilatih. */
export function weekNotes(days, exMap) {
  const notes = [];
  const freq = Object.fromEntries(MUSCLES.map((m) => [m, 0]));
  for (const d of days) {
    const seen = new Set();
    for (const e of d.exercises) { const m = (exMap.get ? exMap.get(e.exercise_id) : exMap[e.exercise_id])?.primary; if (m) seen.add(m); }
    seen.forEach((m) => { freq[m]++; });
  }
  const BIG = ['chest', 'back', 'shoulders', 'quadriceps', 'hamstrings'];
  const missing = BIG.filter((m) => freq[m] === 0);
  if (missing.length) notes.push(`Belum ada latihan untuk: ${missing.map((m) => MUSCLE_LABEL[m].toLowerCase()).join(', ')}. Tambahkan hari yang melatihnya agar tubuh seimbang.`);
  const often = MUSCLES.filter((m) => freq[m] > 3);
  if (often.length) notes.push(`${often.map((m) => MUSCLE_LABEL[m]).join(', ')} dilatih lebih dari 3 hari per minggu. Waktu pemulihannya bisa kurang; pertimbangkan mengurangi.`);
  const fb = days.filter((d) => d.focus === 'fullbody').length;
  if (fb >= 5) notes.push('Full Body 5 hari atau lebih jarang memberi pemulihan cukup. Pertimbangkan Upper/Lower atau Push/Pull/Legs.');
  return notes;
}

/** Program dari daftar jenis hari pilihan pengguna: [{type, muscle}]. */
export function buildCustomProgram({ dayTypes, goal, experience, minutes = 60, equipment = 'gym', exercises }) {
  if (!Array.isArray(dayTypes) || dayTypes.length < 1 || dayTypes.length > 7) throw new Error('Jumlah hari harus 1 sampai 7.');
  const count = {}, total = {};
  dayTypes.forEach((d) => { const k = d.type === 'single' ? `single:${d.muscle}` : d.type; total[k] = (total[k] || 0) + 1; });
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const days = dayTypes.map((d, i) => {
    const k = d.type === 'single' ? `single:${d.muscle}` : d.type;
    const variant = count[k] || 0; count[k] = variant + 1;
    const day = buildDay({ type: d.type, muscle: d.muscle, variant, goal, experience, minutes, equipment, exercises });
    return { ...day, day_index: i, name: total[k] > 1 ? `${day.name} ${variant + 1}` : day.name };
  });
  const split = [...new Set(dayTypes.map((d) => (d.type === 'single' ? 'Fokus ' + MUSCLE_LABEL[d.muscle] : DAY_TYPE_LABEL[d.type].split(' (')[0])))].join(' / ');
  return { name: `Program ${split} ${days.length}x`, split_type: split, goal, days_per_week: days.length, is_auto: true, single_muscle: null, days, notes: weekNotes(days, exMap) };
}

/** Acuan intensitas & volume sesuai tujuan dan pengalaman (dipakai di langkah 1RM). */
export function intensityGuide({ goal = 'hypertrophy', experience = 'beginner' } = {}) {
  const reps = goal === 'strength' ? [3, 5, 6, 8] : goal === 'combination' ? [5, 8, 10, 12] : [6, 8, 10, 12];
  const rows = reps.map((r) => { const x = recommendIntensity({ goal, experience, reps: r }); return { reps: r, pct: Math.round(x.pct * 100), rir: x.rir }; });
  const volume = goal === 'strength' ? 'Sekitar 8-16 set per otot per minggu, dengan istirahat lebih panjang (2-3 menit).' : 'Sekitar 10-20 set per otot per minggu (pemula cukup mulai dari 8-10).';
  return { rows, volume };
}

// ---------------------------------------------------------------------
// Volume mingguan per otot
// ---------------------------------------------------------------------

/** Jumlah set langsung (otot utama) per otot per minggu. days: [{exercises:[{exercise_id,sets}]}] */
export function weeklySetsPerMuscle(days, exMap) {
  const out = Object.fromEntries(MUSCLES.map((m) => [m, 0]));
  for (const d of days) for (const e of d.exercises) {
    const ex = exMap.get ? exMap.get(e.exercise_id) : exMap[e.exercise_id];
    if (ex?.primary) out[ex.primary] += Number(e.sets) || 0;
  }
  return out;
}

/** Penilaian volume mingguan (set langsung per otot). Panduan kasar, bukan aturan mutlak. */
export function volumeStatus(sets) {
  if (sets === 0) return { level: 'none', label: 'Tidak dilatih' };
  if (sets < 6) return { level: 'low', label: 'Rendah' };
  if (sets < 10) return { level: 'ok', label: 'Cukup' };
  if (sets <= 20) return { level: 'good', label: 'Baik' };
  return { level: 'high', label: 'Tinggi' };
}

// ---------------------------------------------------------------------
// Progressive overload
// ---------------------------------------------------------------------

export function e1rmOfSets(sets) {
  const v = sets.filter((s) => s.reps >= 1 && s.reps <= 12 && s.weight > 0).map((s) => epley(s.weight, s.reps)).filter(Boolean);
  return v.length ? Math.max(...v) : null;
}

function evalSession(h, t) {
  const done = h.sets.filter((s) => s.weight > 0 && s.reps > 0);
  const top = Math.max(...done.map((s) => s.weight));
  const work = done.filter((s) => s.weight >= top * 0.9);
  const hitAll = work.length >= t.sets && work.every((s) => s.reps >= t.repMax);
  const rirs = work.filter((s) => s.rir != null).map((s) => Number(s.rir));
  return {
    date: h.date, top, work, hitAll,
    avgRir: rirs.length ? mean(rirs) : null,
    belowMin: work.filter((s) => s.reps < t.repMin).length,
    e1rm: e1rmOfSets(done),
    avgReps: mean(work.map((s) => s.reps)),
  };
}

/**
 * Saran progressive overload (double progression). Tidak pernah diterapkan otomatis:
 * UI hanya menampilkan saran dan pengguna memutuskan.
 * history: sesi terbaru lebih dulu, [{date, sets:[{weight,reps,rir}]}]
 * target: {sets, rep_min, rep_max}
 */
export function suggestNext({ history, target, experience = 'beginner', step = 2.5, isLower = false }) {
  const t = { sets: target?.sets ?? 3, repMin: target?.rep_min ?? 8, repMax: target?.rep_max ?? 12 };
  const hist = (history || []).filter((h) => h.sets && h.sets.some((s) => s.weight > 0 && s.reps > 0));
  if (!hist.length) {
    return { action: 'start', weight: null, text: 'Belum ada riwayat untuk gerakan ini. Mulai dengan beban yang terasa ringan sampai sedang (sisa sekitar 3 repetisi), lalu catat hasilnya.' };
  }
  const ev = hist.map((h) => evalSession(h, t));
  const last = ev[0];

  // Penurunan performa: e1RM turun >5% dari sesi terbaik 2 sesi sebelumnya, atau
  // dua sesi berturut-turut separuh lebih set berada di bawah repetisi minimum.
  if (ev.length >= 2) {
    const prevBest = Math.max(...ev.slice(1, 3).map((e) => e.e1rm || 0));
    const e1Drop = last.e1rm && prevBest && last.e1rm < prevBest * 0.95;
    const half = Math.ceil(last.work.length / 2);
    const lowReps = last.belowMin >= half && ev[1].belowMin >= Math.ceil(ev[1].work.length / 2);
    if (e1Drop || lowReps) {
      return {
        action: 'review', weight: roundToStep(last.top * 0.95, step), e1rm: last.e1rm,
        text: 'Performa menurun dibanding sesi sebelumnya. Evaluasi pemulihan (tidur, asupan makanan, stres, volume total) sebelum menaikkan beban. Bila kelelahan terasa menumpuk, pertimbangkan minggu ringan (deload) dengan beban sekitar 5-10% lebih rendah.',
      };
    }
  }

  const need = experience === 'beginner' ? 1 : 2;
  let streak = 0;
  for (const e of ev) { if (e.hitAll && e.top >= last.top) streak++; else break; }
  const nearFailure = last.avgRir != null && last.avgRir < 1;

  if (streak >= need && !nearFailure) {
    const inc = Math.max(step, roundToStep(last.top * (isLower ? 0.05 : 0.025), step));
    return {
      action: 'increase', weight: r2(last.top + inc), e1rm: last.e1rm,
      text: `Target ${t.sets} set x ${t.repMax} repetisi tercapai${need > 1 ? ` di ${streak} sesi berturut-turut` : ''}${last.avgRir != null ? ` dengan RIR rata-rata ${fmtNum(Math.round(last.avgRir * 10) / 10)}` : ''}. Saran: naikkan beban ke ${fmtNum(last.top + inc)} kg dan targetkan repetisi bawah rentang.`,
    };
  }
  if (streak >= need && nearFailure) {
    return { action: 'hold', weight: last.top, e1rm: last.e1rm, text: `Target tercapai, tetapi set terlalu dekat dengan kegagalan (RIR rata-rata ${fmtNum(Math.round(last.avgRir * 10) / 10)}). Pertahankan ${fmtNum(last.top)} kg sampai terasa lebih terkendali (RIR 1-3).` };
  }
  if (last.hitAll) {
    return { action: 'hold', weight: last.top, e1rm: last.e1rm, text: `Target tercapai. Ulangi ${fmtNum(last.top)} kg satu sesi lagi untuk memastikan stabil sebelum menaikkan beban.` };
  }
  if (last.belowMin > 0) {
    return { action: 'hold', weight: last.top, e1rm: last.e1rm, text: `Sebagian set di bawah ${t.repMin} repetisi. Pertahankan ${fmtNum(last.top)} kg sampai rentang ${t.repMin}-${t.repMax} repetisi tercapai; kurangi sedikit bila teknik menurun.` };
  }
  return { action: 'hold', weight: last.top, e1rm: last.e1rm, text: `Pertahankan ${fmtNum(last.top)} kg dan targetkan ${t.repMax} repetisi di semua ${t.sets} set sebelum menaikkan beban.` };
}

// ---------------------------------------------------------------------
// Tanggal dan agregasi
// ---------------------------------------------------------------------

export function ymd(d) {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
export function startOfWeek(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Senin
  return x;
}
export const RANGE_DAYS = { week: 7, month: 30, quarter: 90, year: 365 };
export const RANGE_LABEL = { week: 'Mingguan', month: 'Bulanan', quarter: '3 Bulan', year: 'Tahunan' };
export const BUCKET_MODE = { week: 'day', month: 'week', quarter: 'week', year: 'month' };

export function bucketKey(date, mode) {
  const d = new Date(date);
  if (mode === 'day') return ymd(d);
  if (mode === 'week') return ymd(startOfWeek(d));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Volume satu set = beban x repetisi (hanya set selesai dengan beban > 0). */
export function setVolume(s) {
  if (!s.completed || !(s.weight_kg > 0) || !(s.reps > 0)) return 0;
  return Number(s.weight_kg) * Number(s.reps);
}

/** Seri per sesi untuk satu gerakan: beban tertinggi, rata-rata repetisi, e1RM, volume. */
export function exerciseSeries(sets, exerciseId) {
  const by = new Map();
  for (const s of sets) {
    if (s.exercise_id !== exerciseId || !s.completed) continue;
    if (!by.has(s.session_id)) by.set(s.session_id, { date: s.performed_at, sets: [] });
    by.get(s.session_id).sets.push({ weight: Number(s.weight_kg) || 0, reps: Number(s.reps) || 0, vol: setVolume(s) });
  }
  return [...by.values()]
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .map((x) => ({
      date: x.date,
      maxWeight: Math.max(...x.sets.map((s) => s.weight)),
      avgReps: Math.round(mean(x.sets.map((s) => s.reps)) * 10) / 10,
      e1rm: e1rmOfSets(x.sets),
      volume: x.sets.reduce((s, y) => s + y.vol, 0),
    }));
}

/** Set langsung per otot (hanya otot utama) per minggu dari set yang selesai. */
export function setsPerMuscleByWeek(sets, exMap) {
  const out = new Map(); // weekKey -> {muscle: n}
  for (const s of sets) {
    if (!s.completed) continue;
    const ex = exMap.get(s.exercise_id);
    if (!ex?.primary) continue;
    const k = bucketKey(s.performed_at, 'week');
    if (!out.has(k)) out.set(k, Object.fromEntries(MUSCLES.map((m) => [m, 0])));
    out.get(k)[ex.primary]++;
  }
  return out;
}
