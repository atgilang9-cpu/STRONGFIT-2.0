// Lapisan data. Semua akses ke Supabase lewat sini. Keamanan data dijamin RLS di database;
// filter user_id di sini hanya tambahan, bukan satu-satunya pagar.
import { epley, startOfWeek } from './logic.js';

let sb = null;
let uid = null;
let exCache = null;

export function initApi(client, userId) { sb = client; uid = userId; exCache = null; }
export const currentUserId = () => uid;

const ok = ({ data, error }) => { if (error) throw error; return data; };

// PostgREST membatasi 1000 baris per permintaan: ambil bertahap.
async function fetchAll(make) {
  const out = [];
  const size = 1000;
  for (let from = 0; ; from += size) {
    const rows = ok(await make(from, from + size - 1));
    out.push(...rows);
    if (rows.length < size) break;
  }
  return out;
}

// ---------------------------------------------------------------- profil & pengaturan
export async function getProfile(fallbackName = '') {
  let row = ok(await sb.from('profiles').select('*').eq('id', uid).maybeSingle());
  if (!row) row = ok(await sb.from('profiles').insert({ id: uid, name: fallbackName }).select().single());
  return row;
}
export async function saveProfile(patch) {
  return ok(await sb.from('profiles').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', uid).select().single());
}
export async function getSettings() {
  let row = ok(await sb.from('user_settings').select('*').eq('user_id', uid).maybeSingle());
  if (!row) row = ok(await sb.from('user_settings').insert({ user_id: uid }).select().single());
  return row;
}
export async function saveSettings(patch) {
  return ok(await sb.from('user_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('user_id', uid).select().single());
}

// ---------------------------------------------------------------- library gerakan
export async function listExercises() {
  if (exCache) return exCache;
  const ex = await fetchAll((a, b) => sb.from('exercises').select('*').order('name').order('id').range(a, b));
  const mu = await fetchAll((a, b) => sb.from('exercise_muscles').select('*').order('exercise_id').order('muscle').range(a, b));
  const by = new Map(ex.map((e) => [e.id, { ...e, primary: null, secondary: [] }]));
  for (const m of mu) {
    const e = by.get(m.exercise_id);
    if (!e) continue;
    if (m.role === 'primary') e.primary = m.muscle; else e.secondary.push(m.muscle);
  }
  exCache = [...by.values()];
  return exCache;
}
export const exerciseMap = (list) => new Map(list.map((e) => [e.id, e]));

// ---------------------------------------------------------------- program
export async function listPrograms() {
  return ok(await sb.from('programs').select('*').order('created_at', { ascending: false }));
}
export async function getProgram(id) {
  const p = ok(await sb.from('programs').select('*').eq('id', id).maybeSingle());
  if (!p) return null;
  const days = ok(await sb.from('program_days').select('*').eq('program_id', id).order('day_index'));
  let exs = [];
  if (days.length) exs = ok(await sb.from('program_exercises').select('*').in('program_day_id', days.map((d) => d.id)).order('position'));
  return { ...p, days: days.map((d) => ({ ...d, exercises: exs.filter((e) => e.program_day_id === d.id).sort((a, b) => a.position - b.position) })) };
}
export async function createProgram(spec) {
  const p = ok(await sb.from('programs').insert({
    user_id: uid, name: spec.name, split_type: spec.split_type, goal: spec.goal || null,
    days_per_week: spec.days_per_week || spec.days.length, is_auto: !!spec.is_auto, single_muscle: spec.single_muscle || null,
  }).select().single());
  if (spec.days?.length) {
    const days = ok(await sb.from('program_days').insert(spec.days.map((d, i) => ({ user_id: uid, program_id: p.id, day_index: i, name: d.name, focus: d.focus || null }))).select());
    const idByIndex = new Map(days.map((d) => [d.day_index, d.id]));
    const rows = spec.days.flatMap((d, i) => d.exercises.map((e, j) => ({
      user_id: uid, program_day_id: idByIndex.get(i), exercise_id: e.exercise_id, position: j, sets: e.sets, rep_min: e.rep_min, rep_max: e.rep_max,
      pct_1rm: e.pct_1rm ?? null, weight_kg: e.weight_kg ?? null, target_rir: e.target_rir ?? null, rest_sec: e.rest_sec, note: e.note ?? null,
    })));
    if (rows.length) ok(await sb.from('program_exercises').insert(rows));
  }
  return p;
}
export const updateProgram = async (id, patch) => ok(await sb.from('programs').update(patch).eq('id', id).select().single());
export const deleteProgram = async (id) => ok(await sb.from('programs').delete().eq('id', id));
export async function addDay(programId, dayIndex, name) {
  return ok(await sb.from('program_days').insert({ user_id: uid, program_id: programId, day_index: dayIndex, name }).select().single());
}
export const updateDay = async (id, patch) => ok(await sb.from('program_days').update(patch).eq('id', id).select().single());
export const deleteDay = async (id) => ok(await sb.from('program_days').delete().eq('id', id));
export async function addProgramExercise(dayId, entry, position) {
  return ok(await sb.from('program_exercises').insert({
    user_id: uid, program_day_id: dayId, exercise_id: entry.exercise_id, position, sets: entry.sets, rep_min: entry.rep_min, rep_max: entry.rep_max,
    pct_1rm: entry.pct_1rm ?? null, weight_kg: entry.weight_kg ?? null, target_rir: entry.target_rir ?? null, rest_sec: entry.rest_sec, note: entry.note ?? null,
  }).select().single());
}
export const updateProgramExercise = async (id, patch) => ok(await sb.from('program_exercises').update(patch).eq('id', id).select().single());
export const deleteProgramExercise = async (id) => ok(await sb.from('program_exercises').delete().eq('id', id));

// ---------------------------------------------------------------- 1RM
export async function listOneRM() {
  return fetchAll((a, b) => sb.from('one_rm_records').select('*').order('recorded_at', { ascending: false }).order('id').range(a, b));
}
export async function saveOneRM(rec) {
  return ok(await sb.from('one_rm_records').insert({
    user_id: uid, exercise_id: rec.exercise_id, value_kg: rec.value_kg, method: rec.method,
    source_weight: rec.source_weight ?? null, source_reps: rec.source_reps ?? null,
  }).select().single());
}
export const deleteOneRM = async (id) => ok(await sb.from('one_rm_records').delete().eq('id', id));
/** Nilai terbaru per gerakan: Map<exercise_id, record>. Input harus terurut terbaru lebih dulu. */
export function latestOneRM(records) {
  const m = new Map();
  for (const r of records) if (!m.has(r.exercise_id)) m.set(r.exercise_id, r);
  return m;
}

// ---------------------------------------------------------------- sesi latihan
export async function getActiveSession() {
  const s = ok(await sb.from('workout_sessions').select('*').is('finished_at', null).order('started_at', { ascending: false }).limit(1).maybeSingle());
  if (!s) return null;
  return loadSession(s);
}
async function loadSession(s) {
  const exercises = ok(await sb.from('workout_exercises').select('*').eq('session_id', s.id).order('position'));
  const sets = ok(await sb.from('workout_sets').select('*').eq('session_id', s.id).order('set_number'));
  return { ...s, exercises: exercises.map((e) => ({ ...e, sets: sets.filter((x) => x.workout_exercise_id === e.id).sort((a, b) => a.set_number - b.set_number) })) };
}
export async function getSessionDetail(id) {
  const s = ok(await sb.from('workout_sessions').select('*').eq('id', id).maybeSingle());
  return s ? loadSession(s) : null;
}
export async function startSession({ name, program_id = null, program_day_id = null, items = [] }) {
  const s = ok(await sb.from('workout_sessions').insert({ user_id: uid, name, program_id, program_day_id }).select().single());
  for (let i = 0; i < items.length; i++) await addSessionExercise(s.id, items[i], i);
  return s;
}
/** item: {exercise_id, sets, rep_min, rep_max, rest_sec, pct_1rm, target_rir, note, plannedWeight} */
export async function addSessionExercise(sessionId, item, position) {
  const we = ok(await sb.from('workout_exercises').insert({
    user_id: uid, session_id: sessionId, exercise_id: item.exercise_id, position, target_sets: item.sets, rep_min: item.rep_min, rep_max: item.rep_max,
    pct_1rm: item.pct_1rm ?? null, target_rir: item.target_rir ?? null, rest_sec: item.rest_sec, note: item.note ?? null,
  }).select().single());
  const rows = Array.from({ length: item.sets }, (_, i) => ({
    user_id: uid, workout_exercise_id: we.id, session_id: sessionId, exercise_id: item.exercise_id, set_number: i + 1, weight_kg: item.plannedWeight ?? null,
  }));
  const sets = rows.length ? ok(await sb.from('workout_sets').insert(rows).select()) : [];
  return { ...we, sets: sets.sort((a, b) => a.set_number - b.set_number) };
}
export const removeSessionExercise = async (weId) => ok(await sb.from('workout_exercises').delete().eq('id', weId));
export const updateSessionExercise = async (id, patch) => ok(await sb.from('workout_exercises').update(patch).eq('id', id).select().single());
/** Baris program untuk gerakan tertentu di hari program tertentu (untuk menerapkan saran beban). */
export async function findProgramExercise(dayId, exerciseId) {
  return ok(await sb.from('program_exercises').select('*').eq('program_day_id', dayId).eq('exercise_id', exerciseId).limit(1).maybeSingle());
}
export async function addSet(we, setNumber, weight) {
  return ok(await sb.from('workout_sets').insert({ user_id: uid, workout_exercise_id: we.id, session_id: we.session_id, exercise_id: we.exercise_id, set_number: setNumber, weight_kg: weight ?? null }).select().single());
}
export async function updateSet(id, patch) {
  const p = { ...patch };
  if (p.completed === true) p.performed_at = new Date().toISOString();
  return ok(await sb.from('workout_sets').update(p).eq('id', id).select().single());
}
export const deleteSet = async (id) => ok(await sb.from('workout_sets').delete().eq('id', id));
export const updateSessionNotes = async (id, notes) => ok(await sb.from('workout_sessions').update({ notes }).eq('id', id));
/** Selesaikan sesi: set yang tidak dicentang dibuang, gerakan tanpa set selesai dibuang. */
export async function finishSession(id, notes) {
  ok(await sb.from('workout_sets').delete().eq('session_id', id).eq('completed', false));
  const done = ok(await sb.from('workout_sets').select('workout_exercise_id').eq('session_id', id));
  const keep = new Set(done.map((d) => d.workout_exercise_id));
  const wes = ok(await sb.from('workout_exercises').select('id').eq('session_id', id));
  for (const we of wes) if (!keep.has(we.id)) ok(await sb.from('workout_exercises').delete().eq('id', we.id));
  return ok(await sb.from('workout_sessions').update({ finished_at: new Date().toISOString(), notes: notes ?? null }).eq('id', id).select().single());
}
export const deleteSession = async (id) => ok(await sb.from('workout_sessions').delete().eq('id', id));

export async function listFinishedSessions(fromISO) {
  return fetchAll((a, b) => {
    let q = sb.from('workout_sessions').select('*').not('finished_at', 'is', null);
    if (fromISO) q = q.gte('started_at', fromISO);
    return q.order('started_at', { ascending: false }).order('id').range(a, b);
  });
}
export async function listCompletedSets(fromISO) {
  return fetchAll((a, b) => {
    let q = sb.from('workout_sets').select('*').eq('completed', true);
    if (fromISO) q = q.gte('performed_at', fromISO);
    return q.order('performed_at', { ascending: true }).order('id').range(a, b);
  });
}
/** Riwayat satu gerakan: [{date, sets:[{weight,reps,rir}]}], sesi terbaru lebih dulu. */
export async function exerciseHistory(exerciseId, { excludeSessionId = null, limit = 4 } = {}) {
  const rows = ok(await sb.from('workout_sets').select('*').eq('exercise_id', exerciseId).eq('completed', true).order('performed_at', { ascending: false }).limit(150));
  const order = []; const by = new Map();
  for (const r of rows) {
    if (r.session_id === excludeSessionId) continue;
    if (!by.has(r.session_id)) { by.set(r.session_id, { date: r.performed_at, sets: [] }); order.push(r.session_id); }
    by.get(r.session_id).sets.push({ weight: Number(r.weight_kg) || 0, reps: Number(r.reps) || 0, rir: r.rir == null ? null : Number(r.rir), n: r.set_number });
  }
  return order.slice(0, limit).map((id) => { const e = by.get(id); e.sets.sort((a, b) => a.n - b.n); return e; });
}
export async function lastFinishedForProgram(programId) {
  return ok(await sb.from('workout_sessions').select('*').eq('program_id', programId).not('finished_at', 'is', null).order('started_at', { ascending: false }).limit(1).maybeSingle());
}

// ---------------------------------------------------------------- berat badan
export const listBodyWeight = async () => ok(await sb.from('progress_records').select('*').order('recorded_at', { ascending: true }));
export const addBodyWeight = async (date, weight, note) => ok(await sb.from('progress_records').insert({ user_id: uid, recorded_at: date, body_weight_kg: weight, note: note || null }).select().single());
export const deleteBodyWeight = async (id) => ok(await sb.from('progress_records').delete().eq('id', id));

// ---------------------------------------------------------------- data contoh (demo)
export async function hasDemo() {
  const a = ok(await sb.from('workout_sessions').select('id').eq('is_demo', true).limit(1));
  return a.length > 0;
}
export async function clearDemo() {
  ok(await sb.from('workout_sessions').delete().eq('is_demo', true)); // set & gerakan ikut terhapus (cascade)
  ok(await sb.from('one_rm_records').delete().eq('is_demo', true));
  ok(await sb.from('progress_records').delete().eq('is_demo', true));
}
/** Isi 8 minggu data contoh (3 sesi/minggu), semuanya ditandai is_demo = true. */
export async function seedDemo(exercises) {
  if (await hasDemo()) throw new Error('Data contoh sudah dimuat.');
  const byName = (n) => exercises.find((e) => e.name === n);
  const plans = [['Bench Press', 'Back Squat', 'Barbell Row'], ['Overhead Press', 'Deadlift', 'Lat Pulldown']];
  const names = ['Full Body A (contoh)', 'Full Body B (contoh)'];
  const start = { 'Bench Press': 40, 'Back Squat': 60, 'Barbell Row': 40, 'Overhead Press': 25, Deadlift: 70, 'Lat Pulldown': 40 };
  const inc = { 'Back Squat': 5, Deadlift: 5 };
  const missing = Object.keys(start).filter((n) => !byName(n));
  if (missing.length) throw new Error(`Library gerakan belum lengkap (kurang: ${missing.join(', ')}). Pastikan schema.sql sudah dijalankan.`);
  let seed = 42; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const weights = { ...start }; const count = {};
  const week0 = startOfWeek(new Date());
  const sessions = []; let counter = 0;
  for (let w = 8; w >= 1; w--) for (const off of [0, 2, 4]) {
    const day = new Date(week0); day.setDate(day.getDate() - w * 7 + off); day.setHours(18, 0, 0, 0);
    const p = counter++ % 2;
    const items = plans[p].map((n, pos) => {
      count[n] = (count[n] || 0) + 1;
      if (count[n] % 2 === 1 && count[n] > 1) weights[n] += inc[n] || 2.5;
      const reps = [10, rnd() > 0.35 ? 10 : 9, rnd() > 0.5 ? 9 : 8];
      return { ex: byName(n), position: pos, weight: weights[n], reps, rir: 2 };
    });
    sessions.push({ day, name: names[p], items });
  }
  const sRows = ok(await sb.from('workout_sessions').insert(sessions.map((s) => ({
    user_id: uid, name: s.name, started_at: s.day.toISOString(), finished_at: new Date(s.day.getTime() + 55 * 60000).toISOString(), is_demo: true,
  }))).select());
  const sid = new Map(sRows.map((r) => [new Date(r.started_at).getTime(), r.id]));
  const weRows = sessions.flatMap((s) => s.items.map((it) => ({
    user_id: uid, session_id: sid.get(s.day.getTime()), exercise_id: it.ex.id, position: it.position, target_sets: 3, rep_min: 8, rep_max: 10, target_rir: 2, rest_sec: 120,
  })));
  const weOut = ok(await sb.from('workout_exercises').insert(weRows).select());
  const weId = new Map(weOut.map((r) => [`${r.session_id}|${r.position}`, r.id]));
  const setRows = sessions.flatMap((s) => s.items.flatMap((it) => it.reps.map((reps, i) => ({
    user_id: uid, session_id: sid.get(s.day.getTime()), workout_exercise_id: weId.get(`${sid.get(s.day.getTime())}|${it.position}`), exercise_id: it.ex.id,
    set_number: i + 1, weight_kg: it.weight, reps, rir: it.rir, completed: true,
    performed_at: new Date(s.day.getTime() + (it.position * 15 + i * 3) * 60000).toISOString(),
  }))));
  for (let i = 0; i < setRows.length; i += 500) ok(await sb.from('workout_sets').insert(setRows.slice(i, i + 500)));
  const rm = Object.entries(weights).filter(([n]) => byName(n).main_lift).map(([n, w]) => ({ user_id: uid, exercise_id: byName(n).id, value_kg: epley(w, 10), method: 'estimated', source_weight: w, source_reps: 10, is_demo: true }));
  ok(await sb.from('one_rm_records').insert(rm));
  const bw = Array.from({ length: 9 }, (_, i) => { const d = new Date(week0); d.setDate(d.getDate() - (8 - i) * 7 + 1); return { user_id: uid, recorded_at: d.toISOString().slice(0, 10), body_weight_kg: Math.round((70 + i * 0.15 + (rnd() - 0.5) * 0.6) * 10) / 10, is_demo: true }; });
  ok(await sb.from('progress_records').insert(bw));
  return sessions.length;
}
