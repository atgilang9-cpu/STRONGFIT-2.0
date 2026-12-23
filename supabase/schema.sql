-- =====================================================================
-- STRONGFIT 2.0 - Skema database Supabase (PostgreSQL)
-- Jalankan seluruh file ini di Supabase Dashboard > SQL Editor.
-- Aman dijalankan ulang (idempotent) untuk tabel/seed; kebijakan RLS
-- di-drop lalu dibuat ulang.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TABEL
-- ---------------------------------------------------------------------

-- Profil pengguna (1 baris per akun)
create table if not exists public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  name           text not null default '',
  age            int  check (age between 13 and 100),
  sex            text check (sex in ('male','female','other')),
  height_cm      numeric(5,1) check (height_cm between 80 and 260),
  weight_kg      numeric(5,1) check (weight_kg between 20 and 400),
  experience     text check (experience in ('beginner','intermediate','advanced')),
  goal           text check (goal in ('hypertrophy','strength','combination')),
  days_per_week  int  check (days_per_week between 2 and 6),
  session_minutes int check (session_minutes between 20 and 240),
  equipment      text check (equipment in ('gym','limited')),
  onboarded      boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Library gerakan (sistem + gerakan milik pengguna)
create table if not exists public.exercises (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  equipment    text not null check (equipment in ('barbell','dumbbell','machine','cable','bodyweight')),
  main_lift    text check (main_lift in ('bench','squat','deadlift','ohp','row')),
  is_compound  boolean not null default false,
  cue          text,
  is_system    boolean not null default false,
  user_id      uuid references auth.users(id) on delete cascade,
  created_at   timestamptz not null default now(),
  constraint exercises_owner_chk check ((is_system and user_id is null) or (not is_system and user_id is not null))
);
create unique index if not exists exercises_system_name_uq on public.exercises (lower(name)) where is_system;

-- Otot utama / pendukung tiap gerakan
create table if not exists public.exercise_muscles (
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  muscle      text not null check (muscle in ('chest','back','shoulders','biceps','triceps','quadriceps','hamstrings','glutes','calves','abs')),
  role        text not null check (role in ('primary','secondary')),
  primary key (exercise_id, muscle)
);

-- Program latihan
create table if not exists public.programs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  name          text not null,
  split_type    text not null,
  goal          text check (goal in ('hypertrophy','strength','combination')),
  days_per_week int check (days_per_week between 1 and 7),
  is_auto       boolean not null default false,
  single_muscle text,
  created_at    timestamptz not null default now()
);
create index if not exists programs_user_idx on public.programs (user_id);

-- Pengaturan pengguna (setelah programs karena ada FK ke programs)
create table if not exists public.user_settings (
  user_id           uuid primary key references auth.users(id) on delete cascade,
  rounding_kg       numeric(4,2) not null default 2.5 check (rounding_kg in (0.5,1,1.25,2,2.5,5)),
  default_rest_sec  int not null default 120 check (default_rest_sec between 15 and 900),
  active_program_id uuid references public.programs(id) on delete set null,
  updated_at        timestamptz not null default now()
);

