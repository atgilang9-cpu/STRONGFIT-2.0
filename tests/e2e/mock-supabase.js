// Supabase TIRUAN di memori, hanya untuk smoke test lokal (bukan bagian aplikasi).
// Meniru subset API: auth, from().select/insert/update/delete + filter, cascade, dan RLS sederhana (user_id).
const SEED = __SEED__;
const uuid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

const db = window.__db = {
  profiles: [], user_settings: [], exercises: [], exercise_muscles: [], programs: [], program_days: [], program_exercises: [],
  one_rm_records: [], workout_sessions: [], workout_exercises: [], workout_sets: [], progress_records: [],
};
SEED.exercises.forEach((e) => db.exercises.push({ id: uuid(), ...e, is_system: true, user_id: null }));
SEED.muscles.forEach(([name, muscle, role]) => db.exercise_muscles.push({ exercise_id: db.exercises.find((e) => e.name === name).id, muscle, role }));

const users = window.__users = new Map();
let session = null;
const listeners = [];
const emit = (ev) => listeners.forEach((f) => setTimeout(() => f(ev, session), 0));
const ownerCol = (t) => (t === 'profiles' ? 'id' : t === 'exercises' || t === 'exercise_muscles' ? null : 'user_id');
const DEFAULTS = {
  profiles: () => ({ onboarded: false, created_at: now() }), user_settings: () => ({ rounding_kg: 2.5, default_rest_sec: 120, active_program_id: null }),
  programs: () => ({ created_at: now() }), workout_sessions: () => ({ started_at: now(), finished_at: null, notes: null, is_demo: false, program_id: null, program_day_id: null }),
  workout_sets: () => ({ completed: false, reps: null, rir: null, weight_kg: null, performed_at: now() }), one_rm_records: () => ({ is_demo: false, recorded_at: now() }),
  progress_records: () => ({ is_demo: false }), workout_exercises: () => ({}), program_days: () => ({}), program_exercises: () => ({}),
};
const CASCADE = {
  programs: [['program_days', 'program_id']], program_days: [['program_exercises', 'program_day_id']],
  workout_sessions: [['workout_exercises', 'session_id'], ['workout_sets', 'session_id']], workout_exercises: [['workout_sets', 'workout_exercise_id']],
};
function cascadeDelete(table, ids) {
  db[table] = db[table].filter((r) => !ids.has(r.id));
  for (const [child, col] of CASCADE[table] || []) cascadeDelete(child, new Set(db[child].filter((r) => ids.has(r[col])).map((r) => r.id)));
  if (table === 'programs') {
    db.user_settings.forEach((s) => { if (ids.has(s.active_program_id)) s.active_program_id = null; });
    db.workout_sessions.forEach((s) => { if (ids.has(s.program_id)) s.program_id = null; });
  }
  if (table === 'program_days') db.workout_sessions.forEach((s) => { if (ids.has(s.program_day_id)) s.program_day_id = null; });
}