create table if not exists public.program_days (
  id          uuid primary key default gen_random_uuid(),
  program_id  uuid not null references public.programs(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  day_index   int not null,
  name        text not null,
  focus       text
);
create index if not exists program_days_program_idx on public.program_days (program_id, day_index);

create table if not exists public.program_exercises (
  id             uuid primary key default gen_random_uuid(),
  program_day_id uuid not null references public.program_days(id) on delete cascade,
  user_id        uuid not null references auth.users(id) on delete cascade,
  exercise_id    uuid not null references public.exercises(id),
  position       int not null default 0,
  sets           int not null default 3 check (sets between 1 and 12),
  rep_min        int not null default 8 check (rep_min between 1 and 50),
  rep_max        int not null default 12 check (rep_max between 1 and 50),
  pct_1rm        numeric(4,3) check (pct_1rm between 0.3 and 1.0),
  weight_kg      numeric(6,2) check (weight_kg >= 0),   -- override beban (mis. hasil saran progresi); menang atas pct_1rm
  target_rir     numeric(2,1) check (target_rir between 0 and 5),
  rest_sec       int not null default 120 check (rest_sec between 15 and 900),
  note           text,
  check (rep_max >= rep_min)
);
create index if not exists program_exercises_day_idx on public.program_exercises (program_day_id, position);

-- Rekaman 1RM (riwayat dipertahankan; nilai terbaru dipakai)
create table if not exists public.one_rm_records (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  exercise_id   uuid not null references public.exercises(id),
  value_kg      numeric(6,2) not null check (value_kg > 0),
  method        text not null check (method in ('direct','estimated')),
  source_weight numeric(6,2),
  source_reps   int,
  is_demo       boolean not null default false,
  recorded_at   timestamptz not null default now()
);
create index if not exists one_rm_user_ex_idx on public.one_rm_records (user_id, exercise_id, recorded_at desc);

create table if not exists public.workout_sessions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  program_id     uuid references public.programs(id) on delete set null,
  program_day_id uuid references public.program_days(id) on delete set null,
  name           text not null,
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  notes          text,
  is_demo        boolean not null default false
);
create index if not exists workout_sessions_user_idx on public.workout_sessions (user_id, started_at desc);

create table if not exists public.workout_exercises (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.workout_sessions(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id),
  position    int not null default 0,
  target_sets int not null default 3,
  rep_min     int not null default 8,
  rep_max     int not null default 12,
  pct_1rm     numeric(4,3),
  target_rir  numeric(2,1),
  rest_sec    int not null default 120,
  note        text
);
create index if not exists workout_exercises_session_idx on public.workout_exercises (session_id, position);

create table if not exists public.workout_sets (
  id                  uuid primary key default gen_random_uuid(),
  workout_exercise_id uuid not null references public.workout_exercises(id) on delete cascade,
  session_id          uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id         uuid not null references public.exercises(id),
  user_id             uuid not null references auth.users(id) on delete cascade,
  set_number          int not null,
  weight_kg           numeric(6,2) check (weight_kg >= 0),
  reps                int check (reps between 0 and 200),
  rir                 numeric(2,1) check (rir between 0 and 10),
  completed           boolean not null default false,
  performed_at        timestamptz not null default now()
);
create index if not exists workout_sets_user_time_idx on public.workout_sets (user_id, performed_at desc);
create index if not exists workout_sets_user_ex_idx on public.workout_sets (user_id, exercise_id, performed_at desc);
create index if not exists workout_sets_we_idx on public.workout_sets (workout_exercise_id, set_number);

-- Catatan berat badan
create table if not exists public.progress_records (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  recorded_at    date not null default current_date,
  body_weight_kg numeric(5,1) not null check (body_weight_kg between 20 and 400),
  note           text,
  is_demo        boolean not null default false
);
create index if not exists progress_user_idx on public.progress_records (user_id, recorded_at);

-- ---------------------------------------------------------------------
-- 2. TRIGGER: buat profil + pengaturan saat akun baru terdaftar
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', ''))
  on conflict (id) do nothing;
  insert into public.user_settings (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY
-- Setiap tabel data pengguna hanya bisa diakses pemiliknya (user_id = auth.uid()).
-- Tabel anak juga memeriksa bahwa induknya milik pengguna yang sama,
-- sehingga tidak mungkin "menempel" data ke baris milik orang lain.
-- ---------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.user_settings     enable row level security;
alter table public.exercises         enable row level security;
alter table public.exercise_muscles  enable row level security;
alter table public.programs          enable row level security;
alter table public.program_days      enable row level security;
alter table public.program_exercises enable row level security;
alter table public.one_rm_records    enable row level security;
alter table public.workout_sessions  enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sets      enable row level security;
alter table public.progress_records  enable row level security;

-- profiles
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- user_settings (program aktif harus milik sendiri)
drop policy if exists "settings_select_own" on public.user_settings;
drop policy if exists "settings_insert_own" on public.user_settings;
drop policy if exists "settings_update_own" on public.user_settings;
create policy "settings_select_own" on public.user_settings for select to authenticated using (user_id = (select auth.uid()));
create policy "settings_insert_own" on public.user_settings for insert to authenticated with check (user_id = (select auth.uid()));
create policy "settings_update_own" on public.user_settings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (active_program_id is null or exists (
      select 1 from public.programs p where p.id = active_program_id and p.user_id = (select auth.uid())))
  );

-- exercises: baca gerakan sistem + milik sendiri; tulis hanya milik sendiri (bukan sistem)
drop policy if exists "exercises_select" on public.exercises;
drop policy if exists "exercises_insert_own" on public.exercises;
drop policy if exists "exercises_update_own" on public.exercises;
drop policy if exists "exercises_delete_own" on public.exercises;
create policy "exercises_select" on public.exercises for select to authenticated using (is_system or user_id = (select auth.uid()));
create policy "exercises_insert_own" on public.exercises for insert to authenticated with check (not is_system and user_id = (select auth.uid()));
create policy "exercises_update_own" on public.exercises for update to authenticated using (not is_system and user_id = (select auth.uid())) with check (not is_system and user_id = (select auth.uid()));
create policy "exercises_delete_own" on public.exercises for delete to authenticated using (not is_system and user_id = (select auth.uid()));

-- exercise_muscles mengikuti kepemilikan gerakan
drop policy if exists "exmuscles_select" on public.exercise_muscles;
drop policy if exists "exmuscles_write_own" on public.exercise_muscles;
create policy "exmuscles_select" on public.exercise_muscles for select to authenticated
  using (exists (select 1 from public.exercises e where e.id = exercise_id and (e.is_system or e.user_id = (select auth.uid()))));
create policy "exmuscles_write_own" on public.exercise_muscles for all to authenticated
  using (exists (select 1 from public.exercises e where e.id = exercise_id and not e.is_system and e.user_id = (select auth.uid())))
  with check (exists (select 1 from public.exercises e where e.id = exercise_id and not e.is_system and e.user_id = (select auth.uid())));

-- programs
drop policy if exists "programs_own" on public.programs;
create policy "programs_own" on public.programs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- program_days
drop policy if exists "program_days_own" on public.program_days;
create policy "program_days_own" on public.program_days for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.programs p where p.id = program_id and p.user_id = (select auth.uid())));

-- program_exercises
drop policy if exists "program_exercises_own" on public.program_exercises;
create policy "program_exercises_own" on public.program_exercises for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.program_days d where d.id = program_day_id and d.user_id = (select auth.uid()))
    and exists (select 1 from public.exercises e where e.id = exercise_id and (e.is_system or e.user_id = (select auth.uid()))));

-- one_rm_records
drop policy if exists "one_rm_own" on public.one_rm_records;
create policy "one_rm_own" on public.one_rm_records for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.exercises e where e.id = exercise_id and (e.is_system or e.user_id = (select auth.uid()))));

-- workout_sessions
drop policy if exists "sessions_own" on public.workout_sessions;
create policy "sessions_own" on public.workout_sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- workout_exercises
drop policy if exists "workout_exercises_own" on public.workout_exercises;
create policy "workout_exercises_own" on public.workout_exercises for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
    and exists (select 1 from public.exercises e where e.id = exercise_id and (e.is_system or e.user_id = (select auth.uid()))));

-- workout_sets
drop policy if exists "workout_sets_own" on public.workout_sets;
create policy "workout_sets_own" on public.workout_sets for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.workout_exercises we where we.id = workout_exercise_id and we.user_id = (select auth.uid())));