class Q {
  constructor(t) { this.t = t; this.op = 'select'; this.f = []; this.o = []; this.ret = false; this.lim = null; this.rng = null; this.one = null; }
  select() { if (this.op !== 'select') this.ret = true; return this; }
  insert(p) { this.op = 'insert'; this.p = p; return this; }
  update(p) { this.op = 'update'; this.p = p; return this; }
  delete() { this.op = 'delete'; return this; }
  eq(c, v) { this.f.push((r) => r[c] === v); return this; }
  in(c, a) { this.f.push((r) => a.includes(r[c])); return this; }
  gte(c, v) { this.f.push((r) => r[c] != null && String(r[c]) >= String(v)); return this; }
  is(c, v) { this.f.push((r) => (v === null ? r[c] == null : r[c] === v)); return this; }
  not(c, op, v) { this.f.push((r) => !(op === 'is' && (v === null ? r[c] == null : r[c] === v))); return this; }
  order(c, o) { this.o.push([c, o?.ascending !== false]); return this; }
  limit(n) { this.lim = n; return this; }
  range(a, b) { this.rng = [a, b]; return this; }
  single() { this.one = 'single'; return this; }
  maybeSingle() { this.one = 'maybe'; return this; }
  then(res, rej) { try { res(this.run()); } catch (e) { rej ? rej(e) : res({ data: null, error: { message: e.message } }); } }
  visible() {
    const col = ownerCol(this.t);
    let rows = db[this.t];
    if (this.t === 'exercises') rows = rows.filter((r) => r.is_system || r.user_id === session?.user.id);
    else if (col) rows = rows.filter((r) => session && r[col] === session.user.id);
    return rows.filter((r) => this.f.every((fn) => fn(r)));
  }
  run() {
    if (!session && ownerCol(this.t)) return { data: this.op === 'select' ? [] : null, error: { message: 'row-level security: no session' } };
    let out;
    if (this.op === 'insert') {
      const arr = Array.isArray(this.p) ? this.p : [this.p];
      const col = ownerCol(this.t);
      out = arr.map((r) => {
        if (col && r[col] !== session.user.id) throw new Error('new row violates row-level security policy');
        if (this.t === 'program_exercises' && r.rep_max < r.rep_min) throw new Error('check constraint rep_max');
        const row = { id: uuid(), ...DEFAULTS[this.t]?.(), ...r }; db[this.t].push(row); return row;
      });
    } else if (this.op === 'update') {
      out = this.visible(); out.forEach((r) => Object.assign(r, this.p));
    } else if (this.op === 'delete') {
      const ids = new Set(this.visible().map((r) => r.id)); cascadeDelete(this.t, ids); out = [];
    } else out = this.visible();
    if (this.op === 'select' || this.ret) {
      out = out.map((r) => JSON.parse(JSON.stringify(r)));
      for (const [c, asc] of [...this.o].reverse()) out.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1));
      if (this.rng) out = out.slice(this.rng[0], this.rng[1] + 1);
      if (this.lim != null) out = out.slice(0, this.lim);
      if (this.one === 'single') { if (out.length !== 1) return { data: null, error: { message: `single() expected 1 row, got ${out.length}` } }; return { data: out[0], error: null }; }
      if (this.one === 'maybe') return { data: out[0] ?? null, error: null };
      return { data: out, error: null };
    }
    return { data: null, error: null };
  }
}

function makeSession(u) { return { user: { id: u.id, email: u.email, user_metadata: u.meta }, access_token: 'x' }; }
export function createClient() {
  return {
    from: (t) => new Q(t),
    auth: {
      async getSession() { return { data: { session }, error: null }; },
      onAuthStateChange(cb) { listeners.push(cb); return { data: { subscription: { unsubscribe() {} } } }; },
      async signUp({ email, password, options }) {
        if (users.has(email)) return { data: { user: { identities: [] }, session: null }, error: null };
        const u = { id: uuid(), email, password, meta: options?.data || {} }; users.set(email, u);
        db.profiles.push({ id: u.id, name: u.meta.name || '', onboarded: false, created_at: now() }); // meniru trigger handle_new_user
        db.user_settings.push({ user_id: u.id, ...DEFAULTS.user_settings() });
        session = makeSession(u); emit('SIGNED_IN');
        return { data: { user: { ...session.user, identities: [{}] }, session }, error: null };
      },
      async signInWithPassword({ email, password }) {
        const u = users.get(email);
        if (!u || u.password !== password) return { data: null, error: { message: 'Invalid login credentials' } };
        session = makeSession(u); emit('SIGNED_IN'); return { data: { session }, error: null };
      },
      async signOut() { session = null; emit('SIGNED_OUT'); return { error: null }; },
      async resetPasswordForEmail(email) { window.__resetEmail = email; return { data: {}, error: null }; },
      async updateUser({ password }) { users.get(session.user.email).password = password; return { data: {}, error: null }; },
    },
  };
}