-- progress_records
drop policy if exists "progress_own" on public.progress_records;
create policy "progress_own" on public.progress_records for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- 4. SEED: LIBRARY GERAKAN SISTEM (44 gerakan)
-- Nama gerakan dipakai oleh generator program di js/lib/logic.js.
-- ---------------------------------------------------------------------
insert into public.exercises (name, equipment, main_lift, is_compound, cue, is_system)
select v.name, v.equipment, v.main_lift, v.is_compound, v.cue, true
from (values
  ('Bench Press','barbell','bench',true,'Tarik tulang belikat ke belakang-bawah, kaki menapak kuat, turunkan bar ke dada tengah, dorong lurus ke atas.'),
  ('Dumbbell Bench Press','dumbbell',null,true,'Siku sekitar 45-60 derajat dari tubuh, turunkan terkontrol sampai dada teregang, dorong ke atas.'),
  ('Incline Dumbbell Press','dumbbell',null,true,'Bangku 30-45 derajat, dorong dumbbell ke atas dada bagian atas tanpa mengangkat bahu.'),
  ('Machine Chest Press','machine',null,true,'Atur kursi agar pegangan sejajar dada tengah; dorong tanpa menguncikan siku keras.'),
  ('Push-Up','bodyweight',null,true,'Badan lurus seperti papan, siku sekitar 45 derajat, turunkan dada hingga hampir menyentuh lantai.'),
  ('Cable Fly','cable',null,false,'Siku sedikit menekuk dan tetap, peluk ke depan dada, rasakan peregangan di dada saat membuka.'),
  ('Deadlift','barbell','deadlift',true,'Bar dekat tulang kering, punggung netral, dorong lantai dengan kaki, kunci pinggul di atas.'),
  ('Barbell Row','barbell','row',true,'Badan condong sekitar 45 derajat, punggung netral, tarik bar ke perut bawah, siku ke belakang.'),
  ('Lat Pulldown','machine',null,true,'Dada tegak, tarik bar ke dada atas dengan siku ke bawah, jangan mengayun badan.'),
  ('Pull-Up','bodyweight',null,true,'Mulai dari gantung penuh, tarik dagu melewati bar dengan dada naik, turun terkontrol.'),
  ('Seated Cable Row','cable',null,true,'Dada tegak, tarik pegangan ke perut, jepit tulang belikat, kembali dengan peregangan penuh.'),
  ('One-Arm Dumbbell Row','dumbbell',null,true,'Satu tangan bertumpu di bangku, tarik dumbbell ke pinggul, hindari memutar badan.'),
  ('Overhead Press','barbell','ohp',true,'Kencangkan perut dan glute, dorong bar lurus di atas kepala, kepala maju sedikit di bawah bar.'),
  ('Dumbbell Shoulder Press','dumbbell',null,true,'Dorong dumbbell ke atas tanpa melengkungkan punggung bawah berlebihan.'),
  ('Lateral Raise','dumbbell',null,false,'Angkat ke samping sampai sejajar bahu, siku sedikit menekuk, tanpa momentum.'),
  ('Rear Delt Fly','dumbbell',null,false,'Badan condong, buka lengan ke samping dengan siku sedikit menekuk, rasakan bahu belakang.'),
  ('Face Pull','cable',null,false,'Tarik tali ke arah wajah dengan siku tinggi, putar lengan keluar di akhir gerakan.'),
  ('Barbell Curl','barbell',null,false,'Siku tetap di samping badan, curl tanpa mengayun, turunkan terkontrol.'),
  ('Dumbbell Curl','dumbbell',null,false,'Siku stabil, putar telapak ke atas di sepanjang gerakan, turunkan penuh.'),
  ('Hammer Curl','dumbbell',null,false,'Genggam netral (telapak saling berhadapan), siku tetap, curl terkontrol.'),
  ('Cable Curl','cable',null,false,'Siku di samping badan, tegangan konstan dari kabel, turunkan perlahan.'),
  ('Triceps Pushdown','cable',null,false,'Siku menempel di samping badan, luruskan lengan penuh, kembali terkontrol.'),
  ('Overhead Triceps Extension','dumbbell',null,false,'Siku menunjuk ke depan, turunkan dumbbell di belakang kepala, luruskan lengan.'),
  ('Skull Crusher','barbell',null,false,'Turunkan bar ke arah dahi/di belakang kepala dengan siku tetap, luruskan lengan.'),
  ('Dips','bodyweight',null,true,'Badan sedikit condong ke depan, turun sampai bahu sejajar siku, dorong naik.'),
  ('Back Squat','barbell','squat',true,'Bar di punggung atas, lutut searah jari kaki, turun sampai paha sejajar atau lebih dalam, dorong lantai.'),
  ('Goblet Squat','dumbbell',null,true,'Pegang dumbbell di dada, badan tegak, turun dalam dengan lutut searah jari kaki.'),
  ('Leg Press','machine',null,true,'Punggung bawah menempel di sandaran, turunkan sampai lutut sekitar 90 derajat, jangan kunci lutut.'),
  ('Leg Extension','machine',null,false,'Luruskan lutut dengan tahan sejenak di atas, turun terkontrol.'),
  ('Bulgarian Split Squat','dumbbell',null,true,'Kaki belakang di bangku, turun lurus ke bawah, berat bertumpu pada kaki depan.'),
  ('Walking Lunge','dumbbell',null,true,'Langkah panjang, badan tegak, lutut belakang hampir menyentuh lantai.'),
  ('Romanian Deadlift','barbell',null,true,'Pinggul mundur, lutut sedikit menekuk, bar menempel paha, rasakan peregangan paha belakang.'),
  ('Dumbbell Romanian Deadlift','dumbbell',null,true,'Dorong pinggul ke belakang, punggung netral, turun sampai paha belakang teregang.'),
  ('Leg Curl','machine',null,false,'Tekuk lutut penuh, pinggul tetap menempel, turun terkontrol.'),
  ('Hip Thrust','barbell',null,true,'Punggung atas di bangku, dorong pinggul sampai tubuh lurus, jepit glute di atas.'),
  ('Glute Bridge','bodyweight',null,true,'Telapak kaki menapak, dorong pinggul ke atas dan jepit glute, tahan sejenak.'),
  ('Cable Kickback','cable',null,false,'Tendang ke belakang dari pinggul tanpa melengkungkan punggung bawah.'),
  ('Standing Calf Raise','machine',null,false,'Naik setinggi mungkin, tahan sejenak, turun sampai betis teregang penuh.'),
  ('Seated Calf Raise','machine',null,false,'Gerakan penuh: turun teregang, naik setinggi mungkin, tanpa memantul.'),
  ('Bodyweight Calf Raise','bodyweight',null,false,'Berdiri di tepi anak tangga, naik tinggi, turun sampai teregang penuh.'),
  ('Cable Crunch','cable',null,false,'Lengkungkan tulang belakang ke bawah dengan menarik tulang rusuk ke pinggul, bukan menarik dengan tangan.'),
  ('Hanging Knee Raise','bodyweight',null,false,'Gantung dengan bahu aktif, angkat lutut ke dada dengan memutar panggul ke atas.'),
  ('Crunch','bodyweight',null,false,'Angkat bahu dari lantai dengan mengerutkan perut, hindari menarik leher.'),
  ('Ab Wheel Rollout','bodyweight',null,false,'Kencangkan perut, gulirkan roda ke depan sejauh punggung tetap netral, tarik kembali.')
) as v(name, equipment, main_lift, is_compound, cue)
where not exists (select 1 from public.exercises e where e.is_system and lower(e.name) = lower(v.name));

insert into public.exercise_muscles (exercise_id, muscle, role)
select e.id, m.muscle, m.role
from (values
  ('Bench Press','chest','primary'),('Bench Press','shoulders','secondary'),('Bench Press','triceps','secondary'),
  ('Dumbbell Bench Press','chest','primary'),('Dumbbell Bench Press','shoulders','secondary'),('Dumbbell Bench Press','triceps','secondary'),
  ('Incline Dumbbell Press','chest','primary'),('Incline Dumbbell Press','shoulders','secondary'),('Incline Dumbbell Press','triceps','secondary'),
  ('Machine Chest Press','chest','primary'),('Machine Chest Press','triceps','secondary'),
  ('Push-Up','chest','primary'),('Push-Up','triceps','secondary'),('Push-Up','shoulders','secondary'),
  ('Cable Fly','chest','primary'),
  ('Deadlift','back','primary'),('Deadlift','glutes','secondary'),('Deadlift','hamstrings','secondary'),
  ('Barbell Row','back','primary'),('Barbell Row','biceps','secondary'),
  ('Lat Pulldown','back','primary'),('Lat Pulldown','biceps','secondary'),
  ('Pull-Up','back','primary'),('Pull-Up','biceps','secondary'),
  ('Seated Cable Row','back','primary'),('Seated Cable Row','biceps','secondary'),
  ('One-Arm Dumbbell Row','back','primary'),('One-Arm Dumbbell Row','biceps','secondary'),
  ('Overhead Press','shoulders','primary'),('Overhead Press','triceps','secondary'),
  ('Dumbbell Shoulder Press','shoulders','primary'),('Dumbbell Shoulder Press','triceps','secondary'),
  ('Lateral Raise','shoulders','primary'),
  ('Rear Delt Fly','shoulders','primary'),('Rear Delt Fly','back','secondary'),
  ('Face Pull','shoulders','primary'),('Face Pull','back','secondary'),
  ('Barbell Curl','biceps','primary'),('Dumbbell Curl','biceps','primary'),('Hammer Curl','biceps','primary'),('Cable Curl','biceps','primary'),
  ('Triceps Pushdown','triceps','primary'),('Overhead Triceps Extension','triceps','primary'),('Skull Crusher','triceps','primary'),
  ('Dips','triceps','primary'),('Dips','chest','secondary'),('Dips','shoulders','secondary'),
  ('Back Squat','quadriceps','primary'),('Back Squat','glutes','secondary'),
  ('Goblet Squat','quadriceps','primary'),('Goblet Squat','glutes','secondary'),
  ('Leg Press','quadriceps','primary'),('Leg Press','glutes','secondary'),
  ('Leg Extension','quadriceps','primary'),
  ('Bulgarian Split Squat','quadriceps','primary'),('Bulgarian Split Squat','glutes','secondary'),
  ('Walking Lunge','quadriceps','primary'),('Walking Lunge','glutes','secondary'),
  ('Romanian Deadlift','hamstrings','primary'),('Romanian Deadlift','glutes','secondary'),('Romanian Deadlift','back','secondary'),
  ('Dumbbell Romanian Deadlift','hamstrings','primary'),('Dumbbell Romanian Deadlift','glutes','secondary'),
  ('Leg Curl','hamstrings','primary'),
  ('Hip Thrust','glutes','primary'),('Hip Thrust','hamstrings','secondary'),
  ('Glute Bridge','glutes','primary'),('Glute Bridge','hamstrings','secondary'),
  ('Cable Kickback','glutes','primary'),
  ('Standing Calf Raise','calves','primary'),('Seated Calf Raise','calves','primary'),('Bodyweight Calf Raise','calves','primary'),
  ('Cable Crunch','abs','primary'),('Hanging Knee Raise','abs','primary'),('Crunch','abs','primary'),('Ab Wheel Rollout','abs','primary')
) as m(name, muscle, role)
join public.exercises e on e.is_system and lower(e.name) = lower(m.name)
on conflict (exercise_id, muscle) do nothing;
